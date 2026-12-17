import { showEquipmentRecovery } from './equipment';
import * as THREE from 'three';
import { condition, type Fault } from './condition';
import { makeSurveyGoggles } from './deck-life';
import type { Action, Voyage } from './voyage';

const faultNames: Record<Fault, string> = {
  throttle: 'Drive limited',
  scope: 'Periscope offline',
  drone: 'Drone offline',
  health: 'Exposure injury',
  goggles: 'Calibration needed',
};

const repairLocations: Record<Exclude<Fault, 'goggles'>, { label: string; location: string }> = {
  throttle: { label: 'Repair throttle', location: 'Engine cover' },
  scope: { label: 'Repair periscope', location: 'Forward grate' },
  drone: { label: 'Repair drone', location: 'Aft grate' },
  health: { label: 'Treat injury', location: 'Aboard' },
};

const digits = (heading: number) => String(heading).padStart(3, '0');

function button(id: string, label: string) {
  const element = document.createElement('button');
  element.type = 'button';
  element.id = id;
  element.textContent = label;
  return element;
}

export function createGoggles(ctx: Voyage, access: { toggleDrone(): void; openResonance(target?: Fault): void }) {
  const { canvas, camera, model } = ctx;
  if (!ctx.fieldLog) return;
  const fieldLog = ctx.fieldLog;
  const crate = model.getObjectByName('Forward red crate');
  const crateItem = crate && makeSurveyGoggles(crate);
  const direction = new THREE.Vector3();
  const near = new THREE.Vector3();

  const hud = document.createElement('section');
  hud.id = 'survey-goggles';
  hud.ariaLabel = 'Survey goggles';
  hud.hidden = true;
  const reading = document.createElement('p');
  reading.id = 'goggles-bearing';
  const gearStatus = document.createElement('p');
  gearStatus.id = 'goggles-status';
  const controls = document.createElement('div');
  controls.id = 'goggles-controls';
  const drone = button('goggles-drone', 'Drone');
  const calibrate = button('goggles-resonance', 'Resonance');
  const store = button('goggles-store', 'Remove goggles');
  controls.append(drone, calibrate, store);
  const repairs = document.createElement('div');
  repairs.id = 'goggles-repairs';
  repairs.setAttribute('role', 'group');
  repairs.ariaLabel = 'Repair shortcuts';
  repairs.hidden = true;
  hud.append(reading, gearStatus, controls, repairs);
  const equip = button('goggles-equip', 'Wear goggles');
  equip.hidden = true;
  equip.setAttribute('aria-keyshortcuts', 'G');
  store.setAttribute('aria-keyshortcuts', 'G');
  const notice = document.createElement('p');
  notice.id = 'goggles-notice';
  notice.setAttribute('role', 'status');
  notice.hidden = true;
  canvas.parentElement!.append(hud, equip, notice);

  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  function report(text: string) {
    notice.textContent = text;
    notice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice.hidden = true; }, 5500);
  }

  const walking = () => canvas.dataset.camera === 'deck' || canvas.dataset.camera === 'outside';
  const aboard = () => canvas.dataset.camera === 'deck' || canvas.dataset.camera === 'cockpit';
  const scopeUp = () => !['active', 'deploying'].includes(canvas.dataset.periscope ?? '');
  const state = () => fieldLog.condition?.goggles ?? 'missing';
  function kitAction() {
    if (canvas.inert || (!walking() && !aboard()) || !scopeUp()) return;
    if (state() === 'broken') {
      if (aboard()) access.openResonance('goggles');
      else report('Return aboard to calibrate the goggles.');
      return;
    }
    if (!fieldLog.condition || state() === 'missing') return;
    if (state() === 'worn' && canvas.dataset.droneRemote === 'true') access.toggleDrone();
    fieldLog.condition.goggles = state() === 'worn' ? 'stored' : 'worn';
    update();
    ctx.render();
  }
  equip.onclick = store.onclick = kitAction;
  drone.onclick = () => {
    if ((!walking() && !aboard()) || canvas.inert || !scopeUp()) return;
    if (canvas.dataset.droneLock) report(canvas.dataset.droneLock);
    else if (Number(canvas.dataset.droneBattery) < 22) report('Drone needs at least 22% battery.');
    else if (canvas.dataset.dronePhase === 'returning') report('Wait for the drone to dock.');
    else access.toggleDrone();
  };
  calibrate.onclick = () => {
    if (!canvas.inert && aboard()) access.openResonance();
  };
  const repairButtons = (Object.keys(repairLocations) as (keyof typeof repairLocations)[]).map(fault => {
    const { label, location } = repairLocations[fault];
    const shortcut = button('goggles-repair-' + fault, label);
    const bay = document.createElement('span');
    bay.textContent = location;
    shortcut.append(bay);
    shortcut.ariaLabel = label + ' · ' + location;
    shortcut.dataset.repair = fault;
    shortcut.hidden = true;
    shortcut.onclick = () => {
      if (!canvas.inert && aboard() && scopeUp() && state() === 'worn' &&
          fieldLog.condition?.faults.includes(fault)) {
        access.openResonance(fault);
      }
    };
    repairs.append(shortcut);
    return { fault, shortcut };
  });
  window.addEventListener('keydown', event => {
    if (event.key.toLowerCase() !== 'g' || event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
        canvas.inert || document.querySelector('dialog[open]') ||
        (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) ||
        (!walking() && !aboard()) || !scopeUp() || state() === 'missing') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    kitAction();
  }, true);

  function update() {
    const current = state();
    const remote = canvas.dataset.droneRemote === 'true';
    if (crateItem) crateItem.visible = !!crate?.userData.lidOpen && (current === 'stored' || current === 'broken');
    if (canvas.dataset.goggles !== current) canvas.dataset.goggles = current;
    equip.hidden = current === 'missing' || current === 'worn' || (!walking() && !aboard()) || !scopeUp();
    const label = current === 'broken' ? 'Calibrate goggles' : 'Wear goggles';
    if (equip.textContent !== label) equip.textContent = label;
    hud.hidden = current !== 'worn' || (!walking() && !aboard()) || remote || !scopeUp();
    if (hud.hidden) return;

    camera.getWorldDirection(direction);
    const heading = digits((Math.round(Math.atan2(-direction.z, -direction.x) * 180 / Math.PI) + 360) % 360);
    if (canvas.dataset.gogglesBearing !== heading) canvas.dataset.gogglesBearing = heading;
    const target = canvas.dataset.gyroTarget;
    const line = heading + '°' + (target && target !== 'off' ? '    /    TARGET ' + target + '°' : '');
    if (reading.textContent !== line) reading.textContent = line;
    const faults = fieldLog.condition?.faults;
    const canRepair = aboard();
    let hasShortcut = false;
    for (const { fault, shortcut } of repairButtons) {
      const visible = canRepair && !!faults?.includes(fault);
      if (shortcut.hidden === visible) shortcut.hidden = !visible;
      hasShortcut ||= visible;
    }
    if (repairs.hidden === hasShortcut) repairs.hidden = !hasShortcut;
    const warnings = canRepair ? [] : faults?.map(fault => faultNames[fault]) ?? [];
    if (canvas.dataset.onWorms === 'true') warnings.unshift('Toxic ground · Step clear');
    if (ctx.storm > 0) {
      const shelter = aboard() ? (canvas.dataset.stable === 'true' ? 'Legs secured' : 'Park and stabilize') : 'Return aboard';
      warnings.unshift((ctx.storm >= .76 ? 'Sandstorm' : 'Rising wind') + ' · ' + shelter);
    }
    if (Number(canvas.dataset.wear) >= 70 && !faults?.includes('throttle')) warnings.push('Drive hot · Ease throttle');
    if (!canRepair && faults?.length && !ctx.storm) warnings.push('Return aboard for repairs');
    const text = warnings.join(' · ');
    if (gearStatus.textContent !== text) gearStatus.textContent = text;
    calibrate.hidden = !canRepair;
  }

  function actions(): Action[] {
    if (state() === 'missing' || (!walking() && !aboard()) || !scopeUp()) return [];
    const label = state() === 'broken' ? 'Calibrate goggles' : state() === 'worn' ? 'Remove goggles' : 'Wear goggles';
    return [{ label, run: () => { ctx.close(); kitAction(); } }];
  }

  function hit(ray: THREE.Raycaster) {
    if (!crateItem?.visible || !aboard()) return;
    crateItem.getWorldPosition(near);
    if (near.distanceToSquared(camera.position) > 2.25 || ray.intersectObject(crateItem).length === 0) return;
    return actions()[0];
  }

  function recover() {
    if (state() !== 'missing') return false;
    condition(fieldLog).goggles = 'broken';
    showEquipmentRecovery(ctx, {
      name: 'Survey goggles',
      origin: 'Walker 17',
      condition: 'Out of calibration',
      instructions: 'Take the goggles aboard and calibrate them with Resonance.',
      illustrate: paintGoggles,
    });
    update();
    return true;
  }

  return { update, actions, hit, recover };
}


