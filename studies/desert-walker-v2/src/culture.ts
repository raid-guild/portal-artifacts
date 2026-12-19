import { chapterFor } from './chapter';
import type { FieldLog } from './discovery';
import { vatTotals } from './harvest';

export type CultureContact = { worldX: number; worldZ: number; yaw: number; at: number };
export type Culture = {
  flower?: true;
  worm?: true;
  shoot?: true;
  /** The original field trial granted the first patch without vat material. */
  trial?: true;
  trail?: CultureContact[];
  armed?: true;
  pairsUsed?: number;
  remaining?: number;
};
export const cultureTrailSteps = 24;
export const maxCultureContacts = 480;
type Specimen = 'flower' | 'worm';

export function observe(log: FieldLog, kind: Specimen): boolean {
  if (!log.samples?.includes(kind) || log.chapter?.culture?.[kind]) return false;
  const chapter = chapterFor(log);
  (chapter.culture ??= {})[kind] = true;
  return true;
}

export function canCalibrate(log: FieldLog): boolean {
  const culture = log.chapter?.culture;
  return !!(culture?.flower && culture.worm && !culture.shoot &&
    log.samples?.includes('flower') && log.samples.includes('worm'));
}

export function completeCulture(log: FieldLog): boolean {
  const culture = log.chapter?.culture;
  if (!culture || !canCalibrate(log)) return false;
  culture.shoot = true;
  return true;
}

function propagationBlock(log: FieldLog): string {
  const culture = log.chapter?.culture;
  if (!culture?.shoot) return 'Grow the first shoot';
  if (culture.armed) return 'Propagation armed';
  if (culture.remaining) return `Propagation · ${culture.remaining} steps left`;
  if ((culture.trail?.length ?? 0) + cultureTrailSteps > maxCultureContacts) return 'Propagation map full';
  if (!log.chapter?.harvester) return 'Find harvester at Pump House Six';
  const { flower, worm } = vatTotals(log);
  if (flower < 1 && worm < 1) return 'Harvest one load for each vat';
  if (flower < 1) return 'Harvest a red load';
  if (worm < 1) return 'Harvest a black load';
  return '';
}

export function propagationStatus(log: FieldLog): string {
  return propagationBlock(log) || 'Propagation ready';
}

export function canPropagate(log: FieldLog): boolean {
  return propagationBlock(log) === '';
}

export function armPropagation(log: FieldLog): boolean {
  if (!canPropagate(log)) return false;
  log.chapter!.culture!.armed = true;
  return true;
}

export function plantContact(log: FieldLog, contact: CultureContact): boolean {
  const culture = log.chapter?.culture;
  if (!(culture?.armed || culture?.remaining) ||
      (culture.trail?.length ?? 0) >= maxCultureContacts ||
      culture.trail?.some(p => Math.hypot(contact.worldX - p.worldX, contact.worldZ - p.worldZ) < .16)) return false;
  if (culture.armed) {
    const { flower, worm } = vatTotals(log);
    if (flower < 1 || worm < 1) return false;
    delete culture.armed;
    culture.pairsUsed = (culture.pairsUsed ?? 0) + 1;
    culture.remaining = cultureTrailSteps;
  }
  (culture.trail ??= []).push({ ...contact });
  const remaining = culture.remaining! - 1;
  if (remaining > 0) culture.remaining = remaining;
  else delete culture.remaining;
  return true;
}
