import { ResumeJsonSchema, type ResumeJson } from '@resutex/shared';
import type { ChatMessage, LLMProvider } from './providers';

const SYSTEM_PROMPT = `You convert résumé plain text into structured JSON.
Output ONLY a JSON object matching this schema (TypeScript-style):
{
  "contact": {
    "name": string,
    "headline"?: string,
    "email"?: string,
    "phone"?: string,
    "location"?: string,
    "links": { "label": string, "url": string }[]
  },
  "summary"?: string,
  "sections": {
    "title": string,
    "kind": "summary" | "experience" | "education" | "skills" | "projects" | "custom",
    "text"?: string,
    "items": string[],
    "entries": { "title": string, "organization"?: string, "location"?: string, "startDate"?: string, "endDate"?: string, "bullets": string[] }[],
    "education": { "degree": string, "institution"?: string, "location"?: string, "startDate"?: string, "endDate"?: string, "details": string[] }[]
  }[]
}

Use the section "kind" to route content: summary→text, experience/projects→entries, education→education, skills→items, custom→entries (for dated lines) and/or items (for plain lines). Provide empty arrays for fields you do not use.
Capture EVERY section, entry, bullet, certification, award, and skill — do NOT omit, merge, or shorten anything. Put CERTIFICATIONS / licenses / awards in their OWN section with kind "custom": represent EACH one as an "entries" object whose title is the certification name (include the issuer) and whose startDate/endDate hold its dates, with bullets: []. For PROJECTS (kind "projects"), put the project NAME in entries.title and the tech stack / tools in entries.organization — do NOT merge them into the title. For skills, keep each item as "Category: skill" when the résumé groups them that way.
Preserve EVERY hyperlink: put LinkedIn, GitHub, portfolio and similar URLs in contact.links as { "label", "url" } using the full URL (include https://); keep email and phone in their own fields.
Do not invent data; omit unknown fields. No prose, no markdown.`;

/**
 * Pull a bare JSON object out of a model response: strip ```json / ``` fences
 * and trim to the substring between the first '{' and the last '}'.
 */
export function extractResumeJsonString(text: string): string {
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fence ? fence[1] : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end >= start) {
    return body.slice(start, end + 1).trim();
  }
  return body.trim();
}

/** Parse + validate a raw model response into a ResumeJson, or return an error string. */
function tryParse(raw: string): { ok: true; value: ResumeJson } | { ok: false; error: string } {
  const jsonText = extractResumeJsonString(raw);
  let data: unknown;
  try {
    data = JSON.parse(jsonText);
  } catch (err) {
    return { ok: false, error: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}` };
  }
  const parsed = ResumeJsonSchema.safeParse(data);
  if (!parsed.success) {
    return { ok: false, error: `JSON did not match the résumé schema: ${parsed.error.message}` };
  }
  return { ok: true, value: parsed.data };
}

/**
 * Convert résumé plain text (as extracted from a PDF) into structured
 * {@link ResumeJson} using the given provider. If the first response fails to
 * parse or validate, one repair attempt is made by feeding the raw output and
 * the error back to the model; if that still fails, an Error is thrown.
 */
export async function extractResumeJson(
  pdfText: string,
  provider: LLMProvider,
): Promise<ResumeJson> {
  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: pdfText },
  ];

  const raw = await provider.chat({ messages, temperature: 0 });
  const first = tryParse(raw);
  if (first.ok) return first.value;

  const repaired = await provider.chat({
    messages: [
      ...messages,
      { role: 'assistant', content: raw },
      {
        role: 'user',
        content: `That was not valid: ${first.error}\n\nReturn ONLY the corrected JSON object matching the schema. No prose, no markdown.`,
      },
    ],
    temperature: 0,
  });
  const second = tryParse(repaired);
  if (second.ok) return second.value;

  throw new Error(`Could not extract a valid résumé JSON from the model. ${second.error}`);
}
