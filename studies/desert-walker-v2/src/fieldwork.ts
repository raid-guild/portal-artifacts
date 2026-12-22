import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { chapterFor, fixedSiteIds, sites, type SiteId, type WellId } from './chapter';
import { condition, fault, repair } from './condition';
import { isPropagationEnabled, propagationPauseReason } from './culture';
import { bearingTo } from './discovery';
import { harvestRemaining, harvestTarget, nearbyBed, vatTotals } from './harvest';
import type { Action, Module, Voyage } from './voyage';
import photoSource from './lab-team.webp?url';
import { graftObservation, labPhotoInscription, labShutdownNotes } from './lab-evidence';
import { playLabRecording } from './lab-recording';
import { afternoonLink } from './afternoon-link';
import { fishingRodName } from './fishing-rod';
import './fieldwork.css';

const fieldReach = 4.5;
const restSeconds = 35;
const alertViews = new Set(['cockpit', 'deck', 'bunk', 'monitor', 'culture', 'service', 'porthole', 'hatch']);
type PropagationNotice = 'paused' | 'resumed' | 'stopped';

type Access = {
  blocked(): boolean;
  openBunkResonance(): void;
  persist(): boolean;
  duck?(volume: number): void;
  tap?(): void;
};

function element<K extends keyof HTMLElementTagNameMap>(tag: K, caption?: string) {
  const node = document.createElement(tag);
  if (caption) node.textContent = caption;
  return node;
}

function button(id: string, label: string, run: () => void) {
  const node = element('button', label);
  node.type = 'button';
  node.id = id;
  node.onclick = run;
  return node;
}

