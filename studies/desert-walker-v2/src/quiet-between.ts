import type { FieldLog } from './discovery';

function smooth(value: number) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

// One clock for the advancing sand, cabin fittings and audio. Each swell
// has a different strength, with quiet intervals between the fronts.
export function gustAt(seconds: number) {
  const phase = seconds + 1.8 * Math.sin(seconds * .17);
  const wave = .5 + .5 * Math.cos((phase - 6) * .39);
  return smooth((wave - .52) / .48) * (.77 + .23 * Math.sin(seconds * .113));
}

type Reading = { x: number; z: number; time: number; start: number; level: number };
const readings = new WeakMap<FieldLog, Reading>();

// Share a proximity reading rather than building a second grove index.
// Both arrays are bounded by the save format. Discarded treads leave only anchors.
export function groveAt(log: FieldLog, x: number, z: number) {
  const culture = log.chapter?.culture;
  const start = culture?.gardenerFrom;
  if (log.grafted || !culture || start === undefined) return 0;
  const time = log.journeySeconds ?? 0;
  let reading = readings.get(log);
  if (reading && reading.start === start && time >= reading.time && time - reading.time < .2 &&
      (x - reading.x) ** 2 + (z - reading.z) ** 2 < .25) return reading.level;
  let level = 0;
  function sample(px: number, pz: number, at: number) {
    const d2 = (px - x) ** 2 + (pz - z) ** 2;
    if (d2 < 36 * 36 && time - at > 22) {
      level = Math.max(level, smooth((time - at - 22) / 38) * smooth((36 - Math.sqrt(d2)) / 26));
    }
  }
  const trail = culture.trail;
  if (trail) {
    const first = Math.max(0, start - (culture.discardedSteps ?? 0));
    for (let i = trail.length - 1; i >= first && level < 1; i--) {
      const point = trail[i];
      sample(point.worldX, point.worldZ, point.at);
    }
  }
  const archive = culture.groves;
  if (archive) for (let i = 0; i < archive.length && level < 1; i++) {
    const anchor = archive[i];
    sample(anchor[0], anchor[1], anchor[3]);
  }
  if (!reading) readings.set(log, { x, z, time, start, level });
  else { reading.x = x; reading.z = z; reading.time = time; reading.start = start; reading.level = level; }
  return level;
}
