// Solid wall and machinery footprints in Pump House Six local coordinates.
// The front bay stays open between the flywheel guard and the sliding door.
export const pumpBounds = [
  { minX: -4.18, maxX: -3.87, minZ: -5.61, maxZ: 1.19 },
  { minX: 3.87, maxX: 4.18, minZ: -5.61, maxZ: 1.19 },
  { minX: -4.18, maxX: 4.18, minZ: -5.61, maxZ: -5.28 },
  { minX: .82, maxX: 4.14, minZ: .87, maxZ: 1.18 },
  { minX: -3.87, maxX: -.57, minZ: -.45, maxZ: .08 },
  { minX: -3.76, maxX: -.66, minZ: -3.8, maxZ: -.45 },
  { minX: -3.97, maxX: -1.69, minZ: -3.45, maxZ: -1.75 },
  { minX: .79, maxX: 2.1, minZ: -3.4, maxZ: -2.0 },
  { minX: .22, maxX: 2.79, minZ: 2.14, maxZ: 2.76 },
  { minX: -3.08, maxX: -1.61, minZ: 2.29, maxZ: 2.9 },
  { minX: 3.22, maxX: 5.82, minZ: 3.31, maxZ: 4.36 },
  { minX: 4.84, maxX: 5.82, minZ: -2.7, maxZ: 3.31 },
  { minX: 3.88, maxX: 5.82, minZ: -2.7, maxZ: -1.77 },
  { minX: -7.44, maxX: -5.18, minZ: 4.53, maxZ: 4.79 },
];

let lastKnock = -Infinity;

export function markPumpKnock(time: number) {
  lastKnock = time;
}

export function pumpNeedleTwitch(time: number) {
  const elapsed = time - lastKnock;
  if (elapsed >= 0 && elapsed < 1.25) {
    // Two strikes match the timing of the distant return-line audio.
    const ring = (t: number) => t < 0 ? 0 : Math.sin(t * 42) * Math.exp(-t * 13);
    return .115 * ring(elapsed) + .08 * ring(elapsed - .37);
  }
  // Keep a small mechanical twitch with audio muted.
  const pulse = (time + 3.1) % 11.3;
  return .035 * Math.sin(pulse * 33) * Math.exp(-pulse * 11);
}
