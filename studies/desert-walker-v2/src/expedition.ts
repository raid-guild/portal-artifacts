import { chapterFor, landmarkIds, siteIds, sites, type SiteId } from './chapter';
import type { FieldLog } from './discovery';
import type { DrivePose } from './navigation';
import type { SurveySite } from './arrival';
import { forwardGap } from './cruise';

export function surveyKind(id: SiteId): SurveySite {
  if (id === 'hollow' || id === 'oasis') return id;
  const landmark = landmarkIds.find(known => known === id);
  if (landmark) return landmark;
  return sites[id].kind === 'worm' ? 'worms' : 'flowers';
}

export function visit(log: FieldLog, id: SiteId) {
  const { visited } = chapterFor(log);
  if (!visited.includes(id)) visited.push(id);
}

export function nextSurvey(log: FieldLog, pose: DrivePose, cruise = false) {
  let gap = Infinity;
  let clearance = Infinity;
  let target: SiteId | undefined;
  const chapter = log.chapter;
  for (const id of siteIds) {
    if (id === 'oasis') continue; // Shoreline collision determines the actual landfall.
    const site = sites[id];
    const kind = surveyKind(id);
    const repeat = chapter?.surveyed.includes(id) || chapter?.pending === id ||
      (kind === 'flowers' && (log.flowersShown || log.flowerSurveyPending !== undefined)) ||
      (kind === 'worms' && (log.wormsShown || log.wormSurveyPending));
    if (repeat) {
      // Recurring wild beds are optional after the first discovery.
      if (cruise && (!site.kind || site.note)) clearance = Math.min(clearance, forwardGap(pose, site, site.radius));
      continue;
    }
    const d = cruise ? forwardGap(pose, site, site.radius)
      : Math.hypot(pose.x - site.x, pose.z - site.z) - site.radius;
    if (d < gap) { target = id; gap = d; }
  }
  return {gap, target, clearance};
}

export function withinSite(x: number, z: number, extra = 3) {
  return siteIds.find(id => Math.hypot(sites[id].x - x, sites[id].z - z) <= sites[id].radius + extra);
}
