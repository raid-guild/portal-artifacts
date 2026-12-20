import { sites } from './chapter';

export const labShelterRadius = 43;

/** Fade local conditions in while the Walker is still on its approach. */
export function labHazeAt(pose?: { x: number; z: number }) {
  if (!pose) return 0;
  const { x, z } = sites.lab;
  const distance = Math.hypot(pose.x - x, pose.z - z);
  const edge = Math.max(0, Math.min(1, (108 - distance) / (108 - labShelterRadius)));
  return edge * edge * (3 - 2 * edge);
}

export function labCircuit(seconds: number, reduced: boolean, circuit: number) {
  if (reduced) return 1;
  const cycle = (seconds + circuit * 5.39) % 13.8;
  if (cycle < .25 || (cycle > .53 && cycle < .8)) return .27;
  if (cycle < 1.4) return .69;
  return .94 + .06 * Math.sin(seconds * 3.1 + circuit);
}
