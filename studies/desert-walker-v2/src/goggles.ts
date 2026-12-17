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
  if (fieldLog.recovered && (fieldLog.condition?.goggles ?? 'missing') === 'missing') {
    condition(fieldLog).goggles = 'broken';
  }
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
    report('Survey goggles recovered. Calibrate them aboard with Resonance.');
    update();
    return true;
  }

  return { update, actions, hit, recover };
}