function mountCabinHardware(model: THREE.Object3D) {
  const steel = new THREE.MeshStandardMaterial({ color: '#302b25', roughness: .68, metalness: .38 });
  const rim = new THREE.MeshStandardMaterial({ color: '#a78258', roughness: .48, metalness: .53 });
  const basin = new THREE.Group();
  basin.name = 'Harvester and collection vats';
  basin.position.set(1.73, 3.08, -.89);
  basin.visible = false;
  model.add(basin);

  function part(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
    const obj = new THREE.Mesh(geometry, material);
    obj.position.set(x, y, z);
    parent.add(obj);
    return obj;
  }
  // Share the stationary clamps and brackets across both vats. The glass,
  // counters and agitated contents still update independently.
  const brackets: THREE.BufferGeometry[] = [new THREE.BoxGeometry(.50,.046,.245).translate(0,-.024,0)];
  const rims: THREE.BufferGeometry[] = [];
  const samples = (['flower', 'worm'] as const).map((material, index) => {
    const x = index === 0 ? -.128 : .128;
    const color = index === 0 ? '#9b2831' : '#201e23';
    const shell = new THREE.MeshStandardMaterial({ color: '#a4a49a', roughness: .28, transparent: true, opacity: .33, depthWrite: false });
    part(basin, new THREE.CylinderGeometry(.097, .097, .28, 14, 1, true), shell, x, .142, 0).renderOrder = 3;
    for (const y of [.007, .278]) {
      rims.push(new THREE.CylinderGeometry(.113,.113,.027,14).translate(x,y,0));
    }
    brackets.push(new THREE.CylinderGeometry(.016,.016,.062,9).translate(x,.315,0));
    const fluid = part(basin, new THREE.CylinderGeometry(.088, .088, .22, 14), new THREE.MeshStandardMaterial({ color, roughness: .34 }), x, .104, 0);
    const ribbon = part(basin, new THREE.TorusGeometry(.068, .009, 5, 20, Math.PI * 1.5),
      new THREE.MeshBasicMaterial({ color: index === 0 ? '#dc7480' : '#92938c' }), x, .210, 0);
    ribbon.rotation.x = Math.PI / 2;

    // A mechanical totalizer faces the aisle.
    const plate = document.createElement('canvas');
    plate.width = 128;
    plate.height = 48;
    const ink = plate.getContext('2d')!;
    const texture = new THREE.CanvasTexture(plate);
    texture.colorSpace = THREE.SRGBColorSpace;
    part(basin, new THREE.PlaneGeometry(.169, .058), new THREE.MeshBasicMaterial({ map: texture }), x, .032, .104);
    let previous = -1;
    return (count: number, agitation: number, time: number) => {
      fluid.visible = count > 0;
      fluid.scale.y = .74 + agitation * .22;
      ribbon.visible = count > 0 && agitation > 0;
      ribbon.rotateZ(agitation * .013);
      ribbon.scale.setScalar(.90 + Math.sin(time * 7) * .11);
      if (count === previous) return;
      previous = count;
      ink.fillStyle = '#262119';
      ink.fillRect(0, 0, 128, 48);
      ink.fillStyle = '#e5bd87';
      const countText = String(count).padStart(3, '0');
      ink.font = `bold ${countText.length > 8 ? 12 : 23}px monospace`;
      ink.textAlign = 'center';
      ink.fillText(countText, 64, 24, 120);
      ink.font = '12px monospace';
      ink.fillText(material === 'flower' ? 'RED' : 'BLACK', 64, 41);
      texture.needsUpdate = true;
    };
  });

  part(basin, mergeGeometries(rims)!, rim, 0, 0, 0);
  part(basin, mergeGeometries(brackets)!, steel, 0, 0, 0);
  for (const piece of [...brackets, ...rims]) piece.dispose();
  const mount = new THREE.Group();
  mount.name = 'Resonance bunk dock';
  mount.position.set(1.57, 3.06, .41);
  model.add(mount);
  // The static dock, case and keys share one draw even when the camera
  // faces the Walker from the lab steps. Keep the luminous screen separate.
  const casing = [
    new THREE.BoxGeometry(.213, .05, .147),
    new THREE.BoxGeometry(.164, .038, .115).translate(0, .035, 0),
    ...[.043, .068].map(x => new THREE.CylinderGeometry(.008, .008, .004, 7).translate(x, .055, .02)),
  ];
  const finishes = [steel.color, new THREE.Color('#735a3e'), rim.color, rim.color];
  casing.forEach((piece, i) => {
    const colors = new THREE.BufferAttribute(new Float32Array(piece.getAttribute('position').count * 3), 3);
    const { r, g, b } = finishes[i];
    for (let j = 0; j < colors.count; j++) colors.setXYZ(j, r, g, b);
    piece.setAttribute('color', colors);
  });
  const handset = part(mount, mergeGeometries(casing)!,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .64, metalness: .33 }), 0, 0, 0);
  for (const piece of casing) piece.dispose();
  handset.name = 'Resonance handset';
  part(mount, new THREE.BoxGeometry(.092, .002, .057),
    new THREE.MeshBasicMaterial({ color: '#365e58' }), -.014, .055, 0);
  return { basin, mount, samples };
}

