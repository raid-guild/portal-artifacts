import { graftObservation, labPhotoInscription, labShutdownNotes } from './lab-evidence';
import { walker17Log, walker17Reverse } from './field-evidence';
import {
  availableSites, surveyGuidance, bearingTo, contactKnown, contactName, contactPoint, isWaypoint, targetFor, trackedPin, pinTarget,
  WHITE_RIDGE, MAX_FIELD_NOTES, MAX_WAYPOINT_NAME, MAX_WAYPOINT_NOTES, MAX_WAYPOINTS, type FieldLog, type WaypointPin,
} from './discovery';
import { chapterFor, nearestWell, sites, type SiteId, type WellId } from './chapter';
import { waypointReading } from './chart-labels';
import { isPropagationEnabled, propagationPauseReason, propagationStatus } from './culture';
import { contractState, gardenerNextStep, gardenerReady, graftNextStep, hasGraftEvidence, intakeObservation, reportReady } from './research';
import { vatTotals } from './harvest';
import { dialTime, type Voyage } from './voyage';
import { openPhotoAlbum } from './photos';
import './clipboard.css';

type Project = (value: number) => number;
export type PointToMark = { x: number; z: number; name?: string; notes?: string; wellId?: WellId | null };

const ink = '#82432c';

function element<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, name: string, copy?: string) {
  const node = document.createElement(tag);
  node.className = name;
  if (copy) node.textContent = copy;
  return node;
}

function fieldBoard(id: string) {
  const board = element('div', 'field-board');
  board.id = id;
  const page = element('div', 'field-page');
  const clip = element('div', 'field-clip');
  clip.setAttribute('aria-hidden', 'true');
  board.append(page, clip);
  return { board, page };
}

export function markWreck(
  context: CanvasRenderingContext2D,
  projectX: Project, projectY: Project,
  sighted: boolean, recovered: boolean,
) {
  const point = contactPoint(sighted);
  const x = projectX(point.x);
  const y = projectY(point.z);
  context.save();
  context.strokeStyle = ink;
  context.fillStyle = ink;
  context.lineWidth = 1.45;
  context.beginPath();
  if (sighted) {
    context.moveTo(x, y - 6);
    context.lineTo(x + 6, y);
    context.lineTo(x, y + 6);
    context.lineTo(x - 6, y);
    context.closePath();
    if (recovered) context.fill();
  } else {
    context.setLineDash([2.5, 2]);
    context.ellipse(x, y, 10, 7.5, -.2, 0, Math.PI * 2);
  }
  context.stroke();
  context.setLineDash([]);
  context.restore();
  return { x, y };
}

function fieldButton(id: string, label: string) {
  const button = element('button', 'field-button', label);
  button.type = 'button';
  button.id = id;
  return button;
}

function wreckEquipmentNote(log: FieldLog) {
  const goggles = log.condition?.goggles;
  if (!goggles || goggles === 'missing') return 'Look for survey goggles on the pilot.';
  if (goggles === 'broken') return 'Back aboard, use Resonance to calibrate the goggles.';
  return '';
}

