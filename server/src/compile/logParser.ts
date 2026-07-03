import type { CompileLogEntry } from '@resutex/shared';

export interface ParsedLatexLog {
  errors: CompileLogEntry[];
  warnings: CompileLogEntry[];
}

// Errors emitted with -file-line-error look like `./main.tex:12: message`.
const FILE_LINE_RE = /^(.+?):(\d+):\s*(.+)$/;
// `LaTeX Warning: ...` or `Package foo Warning: ...`, optionally `on input line N`.
const LATEX_WARNING_RE =
  /^(?:LaTeX|Package\s+[\w@]+)\s+Warning:\s*(.+?)(?:\s+on input line (\d+))?\.?$/;
// `Overfull \hbox (...) in paragraph at lines 10--12`.
const BOX_RE = /^(?:Overfull|Underfull)\s+\\[hv]box\b.*?\bat lines? (\d+)(?:--(\d+))?/;

/**
 * Parse a LaTeX engine log (compiled with -file-line-error) into structured
 * errors and warnings. Intentionally small and dependency-free — the Overleaf
 * parser is not published to npm.
 */
export function parseLatexLog(log: string): ParsedLatexLog {
  const errors: CompileLogEntry[] = [];
  const warnings: CompileLogEntry[] = [];

  for (const raw of log.split(/\r?\n/)) {
    const line = raw.trimEnd();

    const box = BOX_RE.exec(line);
    if (box) {
      warnings.push({ level: 'typesetting', file: null, line: Number(box[1]), message: line.trim() });
      continue;
    }

    const warn = LATEX_WARNING_RE.exec(line);
    if (warn) {
      warnings.push({
        level: 'warning',
        file: null,
        line: warn[2] ? Number(warn[2]) : null,
        message: warn[1].trim(),
      });
      continue;
    }

    const fileLine = FILE_LINE_RE.exec(line);
    if (fileLine) {
      errors.push({
        level: 'error',
        file: fileLine[1],
        line: Number(fileLine[2]),
        message: fileLine[3].trim(),
      });
      continue;
    }
  }

  return { errors, warnings };
}
