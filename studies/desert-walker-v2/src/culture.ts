import { chapterFor } from './chapter';
import type { FieldLog } from './discovery';
import { vatTotals } from './harvest';
import { archiveGroves, type GroveAnchor } from './gardener-history';

export type CultureContact = { worldX: number; worldZ: number; yaw: number; at: number };
export type Culture = {
  flower?: true;
  worm?: true;
  shoot?: true;
  intakeCompared?: true;
  /** Lifetime count of contacts before the Gardener retrofit was fitted. */
  gardenerFrom?: number;
  /** Compact anchors for groves whose original tread contacts have rolled off the trail. */
  groves?: readonly GroveAnchor[];
  /** The original field trial granted the first patch without vat material. */
  trial?: true;
  trail?: CultureContact[];
  /** The control stays enabled between loads and across encounters. */
  armed?: true;
  ledger?: 2;
  pairsUsed?: number;
  legacyPairsUsed?: number;
  remaining?: number;
  discardedSteps?: number;
};
export const cultureBatchSteps = 24;
export const cultureTrailSteps = 480;
export const maxCultureContacts = 1920;
export const legacyCultureContacts = 480;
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

function missingLoad(log: FieldLog): string {
  if (!log.chapter?.harvester) return 'Find harvester at Pump House Six';
  const { flower, worm } = vatTotals(log);
  if (flower < 1 && worm < 1) return 'Harvest one load for each vat';
  if (flower < 1) return 'Harvest a red load';
  if (worm < 1) return 'Harvest a black load';
  return '';
}

export function isPropagationEnabled(log: FieldLog): boolean {
  return !!log.chapter?.culture?.armed;
}

export function propagationPauseReason(log: FieldLog): string {
  return isPropagationEnabled(log) && !log.chapter?.culture?.remaining ? missingLoad(log) : '';
}

export function propagationStatus(log: FieldLog): string {
  const culture = log.chapter?.culture;
  if (!culture?.shoot) return 'Grow the first shoot';
  const enabled = isPropagationEnabled(log);
  if (culture.remaining) return `Propagation${enabled ? '' : ' off'} · ${culture.remaining} steps left`;
  const missing = missingLoad(log);
  if (enabled) return missing ? `Propagation paused · ${missing}` : 'Propagation armed';
  return missing || 'Propagation ready';
}

export function canPropagate(log: FieldLog): boolean {
  const culture = log.chapter?.culture;
  return !!(culture?.shoot && !culture.armed && (culture.remaining || !missingLoad(log)));
}

export function armPropagation(log: FieldLog): boolean {
  if (!canPropagate(log)) return false;
  const culture = log.chapter!.culture!;
  culture.ledger = 2;
  culture.armed = true;
  return true;
}

export function stopPropagation(log: FieldLog): boolean {
  const culture = log.chapter?.culture;
  if (!culture?.armed) return false;
  delete culture.armed;
  return true;
}

export function plantContact(log: FieldLog, contact: CultureContact): boolean {
  const culture = log.chapter?.culture;
  if (!culture?.armed || propagationPauseReason(log) ||
      culture.trail?.some(p => (contact.worldX - p.worldX) ** 2 + (contact.worldZ - p.worldZ) ** 2 < .16 ** 2)) return false;
  if (!culture.remaining) {
    culture.pairsUsed = (culture.pairsUsed ?? 0) + 1;
    culture.remaining = cultureTrailSteps;
  }
  const trail = culture.trail ??= [];
  if (trail.length === maxCultureContacts) {
    const removed = trail.splice(0, cultureBatchSteps);
    const discarded = culture.discardedSteps ?? 0;
    if (culture.gardenerFrom !== undefined && culture.gardenerFrom < discarded + removed.length) {
      const groves = archiveGroves(removed, culture.gardenerFrom, discarded, culture.groves);
      if (groves.length) culture.groves = groves;
    }
    culture.discardedSteps = discarded + removed.length;
  }
  // Millimeter-scale coordinates and timestamps keep even full trail saves compact.
  trail.push({
    worldX: Math.round(contact.worldX * 1000) / 1000,
    worldZ: Math.round(contact.worldZ * 1000) / 1000,
    yaw: Math.round(contact.yaw * 10000) / 10000,
    at: Math.floor(contact.at * 1000) / 1000,
  });
  const remaining = culture.remaining! - 1;
  if (remaining > 0) culture.remaining = remaining;
  else delete culture.remaining;
  return true;
}