export function createClipboard(ctx: Voyage, chart: HTMLElement, redraw: () => void) {
  const { board, page } = fieldBoard('clipboard');
  const track = element('div', 'field-track');
  const trackLabel = element('label', '', 'Track on gyro');
  trackLabel.htmlFor = 'track-waypoint';
  const select = element('select', 'field-waypoint');
  select.id = 'track-waypoint';
  const contactOption = new Option(contactName(false), 'contact');
  select.add(new Option('Sirocco Oasis', 'oasis'));
  select.add(new Option('Off', 'off'));
  select.onchange = () => {
    if (ctx.fieldLog && isWaypoint(select.value, ctx.fieldLog.pins)) {
      ctx.fieldLog.waypoint = select.value;
      updateSelection();
    }
  };
  const mark = fieldButton('mark-waypoint', 'Mark here');
  const contract = fieldButton('survey-contract', 'Contract');
  const papers = fieldButton('field-papers', 'Filed papers');
  contract.onclick = () => showContract(ctx, open);
  papers.onclick = () => showFiledPapers(ctx, open);
  const photos = fieldButton('photo-journal', 'Photos');
  photos.onclick = () => openPhotoAlbum(ctx, open, addPin);
  const research = fieldButton('survey-research', 'Culture log');
  research.onclick = () => showCultureLog(ctx, open);
  track.append(trackLabel, select, mark, photos, papers, research, contract);
  const record = element('section', 'field-record');
  record.id = 'clipboard-record';
  record.setAttribute('aria-labelledby', 'clipboard-contact');
  const contact = element('h3', 'field-heading');
  contact.id = 'clipboard-contact';
  const status = element('p', 'field-status');
  status.id = 'clipboard-status';
  const position = element('p', 'field-position');
  position.id = 'clipboard-bearing';
  const note = element('p', 'field-description');
  const openPage = fieldButton('open-recovered-page', 'Read the pilot’s page');
  openPage.hidden = true;
  openPage.onclick = () => showRecoveredPage(ctx, open);
  const fieldHint = element('p', 'field-description');
  fieldHint.hidden = true;
  record.append(contact, status, position, note, fieldHint, openPage);

  const notes = element('div', 'field-annotation');
  const label = element('label', 'field-heading', 'Field notes');
  label.htmlFor = 'field-notes';
  const pad = element('textarea', 'field-notepad');
  pad.id = 'field-notes';
  pad.rows = 4;
  pad.maxLength = MAX_FIELD_NOTES;
  pad.placeholder = 'Write a note for this journey…';
  pad.addEventListener('input', () => {
    if (ctx.fieldLog) ctx.fieldLog.notes = pad.value.slice(0, MAX_FIELD_NOTES);
  });
  notes.append(label, pad);
  const lower = element('div', 'field-entries');
  lower.append(record, notes);
  const pinRecord = element('section', 'field-entries');
  pinRecord.id = 'waypoint-editor';
  pinRecord.hidden = true;
  const pinDetails = element('div', 'field-record');
  const nameLabel = element('label', 'field-heading', 'Waypoint name');
  nameLabel.htmlFor = 'waypoint-name';
  const name = element('input', 'field-name');
  name.id = 'waypoint-name';
  name.maxLength = MAX_WAYPOINT_NAME;
  const pinBearing = element('p', 'field-position');
  pinBearing.id = 'waypoint-bearing';
  const remove = fieldButton('delete-waypoint', 'Delete waypoint');
  const confirm = fieldButton('confirm-delete-waypoint', 'Confirm delete');
  const cancel = fieldButton('cancel-delete-waypoint', 'Cancel');
  const removePrompt = element('div', 'field-delete');
  removePrompt.hidden = true;
  removePrompt.append(confirm, cancel);
  const harvest = element('p', 'field-position');
  harvest.id = 'waypoint-last-harvest';
  harvest.hidden = true;
  pinDetails.append(nameLabel, name, pinBearing, harvest, remove, removePrompt);
  const pinNotes = element('div', 'field-annotation');
  const pinNotesLabel = element('label', 'field-heading', 'Waypoint notes');
  pinNotesLabel.htmlFor = 'waypoint-notes';
  const pinPad = element('textarea', 'field-notepad');
  pinPad.id = 'waypoint-notes';
  pinPad.rows = 4;
  pinPad.maxLength = MAX_WAYPOINT_NOTES;
  pinPad.placeholder = 'What did you find here?';
  pinNotes.append(pinNotesLabel, pinPad);
  pinRecord.append(pinDetails, pinNotes);
  page.append(chart, track, lower, pinRecord);

  function pinOptionLabel(pin: WaypointPin) {
    return `${pin.id} · ${pin.name}`;
  }

  function refreshOptions() {
    while (select.options.length > 2) select.remove(2);
    for (const id of availableSites(ctx.fieldLog)) {
      if (id !== 'oasis') select.add(new Option(sites[id].name, id));
    }
    const pins = ctx.fieldLog?.pins ?? [];
    for (const pin of pins) select.add(new Option(pinOptionLabel(pin), pinTarget(pin.id)));
    mark.disabled = pins.length >= MAX_WAYPOINTS;
    mark.textContent = mark.disabled ? '12 waypoints marked' : 'Mark here';
  }

  function confirmRemoval(show: boolean) {
    remove.hidden = show;
    removePrompt.hidden = !show;
  }

  function updateSelection() {
    const pin = trackedPin(ctx.fieldLog);
    lower.hidden = !!pin;
    pinRecord.hidden = !pin;
    if (pin) {
      name.value = pin.name;
      pinPad.value = pin.notes;
    }
    confirmRemoval(false);
    refresh();
    redraw();
    ctx.render();
  }

  function addPin(point: PointToMark) {
    const state = ctx.fieldLog;
    if (!state) return false;
    const pins = state.pins ??= [];
    if (pins.length >= MAX_WAYPOINTS) return false;
    let id = 1;
    while (pins.some(pin => pin.id === id)) id++;
    const nearest = nearestWell(point.x, point.z);
    const well = sites[nearest];
    const wellId = point.wellId === undefined && Math.hypot(well.x - point.x, well.z - point.z) <= well.radius
      ? nearest : point.wellId;
    pins.push({ id, x: point.x, z: point.z, name: (point.name ?? `Waypoint ${id}`).slice(0, MAX_WAYPOINT_NAME),
      notes: (point.notes ?? '').slice(0, MAX_WAYPOINT_NOTES), ...(wellId ? { wellId } : {}) });
    state.waypoint = pinTarget(id);
    refreshOptions();
    updateSelection();
    return true;
  }

  function focusName() {
    name.focus();
    name.select();
  }
  mark.onclick = () => {
    if (addPin(ctx.waypointPosition?.() ?? ctx.pose)) focusName();
  };

  name.oninput = () => {
    const pin = trackedPin(ctx.fieldLog);
    if (!pin) return;
    pin.name = name.value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_WAYPOINT_NAME) || `Waypoint ${pin.id}`;
    select.selectedOptions[0].text = pinOptionLabel(pin);
    redraw();
  };
  name.onchange = () => {
    const pin = trackedPin(ctx.fieldLog);
    if (pin) name.value = pin.name;
    ctx.render();
  };
  pinPad.oninput = () => {
    const pin = trackedPin(ctx.fieldLog);
    if (pin) pin.notes = pinPad.value.slice(0, MAX_WAYPOINT_NOTES);
  };
  remove.onclick = () => { confirmRemoval(true); cancel.focus(); };
  cancel.onclick = () => { confirmRemoval(false); remove.focus(); };
  confirm.onclick = () => {
    const state = ctx.fieldLog;
    const pin = trackedPin(state);
    if (!state?.pins || !pin) return;
    state.pins = state.pins.filter(entry => entry.id !== pin.id);
    state.waypoint = 'off';
    refreshOptions();
    updateSelection();
    select.focus();
  };

  function refresh() {
    const state = ctx.fieldLog;
    if (!state) return;
    const { pose } = ctx;
    const waypoint = state.waypoint ?? 'contact';
    const showContact = contactKnown(state);
    if (showContact) {
      if (!contactOption.parentElement) select.add(contactOption);
      // Replacing even identical option text can reopen the native mobile picker.
      const label = contactName(state.seen);
      if (contactOption.text !== label) contactOption.text = label;
    }
    if (select.value !== waypoint) select.value = waypoint;
    const pin = trackedPin(state);
    if (pin) {
      const reading = waypointReading(pose, pin, false, true);
      if (pinBearing.textContent !== reading) pinBearing.textContent = reading;
      const last = pin.wellId ? state.chapter?.harvests?.[pin.wellId] : undefined;
      harvest.hidden = !last;
      if (last) {
        const minutes = Math.floor(Math.max(0, (state.journeySeconds ?? 0) - last.at) / 60);
        const vat = sites[pin.wellId!].kind === 'worm' ? 'Black' : 'Red';
        const text = `Last harvest ${minutes < 1 ? 'just now' : minutes + ' min ago'} · ${vat} vat · ${last.count} loads`;
        if (harvest.textContent !== text) harvest.textContent = text;
      }
    }
    const ridge = waypoint === 'ridge' && state.recovered;
    const site = Object.hasOwn(sites, waypoint) ? sites[waypoint as SiteId] : undefined;
    record.hidden = !site && (waypoint !== 'contact' || !showContact);
    if (record.hidden) return;
    const positionText = waypointReading(pose, targetFor(state)!, !site && !state.seen);
    if (position.textContent !== positionText) position.textContent = positionText;
    const phase = state.recovered ? 'recovered' : state.approachShown ? 'surveyed' : state.seen ? 'seen' : 'signal';
    const filed = site && state.chapter?.papers.includes(waypoint as SiteId);
    if (__GAME__) {
      const next = !site && (state.recovered || state.approachShown) ? wreckEquipmentNote(state)
        : site === sites.oasis && !state.seen && !filed
          ? (state.relayReceived ? 'Smoke reported. Track Possible contact to investigate, or keep your Sirocco bearing.'
            : 'Use Walk / Park to move. Steer with the wheel and set your pace with the throttle.')
          : '';
      if (fieldHint.textContent !== next) fieldHint.textContent = next;
      fieldHint.hidden = !next;
    }
    const recordSite = site ? waypoint + (filed ? '-filed' : '') : 'wreck';
    if (record.dataset.state !== phase || record.dataset.site !== recordSite) {
      record.dataset.state = phase;
      record.dataset.site = recordSite;
      contact.textContent = site?.name ?? (state.seen ? 'Buried Walker' : 'Possible contact');
      status.textContent = filed ? 'Paper on file' : ridge ? 'From the pilot’s log' : site ? 'On survey chart' : state.recovered
        ? 'Recorded' + (state.recoveredHour === undefined ? '' : ' · ' + dialTime(state.recoveredHour))
        : state.approachShown ? 'Survey complete'
        : state.seen
          ? 'Sighted' + (state.seenHour === undefined ? '' : ' · ' + dialTime(state.seenHour))
          : 'Unconfirmed';
      note.textContent = filed ? 'Read the original in Filed papers.'
        : site === sites.oasis ? (__GAME__
          ? 'Steer until the target mark is at the top of the gyro. At Sirocco, find the intake log at the little pump on the near shore.'
          : 'The intake log is on the workbench by the little pump on the near shore.')
        : ridge ? 'The pilot drew three red flowers growing in the lee of the ridge.'
        : site === sites.archive ? 'Look for the original boundary sheet at the survey archive.'
        : site?.lead ? 'Look for the field paper and add its lead to the chart.'
        : site ? '' : state.recovered ? 'Survey Walker 17. The pilot’s last page is clipped here.'
        : state.approachShown ? (__GAME__
          ? 'Park and stabilize. Open the side hatch and take the stairs to the exposed cab. Inspect the wreck for the pilot’s page and look for blue glass.'
          : 'Stabilize near the wreck. Leave by the side hatch and look for the pilot’s page in the exposed cab.')
        : state.seen ? surveyGuidance
          : __GAME__ ? 'An unconfirmed contact off the survey route. Track it on the gyro and look for the smoke. Or stay on course for Sirocco.'
          : 'An angular shape off the crossing route. An old survey mark ends nearby.';
      openPage.hidden = !state.recovered;
    }
  }

  function open() {
    if (ctx.fieldLog) pad.value = ctx.fieldLog.notes;
    refreshOptions();
    ctx.panel('Survey clipboard', board);
    updateSelection();
  }
  return {
    open, refresh,
    markWaypoint(point: PointToMark) {
      if (!addPin(point)) return false;
      open();
      focusName();
      return true;
    },
  };
}

