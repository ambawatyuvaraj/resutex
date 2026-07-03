import { z } from 'zod';

export * from './templates';
export * from './settings';
export * from './ats';
export * from './auth';

/* ----------------------------- Résumé content contract ----------------------------- */

/** A labelled hyperlink (LinkedIn, GitHub, portfolio, …). */
export const LinkSchema = z.object({
  label: z.string(),
  url: z.string(),
});
export type Link = z.infer<typeof LinkSchema>;

/** Top-of-résumé contact block. */
export const ContactSchema = z.object({
  name: z.string(),
  headline: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
  location: z.string().optional(),
  links: z.array(LinkSchema).default([]),
});
export type Contact = z.infer<typeof ContactSchema>;

/** A dated entry under an Experience/Projects section. */
export const ExperienceEntrySchema = z.object({
  title: z.string(),
  organization: z.string().optional(),
  location: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  bullets: z.array(z.string()).default([]),
});
export type ExperienceEntry = z.infer<typeof ExperienceEntrySchema>;

/** A dated entry under an Education section. */
export const EducationEntrySchema = z.object({
  degree: z.string(),
  institution: z.string().optional(),
  location: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  details: z.array(z.string()).default([]),
});
export type EducationEntry = z.infer<typeof EducationEntrySchema>;

export const SectionKindSchema = z.enum([
  'summary',
  'experience',
  'education',
  'skills',
  'projects',
  'custom',
]);
export type SectionKind = z.infer<typeof SectionKindSchema>;

/**
 * A résumé section. `kind` selects which payload field is meaningful:
 * summary→text, experience/projects→entries, education→education,
 * skills→items, custom→text|items.
 */
export const SectionSchema = z.object({
  title: z.string(),
  kind: SectionKindSchema.default('custom'),
  text: z.string().optional(),
  items: z.array(z.string()).default([]),
  entries: z.array(ExperienceEntrySchema).default([]),
  education: z.array(EducationEntrySchema).default([]),
});
export type Section = z.infer<typeof SectionSchema>;

/** The structured résumé content contract (LLM output + template input). */
export const ResumeJsonSchema = z.object({
  contact: ContactSchema,
  summary: z.string().optional(),
  sections: z.array(SectionSchema).default([]),
});
export type ResumeJson = z.infer<typeof ResumeJsonSchema>;

/* ----------------------------- API DTOs ----------------------------- */

export const CompileEngineSchema = z.enum(['pdflatex', 'xelatex', 'latexmk']);
export type CompileEngine = z.infer<typeof CompileEngineSchema>;

export const CompileRequestSchema = z.object({
  source: z.string().min(1),
  engine: CompileEngineSchema.default('latexmk'),
});
export type CompileRequest = z.infer<typeof CompileRequestSchema>;

export type CompileLogLevel = 'error' | 'warning' | 'typesetting';

export interface CompileLogEntry {
  level: CompileLogLevel;
  message: string;
  file: string | null;
  line: number | null;
}

/** Result metadata for a compile. PDF bytes are streamed on a separate channel. */
export interface CompileResult {
  ok: boolean;
  errors: CompileLogEntry[];
  warnings: CompileLogEntry[];
  durationMs: number;
  pages: number | null;
}

/* ----------------------------- AI tailoring ----------------------------- */

export type LengthTarget = 'one-page' | 'two-pages' | 'match' | 'condense';

export interface TailorRequest {
  source: string;
  jobDescription?: string;
  instructions?: string;
  lengthTarget?: LengthTarget;
  /** Current compiled page count, so the server can hold "match"/page budgets. */
  currentPages?: number | null;
}

/**
 * How an uploaded PDF is turned into LaTeX:
 * - 'faithful' reproduces the original's exact look (font, layout, page count).
 * - 'clean' rebuilds it in the app's clean, ATS-friendly house template.
 */
export type ImportMode = 'faithful' | 'clean';

export interface TailorResponse {
  source: string;
  summary: string;
  ok: boolean;
  errors: CompileLogEntry[];
  warnings: CompileLogEntry[];
}

/** Response from importing a PDF résumé into clean LaTeX. */
export interface ImportPdfResponse {
  source: string;
  ok: boolean;
  errors: CompileLogEntry[];
  warnings: CompileLogEntry[];
}
