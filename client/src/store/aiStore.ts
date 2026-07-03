import { create } from 'zustand';
import type { LengthTarget } from '@resutex/shared';

interface AiState {
  dockOpen: boolean;
  jobDescription: string;
  instructions: string;
  lengthTarget: LengthTarget;
  applyMode: 'review' | 'auto';
  status: 'idle' | 'tailoring';
  /** A pending AI proposal awaiting review (review mode). */
  proposal: { source: string; summary: string } | null;
  setDockOpen: (open: boolean) => void;
  setJobDescription: (v: string) => void;
  setInstructions: (v: string) => void;
  setLengthTarget: (v: LengthTarget) => void;
  setApplyMode: (v: 'review' | 'auto') => void;
  setStatus: (v: 'idle' | 'tailoring') => void;
  setProposal: (p: { source: string; summary: string } | null) => void;
}

export const useAiStore = create<AiState>((set) => ({
  dockOpen: false,
  jobDescription: '',
  instructions: '',
  lengthTarget: 'match',
  applyMode: 'review',
  status: 'idle',
  proposal: null,
  setDockOpen: (dockOpen) => set({ dockOpen }),
  setJobDescription: (jobDescription) => set({ jobDescription }),
  setInstructions: (instructions) => set({ instructions }),
  setLengthTarget: (lengthTarget) => set({ lengthTarget }),
  setApplyMode: (applyMode) => set({ applyMode }),
  setStatus: (status) => set({ status }),
  setProposal: (proposal) => set({ proposal }),
}));
