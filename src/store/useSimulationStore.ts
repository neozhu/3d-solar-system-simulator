import { create } from 'zustand';

// Baseline reference date: 2026-08-15
const BASE_DATE_TIMESTAMP = new Date('2026-08-15T00:00:00Z').getTime();
const MILLISECONDS_PER_DAY = 86400 * 1000;

export type Phenomenon = 'transit' | 'meteors' | 'aurora' | 'wave';

interface Demo {
  kind: Phenomenon;
  seconds: number;
  slow: boolean;
  returnDay: number;
  returnPaused: boolean;
  returnBody: string | null;
}

interface SimulationState {
  demo: Demo | null;
  startDemo: (kind: Phenomenon) => void;
  exitDemo: () => void;
  toggleSlowMotion: () => void;
  timeMultiplier: number;
  isPaused: boolean;
  selectedPlanetId: string | null;
  showOrbits: boolean;
  showLabels: boolean;
  showAsteroids: boolean;
  showGravityGrid: boolean;
  gravityGridIntensity: number;
  
  setTimeMultiplier: (multiplier: number) => void;
  togglePause: () => void;
  setSelectedPlanetId: (id: string | null) => void;
  toggleOrbits: () => void;
  toggleLabels: () => void;
  toggleAsteroids: () => void;
  toggleGravityGrid: () => void;
  setGravityGridIntensity: (intensity: number) => void;
  
  // Real world time elapsed in simulation days
  globalTimeElapsedDays: number;
  incrementTime: (deltaTimeSeconds: number) => void;
  setDate: (targetDate: Date) => void;
  resetToToday: () => void;

  // Camera tour state
  isTourActive: boolean;
  startTour: () => void;
  stopTour: () => void;

  // Computed Date string helper
  getSimulatedDate: () => Date;
}

export const useSimulationStore = create<SimulationState>((set, get) => ({
  demo: null,
  startDemo: (kind) => set(state => ({
    demo: {
      kind, seconds: 0, slow: false,
      returnDay: state.demo?.returnDay ?? state.globalTimeElapsedDays,
      returnPaused: state.demo?.returnPaused ?? state.isPaused,
      returnBody: state.demo ? state.demo.returnBody : state.selectedPlanetId,
    },
    selectedPlanetId: kind === 'transit' ? 'jupiter' : kind === 'aurora' ? 'sun' : 'earth',
    // In the scaled Io orbit, day 0.70 precedes ingress on Jupiter's lit limb.
    globalTimeElapsedDays: kind === 'transit' ? 0.70 : state.globalTimeElapsedDays,
    isPaused: false,
    isTourActive: false,
  })),
  toggleSlowMotion: () => set(({ demo }) => demo?.kind === 'wave'
    ? { demo: { ...demo, slow: !demo.slow } } : {}),
  exitDemo: () => set(({ demo }) => demo ? {
    demo: null, globalTimeElapsedDays: demo.returnDay,
    isPaused: demo.returnPaused, selectedPlanetId: demo.returnBody,
  } : {}),
  timeMultiplier: 10, // 1 real second = 10 days
  isPaused: false,
  selectedPlanetId: null,
  showOrbits: true,
  showLabels: true,
  showAsteroids: true,
  showGravityGrid: false,
  gravityGridIntensity: 1.0,
  
  globalTimeElapsedDays: 0,
  
  setTimeMultiplier: (multiplier) => set({ timeMultiplier: multiplier }),
  togglePause: () => set((state) => ({ isPaused: !state.isPaused })),
  setSelectedPlanetId: (id) => set(state => {
    if (id === state.selectedPlanetId) return state;
    const { demo } = state;
    return {
      ...(demo && { demo: null, globalTimeElapsedDays: demo.returnDay, isPaused: demo.returnPaused }),
      selectedPlanetId: id,
    };
  }),
  toggleOrbits: () => set((state) => ({ showOrbits: !state.showOrbits })),
  toggleLabels: () => set((state) => ({ showLabels: !state.showLabels })),
  toggleAsteroids: () => set((state) => ({ showAsteroids: !state.showAsteroids })),
  toggleGravityGrid: () => set((state) => ({ showGravityGrid: !state.showGravityGrid })),
  setGravityGridIntensity: (intensity) => set({ gravityGridIntensity: intensity }),
  
  incrementTime: (deltaTime) => set((state) => {
    if (state.isPaused) return state;
    if (state.demo) {
      const demo = state.demo;
      const seconds = demo.seconds + deltaTime * (demo.slow ? 0.25 : 1);
      return {
        demo: { ...demo, seconds },
        globalTimeElapsedDays: demo.kind === 'transit'
          ? 0.70 + seconds * 0.025
          : demo.returnDay + seconds * 0.001,
        selectedPlanetId: demo.kind === 'aurora' && seconds >= 7 ? 'earth' : state.selectedPlanetId,
      };
    }
    return {
      globalTimeElapsedDays: state.globalTimeElapsedDays + (deltaTime * state.timeMultiplier)
    };
  }),

  setDate: (targetDate: Date) => {
    const diffMs = targetDate.getTime() - BASE_DATE_TIMESTAMP;
    const days = diffMs / MILLISECONDS_PER_DAY;
    set({ globalTimeElapsedDays: days });
  },

  resetToToday: () => {
    set({ globalTimeElapsedDays: 0 });
  },

  getSimulatedDate: () => {
    const elapsedDays = get().globalTimeElapsedDays;
    return new Date(BASE_DATE_TIMESTAMP + elapsedDays * MILLISECONDS_PER_DAY);
  },

  // Camera tour
  isTourActive: false,
  startTour: () => set({ isTourActive: true }),
  stopTour: () => set({ isTourActive: false }),
}));