function showContract(ctx: Voyage, back: () => void) {
  const { board, page } = fieldBoard('contract-page');
  page.append(
    element('h3', 'field-report-title', 'Basin survey contract'),
    element('p', 'field-report-copy', 'Survey from the landing zone to Sirocco Oasis. Update the basin chart, verify surface water and advise on the next settlement window.'),
    element('p', 'field-report-copy', 'Do not stray from your course. All observations are company property under your original NDA.'),
  );
  const log = ctx.fieldLog;
  page.classList.add('contract-carbon');
  page.prepend(element('p', 'field-status contract-copy', 'Tyrell Corporation · Carbon copy'));
  if (__GAME__ && !log?.recovered && (!log || !reportReady(log))) {
    page.append(element('h4', 'field-heading', 'X19 operating notes'),
      element('p', 'field-report-copy', 'In the pilot seat, use Walk / Park to start and stop. Steer with the wheel and set your pace with the throttle. Match the gyro’s target mark to the top of the dial.'),
      element('p', 'field-report-copy', 'To go outside, park and stabilize, then open the side hatch. Close the hatch and release the stabilizers before driving again.'));
  }
  if (log?.relayReceived) {
    page.append(element('p', 'field-report-copy contract-relay',
      '“Survey Control. Please disregard the smoke plume at bearing zero two five from the landing zone. Straying off course may result in early retrieval and termination.”'));
  }
  if (log?.chapter?.papers.includes('oasis')) {
    const contract = __GAME__ ? contractState(log) : 'active';
    const papers = log.chapter.papers.map(id => sites[id].name);
    if (log.recovered) papers.unshift('Walker 17');
    const status = contract === 'quarantine' ? 'Tyrell · Quarantine ordered'
      : contract === 'suspended' ? 'Contract suspended · Enforcement dispatched'
      : contract === 'authorized' ? 'Contract fulfilled · Retrieval authorized'
      : 'Sirocco intake verified · Field report ready';
    page.append(element('p', 'field-status', status),
      element('h4', 'field-heading', 'Papers enclosed'),
      element('p', 'field-report-copy', papers.join(' · ')));
    if (log.notes.trim()) page.append(element('h4', 'field-heading', 'Surveyor’s notes'),
      element('p', 'field-report-copy', log.notes));
    if (__GAME__) {
      if (contract === 'active') {
        page.append(element('p', 'field-report-copy', 'At Sirocco, use Orders on the rear monitor to transmit the report. You can continue exploring afterward.'));
      } else if (contract === 'authorized') {
        page.append(element('p', 'field-report-copy', 'Settlement window approved. Retrieval available on request. You may stay with your Walker and continue exploring.'));
      } else if (log.contractFulfilled) {
        page.append(element('p', 'field-report-copy', 'Previous retrieval authorization withdrawn.'));
      }
      if (contract !== 'quarantine') {
        page.append(element('p', 'field-description', 'Check the Culture log for follow-up work with the basin specimens.'));
      }
    } else {
      page.append(element('p', 'field-report-copy', 'Report held for transmission. Keep the Walker at your disposal and continue the survey at your discretion.'));
    }
  } else {
    page.append(element('p', 'field-status', 'Filed by Survey Control · Basin division'));
  }
  const button = fieldButton('back-from-contract', 'Back to clipboard');
  button.onclick = back;
  page.append(button);
  ctx.panel('Survey contract', board);
}

