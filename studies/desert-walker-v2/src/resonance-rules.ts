export const resonanceGoal = 12;
export const resonanceSyncStreak = resonanceGoal / 2;
export const resonancePerfectWindow = .058;
export const resonanceGoodWindow = .15;

export type ResonanceVerdict = 'perfect' | 'good' | 'miss';

const chargeByVerdict: Record<ResonanceVerdict, number> = {
  perfect: 2,
  good: 1,
  miss: -1,
};

export function resonanceCharge(charge: number, verdict: ResonanceVerdict) {
  return Math.max(0, Math.min(resonanceGoal, charge + chargeByVerdict[verdict]));
}
