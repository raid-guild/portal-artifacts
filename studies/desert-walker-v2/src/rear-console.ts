import { Raycaster, Vector2, type Camera } from 'three';
import { faultIds, type Fault } from './condition';
import { perimeterAdvice } from './advisory';
import type { FieldLog } from './discovery';
import { contractState, gardenerReady, intakeComparisonAvailable, reportReady } from './research';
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
const roamingSignal = [
  'Survey Walker X-19. Unit 23.',
  'Autonomous navigation engaged.',
  'Delivery authorization confirmed.',
  'Destination… Laboratory Seven.',
  'Awaiting clearance.',
  'Clearance not received.',
  'Repeating route.',
  'Cycle… forty-seven thousand,',
  'six hundred and twelve.',
];
type RearPage = 'status' | 'objectives' | 'signal';

function assignment(log: FieldLog, state: DOMStringMap): string[] | undefined {
  if (state.surveyHold) return [state.surveySite!, state.surveyHold];
  if (state.arrived === 'true' && state.drive === 'walking') {
    return ['Turning away from shore.', 'Steering returns on open sand.'];
  }
  const contract = contractState(log);
  const departure = state.arrived === 'true' ? 'Close hatch. Unclamp. Press Walk.' : undefined;
  if (contract === 'quarantine') return ['Tyrell · Quarantine ordered.'];
  if (contract === 'suspended') {
    return ['Tyrell · Contract suspended.', 'Enforcement dispatched.', departure ?? 'Cultivation system online.'];
  }
  if (contract === 'authorized') {
    return ['Retrieval authorized.', 'Awaiting your request.', departure ?? (gardenerReady(log)
      ? 'Cultivation array ready to fit.' : 'Your Walker remains available.')];
  }
  if (reportReady(log)) {
    const research = gardenerReady(log) ? 'Cultivation array ready to fit.'
      : intakeComparisonAvailable(log) && !log.chapter?.culture?.intakeCompared ? 'Compare water at culture bench.'
      : 'See Culture log on clipboard.';
    return ['Intake verified. Report ready.', research,
      departure ?? 'Continue survey at discretion.'];
  }
  if (state.arrived === 'true') {
    const checkpoint = state.returnCheckpoint === 'saved' ? 'Navigation record secured.'
      : state.returnCheckpoint ? 'Export return checkpoint from Menu.' : 'Press Walk to return inland.';
    return ['File the log by the shore pump.', 'Stabilize and take the stairs.', checkpoint];
  }
  if (state.landfallApproach) return ['Sirocco ahead.', 'The Walker will park at the shore.'];
  if (state.flowerNearby) return ['Blood blossoms sighted.', 'Park nearby for a drone survey.'];
  if (log.seen && !log.approachShown && !log.recovered) {
    return ['Walker 17 sighted.', 'Move closer and stay aboard.', 'Automatic drone survey.'];
  }
  if (log.approachShown && !log.recovered) {
    return ['Walker 17 survey complete.', 'Stabilize and take the stairs.', 'Find the log in the exposed cab.'];
  }
  if (log.recovered) {
    if (!log.chapter?.pumpLead) {
      const goggles = log.condition?.goggles;
      return ['Verify water at Sirocco Oasis.', 'Read both sides of the log.',
        goggles === 'broken' ? 'Calibrate goggles aboard.'
          : !goggles || goggles === 'missing' ? 'Check the pilot for goggles.'
          : !log.samples?.includes('glass') ? 'Collect blue glass at the wreck.' : 'Optional leads on clipboard.'];
    }
    return ['Verify water at Sirocco Oasis.', 'Check filed papers for bearings.'];
  }
  if (log.relayReceived) {
    return ['Verify water at Sirocco Oasis.', 'Hold your assigned course.', 'See relay below.'];
  }
  return ['Verify water at Sirocco Oasis.', 'Use Walk / Park at the seat.', 'Track Sirocco on the gyro.'];
}