function showFiledPapers(ctx: Voyage, back: () => void) {
  const { board, page } = fieldBoard('filed-papers');
  const log = ctx.fieldLog;
  const papers = log?.chapter?.papers ?? [];
  page.append(element('h3', 'field-report-title', 'Filed papers'));
  if (log?.recovered) {
    const pageButton = fieldButton('filed-pilot-page', 'Walker 17 · Pilot’s page');
    pageButton.onclick = () => showRecoveredPage(ctx, () => showFiledPapers(ctx, back));
    page.append(pageButton);
  }
  const labRecords = [
    log?.labPhoto && { name: 'Lab 7 · Team photograph', notes: [labPhotoInscription] },
    log?.labShutdown && { name: 'Lab 7 · Shutdown record', notes: labShutdownNotes },
    log?.graftSeen && { name: 'Lab 7 · Project Graft', notes: [graftObservation] },
  ].filter(record => !!record);
  if (!log?.recovered && !papers.length && !labRecords.length) {
    page.append(element('p', 'field-report-copy', 'File papers you find on the crossing to read them here.'));
  }
  for (const id of papers) {
    const report = element('article', 'field-paper-record');
    const site = sites[id];
    const at = log?.chapter?.paperTimes?.[id];
    report.append(
      element('h4', 'field-heading', site.name),
      element('p', 'field-status', at === undefined ? 'Filed' : `Filed · minute ${Math.floor(at / 60)}`),
      element('p', 'field-report-copy', site.note),
    );
    if (site.lead) {
      const lead = sites[site.lead];
      const track = fieldButton('track-lead-' + id, 'Track ' + lead.name);
      track.onclick = () => { if (ctx.fieldLog && site.lead) ctx.fieldLog.waypoint = site.lead; back(); };
      report.append(track);
    }
    page.append(report);
  }
  for (const record of labRecords) {
    const report = element('article', 'field-paper-record');
    report.append(element('h4', 'field-heading', record.name),
      ...record.notes.map(line => element('p', 'field-report-copy', line)));
    page.append(report);
  }
  const button = fieldButton('back-from-papers', 'Back to clipboard');
  button.onclick = back;
  page.append(button);
  ctx.panel('Field papers', board);
}

