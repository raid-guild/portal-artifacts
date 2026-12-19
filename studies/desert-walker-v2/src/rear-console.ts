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

function assignment(log: FieldLog, state: DOMStringMap): string[] | undefined {
  if (log.chapter?.papers.includes('oasis')) return ['Intake verified. Report ready.', 'Report held on clipboard.'];
  if (state.surveyHold) return [state.surveySite!, state.surveyHold];
  if (state.arrived === 'true') {
    const checkpoint = state.returnCheckpoint === 'saved' ? 'Return checkpoint in Saved Journeys.'
      : state.returnCheckpoint ? 'Export return checkpoint from Menu.' : '';
    return ['File the log by the shore pump.', 'Stabilize and take the stairs.', checkpoint];
  }
  if (state.landfallApproach) return ['Sirocco ahead.', 'The Walker will park at the shore.'];
  if (state.flowerNearby) return ['Blood blossoms sighted.', 'Park nearby for a drone survey.'];
  if (log.seen && !log.approachShown && !log.recovered) {
    return ['Walker 17 sighted.', 'Move closer and stay aboard.', 'Automatic drone survey.'];
  }
  if (log.recovered) return ['Verify water at Sirocco Oasis.', 'Check filed papers for bearings.'];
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
  objectiveKey.textContent = 'Orders';
  statusKey.after(objectiveKey);
  const message = document.createElement('p');
  message.id = 'orders-message';
  message.setAttribute('role', 'status');
  canvas.after(message);
  const selectorKeys = {
    Drone: droneKey,
    Status: statusKey,
    Orders: objectiveKey,
    Color: document.querySelector<HTMLButtonElement>('#rear-color')!,
    Night: document.querySelector<HTMLButtonElement>('#rear-night')!,
  };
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
  let announced = '';
  let unread = false;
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
      const task = assignment(log, canvas.dataset);
      const relay = log.relayReceived ? ['Ignore plume at 025° from landing.', 'Off course risks termination.'] : [];
      const notice = [...(task ?? []), ...relay].filter(Boolean).join(' ');
      if (notice !== announced) {
        announced = notice;
        unread = !!notice;
        message.textContent = notice ? 'Orders. ' + notice : '';
      }
      const brief = active === 'objectives' && briefing;
      const current = active === 'objectives' && !brief;
      if (current) unread = false;
      objectiveKey.toggleAttribute('data-alert', unread);
      const orderLabel = unread ? 'Orders · Unread update' : 'Orders';
      if (objectiveKey.ariaLabel !== orderLabel) objectiveKey.ariaLabel = orderLabel;
      const lines = brief ? landingBrief : current ? [
        task?.[0] ?? 'Verify water at Sirocco Oasis.',
        task?.[1] ?? 'Hold your assigned course.',
        task?.[2] ?? '',
        relay[0] ?? 'Awaiting survey control.',
        relay[1] ?? '',
      ] : undefined;
      const description = lines?.filter(Boolean).join(' ');
      if (description && objectiveKey.ariaDescription !== description) objectiveKey.ariaDescription = description;
      const orderLight = unread ? reduced ? 1 : .85 + .15 * Math.cos(time * 3.7) : 0;
      crt.status!(active === 'status' ? faults : undefined, faults.length > 0,
        drone.active && !drone.remote, time, reduced || !hasUnreadFaults(canvas), lines, brief, orderLight);
    },
    hit(event: PointerEvent): Action | undefined {
      if (canvas.dataset.camera !== 'monitor' || canvas.dataset.droneExpanded === 'true') return;
      const rect = canvas.getBoundingClientRect();
      const selector = crt.selector!(camera, rect, event);
      if (selector) return {
        label: selector,
        run: () => selectorKeys[selector].click(),
      };
      if (active !== 'status') return;
      cursor.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
      ray.setFromCamera(cursor, camera);
      const id = crt.statusFault!(ray);
      if (id) return { label: repairLocations[id].label, run: () => repair(id) };
    },
  };
}
