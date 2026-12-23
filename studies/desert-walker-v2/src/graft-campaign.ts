import * as THREE from 'three';
import type { addExterior } from './exterior';
import { avoidLandmarks, avoidRoamer, avoidWreck, type FieldLog } from './discovery';
import { sites } from './chapter';
import { labHazeAt } from './lab-conditions';
import { createGraftShoreAssist } from './graft-shore';
import { boundaryAt } from './survey-boundary';
import { heightAt } from './terrain';
import { addGraftRig } from './graft-rig';
import { addGraftEyes } from './graft-eyes';
import { createGraftHeart } from './graft-heart';
import { createGraftDrive, type GraftFrame, type GraftPace } from './graft-drive';
import { createGraftWake } from './graft-wake';
import { createGraftAudio } from './graft-audio';
import { createGraftPulse, pulseGoal, pulseWindow } from './graft-pulse';
import { addGraftWitness } from './graft-witness';
import { createGraftTransformation } from './graft-transformation';
import { controlKey, heldControls, lookSettings, textEntry } from './control-preferences';
import './graft-campaign.css';

type Pose = { x: number; z: number; yaw: number };
type Motion = 'rest' | GraftPace;
type View = 'tracking' | 'eyes' | 'heart' | 'witness';
type Options = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  walker: THREE.Object3D;
  canvas: HTMLCanvasElement;
  legs: ReturnType<typeof addExterior>['studyLegs'];
  pose: Pose;
  low: boolean;
  reduced: MediaQueryList;
  log: FieldLog;
  roamer(): {x: number; z: number} | undefined;
  updateTerrain(pose: Pose, camera: THREE.Camera, distance: number, frame: GraftFrame, film: boolean, exterior?: boolean): void;
  openClipboard(): void;
  paused(): boolean;
  sound(): boolean;
};
const { clamp, smoothstep, damp } = THREE.MathUtils;
const up = new THREE.Vector3(0, 1, 0);
const retiredInterior = [
  'Weathered pilot cab',
  'Walking deck · lining, furniture and pressure fittings',
  'Culture bench',
  'Field specimen cabinet',
  'Live cockpit instruments',
  'Rear camera monitor display',
  'Drone selector key',
  'Status selector key',
  'Orders selector key',
  'Signal selector key',
  'Color selector key',
  'Night selector key',
  'Rear camera zoom dial index',
  'Circuit board bay',
  'Wiring bay',
  'Aft engine inspection bay',
  'Walkway lamp fill',
  'Aft compartment lamp fill',
];

function button(id: string, label: string, onClick: () => void) {
  const control = document.createElement('button');
  control.id = 'graft-' + id;
  control.type = 'button';
  control.textContent = label;
  control.addEventListener('click', onClick);
  return control;
}