function showCultureLog(ctx: Voyage, back: () => void) {
  const { board, page } = fieldBoard('culture-log');
  const log = ctx.fieldLog;
  const culture = log?.chapter?.culture;
  const tree = element('div', 'culture-tree');
  for (const kind of ['flower', 'worm'] as const) {
    const observed = culture?.[kind];
    const name = kind === 'flower' ? 'Blood blossom' : 'Worm';
    const observation = kind === 'flower' ? 'Red stain spread through dry sand.' : 'A dark filament threaded through the sand.';
    const branch = element('section', 'culture-branch');
    branch.dataset.observed = String(!!observed);
    branch.dataset.specimen = kind;
    branch.append(
      element('h4', 'field-heading', name),
      element('p', 'field-description', observed ? observation
        : log?.samples?.includes(kind) ? 'Examine its dish at the cabin bench.' : 'Specimen needed.'),
    );
    tree.append(branch);
  }
  const result = element('section', 'culture-result');
  result.id = 'combined-culture';
  result.dataset.growth = String(!!culture?.shoot);
  result.append(
    element('h4', 'field-heading', 'Combined culture'),
    element('p', 'field-description', culture?.shoot ? 'One green shoot in the sand.'
      : culture?.flower && culture.worm ? 'Calibrate the bench with Resonance.' : 'Compare both observations first.'),
  );
  if (culture?.shoot && log) {
    const status = element('p', 'field-status', propagationStatus(log));
    status.id = 'propagation-status';
    const { flower, worm } = vatTotals(log);
    const vats = element('p', 'field-description', `Available loads · Red ${flower} · Black ${worm}`);
    vats.id = 'propagation-vats';
    result.append(element('h4', 'field-heading', 'Propagation'), status, vats);
    result.append(element('p', 'field-description', propagationPauseReason(log)
      ? 'Planting resumes when both vats have a load.'
      : isPropagationEnabled(log) ? 'Each pair powers 480 steps on clear sand. Empty vats won’t interrupt a charge already in use.'
        : 'Use Propagation in Resonance to start planting.'));
    const sketch = element('canvas', 'culture-sketch');
    sketch.width = 132;
    sketch.height = 94;
    sketch.setAttribute('aria-hidden', 'true');
    const brush = sketch.getContext('2d')!;
    brush.strokeStyle = '#536444';
    brush.lineWidth = 2;
    brush.lineCap = 'round';
    brush.beginPath();
    brush.moveTo(71, 74);
    brush.quadraticCurveTo(64, 55, 69, 41);
    brush.quadraticCurveTo(63, 14, 35, 13);
    brush.quadraticCurveTo(42, 42, 69, 41);
    brush.quadraticCurveTo(75, 12, 104, 9);
    brush.quadraticCurveTo(100, 35, 69, 41);
    brush.stroke();
    brush.lineWidth = 1;
    brush.beginPath();
    brush.moveTo(49, 25);
    brush.lineTo(68, 39);
    brush.lineTo(90, 21);
    brush.stroke();
    brush.strokeStyle = '#875c3f';
    brush.beginPath();
    brush.ellipse(69, 73, 43, 10, -.025, 0, Math.PI * 2);
    brush.moveTo(26, 73);
    brush.quadraticCurveTo(28, 93, 71, 90);
    brush.quadraticCurveTo(106, 89, 112, 72);
    brush.stroke();
    result.append(sketch);
  }
  tree.append(result);
  if (__GAME__ && log && (reportReady(log) || culture?.shoot)) {
    const agricultural = element('section', 'culture-result');
    agricultural.dataset.growth = String(gardenerReady(log));
    agricultural.id = 'gardener-research';
    agricultural.append(
      element('h4', 'field-heading', 'Agricultural trials · C6-41'),
      ...(culture?.intakeCompared ? [element('p', 'field-description', intakeObservation)] : []),
      element('p', 'field-status', culture?.gardenerFrom !== undefined ? 'Cultivation system online'
        : gardenerNextStep(log) || 'Install the cultivation array at the culture bench.'),
      ...(culture?.gardenerFrom !== undefined
        ? [element('p', 'field-description', 'Use Propagation to plant. Review the transmission at the culture bench.')]
        : []),
    );
    tree.append(agricultural);
  }
  if (__GAME__ && log && hasGraftEvidence(log)) {
    const restricted = element('section', 'culture-result');
    restricted.id = 'graft-research';
    restricted.append(
      element('h4', 'field-heading', 'Restricted trials · Project Graft'),
      element('p', 'field-status', log.grafted ? 'Neural coupling complete'
        : graftNextStep(log) || 'Neural coupling sequence recovered · Available at the culture bench'),
    );
    tree.append(restricted);
  }
  const button = fieldButton('back-from-culture', 'Back to clipboard');
  button.onclick = back;
  page.append(element('h3', 'field-report-title', 'Culture log'), tree, button);
  ctx.panel('Culture log', board);
}