export function createFieldwork(ctx: Voyage, access: Access): Module & { openLabRecording(): void } {
  const { canvas, model, scene, camera } = ctx;
  const { basin, mount, samples } = mountCabinHardware(model);
  const world = new THREE.Vector3();
  const status = element('output');
  status.id = 'fieldwork-status';
  status.setAttribute('role', 'status');
  let statusAt = 0;
  let statusTimer: number | undefined;
  let churned: 'flower' | 'worm' | undefined;
  let churnAt = -Infinity;
  let restAt: number | undefined;
  let lastTickAt = -Infinity;
  let lastRest = -1;
  let lastPaper: SiteId | undefined;
  let vatReadout: Record<'flower' | 'worm', HTMLElement> | undefined;
  let lastVatTotals: ReturnType<typeof vatTotals> | undefined;
  let previousLoads: ReturnType<typeof vatTotals> | undefined;
  const announced = new Set<WellId>();
  let nextDetection = 0;
  let propagationState: 'off' | 'active' | 'paused' = 'off';
  let propagationAlert: { kind: PropagationNotice; text: string } | undefined;

  const read = button('field-paper', 'Read field paper', () => { if (lastPaper) readPaper(lastPaper); });
  const tool = button('field-tool', 'Inspect harvester', inspectTool);
  const bunk = button('bunk-recovery', 'Recovery', recover);
  const controls = element('div');
  controls.id = 'fieldwork-actions';
  controls.append(status, read, tool, bunk);
  canvas.parentElement!.append(controls);
  const papers = fixedSiteIds.filter(id => sites[id].note)
    .map(id => ({ id, anchor: scene.getObjectByName('Field paper ' + id) }));
  const harvester = scene.getObjectByName('Field harvester');
  const fishingRod = scene.getObjectByName(fishingRodName);
  const labObjects = {
    photo: scene.getObjectByName('Lab team photograph'),
    terminal: scene.getObjectByName('Lab recording terminal'),
    shutdown: scene.getObjectByName('Lab shutdown record'),
    graft: scene.getObjectByName('Graft remains'),
  };
  const graftPoint = scene.getObjectByName('Graft inspection point');


  function message(value: string, seconds = 4, anomaly?: WellId, propagation?: PropagationNotice) {
    if (anomaly) status.dataset.anomaly = anomaly;
    else delete status.dataset.anomaly;
    if (propagation) status.dataset.propagation = propagation;
    else delete status.dataset.propagation;
    status.textContent = value;
    statusAt = ctx.time + seconds;
    window.clearTimeout(statusTimer);
    // Parked gameplay may wait for input before rendering another frame.
    statusTimer = window.setTimeout(() => {
      statusAt = 0;
      status.hidden = true;
      delete status.dataset.anomaly;
      delete status.dataset.propagation;
    }, seconds * 1000);
  }

  function updatePropagationNotice(blocked: boolean) {
    const log = ctx.fieldLog;
    const enabled = !!log && isPropagationEnabled(log);
    const reason = log ? propagationPauseReason(log) : '';
    const state = !enabled ? 'off' : reason ? 'paused' : 'active';
    if (state !== propagationState) {
      if (state === 'paused') propagationAlert = { kind: 'paused', text: 'Propagation paused · ' + reason };
      else if (state === 'off') propagationAlert = { kind: 'stopped', text: 'Propagation stopped' };
      else if (propagationState === 'paused') propagationAlert = { kind: 'resumed', text: 'Propagation resumed' };
      else propagationAlert = undefined;
      propagationState = state;
    }
    if (state === 'paused' && propagationAlert?.kind === 'paused') propagationAlert.text = 'Propagation paused · ' + reason;
    if (blocked || !propagationAlert || (ctx.time < statusAt && !status.dataset.anomaly)) return;
    message(propagationAlert.text, 7, undefined, propagationAlert.kind);
    propagationAlert = undefined;
    access.tap?.();
  }

  function detectAnomaly() {
    // Retain an alert through small heading changes around the detection edge.
    for (const id of announced) {
      const bed = sites[id];
      if (Math.hypot(ctx.pose.x - bed.x, ctx.pose.z - bed.z) > 60) announced.delete(id);
    }
    if (ctx.time < nextDetection || ctx.time < statusAt) return;
    const log = ctx.fieldLog;
    const id = nearbyBed(log, ctx.pose);
    if (!id || announced.has(id)) return;
    const bed = sites[id];
    const kind = bed.kind === 'flower' ? 'Blood blossoms' : 'Black worm bed';
    const bearing = String(bearingTo(ctx.pose, bed)).padStart(3, '0');
    const distance = Math.round(Math.hypot(ctx.pose.x - bed.x, ctx.pose.z - bed.z) * 1.5);
    let guidance = '';
    if (log?.chapter?.harvester) {
      if (harvestRemaining(log, id) > 0) {
        guidance = ' · Regrowing';
      } else if (harvestTarget(log, ctx.pose, id) === id) {
        guidance = ctx.drive === 'parked' ? ' · Harvest in Resonance' : ' · Park to harvest in Resonance';
      } else {
        guidance = ' · Close in to harvest in Resonance';
      }
    }
    message(`Anomaly detected · ${kind} · ${bearing}° · ${distance} m${guidance}`, 7, id);
    nextDetection = ctx.time + 9;
    announced.add(id);
    access.tap?.();
  }

  function reach(anchor?: THREE.Object3D) {
    if (!anchor) return false;
    anchor.getWorldPosition(world);
    return camera.position.distanceToSquared(world) <= fieldReach ** 2;
  }


  function nearLab(anchor?: THREE.Object3D) {
    if (!anchor || canvas.dataset.camera !== 'outside' || canvas.dataset.droneRemote ||
        ctx.drive !== 'parked' || access.blocked()) return false;
    anchor.getWorldPosition(world);
    if (anchor === graftPoint) {
      // Visitors may come around either flank of the long, split hull.
      const local = anchor.parent!.worldToLocal(world.copy(camera.position));
      return Math.abs(local.y - 1.2) <= 1.1 &&
        Math.hypot(local.x - THREE.MathUtils.clamp(local.x, -4.5, 3.5), local.z + 16.38) <= 4.1;
    }
    return Math.abs(world.y - camera.position.y) <= 2.5 && camera.position.distanceToSquared(world) <= 3.6 ** 2;
  }

  function recordLab(flag: 'labPhoto' | 'labRecording' | 'labShutdown' | 'graftSeen') {
    const log = ctx.fieldLog;
    if (!log || log[flag]) return false;
    log[flag] = true;
    if (!access.persist()) message('Notebook updated. Export this journey to keep it.');
    return true;
  }

  function inspectPhoto() {
    if (!nearLab(labObjects.photo)) return;
    const page = element('article');
    page.className = 'lab-photo';
    page.id = 'lab-team-photo';
    const image = element('img');
    image.src = photoSource;
    image.alt = 'A researcher with goggles and a white streak in her hair raises a dish with a green shoot. Five colleagues and an X19 stand behind her.';
    const back = element('p', labPhotoInscription);
    back.className = 'lab-photo-inscription';
    back.hidden = true;
    const turn = button('lab-photo-turn', 'Turn photograph over', () => {
      const wasBack = !back.hidden;
      image.hidden = !wasBack;
      back.hidden = wasBack;
      turn.textContent = wasBack ? 'Turn photograph over' : 'View photograph';
      if (!wasBack) recordLab('labPhoto');
    });
    page.append(image, back, turn);
    ctx.panel('Lab 7 · Team photograph', page);
  }

  function inspectTerminal() {
    if (!nearLab(labObjects.terminal)) return;
    recordLab('labRecording');
    playLabRecording(ctx, access.duck);
  }

  function openLabRecording() {
    if (ctx.fieldLog?.labRecording && canvas.dataset.camera === 'monitor' && !access.blocked()) {
      playLabRecording(ctx, access.duck);
    }
  }

  function inspectShutdown() {
    const log = ctx.fieldLog;
    if (!log || !nearLab(labObjects.shutdown)) return;
    const page = element('article');
    page.className = 'field-note-sheet';
    page.id = 'lab-shutdown-record';
    page.append(element('small', 'Containment shutdown log · C6-41'),
      ...labShutdownNotes.map(line => element('p', line)));
    const file = button('lab-file-shutdown', log.labShutdown ? 'Filed on the clipboard' : 'File on clipboard', () => {
      const saved = recordLab('labShutdown');
      if (saved) {
        file.disabled = true;
        file.textContent = 'Filed on the clipboard';
      }
    });
    file.disabled = !!log.labShutdown;
    page.append(file);
    ctx.panel('Lab 7 · Shutdown record', page);
  }

  function inspectGraft() {
    if (!nearLab(graftPoint)) return;
    recordLab('graftSeen');
    const page = element('article');
    page.className = 'field-note-sheet';
    page.id = 'lab-graft-remains';
    page.append(element('small', 'Project Graft'), element('p', graftObservation));
    ctx.panel('Graft remains', page);
  }

  const labActions = [
    { anchor: labObjects.photo, label: 'Inspect team photograph', run: inspectPhoto },
    { anchor: labObjects.terminal, label: 'Play last transmission', run: inspectTerminal },
    { anchor: labObjects.shutdown, label: 'Read shutdown record', run: inspectShutdown },
    { anchor: graftPoint, hitAnchor: labObjects.graft, label: 'Inspect Graft remains', run: inspectGraft },
  ];

  function nearFishingRod() {
    return !access.blocked() && canvas.dataset.camera === 'outside' && !canvas.dataset.droneRemote &&
      ctx.drive === 'parked' && reach(fishingRod);
  }

  function inspectFishingRod() {
    if (!nearFishingRod()) return;
    const page = element('article');
    page.className = 'field-note-sheet';
    page.id = 'fishing-rod-note';
    const link = afternoonLink('Open The Long Afternoon');
    link.id = 'open-the-long-afternoon';
    const feedback = element('p');
    feedback.id = 'fishing-rod-status';
    feedback.setAttribute('role', 'status');
    function launch(event: MouseEvent) {
      if (!nearFishingRod()) {
        event.preventDefault();
        feedback.textContent = 'Return to the rod to go fishing.';
      } else if (!navigator.onLine) {
        event.preventDefault();
        feedback.textContent = 'Reconnect to open The Long Afternoon.';
      } else if (!access.persist()) {
        event.preventDefault();
        feedback.textContent = 'Could not save your journey. You can export a copy from the pause menu.';
      } else {
        feedback.textContent = 'Journey saved.';
      }
    }
    link.onclick = launch;
    link.onauxclick = event => { if (event.button === 1) launch(event); };
    link.draggable = false;
    link.oncontextmenu = event => {
      event.preventDefault();
      feedback.textContent = 'Activate the link to save your journey before opening The Long Afternoon.';
    };
    page.append(element('small', 'Sirocco Spring'),
      element('p', 'Your Walker will be here when you return. The Long Afternoon opens in a new tab.'),
      link, feedback);
    ctx.panel('Spend the afternoon fishing', page);
  }

  function selectPaper() {
    if (canvas.dataset.camera !== 'outside' || canvas.dataset.droneRemote || ctx.drive !== 'parked') return;
    return papers.find(paper => reach(paper.anchor))?.id;
  }

  function toolInReach() {
    return canvas.dataset.camera === 'outside' && !canvas.dataset.droneRemote &&
      ctx.drive === 'parked' && !ctx.fieldLog?.chapter?.harvester && reach(harvester);
  }

  function readPaper(id: SiteId) {
    const log = ctx.fieldLog;
    if (!log || selectPaper() !== id) return;
    const site = sites[id];
    if (id === 'pump' || id === 'oasis') access.tap?.();
    const chapter = chapterFor(log);
    const page = element('article');
    page.className = 'field-note-sheet';
    page.append(element('small', site.name), element('p', site.note));
    const filed = chapter.papers.includes(id);
    const file = button('file-field-paper', filed ? 'Filed on the clipboard' : 'File on clipboard', () => {
      if (ctx.drive !== 'parked' || selectPaper() !== id || chapter.papers.includes(id)) return;
      chapter.papers.push(id);
      if (!chapter.visited.includes(id)) chapter.visited.push(id);
      (chapter.paperTimes ??= {})[id] = log.journeySeconds ?? 0;
      message(id === 'oasis' ? 'Sirocco intake log filed. Survey complete.' : site.lead ? 'Paper filed. New bearing on the clipboard.' : 'Paper filed on the clipboard.');
      if (id === 'lab' || id === 'watchtower' || id === 'oasis') access.persist();
      ctx.close();
    });
    file.disabled = filed;
    page.append(file);
    ctx.panel(id === 'oasis' ? 'Sirocco intake log' : site.name + ' field paper', page);
  }

  function inspectTool() {
    if (!toolInReach()) return;
    const view = element('div');
    view.className = 'field-equipment';
    const take = button('take-field-harvester', 'Fit harvester', () => {
      if (!toolInReach() || !ctx.fieldLog) return;
      chapterFor(ctx.fieldLog).harvester = true;
      if (harvester) harvester.visible = false;
      ctx.close();
      message('Harvester fitted. Use Resonance near a well to fill the vats.');
    });
    view.append(element('p', 'A field intake and two collection vats. Patch the control line into Resonance to harvest from the cabin.'), take);
    ctx.panel('Field harvester', view);
  }

  function showVats() {
    const view = element('dl');
    view.className = 'field-vats';
    const flower = element('dd');
    const worm = element('dd');
    flower.id = 'vat-flower';
    worm.id = 'vat-worm';
    view.append(element('dt', 'Red vat'), flower, element('dt', 'Black vat'), worm);
    ctx.panel('Collection vats', view);
    vatReadout = { flower, worm };
    lastVatTotals = undefined;
    updateVatReadout(vatTotals(ctx.fieldLog));
  }

  function updateVatReadout(totals: ReturnType<typeof vatTotals>) {
    if (!vatReadout) return;
    for (const material of ['flower', 'worm'] as const) {
      const loads = totals[material];
      if (loads !== lastVatTotals?.[material]) {
        vatReadout[material].textContent = loads.toLocaleString() + (loads === 1 ? ' load available' : ' loads available');
      }
    }
    lastVatTotals = totals;
  }

  function inBunk() {
    return canvas.dataset.camera === 'bunk';
  }

  function canRest() {
    return inBunk() && ctx.drive === 'parked' && fault(ctx.fieldLog, 'health');
  }

  function recover() {
    if (!inBunk()) return;
    if (!canRest()) return access.openBunkResonance();
    const view = element('div');
    view.className = 'field-equipment';
    view.append(element('p', 'Clear the exposure with the handset, or stay on the bunk and let it pass.'),
      button('bunk-resonance', 'Use Resonance', access.openBunkResonance),
      button('bunk-rest', 'Rest on bunk', () => {
        if (!canRest()) return;
        restAt = ctx.time;
        lastRest = -1;
        ctx.close();
        message('Resting on bunk.');
      }));
    ctx.panel('Bunk recovery', view);
  }

  function update() {
    lastPaper = selectPaper();
    read.hidden = lastPaper === undefined;
    tool.hidden = !toolInReach();
    const log = ctx.fieldLog;
    const fitted = !!log?.chapter?.harvester;
    basin.visible = fitted;
    if (harvester && harvester.visible === fitted) harvester.visible = !fitted;
    if (fitted && ctx.time - lastTickAt > .15) {
      lastTickAt = ctx.time;
      const totals = vatTotals(log);
      if (previousLoads && totals.flower > previousLoads.flower) {
        churned = 'flower';
        churnAt = ctx.time;
      } else if (previousLoads && totals.worm > previousLoads.worm) {
        churned = 'worm';
        churnAt = ctx.time;
      }
      previousLoads = totals;
      if (vatReadout?.flower.isConnected) updateVatReadout(totals);
      else vatReadout = undefined;
      const agitation = ctx.reduced ? 0 : Math.max(0, 1 - (ctx.time - churnAt) / 3);
      samples[0](totals.flower, churned === 'flower' ? agitation : 0, ctx.time);
      samples[1](totals.worm, churned === 'worm' ? agitation : 0, ctx.time);
    }
    bunk.hidden = !inBunk();
    bunk.disabled = ctx.drive === 'parking';
    const bunkLabel = canRest() ? 'Recovery' : 'Use Resonance';
    if (bunk.textContent !== bunkLabel) bunk.textContent = bunkLabel;
    if (restAt !== undefined && !canRest()) restAt = undefined;
    if (log && restAt !== undefined) {
      const remaining = Math.max(0, Math.ceil(restSeconds - (ctx.time - restAt)));
      if (remaining !== lastRest) {
        lastRest = remaining;
        if (remaining > 0) message('Resting · ' + remaining + ' s');
        else {
          repair(log, 'health');
          condition(log).exposure = 0;
          restAt = undefined;
          message('Exposure cleared.');
        }
      }
    }
    const blocked = access.blocked() || canvas.dataset.ready !== 'true' ||
      !!document.querySelector('dialog[open]');
    const inCabin = alertViews.has(canvas.dataset.camera ?? '');
    const droneView = !!canvas.dataset.droneRemote;
    const anomalyBlocked = blocked || !inCabin || droneView;
    const propagationBlocked = blocked || (!inCabin && !droneView);
    updatePropagationNotice(propagationBlocked);
    if (!anomalyBlocked) detectAnomaly();
    if (ctx.time >= statusAt) {
      delete status.dataset.anomaly;
      delete status.dataset.propagation;
    }
    const alert = !!status.dataset.anomaly || !!status.dataset.propagation;
    // The worn goggles have room for the alert among their instruments.
    // When stowed, return the same status display to the cabin overlay.
    const goggles = alert && !droneView ? document.querySelector<HTMLElement>('#survey-goggles:not([hidden])') : null;
    if (goggles && status.parentElement !== goggles) goggles.append(status);
    else if (!goggles && status.parentElement !== controls) controls.prepend(status);
    status.hidden = ctx.time >= statusAt || (anomalyBlocked && !!status.dataset.anomaly) ||
      (propagationBlocked && !!status.dataset.propagation);
  }

  const fishingAction = { label: 'Spend the afternoon fishing', run: inspectFishingRod };
  const vatAction = { label: 'Inspect collection vats', run: showVats };
  const handset = { label: 'Use Resonance handset', run: access.openBunkResonance };
  function actions(): Action[] {
    const list: Action[] = [];
    const id = selectPaper();
    if (id) list.push({ label: 'Read field paper', run: () => readPaper(id) });
    if (nearFishingRod()) list.push(fishingAction);
    if (toolInReach()) list.push({ label: 'Inspect harvester', run: inspectTool });
    if (canvas.dataset.camera === 'deck' && basin.visible && reach(basin)) list.push(vatAction);
    if (inBunk() && ctx.drive !== 'parking') list.push(handset);
    for (const action of labActions) if (nearLab(action.anchor)) list.push(action);
    return list;
  }

  function hit(ray: THREE.Raycaster) {
    function pointsAt(object?: THREE.Object3D) {
      return object && ray.intersectObject(object, true).some(contact => contact.distance <= fieldReach);
    }
    if (canvas.dataset.camera === 'deck' && basin.visible && pointsAt(basin)) return vatAction;
    if (inBunk() && ctx.drive !== 'parking' && pointsAt(mount)) return handset;
    if (nearFishingRod() && pointsAt(fishingRod)) return fishingAction;
    const id = selectPaper();
    if (id && pointsAt(papers.find(paper => paper.id === id)?.anchor)) return { label: 'Read field paper', run: () => readPaper(id) };
    for (const action of labActions) {
      if (!nearLab(action.anchor)) continue;
      const prop = action.hitAnchor ?? action.anchor;
      if (pointsAt(prop)) return action;
    }
    if (toolInReach() && pointsAt(harvester)) return { label: 'Inspect harvester', run: inspectTool };
  }
  return { actions, hit, update, openLabRecording };
}
