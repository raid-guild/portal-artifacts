import { Raycaster, Vector2, type Camera } from 'three';
import { faultIds, type Fault } from './condition';
import { repairLocations } from './system-status';
import type { addRearCamera } from './rear-camera';
import type { createDronePanel } from './drone-panel';
import type { Action } from './voyage';

export function createRearConsole(
  canvas: HTMLCanvasElement, camera: Camera, crt: ReturnType<typeof addRearCamera>,
  drone: ReturnType<typeof createDronePanel>, openRepair: (id: Fault) => void, render: () => void,
) {
  const droneKey = document.querySelector<HTMLButtonElement>('#drone-tab')!;
  const statusKey = document.createElement('button');
  statusKey.type = 'button';
  statusKey.id = 'rear-status';
  statusKey.textContent = 'Status';
  statusKey.setAttribute('aria-pressed', 'false');
  droneKey.after(statusKey);
  const faultsGroup = document.createElement('div');
  faultsGroup.role = 'group';
  faultsGroup.id = 'rear-faults';
  faultsGroup.setAttribute('aria-label', 'Rear monitor repairs');
  statusKey.setAttribute('aria-controls', faultsGroup.id);
  faultsGroup.hidden = true;
  statusKey.after(faultsGroup);

  let active = false;
  let resumeDrone = false;
  let signature = '';
  let faults: Fault[] = [];
  const ray = new Raycaster();
  const cursor = new Vector2();

  function repair(id: Fault) {
    if (active && canvas.dataset.camera === 'monitor' && !document.querySelector('dialog[open]')
        && faults.includes(id)) openRepair(id);
  }

  function dismiss(restoreDrone = false) {
    if (!active) return;
    active = false;
    delete canvas.dataset.rearPage;
    statusKey.setAttribute('aria-pressed', 'false');
    faultsGroup.hidden = true;
    if (restoreDrone && resumeDrone) drone.open();
    resumeDrone = false;
  }

  statusKey.onclick = () => {
    if (canvas.dataset.camera !== 'monitor' || canvas.dataset.droneExpanded === 'true' ||
        document.querySelector('dialog[open]')) return;
    if (active) dismiss(true);
    else {
      resumeDrone = drone.active;
      if (resumeDrone) drone.close(true);
      active = true;
      canvas.dataset.rearPage = 'status';
      statusKey.setAttribute('aria-pressed', 'true');
      faultsGroup.hidden = false;
    }
    render();
  };
  droneKey.addEventListener('click', () => dismiss(), true);
  for (const id of ['rear-color', 'rear-night']) {
    document.getElementById(id)!.addEventListener('click', () => dismiss(), true);
  }
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !active || canvas.dataset.camera !== 'monitor' ||
        document.querySelector('dialog[open]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    dismiss(true);
    canvas.focus({ preventScroll: true });
    render();
  }, true);

  return {
    get active() { return active; },
    update(time: number, reduced: boolean) {
      if (canvas.dataset.camera !== 'monitor') dismiss();
      const reported = canvas.dataset.faults ?? '';
      if (signature !== reported) {
        signature = reported;
        faults = faultIds.filter(id => reported.split(' ').includes(id));
        statusKey.toggleAttribute('data-alert', faults.length > 0);
        statusKey.setAttribute('aria-label', faults.length ? `Status · ${faults.length} fault${faults.length === 1 ? '' : 's'}` : 'Status');
        faultsGroup.replaceChildren(...faults.map(id => {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = repairLocations[id].label;
          button.onclick = () => repair(id);
          return button;
        }));
      }
      crt.status!(active ? faults : undefined, faults.length > 0, drone.active && !drone.remote, time, reduced);
    },
    hit(event: PointerEvent): Action | undefined {
      if (canvas.dataset.camera !== 'monitor' || canvas.dataset.droneExpanded === 'true') return;
      const rect = canvas.getBoundingClientRect();
      const selector = crt.selector!(camera, rect, event);
      if (selector) return {
        label: selector,
        run: () => (selector === 'Status' ? statusKey : droneKey).click(),
      };
      if (!active) return;
      cursor.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
      ray.setFromCamera(cursor, camera);
      const id = crt.statusFault!(ray);
      if (id) return { label: repairLocations[id].label, run: () => repair(id) };
    },
  };
}