// A pressed specimen reproduced in brown ink and the pilot’s faded red pencil.
function specimen() {
  const canvas = element('canvas', 'field-specimen');
  canvas.width = 180;
  canvas.height = 228;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'The pilot’s sketch of three dark red desert flowers');
  const brush = canvas.getContext('2d')!;
  brush.strokeStyle = '#5e5237';
  brush.lineWidth = 1.6;
  brush.lineCap = 'round';
  const stems = [[45, 65], [110, 37], [140, 103]];
  for (const [x, y] of stems) {
    brush.beginPath();
    brush.moveTo(92, 173);
    brush.bezierCurveTo(72, 137, x + 2, y + 58, x, y);
    brush.stroke();
    for (const side of [-1, 1]) {
      const baseX = x * .62 + 92 * .38;
      const baseY = y * .62 + 173 * .38;
      brush.beginPath();
      brush.moveTo(baseX, baseY + side * 8);
      brush.quadraticCurveTo(baseX + side * 25, baseY - 18, baseX + side * 35, baseY - 12);
      brush.quadraticCurveTo(baseX + side * 30, baseY + 1, baseX, baseY + side * 8);
      brush.stroke();
    }
    brush.save();
    brush.translate(x, y);
    brush.strokeStyle = '#7d4532';
    for (let petal = 0; petal < 6; petal++) {
      brush.rotate(Math.PI / 3);
      brush.beginPath();
      brush.moveTo(0, 3);
      brush.bezierCurveTo(-6, -6, -9, -14, -2, -18);
      brush.bezierCurveTo(5, -24, 10, -7, 0, 3);
      brush.fillStyle = petal % 2 === 0 ? '#8c3c34ab' : '#a3584799';
      brush.fill();
      brush.stroke();
    }
    brush.fillStyle = '#392a20';
    brush.beginPath();
    brush.arc(0, 0, 3.5, 0, Math.PI * 2);
    brush.fill();
    brush.restore();
  }
  brush.rotate(-.05);
  brush.font = 'italic 15px Georgia';
  brush.fillStyle = '#754433';
  brush.fillText('colour from memory', 21, 207);
  return canvas;
}

