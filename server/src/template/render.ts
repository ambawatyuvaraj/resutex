import type {
  EducationEntry,
  ExperienceEntry,
  ResumeJson,
  Section,
} from '@resutex/shared';

const LATEX_ESCAPES: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
  '&': '\\&',
  '%': '\\%',
  $: '\\$',
  '#': '\\#',
  _: '\\_',
  '{': '\\{',
  '}': '\\}',
};

/**
 * Escape the LaTeX special characters so arbitrary user text typesets as-is.
 *
 * Done in a single pass so the braces we introduce for `\textbackslash{}` (and
 * the other control sequences) are never themselves re-escaped. `~` and `^`
 * have no self-escaping form, so they map to their text control sequences; the
 * remaining specials are prefixed with a backslash.
 */
export function latexEscape(s: string): string {
  return s.replace(/[\\~^&%$#_{}]/g, (ch) => LATEX_ESCAPES[ch]);
}

/** Escape a possibly-undefined value, returning '' when absent. */
function esc(value: string | undefined): string {
  return value ? latexEscape(value) : '';
}

/** Escape only the characters that would break LaTeX parsing inside \href{URL}. */
function urlEscape(url: string): string {
  return url.replace(/[#%&_{}]/g, (ch) => `\\${ch}`);
}

/** The visible form of a URL: drop the scheme and any trailing slash. */
function displayUrl(url: string): string {
  return url
    .trim()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    .replace(/^mailto:/i, '')
    .replace(/\/+$/, '');
}

/**
 * A clickable, accent-coloured link showing `label`. The URL is scheme-qualified
 * (bare domains get https://) so it actually resolves, and the visible text is
 * plain so an ATS still extracts it cleanly.
 */
function hyperlink(url: string, label: string): string {
  const trimmed = url.trim();
  const href = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return `\\href{${urlEscape(href)}}{\\textcolor{accent}{${latexEscape(label)}}}`;
}

/**
 * Density levels, roomy → tight. Level 0 is the comfortable default; the import
 * shrink-to-fit loop steps to higher levels to keep a 1-page résumé on one page
 * rather than spilling onto a second. Font stays 10pt (ATS-readable) at every
 * level — only margins and vertical spacing tighten.
 */
interface Density {
  marginCm: number;
  linespread: number;
  itemsep: string;
  topsep: string;
  secBefore: string;
  secAfter: string;
}

const DENSITIES: Density[] = [
  { marginCm: 1.5, linespread: 1.0, itemsep: '1.5pt', topsep: '1.5pt', secBefore: '0.8em', secAfter: '0.35em' },
  { marginCm: 1.25, linespread: 0.99, itemsep: '1pt', topsep: '1pt', secBefore: '0.65em', secAfter: '0.3em' },
  { marginCm: 1.05, linespread: 0.97, itemsep: '0.5pt', topsep: '0.5pt', secBefore: '0.5em', secAfter: '0.25em' },
  { marginCm: 0.9, linespread: 0.95, itemsep: '0pt', topsep: '0pt', secBefore: '0.4em', secAfter: '0.2em' },
];

/** Highest (tightest) density level available to the shrink-to-fit loop. */
export const MAX_DENSITY = DENSITIES.length - 1;

// Clean, modern, ATS-friendly preamble: a sans-serif face, plain-text contact
// (no icon glyphs that pollute ATS text extraction), and an \entry macro whose
// title/org wrap inside a minipage so long values never overflow the margin.
function buildPreamble(level: number): string {
  const d = DENSITIES[Math.max(0, Math.min(level, MAX_DENSITY))];
  return String.raw`\documentclass[10pt,letterpaper]{article}
\usepackage[margin=${d.marginCm}cm]{geometry}
\usepackage[T1]{fontenc}
\usepackage{helvet}
\renewcommand{\familydefault}{\sfdefault}
\usepackage{enumitem}
\usepackage{titlesec}
\usepackage{xcolor}
\usepackage[hidelinks]{hyperref}

\definecolor{ink}{HTML}{1A1714}
\definecolor{accent}{HTML}{1D4E6F}

\titleformat{\section}{\large\bfseries\color{accent}}{}{0em}{}[\color{accent}\titlerule]
\titlespacing{\section}{0pt}{${d.secBefore}}{${d.secAfter}}
\setlist[itemize]{leftmargin=1.1em, itemsep=${d.itemsep}, topsep=${d.topsep}, parsep=0pt}
\setlength{\parindent}{0pt}
\linespread{${d.linespread}}
\pagestyle{empty}
\color{ink}

% \entry{role}{dates}{org}{location} — two-line header; title/org wrap, dates right.
\newcommand{\entry}[4]{%
  \begin{minipage}[t]{0.70\textwidth}\raggedright\textbf{#1}\end{minipage}\hfill
  \begin{minipage}[t]{0.28\textwidth}\raggedleft{\small #2}\end{minipage}\\[1pt]
  \begin{minipage}[t]{0.70\textwidth}\raggedright\textit{#3}\end{minipage}\hfill
  \begin{minipage}[t]{0.28\textwidth}\raggedleft{\small #4}\end{minipage}\par\vspace{2pt}%
}
% \entryline{title}{dates} — single-line header (no org/location), e.g. certifications.
\newcommand{\entryline}[2]{%
  \begin{minipage}[t]{0.80\textwidth}\raggedright\textbf{#1}\end{minipage}\hfill
  \begin{minipage}[t]{0.18\textwidth}\raggedleft{\small #2}\end{minipage}\par\vspace{2pt}%
}
% \proj{headline} — full-width project heading line (bold name | \textit{tech}), no dates.
\newcommand{\proj}[1]{\noindent #1\par\vspace{2pt}}
% \projdated{headline}{dates} — same, with right-aligned dates.
\newcommand{\projdated}[2]{%
  \begin{minipage}[t]{0.80\textwidth}\raggedright #1\end{minipage}\hfill
  \begin{minipage}[t]{0.18\textwidth}\raggedleft{\small #2}\end{minipage}\par\vspace{2pt}%
}`;
}

/** Join start/end into a single "start -- end" date range, omitting blanks. */
function dateRange(start?: string, end?: string): string {
  const a = esc(start);
  const b = esc(end);
  if (a && b) return `${a} -- ${b}`;
  return a || b;
}

/** A bullet list, or '' when there is nothing to list. */
function itemize(lines: string[]): string {
  const items = lines.filter((l) => l.trim().length > 0);
  if (items.length === 0) return '';
  const body = items.map((l) => `  \\item ${latexEscape(l)}`).join('\n');
  return `\\begin{itemize}\n${body}\n\\end{itemize}`;
}

/**
 * An entry header. Collapses to a single line (\entryline) when there is no
 * organization or location — so certifications, awards, and "name | tech-stack"
 * projects don't waste a blank second line. Otherwise uses the two-line \entry.
 * All four inputs are already LaTeX-escaped.
 */
function entryHead(title: string, dates: string, org: string, location: string): string {
  const hasSecondLine = org.trim().length > 0 || location.trim().length > 0;
  return hasSecondLine
    ? `\\entry{${title}}{${dates}}{${org}}{${location}}`
    : `\\entryline{${title}}{${dates}}`;
}

/** Render an experience/projects entry: header plus its bullets. */
function renderExperienceEntry(entry: ExperienceEntry): string {
  const head = entryHead(
    esc(entry.title),
    dateRange(entry.startDate, entry.endDate),
    esc(entry.organization),
    esc(entry.location),
  );
  const bullets = itemize(entry.bullets);
  return bullets ? `${head}\n${bullets}` : head;
}

/** Render an education entry: header (degree) plus its details. */
function renderEducationEntry(entry: EducationEntry): string {
  const head = entryHead(
    esc(entry.degree),
    dateRange(entry.startDate, entry.endDate),
    esc(entry.institution),
    esc(entry.location),
  );
  const details = itemize(entry.details);
  return details ? `${head}\n${details}` : head;
}

/**
 * Render a projects entry as a single full-width line — bold name, then the
 * tech stack in italics (so it doesn't read as a second heading), dates right
 * if present — the way project lines look on a classic résumé. If the extractor
 * packed "Name | tech stack" into the title, split it so the tech isn't bold.
 */
function renderProjectEntry(entry: ExperienceEntry): string {
  let name = entry.title;
  let tech = (entry.organization ?? '').trim();
  if (!tech) {
    const m = entry.title.match(/^(.+?)\s*[|–—]\s*(.+)$/);
    if (m) {
      name = m[1].trim();
      tech = m[2].trim();
    }
  }
  const headline = tech
    ? `\\textbf{${esc(name)}} \\textbar\\ \\textit{${esc(tech)}}`
    : `\\textbf{${esc(name)}}`;
  const dates = dateRange(entry.startDate, entry.endDate);
  const head = dates ? `\\projdated{${headline}}{${dates}}` : `\\proj{${headline}}`;
  const bullets = itemize(entry.bullets);
  return bullets ? `${head}\n${bullets}` : head;
}

/** Render a skills section, grouping "Category: value" items so the category isn't repeated. */
function renderSkills(items: string[]): string {
  const valid = items.map((i) => i.trim()).filter(Boolean);
  if (valid.length === 0) return '';

  const order: string[] = [];
  const groups = new Map<string, string[]>();
  const flat: string[] = [];
  let last: string | null = null;

  for (const item of valid) {
    const m = item.match(/^([^:]{2,40}):\s*(.+)$/);
    if (m) {
      const cat = m[1].trim();
      if (!groups.has(cat)) {
        groups.set(cat, []);
        order.push(cat);
      }
      groups.get(cat)?.push(m[2].trim());
      last = cat;
    } else if (last) {
      groups.get(last)?.push(item);
    } else {
      flat.push(item);
    }
  }

  const lines = order.map(
    (cat) => `\\textbf{${latexEscape(cat)}:} ${(groups.get(cat) ?? []).map(latexEscape).join(', ')}`,
  );
  if (flat.length > 0) lines.push(flat.map(latexEscape).join(', '));
  return lines.join(' \\\\\n');
}

/**
 * Render one section's body. We render EVERY populated field (text, education,
 * entries, items) rather than only the one field implied by `kind`, so content
 * is never silently dropped when the extractor classifies a section one way but
 * stores the data in another field — e.g. certifications under a `custom`
 * section as dated `entries`. `kind` only decides how `items` are formatted.
 */
function renderSectionBody(section: Section): string {
  const parts: string[] = [];
  if (section.text?.trim()) parts.push(esc(section.text));
  if (section.education.length > 0) {
    parts.push(section.education.map(renderEducationEntry).join('\n\n'));
  }
  if (section.entries.length > 0) {
    // Projects layout when the extractor says so, or the heading ends in
    // "Project(s)" (e.g. "Personal Projects") — not for "Project Management …".
    const isProjects = section.kind === 'projects' || /\bprojects?\s*$/i.test(section.title.trim());
    const renderEntry = isProjects ? renderProjectEntry : renderExperienceEntry;
    parts.push(section.entries.map(renderEntry).join('\n\n'));
  }
  if (section.items.length > 0) {
    parts.push(section.kind === 'skills' ? renderSkills(section.items) : itemize(section.items));
  }
  return parts.filter((p) => p.trim().length > 0).join('\n\n');
}

/**
 * Build the centred header: name, optional headline, then a plain-text contact
 * line separated by " | ". Plain text (no icon glyphs) keeps the line clean when
 * an ATS extracts it — every field is readable and machine-parseable.
 */
function renderHeader(resume: ResumeJson): string {
  const { contact } = resume;
  const lines: string[] = ['\\begin{center}'];
  lines.push(`  {\\huge\\bfseries ${esc(contact.name)}}\\\\[4pt]`);
  if (contact.headline?.trim()) {
    lines.push(`  {\\large ${esc(contact.headline)}}\\\\[4pt]`);
  }

  const bits: string[] = [];
  if (contact.email?.trim()) {
    const email = contact.email.trim();
    bits.push(hyperlink(`mailto:${email}`, email));
  }
  if (contact.phone?.trim()) bits.push(esc(contact.phone));
  if (contact.location?.trim()) bits.push(esc(contact.location));
  for (const link of contact.links) {
    const url = link.url?.trim() || link.label?.trim();
    if (!url) continue;
    // Visible text is the URL WITHOUT its scheme (no "https://" eating header
    // space); the \href target still gets a scheme so the link resolves.
    bits.push(hyperlink(url, displayUrl(url)));
  }
  if (bits.length > 0) lines.push(`  ${bits.join(' \\textbar\\ ')}`);

  lines.push('\\end{center}');
  return lines.join('\n');
}

/**
 * Render a structured résumé to a clean, single-column, ATS-friendly LaTeX
 * document. Mirrors DEFAULT_RESUME_TEX's preamble and \entry macro. Every piece
 * of user-supplied text is escaped with {@link latexEscape}; the LaTeX control
 * sequences emitted here are ours and are intentionally left unescaped.
 */
export function renderResumeLatex(resume: ResumeJson, level = 0): string {
  const blocks: string[] = [renderHeader(resume)];

  if (resume.summary?.trim()) {
    blocks.push(`\\section{Summary}\n${esc(resume.summary)}`);
  }

  for (const section of resume.sections) {
    const body = renderSectionBody(section);
    if (!body.trim()) continue; // skip empty sections — no lone heading + rule
    blocks.push(`\\section{${esc(section.title)}}\n${body}`);
  }

  return `${buildPreamble(level)}\n\n\\begin{document}\n\n${blocks.join('\n\n')}\n\n\\end{document}\n`;
}
