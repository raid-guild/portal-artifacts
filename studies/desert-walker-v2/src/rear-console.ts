import { Raycaster, Vector2, type Camera } from 'three';
import { faultIds, type Fault } from './condition';
import type { FieldLog } from './discovery';
import { acknowledgeFaults, hasUnreadFaults, repairLocations } from './system-status';
import type { addRearCamera } from './rear-camera';
import type { createDronePanel } from './drone-panel';
import type { Action } from './voyage';

const landingBrief = [
  'TYRELL CORPORATION',
  'EMPLOYER CONTRACT',
  'Survey from the landing zone',
  'to Sirocco Oasis.',
  'DO NOT STRAY FROM YOUR COURSE.',
  'All observations are company',
  'property under your original NDA.',
];

function orders(log: FieldLog, arrived: boolean) {
  const filed = log.chapter?.papers.includes('oasis');
  const task = filed ? 'Intake verified. Report ready.' : arrived ? 'File the log by the shore pump.' : 'Verify water at Sirocco Oasis.';
  const next = arrived ? filed ? 'Report held on clipboard.' : 'Stabilize and take the stairs.'
    : log.seen && !log.recovered ? 'Survey the wreck from aboard.'
    : log.recovered ? 'Check filed papers for bearings.' : 'Hold your assigned course.';
  return [task, next, log.relayReceived ? 'Ignore plume at 025° from landing.' : 'Awaiting survey control.',
    log.relayReceived ? 'Off course risks termination.' : ''];
}

export function createRearConsole(
  canvas: HTMLCanvasElement, camera: Camera, crt: ReturnType<typeof addRearCamera>,
  drone: ReturnType<typeof createDronePanel>, openRepair: (id: Fault) => void, render: () => void, log: FieldLog,
) {
  const droneKey = document.querySelector<HTMLButtonElement>('#drone-tab')!;
  const statusKey = document.createElement('button');
  statusKey.type = 'button';
  statusKey.id = 'rear-status';
  statusKey.textContent = 'Status';
  statusKey.setAttribute('aria-pressed', 'false');
  droneKey.after(statusKey);
  const objectiveKey = statusKey.cloneNode() as HTMLButtonElement;
  objectiveKey.id = 'rear-objectives';
  objectiveKey.textContent = 'Objectives';
  statusKey.after(objectiveKey);
  const faultsGroup = document.createElement('div');
  faultsGroup.role = 'group';
  faultsGroup.id = 'rear-faults';
  faultsGroup.setAttribute('aria-label', 'Rear monitor repairs');
  statusKey.setAttribute('aria-controls', faultsGroup.id);
  faultsGroup.hidden = true;
  statusKey.after(faultsGroup);

  let active: 'status' | 'objectives' | undefined;
  let resumeDrone = false;
  let briefing = false;
  let signature = '';
  let faults: Fault[] = [];
  const ray = new Raycaster();
  const cursor = new Vector2();

  function repair(id: Fault) {
    if (active === 'status' && canvas.dataset.camera === 'monitor' && !document.querySelector('dialog[open]')
        && faults.includes(id)) openRepair(id);
  }

  function dismiss(restoreDrone = false) {
    if (!active) return;
    active = undefined;
    objectiveKey.setAttribute('aria-pressed', 'false');
    objectiveKey.removeAttribute('aria-description');
    delete canvas.dataset.rearPage;
    statusKey.setAttribute('aria-pressed', 'false');
    faultsGroup.hidden = true;
    if (restoreDrone && resumeDrone) drone.open();
    resumeDrone = false;
  }

  function select(page: 'status' | 'objectives') {
    if (canvas.dataset.camera !== 'monitor' || canvas.dataset.droneExpanded === 'true' ||
        document.querySelector('dialog[open]')) return;
    if (active === page) dismiss(true);
    else {
      if (!active) {
        resumeDrone = drone.active;
        if (resumeDrone) drone.close(true);
      }
      active = page;
      canvas.dataset.rearPage = page;
      if (page === 'status') acknowledgeFaults(canvas);
      statusKey.setAttribute('aria-pressed', String(page === 'status'));
      objectiveKey.setAttribute('aria-pressed', String(page === 'objectives'));
      faultsGroup.hidden = page !== 'status';
    }
    render();
  }
  statusKey.onclick = () => select('status');
  objectiveKey.onclick = () => select('objectives');
  droneKey.addEventListener('click', () => dismiss(), true);
  for (const id of ['rear-color', 'rear-night']) {
    document.getElementById(id)!.addEventListener('click', () => dismiss(), true);
  }
  window.addEventListener('keydown', event => {
    if (document.querySelector('#context-wheel:not([hidden])')) return;
    if (event.key !== 'Escape' || !active || canvas.dataset.camera !== 'monitor' ||
        document.querySelector('dialog[open]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (briefing) document.getElementById('leave-window')?.click();
    dismiss(true);
    canvas.focus({ preventScroll: true });
    render();
  }, true);

  return {
    openBrief() {
      briefing = true;
      select('objectives');
    },
    get active() { return !!active; },
    update(time: number, reduced: boolean) {
      if (canvas.dataset.camera !== 'monitor') {
        briefing = false;
        dismiss();
      }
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
      const lines = active === 'objectives' && !briefing ? orders(log, canvas.dataset.arrived === 'true') : undefined;
      const brief = active === 'objectives' && briefing;
      const description = brief ? landingBrief.join(' ') : lines?.join(' ');
      if (description && objectiveKey.ariaDescription !== description) objectiveKey.ariaDescription = description;
      crt.status!(active === 'status' ? faults : undefined, faults.length > 0,
        drone.active && !drone.remote, time, reduced || !hasUnreadFaults(canvas), brief ? landingBrief : lines, brief);
    },
    hit(event: PointerEvent): Action | undefined {
      if (canvas.dataset.camera !== 'monitor' || canvas.dataset.droneExpanded === 'true') return;
      const rect = canvas.getBoundingClientRect();
      const selector = crt.selector!(camera, rect, event);
      if (selector) return {
        label: selector,
        run: () => (selector === 'Status' ? statusKey : selector === 'Objectives' ? objectiveKey : droneKey).click(),
      };
      if (active !== 'status') return;
      cursor.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
      ray.setFromCamera(cursor, camera);
      const id = crt.statusFault!(ray);
      if (id) return { label: repairLocations[id].label, run: () => repair(id) };
    },
  };
}
