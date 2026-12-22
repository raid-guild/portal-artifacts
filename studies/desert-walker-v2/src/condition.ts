import type { FieldLog } from './discovery';
import { labHazeAt } from './lab-conditions';
import { boundaryAt } from './survey-boundary';
import type { Voyage } from './voyage';

export const faultIds = ['throttle', 'scope', 'drone', 'health', 'goggles'] as const;
export type Fault = typeof faultIds[number];
export type Condition = {
  faults: Fault[];
  wear: number;
  exposure: number;
  stormRisk: number;
  lastStrike: number;
  goggles: 'missing' | 'broken' | 'stored' | 'worn';
};

export const fullThrottleSeconds = 180;
export const stormDamageSeconds = 22;
export const healthWindSeconds = 10;
export const healthWormSeconds = 3;
export const firstStorm = 420;
export const stormWarningSeconds = 30;
export const stormPeakSeconds = 50;
export const stormFadeSeconds = 30;
const stormCycle = 1570;
const stormStarts = [0, 490, 1060] as const;
const stormTargets = ['scope', 'drone', 'throttle'] as const;
const peakThreshold = .76;
const manualEnvironment = typeof location !== 'undefined' && __GAME__ && new URLSearchParams(location.search).get('dev') === '1';

export function devControls() {
  return !__GAME__ || manualEnvironment;
}

export function condition(log: FieldLog): Condition {
  return log.condition ??= {
    faults: [], wear: 0, exposure: 0, stormRisk: 0, lastStrike: -1, goggles: 'missing',
  };
}

export function fault(log: FieldLog | undefined, id: Fault): boolean {
  const status = log?.condition;
  if (!status) return false;
  return id === 'goggles' ? status.goggles === 'broken' : status.faults.includes(id);
}

export function repair(log: FieldLog, id: Fault): boolean {
  if (!fault(log, id)) return false;
  const status = condition(log);
  status.faults = status.faults.filter(current => current !== id);
  if (id === 'throttle') status.wear = 0;
  if (id === 'health') status.exposure = 0;
  if (id === 'goggles') status.goggles = 'stored';
  return true;
}

function stormWindow(seconds: number) {
  const elapsed = seconds - firstStorm;
  if (elapsed < 0) return { age: -1, event: -1 };
  const cycle = Math.floor(elapsed / stormCycle);
  const phase = elapsed % stormCycle;
  const index = phase >= stormStarts[2] ? 2 : phase >= stormStarts[1] ? 1 : 0;
  return { age: phase - stormStarts[index], event: cycle * stormStarts.length + index };
}

function progression(age: number) {
  if (age < 0) return 0;
  if (age < stormWarningSeconds) return .74 * age / stormWarningSeconds;
  const fade = age - stormWarningSeconds - stormPeakSeconds;
  return fade <= 0 ? 1 : Math.max(0, 1 - fade / stormFadeSeconds);
}

export function stormAt(journeySeconds: number) {
  return progression(stormWindow(journeySeconds).age);
}

export function stormSheltered(log: FieldLog | undefined): boolean {
  return !!log?.grafted || log?.chapter?.culture?.gardenerFrom !== undefined;
}

export function radioStormInterference(storm: number, time: number) {
  if (storm <= .06) return 0;
  // Drift between bursts at a slower rate than the render and receiver loops.
  const step = Math.floor(time * 5) / 5;
  const flutter = .37 + .34 * Math.max(0, Math.sin(step * 4.1)) + .29 * Math.max(0, Math.sin(step * 9.7));
  return Math.round(storm ** 1.5 * flutter * 24) / 24;
}

