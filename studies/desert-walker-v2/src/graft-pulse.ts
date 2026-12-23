import { resonanceCharge, resonanceGoal, resonancePerfectWindow, resonanceSyncStreak, type ResonanceVerdict } from './resonance-rules';

// Simulation time keeps the heartbeat, timing window and cinematic in sync
// when playback pauses, slows, or steps frame by frame.
export type PulseStage = 'ready' | 'contraction' | 'face' | 'release' | 'frenzy' | 'recovery';
export type PulseStrike = ResonanceVerdict | 'ignored';
export const pulseWindow = .20;
export const pulseGoal = resonanceGoal;
const restingBpm = 68;
const maximumChargeTempo = 32;
const timingEpsilon = 1e-7;

// Keep the valve closure distinct as Pulse accelerates, with a longer rest
// after it so the first thump remains the player's timing cue.
export const dubDelay = (bpm: number) => Math.min(.235, 60 / bpm * .32);

function ease(value: number) {
  const n = Math.max(0, Math.min(1, value));
  return n * n * (3 - 2 * n);
}

export function createGraftPulse() {
  let time = 0;
  let charge = 0;
  let stage: PulseStage = 'ready';
  let surge = 0;
  let beat = 0;
  let lastBeatAt = -.24;
  let nextBeatAt = .64;
  let lastScoredBeat = -1;
  let strikeAt = -Infinity;
  let triggeredAt = -Infinity;
  let outcome: PulseStrike = 'ignored';
  let attempted = false;
  let perfectChain = 0;

  function bpm() {
    return restingBpm + Math.min(1, charge / (pulseGoal - 1)) * maximumChargeTempo + 28 * surge;
  }

  function clearCharge() {
    charge = perfectChain = 0;
    attempted = false;
    outcome = 'ignored';
    strikeAt = -Infinity;
  }

  function reset() {
    time = surge = beat = 0;
    stage = 'ready';
    lastBeatAt = -.24;
    nextBeatAt = .64;
    lastScoredBeat = -1;
    triggeredAt = -Infinity;
    clearCharge();
  }

  function score(candidate: number, verdict: ResonanceVerdict) {
    attempted = true;
    lastScoredBeat = candidate;
    strikeAt = time;
    outcome = verdict;
    perfectChain = verdict === 'perfect' ? perfectChain + 1 : 0;
    charge = resonanceCharge(charge, verdict);
    if (charge === pulseGoal) {
      triggeredAt = time;
      stage = 'contraction';
    }
    return verdict;
  }

  function expireBeat() {
    if (stage === 'ready' && attempted && beat > lastScoredBeat && time - lastBeatAt > pulseWindow + timingEpsilon) {
      score(beat, 'miss');
    }
  }

  function update(dt: number, inHeart: boolean) {
    time += dt;
    const elapsed = time - triggeredAt;
    if (stage !== 'ready') {
      if (elapsed < .32) stage = 'contraction';
      else if (elapsed < 1) stage = 'face';
      else if (elapsed < 2.1) stage = 'release';
      else if (elapsed < 9.2) stage = 'frenzy';
      else if (elapsed < 11.1) stage = 'recovery';
      else {
        stage = 'ready';
        clearCharge();
      }
      surge = ease((elapsed - .28) / 1.45) * (1 - ease((elapsed - 9.2) / 1.9));
    }

    if (!inHeart && stage === 'ready' && attempted) clearCharge();
    let advanced = false;
    while (time + timingEpsilon >= nextBeatAt) {
      expireBeat();
      lastBeatAt = nextBeatAt;
      beat++;
      nextBeatAt += 60 / (inHeart || stage !== 'ready' ? bpm() : restingBpm);
      advanced = true;
    }
    expireBeat();
    return advanced;
  }

  function strike(): PulseStrike {
    if (stage !== 'ready') return 'ignored';
    const after = time - lastBeatAt;
    const before = nextBeatAt - time;
    const candidate = before < after ? beat + 1 : beat;
    if (candidate <= lastScoredBeat) return 'ignored';
    const error = Math.min(before, after);
    return score(candidate, error <= resonancePerfectWindow + timingEpsilon ? 'perfect'
      : error <= pulseWindow + timingEpsilon ? 'good' : 'miss');
  }

  function measure() {
    const period = nextBeatAt - lastBeatAt;
    const before = nextBeatAt - time, after = time - lastBeatAt;
    const candidate = before < after ? beat + 1 : beat;
    const onBeat = stage === 'ready' && candidate > lastScoredBeat && Math.min(before, after) <= pulseWindow + timingEpsilon;
    const hit = outcome === 'perfect' || outcome === 'good' ? Math.max(0, 1 - (time - strikeAt) / .36) : 0;
    return {
      stage, charge, surge, outcome, onBeat, bpm: 60 / period, perfectChain,
      perfectSync: stage !== 'ready' && perfectChain >= resonanceSyncStreak,
      beatPhase: Math.max(0, Math.min(1, (time - lastBeatAt) / period)),
      hit, miss: outcome === 'miss' ? Math.max(0, 1 - (time - strikeAt) / .38) : 0,
      nextBeatSeconds: Math.max(0, nextBeatAt - time),
      stageTime: stage === 'ready' ? 0 : time - triggeredAt,
    };
  }
  return {
    reset, update, strike, measure,
    get stage() { return stage; },
    get active() { return stage !== 'ready'; },
    get surge() { return surge; },
    get charge() { return charge; },
  };
}
