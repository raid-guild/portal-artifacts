export type ResonanceCue = 'start' | 'perfect' | 'good' | 'miss' | 'discharge' | 'sync';
export type ResonanceMode = 'cruise' | 'repair' | 'healing' | 'harvest' | 'research' | 'propagation' | 'graft';
export type ResonanceFrame = {
  time: number;
  dt: number;
  phase: number;
  period: number;
  cycle: number;
  chain: number;
  charge: number;
  running: boolean;
  paused: boolean;
  reduced: boolean;
  perfectWindow: number;
  goodWindow: number;
  focus: boolean;
};
export function createResonanceArt(canvas: HTMLCanvasElement): {
  setMode(mode: ResonanceMode): void;
  resize(width: number, height: number, pixelRatio?: number, frame?: { top: number; bottom: number }): void;
  pulse(kind: ResonanceCue, chain?: number): void;
  draw(state: ResonanceFrame): void;
};