/** Real elapsed time controls physical wear. Journey time controls the weather schedule. */
export function tickCondition(ctx: Voyage, stable: boolean, onWorms = false) {
  const { fieldLog: log, canvas } = ctx;
  if (!log) return;
  if (log.grafted) {
    ctx.storm = ctx.manualStorm = 0;
    canvas.dataset.stormStage = 'clear';
    for (const name of ['faults', 'wear', 'healthExposure', 'onWorms']) delete canvas.dataset[name];
    return;
  }
  const sheltered = stormSheltered(log);
  const { age, event } = stormWindow(log.journeySeconds ?? 0);
  const openStorm = sheltered ? (ctx.manualStorm = 0)
    : manualEnvironment ? ctx.manualStorm ??= ctx.storm : progression(age);
  const status = condition(log);
  const stormScale = 1 - labHazeAt(ctx.pose);
  const localStorm = openStorm * stormScale;
  const edgeStorm = !sheltered && (typeof __GAME__ === 'undefined' || __GAME__) && ctx.pose
    ? boundaryAt(ctx.pose).storm : 0;
  const recovering = canvas.dataset.perimeter === 'parked' || canvas.dataset.perimeter === 'returning';
  const perimeterStorm = recovering ? Math.min(.60, edgeStorm) : edgeStorm;
  ctx.storm = Math.max(localStorm, perimeterStorm);
  canvas.dataset.stormStage = ctx.storm <= 0 ? 'clear' : perimeterStorm > localStorm || manualEnvironment
    ? ctx.storm > peakThreshold ? 'peak' : 'warning'
    : age < stormWarningSeconds ? 'warning'
      : age < stormWarningSeconds + stormPeakSeconds ? 'peak' : 'fading';

  const dt = typeof document !== 'undefined' && document.hidden ? 0 : Math.max(0, ctx.dt);
  // A dropped frame spanning the warning and peak must not count warning time as damage.
  const windySeconds = manualEnvironment ? dt : Math.min(dt, Math.max(0, age - stormWarningSeconds));
  const walking = ctx.drive === 'walking';
  if (!fault(log, 'throttle')) {
    const cruise = canvas.dataset.cruise === 'active';
    const wearRate = walking && ctx.throttle >= 1 ? 1
      : walking && !cruise && ctx.throttle > .90 ? (ctx.throttle - .90) * 5
        : -.5;
    status.wear = Math.min(fullThrottleSeconds, Math.max(0, status.wear + dt * wearRate));
    if (status.wear >= fullThrottleSeconds) status.faults.push('throttle');
  }
  const exposed = canvas.dataset.camera === 'outside' || canvas.dataset.camera === 'stairs';
  if (!fault(log, 'health')) {
    const denseDust = !sheltered && canvas.dataset.camera === 'outside' &&
      Number(canvas.dataset.dust) * .92 * stormScale > peakThreshold;
    const risk = onWorms && exposed ? 1 / healthWormSeconds
      : exposed && (denseDust || localStorm > peakThreshold) ? 1 / healthWindSeconds
        : -.25;
    status.exposure = Math.min(1, Math.max(0, status.exposure + (risk > 0 && !onWorms && !denseDust ? windySeconds : dt) * risk));
    if (status.exposure >= 1 - 1e-6) {
      status.exposure = 1;
      status.faults.push('health');
    }
  }
  const strike = event < 0 && manualEnvironment ? 0 : event;
  // Only passing weather fronts damage Walker systems.
  if (localStorm <= .50 || stable && ctx.drive === 'parked') status.stormRisk = 0;
  else if (localStorm > peakThreshold && strike > status.lastStrike) {
    status.stormRisk = Math.min(stormDamageSeconds, status.stormRisk + windySeconds * localStorm * (walking ? 1 + .5 * ctx.throttle : 1));
    if (status.stormRisk >= stormDamageSeconds) {
      for (let offset = 0; offset < stormTargets.length; offset++) {
        const target = stormTargets[(strike + offset) % stormTargets.length];
        if (fault(log, target)) continue;
        status.faults.push(target);
        break;
      }
      status.stormRisk = 0;
      status.lastStrike = strike;
    }
  }

  const active = status.goggles === 'broken' && !status.faults.includes('goggles')
    ? [...status.faults, 'goggles'] : status.faults;
  const faults = active.join(' ');
  if (canvas.dataset.faults !== faults) canvas.dataset.faults = faults;
  const wear = String(Math.round(status.wear / fullThrottleSeconds * 100));
  const exposure = String(Math.round(status.exposure * 100));
  if (canvas.dataset.wear !== wear) canvas.dataset.wear = wear;
  if (canvas.dataset.healthExposure !== exposure) canvas.dataset.healthExposure = exposure;
}
