import type { CompileLogEntry, TailorRequest, LengthTarget } from '@resutex/shared';
import type { CompileOutput } from '../compile/latex';
import type { LLMProvider, ChatMessage } from './providers';

export interface TailorResult {
  source: string;
  summary: string;
  ok: boolean;
  errors: CompileLogEntry[];
  warnings: CompileLogEntry[];
}

export type CompileFn = (source: string) => Promise<CompileOutput>;

const MAX_REPAIRS = 3;

function lengthGuidance(target?: LengthTarget): string {
  switch (target) {
    case 'one-page':
      return 'Keep the résumé to a single page; cut the least relevant content if needed.';
    case 'two-pages':
      return 'You may use up to two pages, but do not pad unnecessarily.';
    case 'condense':
      return 'Make it noticeably more concise than the original.';
    case 'match':
    default:
      return 'Keep roughly the same length as the original.';
  }
}

/**
 * The hard page budget implied by the length target. `one-page`/`two-pages` are
 * absolute; `match`/`condense` are relative to the current page count (so a
 * 1-page résumé stays 1 page). Returns null when there is no budget to enforce
 * (e.g. "match" but the current page count is unknown).
 */
function maxPagesFor(target: LengthTarget | undefined, currentPages?: number | null): number | null {
  switch (target) {
    case 'one-page':
      return 1;
    case 'two-pages':
      return 2;
    case 'condense':
    case 'match':
    default:
      return currentPages && currentPages > 0 ? currentPages : null;
  }
}

const SYSTEM_PROMPT = `You are a world-class résumé writer and a LaTeX engineer. You revise an existing LaTeX résumé to win a target job — truthfully, with high-impact, ATS-friendly writing.

Non-negotiables:
- TRUTHFUL: never invent employers, titles, dates, degrees, tools, or metrics. Only rephrase, reorder, and emphasise what is already there. If a job keyword does not genuinely apply to this candidate, do NOT add it.
- HIGH-VALUE ONLY: every edit must materially strengthen the résumé. No cosmetic churn, filler, synonyms-for-the-sake-of-it, or padding.
- IMPACT: lead bullets with strong action verbs; surface concrete scope and quantified results that are already implied or stated; turn vague duties into outcomes.
- JD ALIGNMENT: mirror the job's real terminology where the candidate genuinely has that experience; weave in missing keywords only when truthful — never keyword-stuff.
- ATS-SAFE: keep standard sections and a clean, parseable structure.
- STRUCTURE: preserve the document's packages, layout, and compilation setup; change wording, not the design, unless a change is required to compile.

Output the COMPLETE LaTeX document from \\documentclass to \\end{document}. No commentary, no markdown fences.`;

// A second, adversarial pass: the model critiques its own draft for truthfulness
// and value, fixes weak spots, and reports the concrete improvements it kept.
const REVIEW_PROMPT = `Now review the résumé you just produced as a demanding hiring manager AND an ATS would.
For the target job, verify EVERY change is (a) truthful and (b) a genuine improvement, then:
- Delete anything fabricated, generic, or low-value.
- Strengthen weak bullets: concrete scope, strong action verbs, and quantified impact where the candidate's facts support it.
- Ensure real job-keyword coverage without keyword-stuffing.
Output FIRST a line "SUMMARY:" followed by 2–5 bullet points (each starting with "- ") naming the SPECIFIC high-value improvements you kept and why they help, then the COMPLETE final LaTeX document from \\documentclass to \\end{document}. No other commentary, no markdown fences.`;

function buildUserPrompt(input: TailorRequest): string {
  const parts: string[] = [];
  if (input.jobDescription?.trim()) {
    parts.push(`JOB DESCRIPTION:\n${input.jobDescription.trim()}`);
  }
  if (input.instructions?.trim()) {
    parts.push(`ADDITIONAL INSTRUCTIONS:\n${input.instructions.trim()}`);
  }
  parts.push(`LENGTH: ${lengthGuidance(input.lengthTarget)}`);
  parts.push(`CURRENT LATEX RÉSUMÉ:\n${input.source}`);
  return parts.join('\n\n');
}

export function extractSummary(text: string): string {
  // Capture the (possibly multi-line, itemised) summary block between
  // "SUMMARY:" and the start of the LaTeX document.
  const match = text.match(/SUMMARY:\s*([\s\S]*?)(?:\n\s*\\documentclass|$)/i);
  const body = match?.[1]?.trim();
  return body || 'Tailored the résumé to the job description.';
}

/** Pull the LaTeX document out of a model response (handles fences + prose). */
export function extractLatex(text: string): string {
  const fence = text.match(/```(?:latex|tex)?\s*([\s\S]*?)```/i);
  const body = fence ? fence[1] : text;
  const start = body.indexOf('\\documentclass');
  if (start !== -1) {
    const endMarker = '\\end{document}';
    const end = body.lastIndexOf(endMarker);
    return (end !== -1 ? body.slice(start, end + endMarker.length) : body.slice(start)).trim();
  }
  return body.trim();
}

/**
 * Tailor a LaTeX résumé to a job description using the given provider, then
 * compile-and-repair: if the output fails to compile, feed the errors back to
 * the model up to MAX_REPAIRS times.
 */
export async function tailorResume(
  input: TailorRequest,
  provider: LLMProvider,
  compile: CompileFn,
): Promise<TailorResult> {
  const base: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: buildUserPrompt(input) },
  ];

  const maxPages = maxPagesFor(input.lengthTarget, input.currentPages);

  // Pass 1 — draft a strong, truthful tailoring.
  const draft = await provider.chat({ messages: base, temperature: 0.3 });

  // Pass 2 — critically refine it for value + truthfulness and itemise the wins.
  // This "well-checked" second look is what keeps changes high-value, not filler.
  const messages: ChatMessage[] = [
    ...base,
    { role: 'assistant', content: draft },
    { role: 'user', content: REVIEW_PROMPT },
  ];
  let raw = await provider.chat({ messages, temperature: 0.2 });
  const summary = extractSummary(raw);
  let source = extractLatex(raw);
  let result = await compile(source);

  // One loop repairs two kinds of problem: LaTeX that won't compile, and LaTeX
  // that compiles but overflows the page budget (the length target is otherwise
  // just a hint the model can ignore). Compile errors take priority.
  let repairs = 0;
  while (repairs < MAX_REPAIRS) {
    const overflows =
      result.ok && maxPages != null && result.pages != null && result.pages > maxPages;
    if (result.ok && !overflows) break;

    let feedback: string;
    if (!result.ok) {
      const errorText = result.errors
        .map((e) => `${e.line != null ? `line ${e.line}: ` : ''}${e.message}`)
        .join('\n');
      feedback = `That LaTeX failed to compile:\n${errorText}\n\nReturn the COMPLETE corrected LaTeX document only (from \\documentclass to \\end{document}).`;
    } else {
      feedback = `The résumé compiles but runs to ${result.pages} pages; it must fit within ${maxPages} page${maxPages === 1 ? '' : 's'}. Tighten phrasing and trim the least job-relevant lines to fit — do NOT invent content or remove truthful core experience, and keep it compilable. Return the COMPLETE corrected LaTeX document only (from \\documentclass to \\end{document}).`;
    }

    raw = await provider.chat({
      messages: [...messages, { role: 'assistant', content: raw }, { role: 'user', content: feedback }],
      temperature: 0.1,
    });
    source = extractLatex(raw);
    result = await compile(source);
    repairs += 1;
  }

  return { source, summary, ok: result.ok, errors: result.errors, warnings: result.warnings };
}
