// Simulation time keeps the heartbeat, timing window and cinematic in sync when
// playback pauses, slows, or steps frame by frame.
export type PulseStage = 'ready' | 'contraction' | 'face' | 'release' | 'frenzy' | 'recovery';
export type PulseStrike = 'hit' | 'miss' | 'ignored';
export const pulseWindow = .155;
export const pulseGoal = 5;
const restingBpm = 68;
const tempoStep = 12.5;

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
  let activityAt = -Infinity;
  let triggeredAt = -Infinity;
  let outcome: PulseStrike = 'ignored';

  function bpm() {
    return restingBpm + Math.min(pulseGoal - 1, charge) * tempoStep + 28 * surge;
  }

  function reset() {
    time = charge = surge = beat = 0;
    stage = 'ready';
    lastBeatAt = -.24;
    nextBeatAt = .64;
    lastScoredBeat = -1;
    strikeAt = activityAt = triggeredAt = -Infinity;
    outcome = 'ignored';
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
        charge = 0;
        outcome = 'ignored';
      }
      surge = ease((elapsed - .28) / 1.45) * (1 - ease((elapsed - 9.2) / 1.9));
    }

    if (time + 1e-7 < nextBeatAt) return false;
    lastBeatAt = nextBeatAt;
    beat++;
    // Let a held charge fade gently after the player stops playing or walks
    // away from Heart View. A single missed beat never ends the run.
    if (stage === 'ready' && time - activityAt > 2.4 && charge > 0) charge--;
    nextBeatAt += 60 / (inHeart || stage !== 'ready' ? bpm() : restingBpm);
    return true;
  }

  function strike(): PulseStrike {
    if (stage !== 'ready' || time - strikeAt < .17) return 'ignored';
    const after = time - lastBeatAt;
    const before = nextBeatAt - time;
    const candidate = before < after ? beat + 1 : beat;
    if (candidate <= lastScoredBeat) return 'ignored';
    strikeAt = time;
    if (Math.min(before, after) > pulseWindow) {
      outcome = 'miss';
      return outcome;
    }
    lastScoredBeat = candidate;
    activityAt = time;
    charge++;
    outcome = 'hit';
    if (charge === pulseGoal) {
      triggeredAt = time;
      stage = 'contraction';
    }
    return outcome;
  }

  function measure() {
    const period = nextBeatAt - lastBeatAt;
    return {
      stage, charge, surge, outcome, bpm: 60 / period,
      beatPhase: Math.max(0, Math.min(1, (time - lastBeatAt) / period)),
      hit: outcome === 'hit' ? Math.max(0, 1 - (time - strikeAt) / .36) : 0,
      miss: outcome === 'miss' ? Math.max(0, 1 - (time - strikeAt) / .38) : 0,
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