export function showRecoveredPage(ctx: Voyage, back?: () => void) {
  const { board, page } = fieldBoard('recovered-page');
  const header = element('header', 'field-report-header');
  header.append(
    element('p', 'field-status', 'Recovered pilot’s page'),
    element('h3', 'field-report-title', 'Survey Walker 17'),
  );
  const entry = element('div', 'field-report-entry');
  const [time, ...entries] = walker17Log;
  entry.append(
    element('p', 'field-report-time', time),
    ...entries.map(line => element('p', 'field-report-copy', line)),
  );
  const body = element('div', 'field-report-body');
  body.append(entry, specimen());
  page.append(header, body);
  if (ctx.fieldLog?.recovered) {
    const track = fieldButton('track-white-ridge', 'Track white ridge');
    const bearing = String(bearingTo(ctx.pose, WHITE_RIDGE)).padStart(3, '0');
    const route = element('div', 'field-track');
    route.append(element('span', 'field-position', `White ridge · BRG ${bearing}°`), track);
    track.onclick = () => {
      ctx.fieldLog!.waypoint = 'ridge';
      track.textContent = 'Tracking white ridge';
      track.setAttribute('aria-pressed', 'true');
      ctx.render();
    };
    track.setAttribute('aria-pressed', String(ctx.fieldLog.waypoint === 'ridge'));
    if (ctx.fieldLog.waypoint === 'ridge') track.textContent = 'Tracking white ridge';
    const reverse = fieldButton('turn-pilot-page', 'Read reverse');
    reverse.onclick = () => showPilotReverse(ctx, back);
    route.append(reverse);
    page.append(route);
    if (__GAME__) {
      const log = ctx.fieldLog;
      const guidance = [wreckEquipmentNote(log),
        !log.samples?.includes('glass') ? 'Inspect the blue glass nearby to take a specimen for the cabin cabinet.' : '']
        .filter(Boolean).join(' ');
      if (guidance) page.append(element('p', 'field-description', guidance));
    }
  }
  if (back) {
    const button = element('button', 'field-button', 'Back to clipboard');
    button.type = 'button';
    button.onclick = back;
    page.append(button);
  }
  ctx.panel('Pilot’s last log', board);
  ctx.render();
}