function paintGoggles(ink: CanvasRenderingContext2D) {
  ink.lineCap = 'round';
  ink.lineJoin = 'round';
  ink.fillStyle = '#201813';
  ink.beginPath();
  ink.ellipse(210, 119, 139, 24, 0, 0, 2 * Math.PI);
  ink.fill();

  ink.strokeStyle = '#4a3829';
  ink.lineWidth = 26;
  ink.beginPath();
  ink.ellipse(210, 92, 143, 42, -.07, Math.PI, 2 * Math.PI);
  ink.stroke();
  ink.strokeStyle = '#826947';
  ink.lineWidth = 1.5;
  ink.setLineDash([3, 4]);
  ink.beginPath();
  ink.ellipse(210, 96, 137, 39, -.07, Math.PI, 2 * Math.PI);
  ink.stroke();
  ink.setLineDash([]);

  ink.strokeStyle = '#9c774c';
  ink.lineWidth = 12;
  ink.beginPath();
  ink.moveTo(181, 104);
  ink.quadraticCurveTo(213, 70, 241, 103);
  ink.stroke();

  const brass = ink.createLinearGradient(0, 62, 0, 147);
  brass.addColorStop(0, '#d8b47b');
  brass.addColorStop(.42, '#997246');
  brass.addColorStop(.72, '#674d32');
  brass.addColorStop(1, '#ad8354');
  for (const x of [145, 275]) {
    ink.save();
    ink.translate(x, 99);
    ink.rotate(x < 210 ? -.11 : .07);
    ink.lineWidth = 2;
    ink.strokeStyle = '#d4a975';
    ink.fillStyle = brass;
    ink.beginPath();
    ink.ellipse(0, 0, 55, 37, 0, 0, 2 * Math.PI);
    ink.fill();
    ink.stroke();

    ink.fillStyle = '#282722';
    ink.beginPath();
    ink.ellipse(0, 0, 48, 31, 0, 0, 2 * Math.PI);
    ink.fill();

    const glass = ink.createLinearGradient(-38, -30, 30, 25);
    glass.addColorStop(0, '#809f92');
    glass.addColorStop(.44, '#466d68');
    glass.addColorStop(1, '#243e3a');
    ink.fillStyle = glass;
    ink.beginPath();
    ink.ellipse(0, 0, 43, 27, 0, 0, 2 * Math.PI);
    ink.fill();
    ink.save();
    ink.clip();
    ink.fillStyle = '#e5ddd529';
    ink.transform(1, -.25, -.61, 1, 0, 0);
    ink.fillRect(-35, -40, 12, 78);
    ink.fillRect(-18, -40, 3, 78);
    ink.restore();

    ink.fillStyle = '#473624';
    for (const sign of [-1, 1]) {
      ink.beginPath();
      ink.arc(sign * 49, -4, 3, 0, 2 * Math.PI);
      ink.fill();
    }
    if (x > 210) {
      ink.strokeStyle = '#d9e1bd';
      ink.lineWidth = 1;
      ink.beginPath();
      ink.moveTo(20, -24);
      ink.lineTo(9, -7);
      ink.lineTo(16, 7);
      ink.lineTo(-2, 26);
      ink.moveTo(9, -7);
      ink.lineTo(-8, -6);
      ink.lineTo(-31, -19);
      ink.moveTo(16, 7);
      ink.lineTo(39, 11);
      ink.stroke();
    }
    ink.restore();
  }
}
