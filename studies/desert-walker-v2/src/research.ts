import type { FieldLog } from './discovery';

type ResearchRecord = Pick<FieldLog, 'chapter' | 'samples' | 'labShutdown' | 'graftSeen'>;

export const intakeObservation = 'At the intake, the reservoir rose behind a sealed gate. In the dish, the roots draw water into dry sand.';

export function reportReady(log: ResearchRecord) {
  return !!log.chapter?.papers.includes('oasis');
}

export function contractState(log: Pick<FieldLog, 'chapter' | 'contractFulfilled' | 'grafted'>) {
  if (log.grafted) return 'quarantine';
  if (log.chapter?.culture?.gardenerFrom !== undefined) return 'suspended';
  return log.contractFulfilled ? 'authorized' : 'active';
}

export function intakeComparisonAvailable(log: ResearchRecord) {
  return reportReady(log) && !!log.samples?.includes('water') && !!log.chapter?.culture?.shoot;
}

export function recordIntakeComparison(log: ResearchRecord) {
  const culture = log.chapter?.culture;
  if (!culture || culture.intakeCompared || !intakeComparisonAvailable(log)) return false;
  culture.intakeCompared = true;
  return true;
}

export function gardenerReady(log: ResearchRecord) {
  const { chapter } = log;
  return !!chapter?.papers.includes('greenhouse') && !!chapter.culture?.intakeCompared &&
    intakeComparisonAvailable(log) && (chapter.culture.pairsUsed ?? 0) > 0;
}

export function canFitGardener(log: ResearchRecord) {
  return gardenerReady(log) && log.chapter?.culture?.gardenerFrom === undefined;
}

export function fitGardener(log: ResearchRecord) {
  const culture = log.chapter?.culture;
  if (!culture || !canFitGardener(log)) return false;
  culture.gardenerFrom = (culture.discardedSteps ?? 0) + (culture.trail?.length ?? 0);
  return true;
}

export function hasGraftEvidence(log: ResearchRecord) {
  return !!log.chapter?.papers.includes('lab') || !!log.labShutdown || !!log.graftSeen;
}

export function graftReady(log: ResearchRecord) {
  return gardenerReady(log) && !!log.chapter?.papers.includes('lab') && !!log.labShutdown && !!log.graftSeen;
}

export function canInstallGraft(log: ResearchRecord & Pick<FieldLog, 'grafted'>) {
  return !log.grafted && log.chapter?.culture?.gardenerFrom !== undefined && graftReady(log);
}

export function gardenerNextStep(log: ResearchRecord) {
  const { chapter } = log;
  if (!reportReady(log)) return 'File the Sirocco intake log.';
  if (!log.samples?.includes('water')) return 'Bring back a jar from the shore intake.';
  if (!chapter?.culture?.shoot) return 'Grow a shoot from the blossom and worm specimens.';
  if (!chapter.culture.intakeCompared) return 'Compare Sirocco water with the shoot at the cabin bench.';
  if (!chapter.papers.includes('greenhouse')) return 'File the greenhouse trial notes.';
  if (!chapter.culture.pairsUsed) return 'Plant with Propagation using a load from each vat.';
  return '';
}

export function graftNextStep(log: ResearchRecord) {
  if (!log.chapter?.papers.includes('lab')) return 'File the Lab 7 transfer order.';
  if (!log.labShutdown) return 'File the shutdown record from the lab.';
  if (!log.graftSeen) return 'Inspect the walker in the Lab 7 hangar.';
  if (!gardenerReady(log)) return 'Finish the agricultural research.';
  if (log.chapter?.culture?.gardenerFrom === undefined) return 'Install the cultivation array at the culture bench.';
  return '';
}
