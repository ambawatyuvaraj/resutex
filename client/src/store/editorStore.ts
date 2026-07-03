import { create } from 'zustand';
import { DEFAULT_RESUME_TEX, type CompileEngine, type CompileLogEntry } from '@resutex/shared';

export type CompileStatus = 'idle' | 'compiling' | 'ok' | 'error';

export interface CompileResultPayload {
  ok: boolean;
  pdfData: Uint8Array | null;
  errors: CompileLogEntry[];
  warnings: CompileLogEntry[];
  pages: number | null;
  durationMs: number;
}

interface EditorState {
  source: string;
  previousSource: string | null;
  engine: CompileEngine;
  status: CompileStatus;
  pdfData: Uint8Array | null;
  errors: CompileLogEntry[];
  warnings: CompileLogEntry[];
  pages: number | null;
  durationMs: number | null;
  setSource: (source: string) => void;
  setEngine: (engine: CompileEngine) => void;
  /** Replace the source with an AI-tailored version, remembering the previous one for undo. */
  applyTailored: (source: string) => void;
  undo: () => void;
  beginCompile: () => void;
  applyResult: (result: CompileResultPayload) => void;
  failCompile: (message: string) => void;
}

export const useEditorStore = create<EditorState>((set) => ({
  source: DEFAULT_RESUME_TEX,
  previousSource: null,
  engine: 'pdflatex',
  status: 'idle',
  pdfData: null,
  errors: [],
  warnings: [],
  pages: null,
  durationMs: null,

  setSource: (source) => set({ source }),
  setEngine: (engine) => set({ engine }),
  applyTailored: (source) => set((state) => ({ previousSource: state.source, source })),
  undo: () =>
    set((state) =>
      state.previousSource != null ? { source: state.previousSource, previousSource: null } : {},
    ),
  beginCompile: () => set({ status: 'compiling' }),

  applyResult: ({ ok, pdfData, errors, warnings, pages, durationMs }) =>
    set((state) => ({
      status: ok ? 'ok' : 'error',
      // On failure keep the last good PDF + page count visible rather than blanking the preview.
      pdfData: ok ? pdfData : state.pdfData,
      pages: ok ? pages : state.pages,
      errors,
      warnings,
      durationMs,
    })),

  failCompile: (message) =>
    set({ status: 'error', errors: [{ level: 'error', message, file: null, line: null }] }),
}));
