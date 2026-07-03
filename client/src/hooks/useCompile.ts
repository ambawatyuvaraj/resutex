import { useEffect, useRef } from 'react';
import { useEditorStore } from '../store/editorStore';
import { compileResume, base64ToBytes } from '../lib/api';

const DEBOUNCE_MS = 450;

/**
 * Drives the live compile loop: whenever the source or engine changes, debounce,
 * cancel any in-flight compile, call the API, and push the result into the store.
 */
export function useCompile(): void {
  const source = useEditorStore((s) => s.source);
  const engine = useEditorStore((s) => s.engine);
  const beginCompile = useEditorStore((s) => s.beginCompile);
  const applyResult = useEditorStore((s) => s.applyResult);
  const failCompile = useEditorStore((s) => s.failCompile);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<AbortController | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);

    timer.current = setTimeout(() => {
      inflight.current?.abort();

      // An empty document can't compile; show a friendly hint instead of firing a
      // doomed request that comes back as a raw 400.
      if (!source.trim()) {
        failCompile('Nothing to compile yet — add LaTeX (\\documentclass … \\end{document}).');
        return;
      }

      const controller = new AbortController();
      inflight.current = controller;
      beginCompile();

      compileResume(source, engine, controller.signal)
        .then((res) => {
          if (controller.signal.aborted) return;
          applyResult({
            ok: res.ok,
            pdfData: res.pdf ? base64ToBytes(res.pdf) : null,
            errors: res.errors,
            warnings: res.warnings,
            pages: res.pages,
            durationMs: res.durationMs,
          });
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted || (err as Error).name === 'AbortError') return;
          failCompile(err instanceof Error ? err.message : 'Compilation failed');
        });
    }, DEBOUNCE_MS);

    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [source, engine, beginCompile, applyResult, failCompile]);
}
