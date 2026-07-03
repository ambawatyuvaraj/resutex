import { describe, it, expect, beforeEach } from 'vitest';
import { DEFAULT_RESUME_TEX } from '@resutex/shared';
import { useEditorStore } from './editorStore';

beforeEach(() => {
  useEditorStore.setState({
    source: DEFAULT_RESUME_TEX,
    engine: 'pdflatex',
    status: 'idle',
    pdfData: null,
    errors: [],
    warnings: [],
    pages: null,
    durationMs: null,
  });
});

describe('editorStore', () => {
  it('starts with the default résumé source', () => {
    expect(useEditorStore.getState().source).toContain('\\documentclass');
  });

  it('updates the source', () => {
    useEditorStore.getState().setSource('hello world');
    expect(useEditorStore.getState().source).toBe('hello world');
  });

  it('applies a successful compile result', () => {
    const bytes = new Uint8Array([1, 2, 3]);
    useEditorStore
      .getState()
      .applyResult({ ok: true, pdfData: bytes, errors: [], warnings: [], pages: 2, durationMs: 10 });
    const state = useEditorStore.getState();
    expect(state.status).toBe('ok');
    expect(state.pdfData).toBe(bytes);
    expect(state.pages).toBe(2);
  });

  it('keeps the last good PDF when a later compile fails', () => {
    const good = new Uint8Array([1]);
    useEditorStore
      .getState()
      .applyResult({ ok: true, pdfData: good, errors: [], warnings: [], pages: 1, durationMs: 5 });
    useEditorStore.getState().applyResult({
      ok: false,
      pdfData: null,
      errors: [{ level: 'error', message: 'boom', file: null, line: 3 }],
      warnings: [],
      pages: null,
      durationMs: 5,
    });
    const state = useEditorStore.getState();
    expect(state.status).toBe('error');
    expect(state.pdfData).toBe(good);
    expect(state.errors[0].message).toBe('boom');
  });
});
