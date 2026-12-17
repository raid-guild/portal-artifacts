import {
  surveyGuidance, bearingTo, contactName, contactPoint, isWaypoint, trackedPin, pinTarget,
  WHITE_RIDGE, MAX_FIELD_NOTES, MAX_WAYPOINT_NAME, MAX_WAYPOINT_NOTES, MAX_WAYPOINTS, type WaypointPin,
} from './discovery';
import { dialTime, type Voyage } from './voyage';
import { openPhotoAlbum } from './photos';
import './clipboard.css';

type Project = (value: number) => number;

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
  context.font = 'bold 10px Georgia';
  context.textAlign = 'center';
  context.fillText(contactName(sighted), x, y - 13);
  context.restore();
}

function fieldButton(id: string, label: string) {
  const button = element('button', 'field-button', label);
  button.type = 'button';
  button.id = id;
  return button;
}

export function createClipboard(ctx: Voyage, chart: HTMLElement, redraw: () => void) {
  const { board, page } = fieldBoard('clipboard');
  const track = element('div', 'field-track');
  const trackLabel = element('label', '', 'Track on gyro');
  trackLabel.htmlFor = 'track-waypoint';
  const select = element('select', 'field-waypoint');
  select.id = 'track-waypoint';
  const contactOption = new Option(contactName(false), 'contact');
  select.add(contactOption);
  select.add(new Option('Sirocco Oasis', 'oasis'));
  select.add(new Option('Off', 'off'));
  select.onchange = () => {
    if (ctx.fieldLog && isWaypoint(select.value, ctx.fieldLog.pins)) {
      ctx.fieldLog.waypoint = select.value;
      updateSelection();
    }
  };
  const mark = fieldButton('mark-waypoint', 'Mark here');
  const photos = fieldButton('photo-journal', 'Photos');
  photos.onclick = () => openPhotoAlbum(ctx, open, addPin);
  track.append(trackLabel, select, mark, photos);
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
  record.append(contact, status, position, note, openPage);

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
  pinDetails.append(nameLabel, name, pinBearing, remove, removePrompt);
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
    while (select.options.length > 3) select.remove(3);
    if (ctx.fieldLog?.recovered) select.add(new Option('White ridge', 'ridge'));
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

  function addPin(point: { x: number; z: number; name?: string; notes?: string }) {
    const state = ctx.fieldLog;
    if (!state) return false;
    const pins = state.pins ??= [];
    if (pins.length >= MAX_WAYPOINTS) return false;
    let id = 1;
    while (pins.some(pin => pin.id === id)) id++;
    pins.push({ id, x: point.x, z: point.z, name: point.name ?? `Waypoint ${id}`,
      notes: (point.notes ?? '').slice(0, MAX_WAYPOINT_NOTES) });
    state.waypoint = pinTarget(id);
    refreshOptions();
    updateSelection();
    return true;
  }

  mark.onclick = () => {
    if (!addPin(ctx.waypointPosition?.() ?? ctx.pose)) return;
    name.focus();
    name.select();
  };

  name.oninput = () => {
    const pin = trackedPin(ctx.fieldLog);
    if (!pin) return;
    pin.name = name.value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_WAYPOINT_NAME) || `Waypoint ${pin.id}`;
    select.selectedOptions[0].text = pinOptionLabel(pin);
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
    if (select.value !== waypoint) select.value = waypoint;
    const pin = trackedPin(state);
    if (pin) {
      const range = Math.round(Math.hypot(pin.x - pose.x, pin.z - pose.z) * 1.5);
      const bearing = String(bearingTo(pose, pin)).padStart(3, '0');
      const reading = range === 0 ? 'At this waypoint' : `BRG ${bearing}°  ·  ${range} m`;
      if (pinBearing.textContent !== reading) pinBearing.textContent = reading;
    }
    const ridge = waypoint === 'ridge' && state.recovered;
    const point = ridge ? WHITE_RIDGE : contactPoint(state.seen);
    const range = Math.hypot(point.x - pose.x, point.z - pose.z) * 1.5;
    const approximate = !ridge && !state.seen;
    const meters = approximate ? Math.round(range / 10) * 10 : Math.round(range);
    const bearing = String(bearingTo(pose, point)).padStart(3, '0');
    const positionText = `BRG ${bearing}°  ·  ${approximate ? '~' : ''}${meters} m`;
    if (position.textContent !== positionText) position.textContent = positionText;
    const phase = state.recovered ? 'recovered' : state.approachShown ? 'surveyed' : state.seen ? 'seen' : 'signal';
    const recordSite = ridge ? 'ridge' : 'wreck';
    if (record.dataset.state !== phase || record.dataset.site !== recordSite) {
      record.dataset.state = phase;
      record.dataset.site = recordSite;
      contactOption.text = contactName(state.seen);
      contact.textContent = ridge ? 'White ridge' : state.seen ? 'Buried Walker' : 'Possible contact';
      status.textContent = ridge ? 'From the pilot’s log' : state.recovered
        ? 'Recorded' + (state.recoveredHour === undefined ? '' : ' · ' + dialTime(state.recoveredHour))
        : state.approachShown ? 'Survey complete'
        : state.seen
          ? 'Sighted' + (state.seenHour === undefined ? '' : ' · ' + dialTime(state.seenHour))
          : 'Unconfirmed';
      note.textContent = ridge ? 'The pilot drew three red flowers growing in the lee of the ridge.'
        : state.recovered ? 'Survey Walker 17. The pilot’s last page is clipped here.'
        : state.approachShown ? 'Stabilize near the wreck. Leave by the side hatch and look for the pilot’s page in the exposed cab.'
        : state.seen ? surveyGuidance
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
  return { open, refresh };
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
  entry.append(
    element('p', 'field-report-time', '04:17 · Wind east'),
    element('p', 'field-report-copy', 'Woke before the wind. The port leg is still set hard and the glass won’t lift. Shut the fuel off. The ticking went on for a while.'),
    element('p', 'field-report-copy', 'There were blood-red flowers in the lee of the white ridge. The chart calls this ground barren. I drew three before the sand covered the rest.'),
    element('p', 'field-report-copy', 'If anyone finds this, look in the lee.'),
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
    page.append(route);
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
