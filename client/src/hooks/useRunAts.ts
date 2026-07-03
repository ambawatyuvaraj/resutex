import { useCallback } from 'react';
import { toast } from 'sonner';
import { useEditorStore } from '../store/editorStore';
import { useAiStore } from '../store/aiStore';
import { useAtsStore } from '../store/atsStore';
import { analyzeAts } from '../lib/api';

/** Returns a function that runs an ATS analysis on the current source + job description. */
export function useRunAts() {
  const setStatus = useAtsStore((s) => s.setStatus);
  const setResult = useAtsStore((s) => s.setResult);
  const setPanelOpen = useAtsStore((s) => s.setPanelOpen);

  return useCallback(
    async (openPanel = true) => {
      if (openPanel) setPanelOpen(true);
      setStatus('running');
      try {
        const source = useEditorStore.getState().source;
        const jobDescription = useAiStore.getState().jobDescription.trim() || undefined;
        const result = await analyzeAts({ source, jobDescription });
        setResult(result);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'ATS analysis failed');
      } finally {
        setStatus('idle');
      }
    },
    [setStatus, setResult, setPanelOpen],
  );
}
