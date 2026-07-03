import { describe, it, expect } from 'vitest';
import { parseLatexLog } from './logParser';

describe('parseLatexLog', () => {
  it('returns no errors or warnings for a clean log', () => {
    const log = 'This is pdfTeX, Version 3.14\nOutput written on main.pdf (1 page).\n';
    const result = parseLatexLog(log);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it('parses a file:line: error emitted with -file-line-error', () => {
    const log = './main.tex:12: Undefined control sequence.\nl.12 \\foo';
    const result = parseLatexLog(log);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({
      level: 'error',
      file: './main.tex',
      line: 12,
      message: 'Undefined control sequence.',
    });
  });

  it('captures a LaTeX Error message with its line number', () => {
    const log = './main.tex:5: LaTeX Error: \\begin{document} ended by \\end{itemize}.';
    const result = parseLatexLog(log);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].line).toBe(5);
    expect(result.errors[0].message).toContain('LaTeX Error');
  });

  it('parses a LaTeX warning with an input line', () => {
    const log = "LaTeX Warning: Reference `fig:1' on page 1 undefined on input line 42.";
    const result = parseLatexLog(log);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toMatchObject({ level: 'warning', line: 42 });
    expect(result.warnings[0].message).toContain('Reference');
  });

  it('flags an Overfull hbox as a typesetting warning at the starting line', () => {
    const log = 'Overfull \\hbox (15.0pt too wide) in paragraph at lines 10--12';
    const result = parseLatexLog(log);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0].level).toBe('typesetting');
    expect(result.warnings[0].line).toBe(10);
  });

  it('does not mistake a normal log line for an error', () => {
    const log = 'Package hyperref Info: Option `bookmarks` set true on input line 7.';
    const result = parseLatexLog(log);
    expect(result.errors).toEqual([]);
  });
});