export function createRearConsole(
  canvas: HTMLCanvasElement, camera: Camera, crt: ReturnType<typeof addRearCamera>,
  drone: ReturnType<typeof createDronePanel>, openRepair: (id: Fault) => void, render: () => void, log: FieldLog,
  openLabRecording?: () => void, openRetrieval?: () => void,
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
  const signalKey = statusKey.cloneNode() as HTMLButtonElement;
  signalKey.id = 'rear-signal';
  signalKey.textContent = 'Signal';
  objectiveKey.after(signalKey);
  const labKey = statusKey.cloneNode() as HTMLButtonElement;
  labKey.id = 'rear-lab-recording';
  labKey.textContent = 'Lab 7 · Last transmission';
  labKey.hidden = true;
  labKey.removeAttribute('aria-pressed');
  signalKey.after(labKey);
  const reportKey = labKey.cloneNode() as HTMLButtonElement;
  reportKey.id = 'rear-transmit-report';
  labKey.after(reportKey);
  const message = document.createElement('p');
  message.id = 'orders-message';
  message.setAttribute('role', 'status');
  canvas.after(message);
  const transcript = message.cloneNode() as HTMLParagraphElement;
  transcript.id = 'signal-message';
  message.after(transcript);
  signalKey.setAttribute('aria-controls', transcript.id);
  const selectorKeys = {
    Drone: droneKey,
    Status: statusKey,
    Orders: objectiveKey,
    Signal: signalKey,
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

  let active: RearPage | undefined;
  let resumeDrone = false;
  let briefing = false;
  let signature = '';
  let announced = '';
  let unread = false;
  let faults: Fault[] = [];
  const ray = new Raycaster();
  const cursor = new Vector2();

  function reportAction() {
    if (!openRetrieval || !reportReady(log) || briefing || active !== 'objectives' ||
        canvas.dataset.camera !== 'monitor' || canvas.dataset.arrived !== 'true' ||
        canvas.dataset.drive !== 'parked' || canvas.dataset.wreckScene === 'playing') return;
    const contract = contractState(log);
    if (contract === 'active') return 'Send report';
    if (contract === 'authorized') return 'Review retrieval authorization';
  }

  reportKey.onclick = () => {
    if (reportAction() && !canvas.dataset.retrieval && !document.querySelector('dialog[open]')) openRetrieval?.();
  };

  function repair(id: Fault) {
    if (active === 'status' && canvas.dataset.camera === 'monitor' && !document.querySelector('dialog[open]')
        && faults.includes(id)) openRepair(id);
  }

  function dismiss(restoreDrone = false) {
    if (!active) return;
    active = undefined;
    objectiveKey.setAttribute('aria-pressed', 'false');
    objectiveKey.removeAttribute('aria-description');
    signalKey.setAttribute('aria-pressed', 'false');
    signalKey.removeAttribute('aria-description');
    labKey.hidden = true;
    reportKey.hidden = true;
    transcript.textContent = '';
    delete canvas.dataset.rearPage;
    statusKey.setAttribute('aria-pressed', 'false');
    faultsGroup.hidden = true;
    if (restoreDrone && resumeDrone) drone.open();
    resumeDrone = false;
  }

  function select(page: RearPage) {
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
      signalKey.setAttribute('aria-pressed', String(page === 'signal'));
      if (page !== 'signal') {
        labKey.hidden = true;
        signalKey.removeAttribute('aria-description');
        transcript.textContent = '';
      }
      faultsGroup.hidden = page !== 'status';
    }
    render();
  }
  statusKey.onclick = () => select('status');
  objectiveKey.onclick = () => select('objectives');
  signalKey.onclick = () => select('signal');
  labKey.onclick = () => {
    if (active === 'signal' && canvas.dataset.camera === 'monitor' && log.labRecording &&
        !document.querySelector('dialog[open]')) openLabRecording?.();
  };
  droneKey.addEventListener('click', () => dismiss(), true);
  for (const id of ['rear-color', 'rear-night']) {
    document.getElementById(id)!.addEventListener('click', () => dismiss(), true);
  }
  window.addEventListener('keydown', event => {
    if (document.querySelector('#context-wheel:not([hidden])')) return;
    if (event.key !== 'Escape' || canvas.dataset.retrieval || !active || canvas.dataset.camera !== 'monitor' ||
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
      const perimeter = perimeterAdvice(canvas.dataset);
      const task = perimeter ? [perimeter.status, perimeter.action, perimeter.bearing] : assignment(log, canvas.dataset);
      const stateAtShore = canvas.dataset.arrived === 'true' || canvas.dataset.landfallApproach;
      const relay = perimeter ? ['Survey Control transmission.', canvas.dataset.perimeter === 'warning' ? 'Automatic turnaround armed.' : '']
        : log.relayReceived && !log.seen && !log.approachShown && !log.recovered && !stateAtShore && contractState(log) === 'active' && !reportReady(log)
          ? ['Ignore plume at 025° from landing.', 'Off course risks termination.'] : [];
      const notice = [...(task ?? []), ...relay].filter(Boolean).join(' ');
      // Treat a changing bearing as instrument data, not another incoming message.
      const order = perimeter?.status ?? notice;
      if (order !== announced) {
        announced = order;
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
        relay[0] ?? '',
        relay[1] ?? '',
      ] : undefined;
      const description = lines?.filter(Boolean).join(' ');
      if (objectiveKey.ariaDescription !== (description ?? '')) objectiveKey.ariaDescription = description ?? '';
      const orderLight = unread ? reduced ? 1 : .85 + .15 * Math.cos(time * 3.7) : 0;
      const reportLabel = reportAction();
      reportKey.hidden = !reportLabel;
      if (reportLabel && reportKey.textContent !== reportLabel) reportKey.textContent = reportLabel;
      const archived = !!openLabRecording && !!log.labRecording && active === 'signal';
      labKey.hidden = !archived;
      const signal = active === 'signal' ? log.roamerSurveyed ? roamingSignal
        : archived ? ['Archive recovered from Lab 7.'] : ['No signal on file.'] : undefined;
      if (signal) {
        if (log.roamerSurveyed) log.roamerRead = true;
        const copy = signal.join(' ') + (archived ? ' Lab 7 last transmission available.' : '');
        if (signalKey.ariaDescription !== copy) {
          signalKey.ariaDescription = copy;
          transcript.textContent = copy;
        }
      }
      signalKey.toggleAttribute('data-alert', !!log.roamerSurveyed && !log.roamerRead);
      const signalLight = log.roamerSurveyed && !log.roamerRead ? reduced ? 1 : .85 + .15 * Math.cos(time * 3.7) : 0;
      crt.status!(active === 'status' ? faults : undefined, faults.length > 0,
        drone.active && !drone.remote, time, reduced || !hasUnreadFaults(canvas), lines, brief, orderLight, signal, signalLight, archived, reportLabel);
    },
    hit(event: PointerEvent): Action | undefined {
      if (canvas.dataset.camera !== 'monitor' || canvas.dataset.droneExpanded === 'true') return;
      const rect = canvas.getBoundingClientRect();
      const selector = crt.selector!(camera, rect, event);
      if (selector) return {
        label: selector,
        run: () => selectorKeys[selector].click(),
      };
      if (!active) return;
      cursor.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
      ray.setFromCamera(cursor, camera);
      if (active === 'signal' && !labKey.hidden && crt.labSignal!(ray)) {
        return { label: labKey.textContent!, run: () => labKey.click() };
      }
      if (active === 'objectives') {
        return !reportKey.hidden && crt.reportAction!(ray)
          ? { label: reportKey.textContent!, run: () => reportKey.click() } : undefined;
      }
      const id = crt.statusFault!(ray);
      if (id) return { label: repairLocations[id].label, run: () => repair(id) };
    },
  };
}
