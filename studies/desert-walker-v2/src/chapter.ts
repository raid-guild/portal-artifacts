import type { FieldLog } from './discovery';
import type { Culture } from './culture';
import { fieldEvidence } from './field-evidence';
import { seededWellIds, wellLayout, type Layout, type SeededWellId } from './well-layout';

type FixedWellId = 'hollow' | 'ridge' | 'flower2' | 'flower3' | 'flower4' | 'worm1' | 'worm2';
export const perimeterIds = ['greenhouse', 'relay', 'watchtower'] as const;
type PerimeterId = typeof perimeterIds[number];
type FixedSiteId = 'pump' | 'archive' | 'oasis' | 'lab' | FixedWellId | PerimeterId;
export type WellId = FixedWellId | SeededWellId;
export type SiteId = FixedSiteId | SeededWellId;
export const chapterSampleSites = {
  pump: 'mineral', archive: 'foil', oasis: 'water', greenhouse: 'root', relay: 'wheel',
} as const;
export type ChapterSample = typeof chapterSampleSites[keyof typeof chapterSampleSites];
export type SampleId = 'glass' | 'flower' | 'worm' | ChapterSample;
export const sampleIds = ['glass', 'flower', 'worm', ...Object.values(chapterSampleSites)] as const;
export type Site = {
  x: number;
  z: number;
  name: string;
  radius: number;
  kind?: 'flower' | 'worm';
  note?: string;
  lead?: SiteId;
  sample?: SampleId;
};
export type Chapter = {
  layout?: Layout;
  visited: SiteId[];
  surveyed: SiteId[];
  papers: SiteId[];
  pending?: SiteId;
  harvester?: true;
  pumpLead?: true;
  harvests?: Partial<Record<WellId, { at: number; count: number }>>;
  paperTimes?: Partial<Record<SiteId, number>>;
  culture?: Culture;
};

export const fixedSites: Record<FixedSiteId, Site> = {
  pump: {
    x: -464, z: -270, name: 'Pump House Six', radius: 21,
    note: fieldEvidence.pump,
    lead: 'hollow', sample: 'mineral',
  },
  hollow: {
    x: -619, z: -385, name: 'Black Hollow', radius: 14, kind: 'worm',
    note: fieldEvidence.hollow,
    lead: 'archive', sample: 'worm',
  },
  archive: {
    x: -764, z: -190, name: 'Survey archive', radius: 21,
    note: fieldEvidence.archive,
    lead: 'greenhouse',
    sample: 'foil',
  },
  oasis: {
    x: -625, z: -12, name: 'Sirocco Oasis', radius: 38,
    note: fieldEvidence.oasis,
    sample: 'water',
  },
  ridge: {
    x: -245, z: -102, name: 'White ridge', radius: 14, kind: 'flower',
    note: fieldEvidence.ridge,
    sample: 'flower',
  },
  flower2: { x: -168, z: 111, name: 'Blood blossoms', radius: 14, kind: 'flower', sample: 'flower' },
  flower3: { x: -350, z: 121, name: 'Blood blossoms', radius: 14, kind: 'flower', sample: 'flower' },
  flower4: { x: -391, z: -148, name: 'Blood blossoms', radius: 14, kind: 'flower', sample: 'flower' },
  worm1: { x: -305, z: -223, name: 'Worm bed', radius: 10, kind: 'worm', sample: 'worm' },
  worm2: { x: -515, z: 99, name: 'Worm bed', radius: 10, kind: 'worm', sample: 'worm' },
  ...((typeof __GAME__ === 'undefined' || __GAME__) ? {
    greenhouse: {
      x: -935, z: -262, name: 'Greenhouse', radius: 21,
      note: fieldEvidence.greenhouse, lead: 'relay', sample: 'root',
    },
    relay: {
      x: -1065, z: -105, name: 'Service relay', radius: 21,
      note: fieldEvidence.relay, lead: 'watchtower', sample: 'wheel',
    },
    watchtower: {
      x: -1230, z: -227, name: 'Watchtower', radius: 21,
      note: fieldEvidence.watchtower, lead: 'lab',
    },
    lab: {
      x: -1460, z: -375, name: 'Lab 7', radius: 26,
      note: fieldEvidence.lab,
    },
  } as const : {} as Record<PerimeterId | 'lab', Site>),
};

export const landmarkIds = [
  'pump', 'archive', ...((typeof __GAME__ === 'undefined' || __GAME__) ? [...perimeterIds, 'lab'] as const : []),
] as const;
export const fixedSiteIds = Object.keys(fixedSites) as FixedSiteId[];
export const fixedWellIds = fixedSiteIds.filter((id): id is FixedWellId => !!fixedSites[id].kind);
export const fixedFlowerIds = ['ridge', 'flower2', 'flower3', 'flower4'] as const;
const fixedWormIds = ['worm1', 'worm2', 'hollow'] as const;

// Session lookups use this catalogue after the layout has been installed.
// Save parsing uses the fixed catalogue and version-specific ID lists.
export const sites = { ...fixedSites } as Record<SiteId, Site>;
export const siteIds: SiteId[] = [...fixedSiteIds];
export const wellIds: WellId[] = [...fixedWellIds];
export const flowerIds: WellId[] = [...fixedFlowerIds];
export const wormIds: WellId[] = [...fixedWormIds];

export const seededSiteIds: readonly SiteId[] = [...fixedSiteIds, ...seededWellIds];
export const seededWellCatalogue: readonly WellId[] = [...fixedWellIds, ...seededWellIds];

export function fixedSite(id: SiteId): Site | undefined {
  return fixedSites[id as FixedSiteId];
}

export function activateLayout(layout?: Layout) {
  for (const id of seededWellIds) delete sites[id];
  siteIds.splice(fixedSiteIds.length);
  wellIds.splice(fixedWellIds.length);
  flowerIds.splice(fixedFlowerIds.length);
  wormIds.splice(fixedWormIds.length);
  if (!layout) return;
  for (const { id, x, z } of wellLayout(layout.seed)) {
    const flower = id.startsWith('flower');
    const kind = flower ? 'flower' : 'worm';
    sites[id] = { x, z, kind, name: flower ? 'Blood blossoms' : 'Worm bed', radius: flower ? 14 : 10, sample: kind };
    siteIds.push(id);
    wellIds.push(id);
    (flower ? flowerIds : wormIds).push(id);
  }
}

export function chapterFor(log: FieldLog): Chapter {
  return log.chapter ??= { visited: [], surveyed: [], papers: [] };
}

export function nearestWell(x: number, z: number, kind?: Site['kind']): WellId {
  let nearest: WellId = kind === 'worm' ? 'worm1' : 'ridge';
  let distance = Infinity;
  for (const id of wellIds) {
    const well = sites[id];
    if (kind && kind !== well.kind) continue;
    const square = (well.x - x) ** 2 + (well.z - z) ** 2;
    if (square >= distance) continue;
    nearest = id;
    distance = square;
  }
  return nearest;
}
