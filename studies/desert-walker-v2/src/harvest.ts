import { chapterFor, fixedSite, nearestWell, sites, type Chapter, type WellId } from './chapter';
import type { FieldLog } from './discovery';

export const regrowthSeconds = 20 * 60;

type BedPose = { x: number; z: number };

export function nearbyBed(log: FieldLog | undefined, pose: BedPose, radius = 48): WellId | undefined {
  if (!log) return;
  const id = nearestWell(pose.x, pose.z);
  const bed = sites[id];
  if (Math.hypot(pose.x - bed.x, pose.z - bed.z) <= radius) return id;
}

export function bedInReach(log: FieldLog | undefined, pose: BedPose, id = nearbyBed(log, pose)) {
  if (!log || !id) return;
  const bed = sites[id];
  if (bed && Math.hypot(pose.x - bed.x, pose.z - bed.z) <= bed.radius + 4) return id;
}

export function harvestTarget(log: FieldLog | undefined, pose: BedPose, candidate?: WellId) {
  if (!log?.chapter?.harvester) return;
  const id = bedInReach(log, pose, candidate);
  if (id && ripe(log, id)) return id;
}

export function harvestRemaining(log: FieldLog | undefined, id: WellId) {
  const last = log?.chapter?.harvests?.[id]?.at;
  return last === undefined ? 0 : Math.max(0, regrowthSeconds - ((log?.journeySeconds ?? 0) - last));
}

export function growth(log: FieldLog | undefined, id: WellId) {
  return Math.min(1, Math.max(0, 1 - harvestRemaining(log, id) / (regrowthSeconds * .3)));
}

export function ripe(log: FieldLog | undefined, id: WellId) {
  return harvestRemaining(log, id) === 0;
}

export function collectHarvest(log: FieldLog, id: WellId) {
  if (!log.chapter?.harvester || !ripe(log, id)) return false;
  const chapter = chapterFor(log);
  const history = chapter.harvests ??= {};
  history[id] = {
    at: log.journeySeconds ?? 0,
    count: Math.min(Number.MAX_SAFE_INTEGER, (history[id]?.count ?? 0) + 1),
  };
  return true;
}

export function harvestedTotals(chapter: Chapter | undefined) {
  const totals = { flower: 0, worm: 0 };
  for (const [id, record] of Object.entries(chapter?.harvests ?? {})) {
    // Seeded wells use a stable species prefix, independent of the loaded basin.
    const material = fixedSite(id as WellId)?.kind ?? (id.startsWith('flower') ? 'flower' : 'worm');
    totals[material] = Math.min(Number.MAX_SAFE_INTEGER, totals[material] + record.count);
  }
  return totals;
}

export function vatTotals(log: FieldLog | undefined) {
  const totals = harvestedTotals(log?.chapter);
  const used = log?.chapter?.culture?.pairsUsed ?? 0;
  return { flower: totals.flower - used, worm: totals.worm - used };
}
