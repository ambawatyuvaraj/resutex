import { create } from 'zustand';
import type { AtsResult } from '@resutex/shared';

interface AtsState {
  panelOpen: boolean;
  status: 'idle' | 'running';
  result: AtsResult | null;
  setPanelOpen: (open: boolean) => void;
  setStatus: (status: 'idle' | 'running') => void;
  setResult: (result: AtsResult | null) => void;
}

export const useAtsStore = create<AtsState>((set) => ({
  panelOpen: false,
  status: 'idle',
  result: null,
  setPanelOpen: (panelOpen) => set({ panelOpen }),
  setStatus: (status) => set({ status }),
  setResult: (result) => set({ result }),
}));
