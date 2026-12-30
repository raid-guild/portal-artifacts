import type { Goals } from "./core";

export type MolochMarkProfile = {
  starting: number;
  freezeOnPower?: true;
  refillDenominator: number;
  maxConcurrent: number;
  maxSpawned: number;
  startAfterAccessible?: number;
  exteriorOnly?: boolean;
  stopWhenRestored?: boolean;
};

export type MolochMarkState = {
  profile: MolochMarkProfile;
  rng: number;
  spawned: number;
  accessible: number;
  targets: Goals;
};

export function createMarkState(profile: MolochMarkProfile, seed: number, targets: Goals): MolochMarkState {
  const counts = [profile.starting, profile.refillDenominator, profile.maxConcurrent, profile.maxSpawned, profile.startAfterAccessible ?? 0];
  if (counts.some(value => !Number.isSafeInteger(value) || value < 0) || !profile.refillDenominator
    || profile.starting > Math.min(profile.maxConcurrent, profile.maxSpawned)) {
    throw new Error("Invalid Moloch Mark profile");
  }
  return { profile: { ...profile }, rng: (seed ^ 0x9e3779b9) >>> 0, spawned: 0, accessible: 0, targets: { ...targets } };
}

export function markRoll(state: MolochMarkState): number {
  state.rng = (Math.imul(state.rng, 1664525) + 1013904223) >>> 0;
  return state.rng / 0x100000000;
}

const ordinaryGoals = ["water", "leaf", "key", "pennant"] as const;

export type MarkGoal = typeof ordinaryGoals[number];
export type MarkLosses = Partial<Record<MarkGoal, number>>;

export function loseMarkPoint(remaining: Goals, targets: Goals, prior: Goals, lost: MarkLosses): MarkGoal | undefined {
  let selected: MarkGoal | undefined;
  let highest = 0;
  for (const goal of ordinaryGoals) {
    if (!(remaining[goal]! > 0)) continue;
    const collected = (targets[goal] ?? 0) - (prior[goal] ?? 0) - (lost[goal] ?? 0);
    if (collected > highest) {
      selected = goal;
      highest = collected;
    }
  }
  if (!selected) return;
  remaining[selected]!++;
  lost[selected] = (lost[selected] ?? 0) + 1;
  return selected;
}