function showPilotReverse(ctx: Voyage, back?: () => void) {
  if (!ctx.fieldLog?.recovered) return;
  chapterFor(ctx.fieldLog).pumpLead = true;
  const { board, page } = fieldBoard('pilot-page-reverse');
  const pump = sites.pump;
  const bearing = String(bearingTo(ctx.pose, pump)).padStart(3, '0');
  page.append(
    element('p', 'field-status', 'Reverse of the pilot’s page'),
    element('h3', 'field-report-title', pump.name),
    element('p', 'field-report-copy', walker17Reverse),
    element('p', 'field-position', `BRG ${bearing}° · ${Math.round(Math.hypot(ctx.pose.x - pump.x, ctx.pose.z - pump.z) * 1.5)} m`),
  );
  const track = fieldButton('track-pump-house', 'Track Pump House Six');
  track.onclick = () => {
    if (!ctx.fieldLog) return;
    ctx.fieldLog.waypoint = 'pump';
    track.textContent = 'Tracking Pump House Six';
    track.setAttribute('aria-pressed', 'true');
    ctx.render();
  };
  const front = fieldButton('pilot-page-front', 'Read front');
  front.onclick = () => showRecoveredPage(ctx, back);
  const actions = element('div', 'field-track');
  actions.append(track, front);
  page.append(actions);
  if (back) {
    const returnToClipboard = fieldButton('back-to-clipboard', 'Back to clipboard');
    returnToClipboard.onclick = back;
    actions.append(returnToClipboard);
  }
  ctx.panel('Pilot’s last log', board);
  ctx.render();
}