export function createGraftCampaign(options: Options) {
  const { canvas, renderer, scene, walker, low, log, reduced } = options;
  // The merged hull has no accessible cabin. Heart view renders a separate
  // scene, and the shell, canopy ribs and rear camera mount stay on the hull.
  for (const name of retiredInterior) {
    const part = walker.getObjectByName(name);
    if (part) part.visible = false;
  }
  const rig = addGraftRig(walker, low);
  const eyes = addGraftEyes(walker, low);
  const witness = addGraftWitness(walker, low);
  const wake = createGraftWake(scene, low);
  const audio = createGraftAudio();
  const pulse = createGraftPulse();
  let heart: ReturnType<typeof createGraftHeart> | undefined;
  const camera = new THREE.PerspectiveCamera(38, 1, .06, 780);
  const nose = new THREE.Vector3();
  const gaze = new THREE.Vector3();
  const origin = new THREE.Vector3();
  const terrainOrigin = walker.position.clone();
  const eyePosition = new THREE.Vector3();
  const eyeForward = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  let view: View = 'tracking';
  let motion: Motion = 'rest';
  let steer = 0;
  let manualSteering = false;
  let soundOn = false;
  let pose = { ...options.pose };
  let travelPose = pose;
  let elapsed = 0;
  let lastTime: number | undefined;
  let lastPaint = -Infinity;
  let lastWitnessPaint = -Infinity;
  let paintedWitnessExtension = -1;
  let paintRequested = true;
  let filmTime: number | undefined;
  let film: ReturnType<typeof createGraftTransformation> | undefined;
  let yaw = 0, pitch = 0;
  let trackingYaw = 0;
  let cameraLift = 0;
  let cameraLiftAt = 0;
  let deployed = false;
  let pointer: { id: number; x: number; y: number } | undefined;
  const keys = new Set<string>();
  const heldKeys = heldControls(keys);
  const turning = new Map<number, number>();
  let boundaryMessage = '';
  let meters = 0;
  const shore = createGraftShoreAssist();
  let sampledPose: Pose | undefined;
  let groundY = 0;
  let groundCos = 1;
  let groundSin = 0;

  function sampleHeading() {
    groundCos = Math.cos(travelPose.yaw);
    groundSin = Math.sin(travelPose.yaw);
    sampledPose = undefined;
  }
  sampleHeading();

  const terrain = {
    move(distance: number, dt: number) {
      if (filmTime !== undefined) {
        travelPose.x -= Math.cos(travelPose.yaw) * distance;
        travelPose.z += Math.sin(travelPose.yaw) * distance;
        sampledPose = undefined;
        return distance;
      }
      const edge = boundaryAt(pose);
      const edgeError = Math.atan2(Math.sin(edge.yaw - pose.yaw), Math.cos(edge.yaw - pose.yaw));
      const outward = edge.distance >= 510 && Math.abs(edgeError) > Math.PI * .48;
      const turn = outward ? Math.sign(edgeError) : shore.turn(pose, steer, manualSteering);
      const nextYaw = pose.yaw + turn * Math.max(distance * .19, dt * 1.18);
      const heading = (pose.yaw + nextYaw) * .5;
      const progress = outward ? 0 : distance;
      const next = { x: pose.x - Math.cos(heading) * progress, z: pose.z + Math.sin(heading) * progress,
        yaw: THREE.MathUtils.euclideanModulo(nextYaw + Math.PI, Math.PI * 2) - Math.PI };
      const roamer = options.roamer();
      if (roamer) avoidRoamer(pose, next, roamer);
      avoidWreck(pose, next);
      avoidLandmarks(pose, next);
      shore.constrain(pose, next);
      if (edge.distance > 478) boundaryMessage = 'Basin limit · Turn ' + String(edge.bearing).padStart(3, '0') + '° to return';
      const traveled = Math.hypot(next.x - pose.x, next.z - pose.z);
      if (outward) boundaryMessage = 'Turning back toward the basin';
      else if (shore.leaving && !manualSteering) boundaryMessage = 'Turning away from the water';
      else if (distance > .01 && traveled < distance * .22) boundaryMessage = 'Path blocked · Steer to turn';
      pose = travelPose = next;
      sampleHeading();
      meters += traveled;
      return traveled;
    },
    anchor(x: number, z: number, into: THREE.Vector3) {
      return into.set(travelPose.x + x * groundCos + z * groundSin, 0, travelPose.z - x * groundSin + z * groundCos);
    },
    relative(anchor: THREE.Vector3, into: THREE.Vector3) {
      const x = anchor.x - travelPose.x, z = anchor.z - travelPose.z;
      return into.set(x * groundCos - z * groundSin, 0, x * groundSin + z * groundCos);
    },
    height(x: number, z: number) {
      if (sampledPose !== travelPose) {
        groundY = heightAt(travelPose.x, travelPose.z);
        sampledPose = travelPose;
      }
      return heightAt(travelPose.x + x * groundCos + z * groundSin,
        travelPose.z - x * groundSin + z * groundCos) - groundY;
    },
  };
  const drive = createGraftDrive(walker, options.legs, terrain);
  let frame = drive.update(0, 'gallop');
  let frameForTerrain: GraftFrame = frame;

  const panel = document.createElement('section');
  panel.id = 'graft-control';
  panel.setAttribute('aria-label', 'Grafted Walker controls');
  const meter = document.createElement('div');
  meter.className = 'graft-signal';
  const heading = document.createElement('span');
  heading.id = 'graft-bearing';
  const status = document.createElement('span');
  status.id = 'graft-status';
  meter.append(heading, status);
  const pulseRow = document.createElement('div');
  pulseRow.className = 'graft-beats';
  const strikeButton = button('strike', 'Pulse', () => strike());
  strikeButton.setAttribute('aria-keyshortcuts', 'Space');
  const beats = document.createElement('span');
  beats.id = 'graft-charge';
  beats.setAttribute('role', 'meter');
  beats.setAttribute('aria-label', 'Pulse charge');
  beats.setAttribute('aria-valuemin', '0');
  beats.setAttribute('aria-valuemax', String(pulseGoal));
  const pips = Array.from({ length: pulseGoal }, () => document.createElement('i'));
  for (const pip of pips) pip.setAttribute('aria-hidden', 'true');
  beats.append(...pips);
  const pulseHelp = document.createElement('span');
  pulseHelp.setAttribute('role', 'status');
  pulseHelp.id = 'graft-beat-help';
  pulseRow.append(strikeButton, beats, pulseHelp);
  const movement = document.createElement('div');
  movement.className = 'graft-movement';
  const moves = (['rest', 'walk', 'gallop'] as const).map((kind, index) =>
    button(kind, ['Park', 'Walk', 'Gallop'][index], () => chooseMotion(kind)));
  function turnButton(direction: number, name: string, label: string) {
    const control = button('steer-' + name, label, () => {});
    control.setAttribute('aria-label', 'Steer ' + name);
    control.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      control.setPointerCapture(event.pointerId);
      turning.set(event.pointerId, direction);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      control.addEventListener(type, event => turning.delete(event.pointerId));
    }
    control.addEventListener('keydown', event => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      keys.add(direction > 0 ? 'a' : 'd');
    });
    control.addEventListener('keyup', () => keys.delete(direction > 0 ? 'a' : 'd'));
    control.addEventListener('blur', () => keys.delete(direction > 0 ? 'a' : 'd'));
    return control;
  }
  movement.append(turnButton(1, 'left', '◀'), ...moves, turnButton(-1, 'right', '▶'));
  const cameras = document.createElement('div');
  cameras.className = 'graft-cameras';
  const presets = (['tracking', 'eyes', 'heart'] as const).map((kind, index) =>
    button(kind, ['Tracking', 'Eyes', 'Heart'][index], () => chooseView(kind)));
  const tendril = button('witness', 'Witness', toggleWitness);
  const sound = button('sound', 'Sound off', () => document.getElementById('sound')?.click());
  const photos = document.createElement('div');
  photos.id = 'graft-photos';
  const clipboard = button('clipboard', 'Clipboard', () => {
    clearInputs();
    steer = 0;
    options.openClipboard();
  });
  cameras.append(...presets, tendril, sound, photos, clipboard);
  panel.append(meter, pulseRow, movement, cameras);
  const witnessEdge = document.createElement('div');
  witnessEdge.id = 'graft-witness-edge';
  witnessEdge.setAttribute('aria-hidden', 'true');
  canvas.parentElement!.append(witnessEdge, panel);
  canvas.dataset.grafted = 'true';
  canvas.setAttribute('aria-label', 'Grafted X19');

  function chooseView(next: Exclude<View, 'witness'>) {
    if (deployed) pitch = 0;
    view = next;
    deployed = false;
    paintRequested = true;
    if (document.activeElement instanceof HTMLButtonElement) canvas.focus({ preventScroll: true });
  }

  function chooseMotion(next: Motion) {
    motion = next;
    paintRequested = true;
    if (motion === 'rest') {
      pulse.reset();
      shore.reset();
      // The live pose is fixed immediately. Re-seating the feet on the
      // sampled ground also clears any pending airborne contacts.
      drive.reset();
      frame = drive.update(0, 'walk');
      wake.reset();
    }
  }

  function toggleWitness() {
    deployed = !deployed;
    view = 'tracking';
    pitch = 0;
    paintRequested = true;
    if (deployed) {
      yaw = 0;
      trackingYaw = 0;
    }
  }

  function strike() {
    if (!controlsEnabled() || view !== 'heart') return 'ignored';
    const outcome = pulse.strike();
    if (outcome === 'perfect' || outcome === 'good') {
      audio.accent(pulse.active, pulse.charge / pulseGoal, pulse.measure().perfectSync);
      if (pulse.active) motion = 'gallop';
    }
    return outcome;
  }

  const clearInputs = () => { keys.clear(); heldKeys.clear(); turning.clear(); pointer = undefined; };
  const controlsEnabled = () => !options.paused() && !canvas.dataset.retrieval && !document.querySelector('dialog[open]');
  window.addEventListener('blur', clearInputs);
  window.addEventListener('keydown', event => {
    if (!controlsEnabled() || textEntry(event) || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = controlKey(event);
    if (key === 'h') {
      if (!event.repeat) panel.hidden = !panel.hidden;
    } else if (key === 'a' || key === 'd') heldKeys.press(event, key);
    else if (key.startsWith('arrow') && (view === 'witness' || view === 'tracking')) {
      const { sensitivity, invertY } = lookSettings();
      if (key === 'arrowleft' || key === 'arrowright') {
        const delta = (key === 'arrowleft' ? .09 : -.09) * sensitivity / 100;
        if (view === 'witness') yaw += delta;
        else trackingYaw += delta;
      } else {
        const vertical = (key === 'arrowup' ? .06 : -.06) * (invertY ? -sensitivity : sensitivity) / 100;
        pitch = clamp(pitch + vertical, -1.35, 1.35);
      }
      paintRequested = true;
    } else if (key === ' ' && (event.target === canvas || event.target === strikeButton || event.target === document.body) && view === 'heart') {
      if (!event.repeat) strike();
    } else if (key === 'w' || key === 'g' || key === 's') {
      if (!event.repeat) chooseMotion(key === 'w' ? 'walk' : key === 'g' ? 'gallop' : 'rest');
    } else return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  window.addEventListener('keyup', event => heldKeys.release(event), true);

  canvas.addEventListener('pointerdown', event => {
    if (!controlsEnabled() || event.button !== 0) return;
    event.stopImmediatePropagation();
    if (view === 'heart') {
      if (event.isPrimary) strike();
      return;
    }
    if (view !== 'witness' && view !== 'tracking') return;
    if (pointer) return;
    canvas.setPointerCapture(event.pointerId);
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }, true);
  canvas.addEventListener('pointermove', event => {
    if (!controlsEnabled()) return;
    event.stopImmediatePropagation();
    if (pointer?.id !== event.pointerId) return;
    const { sensitivity, invertY } = lookSettings();
    const delta = (event.clientX - pointer.x) * .008 * sensitivity / 100;
    const vertical = (event.clientY - pointer.y) * .006 * (invertY ? -sensitivity : sensitivity) / 100;
    if (view === 'witness') yaw -= delta;
    else trackingYaw -= delta;
    pitch = clamp(pitch + vertical, -1.35, 1.35);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    paintRequested = true;
  }, true);
  canvas.addEventListener('lostpointercapture', () => { pointer = undefined; });

  function positionFace() {
    eyes.focus.getWorldPosition(eyePosition);
    eyes.focus.getWorldQuaternion(quaternion);
    eyeForward.set(0, 0, 1).applyQuaternion(quaternion);
    camera.position.copy(eyePosition).addScaledVector(eyeForward, camera.aspect < .7 ? 5.8 : 4.6);
    camera.position.y += .36;
    gaze.copy(eyePosition).addScaledVector(eyeForward, -.25);
    camera.lookAt(gaze);
  }

  function positionTracking(surge: number) {
    walker.getWorldPosition(origin);
    const wide = Math.max(1, 1.08 / camera.aspect);
    const angle = -2.05 + trackingYaw;
    const radius = (deployed || witness.extension > .01 ? 23 : 17.5 + surge * 1.8) * wide;
    camera.position.set(
      origin.x + radius * Math.cos(angle),
      origin.y + (deployed ? 6 : 3.2) + radius * Math.sin(clamp(pitch, -.12, 1)),
      origin.z + radius * Math.sin(angle),
    );
    // The game keeps the Walker near its local origin and scrolls real dunes
    // beneath it. Check the camera-to-feet sight lines in that terrain frame.
    // Raise the eye above a crest immediately, then lower it gently after it
    // clears the crest. A flat landscape keeps the existing tracking angle.
    const viewX = camera.position.x - terrainOrigin.x;
    const viewZ = camera.position.z - terrainOrigin.z;
    let clearanceHeight = terrain.height(viewX, viewZ) + .65;
    for (const { ankle } of options.legs) {
      const footX = ankle.x + origin.x - terrainOrigin.x;
      const footZ = ankle.z + origin.z - terrainOrigin.z;
      const footY = terrain.height(footX, footZ) + .24;
      for (let sample = 1; sample < 16; sample++) {
        const fraction = sample / 16;
        const x = footX + (viewX - footX) * fraction;
        const z = footZ + (viewZ - footZ) * fraction;
        const high = terrain.height(x, z) + .08 + .24 * fraction;
        clearanceHeight = Math.max(clearanceHeight, footY + (high - footY) / fraction);
      }
    }
    const needed = Math.max(0, clearanceHeight - camera.position.y);
    cameraLift = Math.max(needed, damp(cameraLift, needed, 2.7, clamp(elapsed - cameraLiftAt, 0, .25)));
    cameraLiftAt = elapsed;
    camera.position.y += cameraLift;
    gaze.set(origin.x + 1.1 + surge * 1.8, origin.y + (deployed ? 5.15 : 3.5), origin.z);
    camera.lookAt(gaze);
  }

  function positionWitness() {
    witness.focus.getWorldPosition(camera.position);
    // This lookout remains level while the flexible end of the stalk lags.
    // Sight can be turned a full revolution with no stop at the rear.
    ahead.set(-Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch));
    gaze.copy(camera.position).add(ahead);
    camera.lookAt(gaze);
  }

  function shotView(): View {
    switch (pulse.stage) {
      case 'contraction': return 'heart';
      case 'face': return 'eyes';
      case 'release':
      case 'frenzy':
      case 'recovery': return 'tracking';
      default: return view;
    }
  }

  function updatePanel(shot: View) {
    const rhythm = pulse.measure();
    canvas.dataset.camera = 'graft-' + shot;
    canvas.dataset.graftPulse = rhythm.stage;
    canvas.dataset.graftCharge = String(rhythm.charge);
    canvas.dataset.graftSpeed = String(frame.speed * (1 + pulse.surge * .6));
    canvas.dataset.witness = deployed ? view === 'witness' ? 'viewing' : 'unfurling'
      : witness.extension > .015 ? 'folding' : 'folded';
    const sightYaw = pose.yaw + (shot === 'witness' ? yaw : 0);
    const bearing = THREE.MathUtils.euclideanModulo(Math.round(-THREE.MathUtils.radToDeg(sightYaw)), 360);
    canvas.dataset.graftBearing = String(bearing);
    const reading = String(bearing).padStart(3, '0') + '°';
    if (heading.textContent !== reading) heading.textContent = reading;
    const state = boundaryMessage || (rhythm.stage === 'recovery' ? 'Pulse settling' : pulse.active ? 'Frenzy' :
      shot === 'witness' ? 'Witness · Drag to look' : canvas.dataset.witness === 'unfurling' ? 'Witness unfurling'
        : canvas.dataset.witness === 'folding' ? 'Witness folding' : '');
    if (status.textContent !== state) status.textContent = state;
    pulseRow.hidden = shot !== 'heart';
    panel.toggleAttribute('data-heart', !pulseRow.hidden);
    for (const [index, item] of moves.entries()) item.setAttribute('aria-pressed', String(motion === (['rest', 'walk', 'gallop'] as const)[index]));
    for (const [index, item] of presets.entries()) item.setAttribute('aria-pressed', String(shot === (['tracking', 'eyes', 'heart'] as const)[index]));
    tendril.setAttribute('aria-pressed', String(deployed));
    const witnessLabel = deployed ? 'Recall' : 'Witness';
    if (tendril.textContent !== witnessLabel) tendril.textContent = witnessLabel;
    sound.setAttribute('aria-pressed', String(soundOn));
    const soundLabel = soundOn ? 'Sound on' : 'Sound off';
    if (sound.textContent !== soundLabel) sound.textContent = soundLabel;
    if (!pulseRow.hidden) {
      const reading = String(rhythm.charge);
      if (beats.getAttribute('aria-valuenow') !== reading) {
        beats.setAttribute('aria-valuenow', reading);
        for (const [index, pip] of pips.entries()) pip.toggleAttribute('data-hit', index < rhythm.charge);
      }
      pulseRow.toggleAttribute('data-sync', rhythm.perfectSync);
      strikeButton.setAttribute('aria-disabled', String(pulse.active));
      strikeButton.toggleAttribute('data-on-beat', rhythm.onBeat);
      strikeButton.style.setProperty('--graft-beat', rhythm.beatPhase.toFixed(3));
      strikeButton.style.setProperty('--graft-hit', String(Math.max(
        1 - rhythm.nextBeatSeconds / pulseWindow, 1 - rhythm.beatPhase * 4, rhythm.hit, 0)));
      const help = rhythm.perfectSync ? 'Perfect Sync' : pulse.active ? 'Pulse locked' :
        rhythm.hit && rhythm.outcome === 'perfect' ? 'Perfect' :
        rhythm.hit ? 'Good' : rhythm.miss ? 'Find the next thump' : 'Tap on the first thump';
      if (pulseHelp.textContent !== help) pulseHelp.textContent = help;
    }
  }

  function draw() {
    const shot = shotView();
    const rhythm = pulse.measure();
    const aspect = Math.max(.25, canvas.clientWidth / Math.max(1, canvas.clientHeight));
    const fov = shot === 'witness' ? 52 : shot === 'eyes' ? 37 : 38;
    if (camera.aspect !== aspect || camera.fov !== fov) {
      camera.aspect = aspect;
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (shot !== 'heart') {
      rig.update(elapsed, frame.phase, 1);
      eyes.update(elapsed, 1, rhythm.beatPhase, rhythm.surge);
      // The folded Witness has no camera or moving silhouette to follow.
      // Keep its breathing, but reserve full geometry updates for movement.
      if (witness.extension > 0 || paintedWitnessExtension > 0 || elapsed - lastWitnessPaint >= .09) {
        witness.renderPose(elapsed, rhythm.surge);
        paintedWitnessExtension = witness.extension;
        lastWitnessPaint = elapsed;
      }
      wake.draw(elapsed, frame, 1, canvas.height, rhythm.surge);
    }
    if (shot === 'witness') positionWitness();
    else if (shot === 'eyes') positionFace();
    else if (shot === 'tracking') {
      positionTracking(rhythm.surge);
      if (rhythm.stage === 'release' && !reduced.matches) {
        nose.copy(camera.position);
        const wideDirection = camera.getWorldDirection(ahead);
        positionFace();
        const t = smoothstep(rhythm.stageTime, 1, 2.1);
        camera.position.lerp(nose, t);
        gaze.lerp(nose.addScaledVector(wideDirection, 15), t);
        camera.lookAt(gaze);
      }
    }
    options.updateTerrain(pose, camera, meters, frameForTerrain, false, shot !== 'heart');
    frameForTerrain = { ...frame, impacts: [] };
    if (shot === 'heart') {
      heart ??= createGraftHeart(low);
      heart.update(elapsed, rhythm.beatPhase, rhythm.charge / pulseGoal, rhythm.hit, rhythm.surge, camera.aspect, rhythm.bpm, rhythm.perfectSync);
      renderer.render(heart.scene, heart.camera);
    } else renderer.render(scene, camera);
    updatePanel(shot);
  }

  function rememberTrail() {
    const trail = log.graftTrail ??= [];
    const last = trail.at(-1);
    if (last && (pose.x - last.x) ** 2 + (pose.z - last.z) ** 2 < 3.2 ** 2) return;
    if (trail.length >= 512) trail.shift();
    trail.push({ x: pose.x, z: pose.z });
  }

  function step(dt: number, audible = false) {
    boundaryMessage = '';
    const contacts: GraftFrame['impacts'] = [];
    let direction = 0;
    for (const value of turning.values()) direction += value;
    const command = clamp(Number(keys.has('a')) - Number(keys.has('d')) + direction, -1, 1);
    manualSteering = command !== 0;
    for (let remaining = clamp(dt, 0, 45); remaining > .000001;) {
      const slice = Math.min(remaining, 1 / 60);
      elapsed += slice;
      remaining -= slice;
      const finalStep = remaining <= .000001;
      steer = damp(steer, command, 6, slice);
      const inside = shotView() === 'heart';
      const beat = pulse.update(slice, inside);
      const rush = pulse.surge;
      if (motion !== 'rest') {
        frame = drive.update(slice * (1 + rush * .6), motion, finalStep);
        if (frame.speed > .1) rememberTrail();
        if (frame.impacts.length) {
          wake.step(elapsed, frame);
          contacts.push(...frame.impacts);
        }
      }
      witness.update(slice, elapsed, deployed && !pulse.active, rush, true);
      if (view !== 'witness' && deployed && witness.extension >= .985) view = 'witness';
      if (audible) {
        if (finalStep || frame.impacts.length) audio.update(frame, false, inside, rush);
        if (beat && (inside || pulse.active)) audio.pulseBeat(pulse.charge / pulseGoal, rush, pulse.measure().bpm, 1);
      }
    }
    frameForTerrain = { ...frame, impacts: contacts };
  }

  function syncSound() {
    const next = options.sound() && !options.paused() && !document.hidden && !canvas.dataset.retrieval;
    if (next === soundOn) return;
    soundOn = next;
    audio.setEnabled(next);
  }

  function renderOnce() {
    if (filmTime !== undefined || options.paused() || canvas.dataset.retrieval) return;
    syncSound();
    draw();
  }

  function loop(time: number) {
    requestAnimationFrame(loop);
    if (!controlsEnabled() || document.hidden || filmTime !== undefined || canvas.inert) {
      lastTime = undefined;
      if (soundOn) { soundOn = false; audio.setEnabled(false); }
      clearInputs();
      return;
    }
    const dt = lastTime === undefined ? 0 : clamp((time - lastTime) / 1000, 0, .10);
    lastTime = time;
    syncSound();
    step(dt, soundOn);
    // Keep the rhythm clock and tendril motion on simulation time. Only
    // throttle the painted idle exterior, and repaint controls immediately.
    const resting = motion === 'rest' && view === 'tracking' && !pulse.active && !deployed && witness.extension <= .015;
    if (!resting || paintRequested || time - lastPaint >= 100) {
      lastPaint = time;
      paintRequested = false;
      draw();
    }
  }
  requestAnimationFrame(loop);
  window.addEventListener('pagehide', event => { if (!event.persisted) audio.dispose(); });
  const observer = new MutationObserver(() => {
    panel.inert = !!canvas.dataset.retrieval;
    if (filmTime !== undefined && !canvas.dataset.retrieval) finishFilm();
  });
  observer.observe(canvas, { attributes: true, attributeFilter: ['data-retrieval'] });

  function resetFilmRun() {
    travelPose = { ...pose };
    const { x, z } = sites.lab;
    const dx = pose.x - x, dz = pose.z - z;
    const distance = Math.hypot(dx, dz);
    if (labHazeAt(pose) > 0) {
      // Stage close approaches beyond the roof and turn toward the open basin.
      // Only the film uses this mark. The journey resumes at its saved pose.
      const yaw = distance > .01 ? Math.atan2(dz, -dx) : Math.PI / 2;
      const start = Math.max(46, distance);
      travelPose = { x: x - Math.cos(yaw) * start, z: z + Math.sin(yaw) * start, yaw };
    }
    sampleHeading();
    drive.reset();
    wake.reset();
  }

  function drawFilm(seconds: number, aspect: number) {
    if (filmTime === undefined) {
      filmTime = 0;
      resetFilmRun();
      heart ??= createGraftHeart(low);
      film = createGraftTransformation({ renderer, scene, walker, heart, eyes, witness, low, reduced: reduced.matches });
      audio.setEnabled(false);
    }
    if (seconds < filmTime) {
      filmTime = 0;
      resetFilmRun();
    }
    const from = Math.max(6, filmTime);
    filmTime = seconds;
    for (let dt = seconds - from; dt > .000001;) {
      const slice = Math.min(dt, 1 / 60);
      dt -= slice;
      frame = drive.update(slice * 1.5, 'gallop', dt <= .000001);
      if (frame.impacts.length) wake.step(seconds - dt, frame);
    }
    const growth = smoothstep(seconds, 1.8, 3.1);
    rig.update(seconds, frame.phase, growth);
    eyes.update(seconds, growth, (seconds * 1.8) % 1, smoothstep(seconds, 5.9, 7.7));
    wake.draw(seconds, frame, growth, canvas.height, smoothstep(seconds, 6, 9));
    options.updateTerrain(travelPose, camera, meters, frame, true);
    film!.draw(seconds, aspect);
  }

  function finishFilm() {
    film?.dispose();
    film = undefined;
    filmTime = undefined;
    travelPose = pose;
    sampleHeading();
    lastWitnessPaint = -Infinity;
    drive.reset();
    wake.reset();
    frame = frameForTerrain = drive.update(0, 'walk');
    lastTime = undefined;
    renderOnce();
  }

  function photo() {
    const shot = shotView();
    if (!controlsEnabled() || shot === 'heart') return;
    const image = document.createElement('canvas');
    const scale = Math.min(1, 1920 / Math.max(canvas.width, canvas.height));
    image.width = Math.round(canvas.width * scale);
    image.height = Math.round(canvas.height * scale);
    renderer.render(scene, camera);
    image.getContext('2d')!.drawImage(canvas, 0, 0, image.width, image.height);
    return image;
  }

  return {
    render: renderOnce, drawFilm, photo, finishFilm,
    park: () => chooseMotion('rest'),
    get driveState(): 'walking' | 'parked' { return motion === 'rest' ? 'parked' : 'walking'; },
    get pose() { return pose; },
    qa: {
      measure: () => ({ ...pulse.measure(), view: shotView(), motion, pose: { ...pose }, meters, extension: witness.extension,
        filmPose: filmTime === undefined ? undefined : { ...travelPose } }),
      step(dt: number) { step(dt); draw(); },
      strike() { const result = strike(); draw(); return result; },
    },
  };
}
