import { condition, type Fault } from './condition';
import { acknowledgeFaults, hasUnreadFaults } from './system-status';
import type { Action, Voyage } from './voyage';

const warning: Record<Fault,string> = {
  throttle: 'Drive limited to 25%', drone: 'Drone offline', scope: 'Periscope jammed',
  health: 'Exposure injury', goggles: 'Goggles need calibration',
};

const perimeterOrders: Record<string, readonly [string, string]> = {
  warning: ['Survey perimeter exceeded.', 'Turn back toward charted ground.'],
  turning: ['Automatic turnaround underway.', 'The Walker will turn, then park.'],
  parked: ['Return course set.', 'Press Walk to return to charted ground.'],
  returning: ['Returning to charted ground.', 'Hold the return course.'],
};

export function perimeterAdvice({perimeter, returnBearing, drive}: DOMStringMap) {
  if (!perimeter || !Object.hasOwn(perimeterOrders, perimeter)) return;
  const [status, direction] = perimeterOrders[perimeter];
  const held = perimeter === 'turning' && drive === 'parked';
  const action = held ? 'Press Walk to finish the turn.' : direction;
  const bearing = returnBearing === undefined ? '' : 'Return bearing ' + returnBearing.padStart(3, '0') + '°.';
  return { status: held ? 'Automatic turnaround paused.' : status, action, bearing };
}

export function perimeterCaption(state: DOMStringMap) {
  const advice = perimeterAdvice(state);
  if (!advice) return '';
  const {status, action, bearing} = advice;
  // Keep the caption steady during the steering arc.
  return ['Survey Control · ' + status, action, ...(state.perimeter === 'turning' ? [] : [bearing])].filter(Boolean).join(' ');
}

export function createAdvisory(ctx: Voyage, open: () => void) {
  const { canvas } = ctx;
  const edge = document.createElement('div');
  edge.id = 'exposure-edge';
  edge.setAttribute('aria-hidden','true');
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'field-warning';
  button.setAttribute('aria-live','polite');
  button.hidden = edge.hidden = true;
  let nearby: Action | undefined;
  let previousFaults = '';
  button.onclick = () => {
    acknowledgeFaults(canvas);
    button.removeAttribute('data-unread-fault');
    if (nearby) nearby.run();
    else open();
  };
  canvas.parentElement!.append(edge,button);
  return (part?: Action) => {
    nearby = part;
    if (ctx.fieldLog?.grafted) {
      button.hidden = edge.hidden = true;
      button.textContent = '';
      return;
    }
    const state = condition(ctx.fieldLog!);
    const {camera, stormStage, wear, healthExposure, onWorms, periscope, wreckScene} = canvas.dataset;
    const injured = state.faults.includes('health');
    const peak = ctx.storm >= .76;
    const outside = camera === 'outside';
    const aboard = camera === 'cockpit' || camera === 'bunk' || camera === 'deck' || camera === 'service';
    const faults = canvas.dataset.faults ?? '';
    if (faults !== previousFaults) {
      previousFaults = faults;
      const acknowledged = canvas.dataset.acknowledgedFaults;
      if (acknowledged) {
        canvas.dataset.acknowledgedFaults = acknowledged.split(' ').filter(id => faults.includes(id)).join(' ');
      }
    }
    button.toggleAttribute('data-unread-fault', aboard && hasUnreadFaults(canvas));
    const hidden = canvas.dataset.droneRemote === 'true' || wreckScene === 'playing' || canvas.inert;
    const danger = outside && !injured && (onWorms === 'true' || (peak && Number(healthExposure) > 0));
    edge.hidden = hidden || (!injured && !danger);
    edge.classList.toggle('injured',injured);
    const alert = danger ? (onWorms === 'true' ? 'Toxic ground · Step clear' : 'Blowing sand · Return aboard')
      : perimeterCaption(canvas.dataset) || (peak ? (outside ? 'Sandstorm · Return aboard' : canvas.dataset.stable === 'true'
        ? 'Sandstorm · Legs secured' : 'Sandstorm · Park and stabilize')
      : stormStage === 'warning' ? (canvas.dataset.stable === 'true' ? 'Storm approaching · Legs secured' : 'Storm approaching · Park and stabilize')
      : Number(wear) >= 70 && !state.faults.includes('throttle') ? 'Drive hot · Ease throttle' : '');
    const acknowledged = document.body.classList.contains('quiet') ? canvas.dataset.acknowledgedFaults ?? '' : '';
    let first: Fault | undefined;
    let faultCount = 0;
    for (const id of state.faults) {
      if (acknowledged.includes(id) && !(outside && id === 'health')) continue;
      faultCount++;
      if (!first || id === 'health' || first === 'goggles') first = id;
    }
    if (!first && state.goggles === 'broken' && !acknowledged.includes('goggles')) first = 'goggles';
    const failure = first ? warning[first] + (faultCount > 1 ? ' +' + (faultCount - 1) : '') : '';
    const canRepair = !!first && aboard && ctx.drive !== 'parking' && (!periscope || periscope === 'stowed');
    const action = first ? (canRepair ? 'Resonance ↗' : 'Use cockpit Resonance') : '';
    const text = part ? part.label + ' ↗' : [alert,failure,action].filter(Boolean).join('  /  ');
    const hud = document.getElementById('survey-goggles');
    const inHud = hud && !hud.hidden;
    button.hidden = hidden || camera === 'monitor' || !text || !!inHud || (!part && !alert && first === 'goggles');
    button.disabled = !part && !canRepair;
    if (button.textContent !== text) button.textContent = text;
  };
}
