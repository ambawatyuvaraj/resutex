import { create } from 'zustand';
import { useEditorStore } from './editorStore';
import type { ResumeSummary } from '../lib/api';

type View = 'dashboard' | 'editor';

interface UiState {
  view: View;
  activeResumeId: string | null;
  activeTitle: string;
  settingsOpen: boolean;
  commandOpen: boolean;
  /** Open a résumé in the editor: load its source and switch views. */
  openResume: (resume: Pick<ResumeSummary, 'id' | 'title' | 'latexSource'>) => void;
  setTitle: (title: string) => void;
  goToDashboard: () => void;
  openSettings: () => void;
  closeSettings: () => void;
  setCommandOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  view: 'dashboard',
  activeResumeId: null,
  activeTitle: 'Untitled résumé',
  settingsOpen: false,
  commandOpen: false,

  openResume: (resume) => {
    useEditorStore.getState().setSource(resume.latexSource);
    set({ view: 'editor', activeResumeId: resume.id, activeTitle: resume.title });
  },
  setTitle: (title) => set({ activeTitle: title }),
  goToDashboard: () => set({ view: 'dashboard', activeResumeId: null }),
  openSettings: () => set({ settingsOpen: true }),
  closeSettings: () => set({ settingsOpen: false }),
  setCommandOpen: (commandOpen) => set({ commandOpen }),
}));
