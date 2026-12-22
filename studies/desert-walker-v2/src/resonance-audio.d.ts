import type { ResonanceCue, ResonanceFrame, ResonanceMode } from './resonance-art.js';
export function createResonanceAudio(): {
  unlock(): void;
  setMode(mode: ResonanceMode): void;
  setMuted(muted: boolean): void;
  setVolume(volume: number): void;
  setPaused(paused: boolean): void;
  cue(kind: ResonanceCue, chain?: number): void;
  update(state: ResonanceFrame): void;
  dispose(): void;
};
