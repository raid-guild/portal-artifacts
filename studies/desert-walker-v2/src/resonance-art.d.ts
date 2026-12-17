export type ResonanceCue = 'start' | 'perfect' | 'good' | 'miss' | 'discharge';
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
  resize(width: number, height: number, pixelRatio?: number): void;
  pulse(kind: ResonanceCue, chain?: number): void;
  draw(state: ResonanceFrame): void;
};
