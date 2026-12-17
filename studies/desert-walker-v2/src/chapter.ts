import type { FieldLog } from './discovery';

export type SiteId = 'pump' | 'hollow' | 'archive' | 'oasis' | 'ridge' | 'flower2' | 'flower3' | 'flower4' | 'worm1' | 'worm2';
export type WellId = 'hollow' | 'ridge' | 'flower2' | 'flower3' | 'flower4' | 'worm1' | 'worm2';
export type ChapterSample = 'mineral' | 'foil' | 'water';
export type SampleId = 'glass' | 'flower' | 'worm' | ChapterSample;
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
  visited: SiteId[];
  surveyed: SiteId[];
  papers: SiteId[];
  pending?: SiteId;
  harvester?: true;
  pumpLead?: true;
  harvests?: Partial<Record<WellId, { at: number; count: number }>>;
  paperTimes?: Partial<Record<SiteId, number>>;
};

export const sites: Record<SiteId, Site> = {
  pump: {
    x: -464, z: -270, name: 'Pump House Six', radius: 21,
    note: '04:13   DISCHARGE   0.00   /   RETURN   2.41 · 04:17   RETURN   2.41. We pulled the drive belt yesterday. I can still hear the gauge. Check the stake at Black Hollow.',
    lead: 'hollow', sample: 'mineral',
  },
  hollow: {
    x: -619, z: -385, name: 'Black Hollow', radius: 14, kind: 'worm',
    note: 'The birds came back this morning. None of them landed. We moved the stake twice. Both times the sand turned black by dawn. See the boundary sheet in the survey archive.',
    lead: 'archive', sample: 'worm',
  },
  archive: {
    x: -764, z: -190, name: 'Survey archive', radius: 21,
    note: 'Settlement grid 06. A red line encloses the entire basin on the old sheet. On the copy they sent us, the seal is in exactly the same place. The line is gone.',
    sample: 'foil',
  },
  oasis: {
    x: -625, z: -12, name: 'Sirocco Oasis', radius: 38,
    note: '04:13   Intake closed. Reservoir dry.   — Venn\n\n04:17   Water at the upper mark. No flow through the pipe. Who signed the line above this one?',
    sample: 'water',
  },
  ridge: {
    x: -245, z: -102, name: 'White ridge', radius: 14, kind: 'flower',
    note: '9 Frost · First bloom, four days after the pumps stopped. Sand red to the depth of a thumb.',
    sample: 'flower',
  },
  flower2: { x: -168, z: 111, name: 'Blood blossoms', radius: 14, kind: 'flower', sample: 'flower' },
  flower3: { x: -350, z: 121, name: 'Blood blossoms', radius: 14, kind: 'flower', sample: 'flower' },
  flower4: { x: -391, z: -148, name: 'Blood blossoms', radius: 14, kind: 'flower', sample: 'flower' },
  worm1: { x: -305, z: -223, name: 'Worm bed', radius: 10, kind: 'worm', sample: 'worm' },
  worm2: { x: -515, z: 99, name: 'Worm bed', radius: 10, kind: 'worm', sample: 'worm' },
};

export const landmarkIds = ['pump', 'archive'] as const;
export const siteIds = Object.keys(sites) as SiteId[];
export const wellIds = siteIds.filter((id): id is WellId => !!sites[id].kind);
export const flowerIds = ['ridge', 'flower2', 'flower3', 'flower4'] as const satisfies readonly WellId[];
export const wormIds = ['worm1', 'worm2', 'hollow'] as const satisfies readonly WellId[];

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
