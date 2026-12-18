import type { Voyage } from './voyage';
import { faultIds, type Fault } from './condition';

export function acknowledgeFaults(canvas: HTMLCanvasElement) {
  canvas.dataset.acknowledgedFaults = canvas.dataset.faults ?? '';
}

export function hasUnreadFaults(canvas: HTMLCanvasElement) {
  const faults = canvas.dataset.faults;
  const acknowledged = canvas.dataset.acknowledgedFaults ?? '';
  return !!faults && faults.split(' ').some(id => !acknowledged.includes(id));
}

export const repairLocations = {
  throttle: { label: 'Repair throttle', location: 'Engine cover', fault: 'Drive limited' },
  scope: { label: 'Repair periscope', location: 'Forward grate', fault: 'Periscope offline' },
  drone: { label: 'Repair drone', location: 'Aft grate', fault: 'Drone offline' },
  health: { label: 'Treat injury', location: 'Aboard', fault: 'Exposure injury' },
  goggles: { label: 'Calibrate goggles', location: 'Forward red crate', fault: 'Calibration needed' },
} satisfies Record<Fault, { label: string; location: string; fault: string }>;

export function createSystemStatus(ctx: Voyage, canRepair: () => boolean, openRepair: (fault: Fault) => void) {
  const controls: HTMLButtonElement[] = [];
  const content = document.createElement('section');
  content.id = 'system-status';
  let last = '';

  function update() {
    const reported = ctx.canvas.dataset.faults ?? '';
    const repairReady = canRepair();
    const unread = hasUnreadFaults(ctx.canvas);
    for (const control of controls) control.toggleAttribute('data-unread-fault', unread);
    const signature = reported + '/' + repairReady;
    if (signature === last) return;
    last = signature;
    const faults = reported.split(' ').filter((id): id is Fault => faultIds.includes(id as Fault));
    const label = faults.length === 1 ? 'Status · 1 fault' : faults.length ? 'Status · ' + faults.length + ' faults' : 'Status';
    for (const control of controls) {
      control.toggleAttribute('data-alert', faults.length > 0);
      control.setAttribute('aria-label', label);
    }
    const note = document.createElement('p');
    note.textContent = !faults.length ? 'No faults detected.' : !repairReady
      ? 'Return aboard and clear the controls to use Resonance.' : 'Select a repair to open Resonance.';
    content.replaceChildren(note);
    for (const id of faults) {
      const { label, location, fault: message } = repairLocations[id];
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.repair = id;
      const name = document.createElement('strong');
      const details = document.createElement('span');
      name.textContent = label;
      details.textContent = message + ' · ' + location;
      button.append(name, details);
      button.disabled = !repairReady;
      button.onclick = () => openRepair(id);
      content.append(button);
    }
  }

  return {
    update,
    connect(button: HTMLButtonElement) {
      button.setAttribute('aria-haspopup', 'dialog');
      button.onclick = () => {
        if (ctx.canvas.inert) return;
        acknowledgeFaults(ctx.canvas);
        update();
        ctx.panel('System status', content);
      };
      controls.push(button);
    },
  };
}
