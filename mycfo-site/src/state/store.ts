/**
 * MyCFO V10.0 Global UI & 3D Interactive State Store
 * Powered by Zustand
 */

import { create } from 'zustand';
import type { ReleaseManifest } from '../lib/release';
import { ASSET_MODULES } from '../content/claims';

export type FinishColor = 'pearl' | 'emerald' | 'obsidian';

export interface ShardInfo {
  id: string;
  label: string;
  metric: string;
  color: string;
  initialPos: [number, number, number];
  orbitSpeed: number;
}

export const INITIAL_SHARDS: ShardInfo[] = [
  { id: 'equities', label: 'EQUITIES', metric: '+18.4% α', color: '#10B981', initialPos: [2.8, 1.4, 0.4], orbitSpeed: 0.8 },
  { id: 'deposits', label: 'DEPOSITS', metric: 'DICGC ₹5L', color: '#34D399', initialPos: [-2.6, 1.8, -0.6], orbitSpeed: 0.65 },
  { id: 'realestate', label: 'REAL ESTATE', metric: 'CAP 6.2%', color: '#00674E', initialPos: [3.1, -1.2, -0.5], orbitSpeed: 0.9 },
  { id: 'retirals', label: 'RETIRALS', metric: 'EPF/NPS', color: '#10B981', initialPos: [-3.0, -1.5, 0.8], orbitSpeed: 0.75 },
  { id: 'key', label: 'FAMILY KEY', metric: 'LOCAL DB', color: '#004532', initialPos: [1.6, 2.7, -1.2], orbitSpeed: 0.55 },
];

interface AppState {
  // Preloader
  isLoaded: boolean;
  preloaderProgress: number;
  setIsLoaded: (val: boolean) => void;
  setPreloaderProgress: (val: number) => void;

  // Scroll & Camera Flight
  scrollProgress: number;
  scrollVelocity: number;
  activeChapter: number; // 1 to 9
  setScrollProgress: (val: number) => void;
  setScrollVelocity: (val: number) => void;
  setActiveChapter: (val: number) => void;

  // Mouse & Parallax
  pointerPos: { x: number; y: number; ndcX: number; ndcY: number };
  setPointerPos: (x: number, y: number, ndcX: number, ndcY: number) => void;

  // 3D Shards Interaction
  hoveredShardId: string | null;
  setHoveredShardId: (id: string | null) => void;

  // Release & Download State
  releaseData: ReleaseManifest | null;
  isPopoverOpen: boolean;
  isKeyCardDocked: boolean;
  setReleaseData: (data: ReleaseManifest) => void;
  setIsPopoverOpen: (open: boolean) => void;
  setIsKeyCardDocked: (docked: boolean) => void;

  // Routing
  currentRoute: string;
  setCurrentRoute: (r: string) => void;

  // Finish Switcher (Pearl / Emerald / Obsidian)
  finishColor: FinishColor;
  setFinishColor: (color: FinishColor) => void;

  // Module Configurator Chips (12 modules)
  activeModules: string[];
  toggleModule: (id: string) => void;

  // Sound Synthesizer Toggle
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;

  // Easter Egg Inactivity Lock
  isIdleLocked: boolean;
  setIsIdleLocked: (val: boolean) => void;

  // Exploded View Slider (0 to 1)
  explodeProgress: number;
  setExplodeProgress: (val: number) => void;

  // Free-Orbit 3D Hotspot Selection
  selectedHotspot: string | null;
  setSelectedHotspot: (id: string | null) => void;

  // Device & Performance
  reducedMotion: boolean;
  isMobile: boolean;
  setReducedMotion: (val: boolean) => void;
  setIsMobile: (val: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  isLoaded: true,
  preloaderProgress: 100,
  setIsLoaded: (val) => set({ isLoaded: val }),
  setPreloaderProgress: (val) => set({ preloaderProgress: val }),

  scrollProgress: 0,
  scrollVelocity: 0,
  activeChapter: 1,
  setScrollProgress: (val) => set({ scrollProgress: val }),
  setScrollVelocity: (val) => set({ scrollVelocity: val }),
  setActiveChapter: (val) => set({ activeChapter: val }),

  pointerPos: { x: 0, y: 0, ndcX: 0, ndcY: 0 },
  setPointerPos: (x, y, ndcX, ndcY) => set({ pointerPos: { x, y, ndcX, ndcY } }),

  hoveredShardId: null,
  setHoveredShardId: (id) => set({ hoveredShardId: id }),

  releaseData: null,
  isPopoverOpen: false,
  isKeyCardDocked: true,
  setIsKeyCardDocked: (docked) => set({ isKeyCardDocked: docked }),
  setReleaseData: (data) => set({ releaseData: data }),
  setIsPopoverOpen: (open) => set({ isPopoverOpen: open }),
  currentRoute: '/',
  setCurrentRoute: (r) => set({ currentRoute: r }),

  finishColor: 'emerald',
  setFinishColor: (color) => {
    // Dynamically update CSS root variables to match finish color
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      if (color === 'pearl') {
        root.style.setProperty('--color-brand-obsidian', '#1E293B');
        root.style.setProperty('--color-brand-deep', '#334155');
        root.style.setProperty('--color-brand-mint', '#64748B');
        root.style.setProperty('--color-brand-mint-bright', '#94A3B8');
      } else if (color === 'obsidian') {
        root.style.setProperty('--color-brand-obsidian', '#021812');
        root.style.setProperty('--color-brand-deep', '#062E23');
        root.style.setProperty('--color-brand-mint', '#059669');
        root.style.setProperty('--color-brand-mint-bright', '#10B981');
      } else {
        // Emerald default
        root.style.setProperty('--color-brand-obsidian', '#004532');
        root.style.setProperty('--color-brand-deep', '#00674E');
        root.style.setProperty('--color-brand-mint', '#10B981');
        root.style.setProperty('--color-brand-mint-bright', '#34D399');
      }
    }
    set({ finishColor: color });
  },

  activeModules: ASSET_MODULES.filter((m) => m.defaultActive).map((m) => m.id),
  toggleModule: (id) =>
    set((state) => {
      const exists = state.activeModules.includes(id);
      const updated = exists
        ? state.activeModules.filter((m) => m !== id)
        : [...state.activeModules, id];
      return { activeModules: updated };
    }),

  soundEnabled: false,
  setSoundEnabled: (enabled) => set({ soundEnabled: enabled }),

  isIdleLocked: false,
  setIsIdleLocked: (val) => set({ isIdleLocked: val }),

  explodeProgress: 0,
  setExplodeProgress: (val) => set({ explodeProgress: val }),

  selectedHotspot: null,
  setSelectedHotspot: (id) => set({ selectedHotspot: id }),

  reducedMotion: false,
  isMobile: false,
  setReducedMotion: (val) => set({ reducedMotion: val }),
  setIsMobile: (val) => set({ isMobile: val }),
}));
