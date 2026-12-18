import { condition, type Fault } from './condition';
import { acknowledgeFaults, hasUnreadFaults } from './system-status';
import type { Action, Voyage } from './voyage';

const warning: Record<Fault,string> = {
  throttle: 'Drive limited to 25%', drone: 'Drone offline', scope: 'Periscope jammed',
  health: 'Exposure injury', goggles: 'Goggles need calibration',
};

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
      : peak ? (outside ? 'Sandstorm · Return aboard' : canvas.dataset.stable === 'true'
        ? 'Sandstorm · Legs secured' : 'Sandstorm · Park and stabilize')
      : stormStage === 'warning' ? (canvas.dataset.stable === 'true' ? 'Storm approaching · Legs secured' : 'Storm approaching · Park and stabilize')
      : Number(wear) >= 70 && !state.faults.includes('throttle') ? 'Drive hot · Ease throttle' : '';
    const first = injured ? 'health' : state.faults.find(id => id !== 'goggles') ?? state.faults[0] ?? (state.goggles === 'broken' ? 'goggles' : undefined);
    const failure = first ? warning[first] + (state.faults.length>1 ? ' +'+(state.faults.length-1) : '') : '';
    const canRepair = !!first && aboard && ctx.drive !== 'parking' && (!periscope || periscope === 'stowed');
    const action = first ? (canRepair ? 'Resonance ↗' : 'Use cockpit Resonance') : '';
    const text = part ? part.label + ' ↗' : [alert,failure,action].filter(Boolean).join('  /  ');
    const hud = document.getElementById('survey-goggles');
    const inHud = hud && !hud.hidden;
    button.hidden = hidden || camera === 'monitor' || !text || !!inHud || (!alert && first === 'goggles');
    button.disabled = !part && !canRepair;
    if (button.textContent !== text) button.textContent = text;
  };
}
