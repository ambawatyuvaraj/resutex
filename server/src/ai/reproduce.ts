import type { CompileLogEntry } from '@resutex/shared';
import type { CompileFn } from './tailor';
import type { ChatMessage, LLMProvider } from './providers';
import { extractLatex } from './tailor';

export interface ReproduceInput {
  /** Rasterised PDF pages (data URLs) for vision models — the best fidelity source. */
  images?: string[];
  /** Extracted text layer, used when no vision is available. */
  text?: string;
  /** The original PDF's page count, so the reproduction can hold the same length. */
  originalPages?: number | null;
}

export interface ReproduceResult {
  source: string;
  ok: boolean;
  errors: CompileLogEntry[];
  warnings: CompileLogEntry[];
}

const MAX_REPAIRS = 3;

const SYSTEM_PROMPT = `You are a meticulous LaTeX engineer. You receive a résumé as page images and/or its extracted text. Reproduce it as a COMPLETE, compilable pdflatex document that looks as close to PIXEL-IDENTICAL to the original as possible — same design, same layout, nothing out of order.

FONT:
- Match the family. If the original is sans-serif (Calibri, Aptos, Arial, Helvetica, etc.) put "\\usepackage{helvet}\\renewcommand{\\familydefault}{\\sfdefault}" in the preamble. If it is serif (Times/Georgia) use "\\usepackage{mathptmx}". If it is the LaTeX/Computer Modern default, use no font package.

ALIGNMENT (CRITICAL — this is the most common mistake, get it right):
- The ONLY centred thing in the whole document is the name + contact block at the very top. Use \\centering / \\begin{center} for that block and NOWHERE else.
- Do NOT use \\centering, \\begin{center}, \\centerline, or \\makebox[...]{...} centering for the summary, skills, section headings, job titles, or any paragraph. Every one of those is LEFT-ALIGNED.
- A SUMMARY / objective is a normal LEFT-aligned paragraph. A job/role TITLE is a LEFT-aligned line — match its weight to the original exactly (if the title is bold, use \\textbf and do not italicise or centre it; if the organisation is italic, use \\textit).
- Put "\\raggedright" right after \\begin{document} so nothing accidentally centres or full-justifies unless the original is clearly justified.

LAYOUT:
- SECTION HEADINGS sit on their OWN line, left-aligned, bold, same text/capitalisation/size as the original. Add a horizontal rule, colour, or shading ONLY if the original clearly shows one — never invent rules or colour. The section's content starts on the NEXT line.
- NAME & CONTACT: match alignment (usually centred) and the SAME separators (e.g. " | "). Use PLAIN TEXT for the contact line (email, phone, links) — do NOT use icon fonts like fontawesome, because icon glyphs corrupt the text an ATS extracts. A clean " | "-separated contact line is both faithful enough and ATS-safe.
- ENTRY ROWS: for each job/education entry, put the organisation on the LEFT and the date range on the SAME line pushed to the right margin with \\hfill (or a two-column tabular*/tabularx). Match bold vs italic exactly (e.g. italic organisation, bold job title) and put the title on its own line as shown. Then the bullets.
- BULLETS: a tight itemize with a round • marker and a hanging indent; left-aligned.

CONTENT:
- Preserve every word VERBATIM — every bullet, skill, date, and number. Do not summarise, add, reorder, or drop anything. Use the extracted text as the source of truth for wording.

LENGTH:
- Keep the SAME NUMBER OF PAGES and the same approximate spacing as the original.

OUTPUT:
- Use only widely available pdflatex packages: geometry, helvet, mathptmx, enumitem, titlesec, hyperref, xcolor, fontawesome5, array, tabularx, ragged2e.
- Escape LaTeX special characters correctly: % & _ # $ { } ~ ^ \\.
- Output ONLY the LaTeX document from \\documentclass to \\end{document}. No commentary, no markdown fences.`;

function userPrompt(input: ReproduceInput): string {
  const lines = ['Reproduce this résumé as faithful, compilable LaTeX.'];
  if (input.originalPages && input.originalPages > 0) {
    lines.push(`The original is ${input.originalPages} page(s); match that exactly.`);
  }
  if (input.text?.trim()) {
    lines.push(`\nExtracted text (use as the source of truth for wording):\n${input.text.trim()}`);
  }
  return lines.join('\n');
}

/**
 * Reproduce an uploaded résumé as LaTeX that visually matches the original.
 *
 * Prefers page images (vision) so the model can match fonts, headings, and
 * spacing; falls back to the extracted text otherwise. Compiles the result and,
 * on failure or page overflow, feeds the problem back to the model up to
 * {@link MAX_REPAIRS} times.
 */
export async function reproduceResumeLatex(
  input: ReproduceInput,
  provider: LLMProvider,
  compile: CompileFn,
): Promise<ReproduceResult> {
  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: userPrompt(input) },
  ];
  const images = input.images && input.images.length > 0 ? input.images : undefined;
  const maxPages = input.originalPages && input.originalPages > 0 ? input.originalPages : null;

  let raw = await provider.chat({ messages, temperature: 0.1, images });
  let source = extractLatex(raw);
  let result = await compile(source);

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
      feedback = `The reproduction is ${result.pages} pages but the original is ${maxPages}. Adjust spacing/margins and tighten so it fits in exactly ${maxPages} page${maxPages === 1 ? '' : 's'} WITHOUT dropping any content. Return the COMPLETE corrected LaTeX document only.`;
    }

    // Re-send the page images on each repair so the model keeps matching the look.
    raw = await provider.chat({
      messages: [...messages, { role: 'assistant', content: raw }, { role: 'user', content: feedback }],
      temperature: 0,
      images,
    });
    source = extractLatex(raw);
    result = await compile(source);
    repairs += 1;
  }

  return { source, ok: result.ok, errors: result.errors, warnings: result.warnings };
}
