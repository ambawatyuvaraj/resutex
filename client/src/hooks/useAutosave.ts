import { useEffect, useRef } from 'react';
import { useEditorStore } from '../store/editorStore';
import { useUiStore } from '../store/uiStore';
import { updateResume } from '../lib/api';

const SAVE_DEBOUNCE_MS = 800;

/**
 * Persists the active résumé's source + title to the server, debounced.
 * No-ops until a résumé is open (so the dashboard/default content is never saved).
 */
export function useAutosave(): void {
  const source = useEditorStore((s) => s.source);
  const activeResumeId = useUiStore((s) => s.activeResumeId);
  const activeTitle = useUiStore((s) => s.activeTitle);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!activeResumeId) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void updateResume(activeResumeId, { latexSource: source, title: activeTitle }).catch(() => {
        /* transient save failure — the next edit will retry */
      });
    }, SAVE_DEBOUNCE_MS);

    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [source, activeTitle, activeResumeId]);
}
