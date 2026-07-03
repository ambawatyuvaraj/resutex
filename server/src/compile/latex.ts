import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execa } from 'execa';
import type { CompileEngine, CompileResult } from '@resutex/shared';
import { parseLatexLog } from './logParser';

export interface CompileOutput extends CompileResult {
  /** Rendered PDF bytes, or null if the engine produced none. */
  pdf: Buffer | null;
  /** Raw engine log, for an optional "log" panel and debugging. */
  log: string;
}

export interface CompileOptions {
  source: string;
  engine?: CompileEngine;
  /** Hard wall-clock limit per engine pass, in ms. Guards infinite loops. */
  timeoutMs?: number;
  /** Extra files to drop in the job dir (name → contents) for \input/graphics. */
  extraFiles?: Record<string, string | Buffer>;
}

const MAIN = 'main.tex';
const NO_SHELL_ESCAPE = '-no-shell-escape';
const TEX_FLAGS = [NO_SHELL_ESCAPE, '-interaction=nonstopmode', '-file-line-error'];
const DEFAULT_TIMEOUT = 12_000;
const MAX_PASSES = 3;
/** Cap the engine log we buffer + return so a runaway \loop can't exhaust memory. */
const MAX_LOG_BYTES = 256 * 1024;
/**
 * Confine the engine's file reads/writes to the job tree regardless of the
 * host's texmf.cnf. `p` (paranoid) forbids absolute paths, `..`, and dotfiles —
 * blocking exfiltration of host files into the PDF and writes outside the job.
 */
const SANDBOX_ENV = { openin_any: 'p', openout_any: 'p' } as const;

const PAGES_RE = /Output written on [^()]*\((\d+) pages?/;
const RERUN_RE =
  /(Rerun to get|Label\(s\) may have changed|There were undefined references|Please \(re\)run|Rerun LaTeX)/i;

/** Map a logical engine to the executable + arguments, including sandbox flags. */
export function buildEngineCommand(
  engine: CompileEngine,
  jobDir: string,
): { command: string; args: string[] } {
  switch (engine) {
    case 'xelatex':
      return { command: 'xelatex', args: [...TEX_FLAGS, '-output-directory', jobDir, MAIN] };
    case 'latexmk':
      return {
        command: 'latexmk',
        args: [
          '-pdf',
          // latexmk does NOT inherit TEX_FLAGS — it shells out to its own
          // pdflatex. Force shell-escape off in that underlying engine, else a
          // guest's \write18 would run on hosts whose texmf.cnf enables it.
          `-pdflatex=pdflatex ${NO_SHELL_ESCAPE} %O %S`,
          '-interaction=nonstopmode',
          '-file-line-error',
          `-output-directory=${jobDir}`,
          MAIN,
        ],
      };
    case 'pdflatex':
    default:
      return { command: 'pdflatex', args: [...TEX_FLAGS, '-output-directory', jobDir, MAIN] };
  }
}

/**
 * Compile LaTeX source to a PDF in an isolated temp directory.
 *
 * Security: shell-escape is disabled and the engine runs with its CWD and
 * output pinned to a per-job temp dir that is always removed afterward.
 * Robustness: raw engines (pdflatex/xelatex) are re-run up to MAX_PASSES until
 * cross-references settle; latexmk manages its own passes. A wall-clock timeout
 * kills runaway documents.
 */
export async function compileLatex(opts: CompileOptions): Promise<CompileOutput> {
  const { source, engine = 'latexmk', timeoutMs = DEFAULT_TIMEOUT, extraFiles } = opts;
  const start = Date.now();
  const jobDir = await mkdtemp(join(tmpdir(), 'resutex-'));

  try {
    await writeFile(join(jobDir, MAIN), source, 'utf8');
    if (extraFiles) {
      for (const [name, content] of Object.entries(extraFiles)) {
        await writeFile(join(jobDir, name), content);
      }
    }

    const { command, args } = buildEngineCommand(engine, jobDir);
    // latexmk runs its own multi-pass; raw engines need explicit re-runs.
    const maxPasses = engine === 'latexmk' ? 1 : MAX_PASSES;

    let timedOut = false;
    let log = '';
    for (let pass = 0; pass < maxPasses; pass++) {
      const run = await execa(command, args, {
        cwd: jobDir,
        timeout: timeoutMs,
        reject: false,
        stripFinalNewline: false,
        env: { ...SANDBOX_ENV },
      });
      if (run.timedOut) {
        timedOut = true;
        break;
      }
      try {
        log = await readFile(join(jobDir, 'main.log'), 'latin1');
      } catch {
        log = typeof run.stdout === 'string' ? run.stdout : '';
      }
      if (log.length > MAX_LOG_BYTES) {
        log = `${log.slice(0, MAX_LOG_BYTES)}\n... [log truncated]`;
      }
      if (!RERUN_RE.test(log)) break;
    }

    const { errors, warnings } = parseLatexLog(log);
    if (timedOut) {
      errors.push({
        level: 'error',
        file: null,
        line: null,
        message: `Compilation timed out after ${Math.round(timeoutMs / 1000)}s`,
      });
    }

    let pdf: Buffer | null = null;
    try {
      pdf = await readFile(join(jobDir, 'main.pdf'));
    } catch {
      pdf = null;
    }

    const pagesMatch = PAGES_RE.exec(log);
    const pages = pagesMatch ? Number(pagesMatch[1]) : pdf ? 1 : null;
    const ok = !timedOut && errors.length === 0 && pdf !== null;

    return { ok, errors, warnings, pages, durationMs: Date.now() - start, pdf, log };
  } finally {
    await rm(jobDir, { recursive: true, force: true });
  }
}
