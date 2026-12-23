import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import walkerUrl from '../../../public/desert-walker/assets/walker.glb?url';
import { addEnvironment } from './environment';
import { approachGap, berthContact, departureClearance, departureSteer, oasisX, oasisZ, shoreDistance } from './shore';
import { heightAt } from './terrain';
import { labFloor } from './lab-layout';
import { addExterior } from './exterior';
import { pace, type GaitState } from './gait';
import { addCockpit } from './cockpit';
import { measureFrames } from './measure';
import { setupDeck } from './deck-controls';
import { openPortholes } from './portholes';
import { addInterior } from './interior';
import { addHatch, hatchPushbutton } from './hatch';
import { addRearCamera } from './rear-camera';
import { createRearConsole } from './rear-console';
import type { Action } from './voyage';
import { addDrone, type DroneController } from './drone';
import { createDronePanel } from './drone-panel';
import { createPhotos } from './photos';
import { createCruise, forwardGap } from './cruise';
import { createPeriscope } from './periscope';
import { createQuality } from './quality';
import { trackTravelWakeLock } from './travel-wake-lock';
import { createAmbience } from './ambience';
import { inspection } from './inspection';
import { installLookControls } from './look-controls';
import { controlKey, heldControls, keyLabel, lookSettings, textEntry } from './control-preferences';
import { createSurveyRelay } from './survey-relay';
import { createRoamerCall } from './roamer-call';
import { protectedSignal } from './quiet-radio';
import { createLandingIntro } from './landing-intro';
import { playGardener, playGraft, playRetrieval, replayEnding } from './retrieval';
import { createGraftCampaign } from './graft-campaign';
import type { GraftFrame } from './graft-drive';
import { addCultivationRig } from './gardener-rig';
import { bootGame, type Session } from './game-menu';
import type { Journey, Slot } from './saves';
import { MAX_WAYPOINTS, WRECK, canWalkPastLandmarks, canWalkPastWreck, landmarkClearance, copyFieldLog, roamingVehicleClearance, wreckVehicleClearance, type FieldLog } from './discovery';
import { prepareColonyPrints } from './colony-print';
import { createWreck } from './wreck';
import { onWormBed } from './worms';
import { activateLayout, chapterFor, chapterSampleSites, landmarkIds, sites, nearestWell, type SiteId } from './chapter';
import { createLandmarks } from './landmarks';
import { labHazeAt } from './lab-conditions';
import { createSurveyBoundary, perimeterWarning } from './survey-boundary';
import { growth } from './harvest';
import { nextSurvey, surveyKind, visit, withinSite } from './expedition';
import { devControls, fault, stormSheltered } from './condition';
import { nearestBlossoms } from './blossoms';
import { createArrivalScene, type SurveySite } from './arrival';
import { createCultureScene } from './culture-scene';
import { showRecoveredPage } from './clipboard';
import './study.css';

declare global {
  interface Window {
    walkerModel?: THREE.Object3D;
    walkerHatch?: ReturnType<typeof addHatch>;
    walkerDrone?: DroneController;
    walkerGait?: {
      camera: THREE.PerspectiveCamera;
      renderer: THREE.WebGLRenderer;
      sample(seconds: number, draw?: boolean, stopAt?: number, steer?: number, throttle?: number): GaitState;
    };
  }
}

const canvas = document.querySelector<HTMLCanvasElement>('#walker')!;
const wreckSightingRange = 21;
const wreckParkRange = 16.5;
const wreckAccessRange = 18;
const wreckSteeringRange = 15.5;
const wreckSurveyWeatherLimit = .32;
const flowerSightline = 5;
const flowerSurveyRange = 18;
const wormParkRange = 10;
const roamingSurveyRange = 42;
const chapterSamples = Object.keys(chapterSampleSites) as (keyof typeof chapterSampleSites)[];
type PendingSurvey = { site: SurveySite; id?: SiteId; flowers?: THREE.Object3D };
const status = document.querySelector<HTMLParagraphElement>('#status')!;
const hint = document.querySelector<HTMLParagraphElement>('#camera-hint')!;
const presetButtons = [...document.querySelectorAll<HTMLButtonElement>('button[data-view]')];
const resetButton = document.querySelector<HTMLButtonElement>('#reset')!;
const strideControl = document.querySelector<HTMLLabelElement>('#stride-control')!;
const stride = document.querySelector<HTMLInputElement>('#stride')!;
const hatchToggle = document.querySelector<HTMLButtonElement>('#hatch-toggle')!;
const stabilize = document.querySelector<HTMLButtonElement>('#stabilize')!;
const lightsSwitch = document.querySelector<HTMLButtonElement>('#cabin-lights')!;
const soundSwitch = document.querySelector<HTMLButtonElement>('#sound')!;
const walkToggle = document.querySelector<HTMLButtonElement>('#walk-toggle')!;
const driveState = document.querySelector<HTMLSpanElement>('#drive-state')!;
const driveReadout = document.querySelector<HTMLDivElement>('#drive-readout')!;
const driveBearing = document.querySelector<HTMLSpanElement>('#drive-bearing')!;
const driveDistance = document.querySelector<HTMLSpanElement>('#drive-distance')!;
const throttleControl = document.querySelector<HTMLLabelElement>('#throttle-control')!;
const throttleInput = document.querySelector<HTMLInputElement>('#throttle')!;
const throttleValue = document.querySelector<HTMLOutputElement>('#throttle-value')!;
const driveSpeed = document.querySelector<HTMLSpanElement>('#drive-speed')!;
const driveGrade = document.querySelector<HTMLSpanElement>('#drive-grade')!;
const steering = document.querySelector<HTMLDivElement>('#steering')!;
const turnLeft = document.querySelector<HTMLButtonElement>('#turn-left')!;
const turnRight = document.querySelector<HTMLButtonElement>('#turn-right')!;
const stand = document.querySelector<HTMLButtonElement>('#stand')!;
const interlock = document.querySelector<HTMLSpanElement>('#interlock')!;

const exteriorViews = {
  trail: { direction: [1.1, .61, -.88], offset: [.26, -.10, 0], zoom: .84 },
  threeQuarter: { direction: [-1.55, 0.17, -1.75], offset: [0, 0, 0], zoom: 0.81 },
  profile: { direction: [0, 0.14, -1], offset: [0, 0, 0], zoom: 0.83 },
  bow: { direction: [-1, 0.21, 0], offset: [0, 0, 0], zoom: 0.83 },
  leg: { direction: [-1.4, 0.21, 1.8], offset: [-0.25, -0.195, 0.145], zoom: 0.40 },
} as const;
type View = keyof typeof exteriorViews | 'cockpit';

async function start(saved?: Journey, slotId = '',
  beforeLandfall?: (pose: Journey['pose']) => 'saved' | 'full' | 'unavailable',
  persist?: () => boolean, beforeGraft?: () => boolean,
  reportSlot?: () => Slot | undefined, exportBeforePublication?: () => boolean): Promise<Session | undefined> {
  const params = new URLSearchParams(window.location.search);
  const exporting = params.has('export');
  const shorePreview = !__GAME__ && params.has('shore');
  const dunes = __GAME__ || params.has('dunes') || shorePreview;
  if (!dunes) {
    const link = document.createElement('a');
    link.href = '?pilot&dunes';
    link.textContent = 'Start voyage ↗';
    link.style.color = 'inherit';
    document.querySelector('header p')!.replaceChildren(link);
  }
  for (const button of presetButtons) {
    button.hidden = button.dataset.view === 'trail' || (dunes && button.dataset.view !== 'cockpit');
  }
  resetButton.hidden = dunes;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = params.has('measure');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.035, dunes ? (__GAME__ ? 780 : 650) : 240);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.maxPolarAngle = Math.PI * 0.485;

  const fieldLog: FieldLog | undefined = __GAME__
    ? copyFieldLog(saved?.fieldLog ?? {
      seen: false, recovered: false, notes: '',
      ...(!saved ? {
        waypoint: 'oasis', relayReceived: false,
        chapter: {
          visited: [], surveyed: [], papers: [],
          layout: { version: 1, seed: Math.floor(Math.random() * 0x100000000) },
        },
      } : {}),
    })
    : undefined;
  if (__GAME__) activateLayout(fieldLog?.chapter?.layout);

  const [{ scene: model }, environment] = await Promise.all([
    new GLTFLoader().loadAsync(walkerUrl),
    addEnvironment(scene, dunes, fieldLog),
    __GAME__ ? prepareColonyPrints() : undefined,
  ]);
  const bounds = new THREE.Box3().setFromObject(model);
  const origin = bounds.getCenter(new THREE.Vector3());
  model.name = 'WalkerPhase2';
  model.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      // The thin hull emblems use the same finish on both sides.
      for (const material of materials) {
        if (material.name !== 'RaidGuild_Canonical_Oxide_Decal') continue;
        material.forceSinglePass = true;
        // Both emblems share one map. Leave room for the field journal and wreck art.
        if (__GAME__ && material.map?.image?.width > 576) {
          const decal = document.createElement('canvas');
          decal.width = decal.height = 576;
          const ink = decal.getContext('2d')!;
          ink.imageSmoothingQuality = 'high';
          ink.drawImage(material.map.image, 0, 0, 576, 576);
          material.map.image = decal;
          material.map.needsUpdate = true;
        }
      }
      object.castShadow = materials.some((material) => !material.transparent);
      object.receiveShadow = true;
    }
  });
  if (__GAME__) delete canvas.dataset.acknowledgedFaults;
  let relayVolume = .5;
  const wreckSite = __GAME__ ? createWreck(model) : undefined;
  const wreck = wreckSite?.wreck;
  if (__GAME__ && wreckSite) scene.getObjectByName('Basin coordinates')!.add(wreckSite.wreck, wreckSite.plume);
  const landmarks = __GAME__ ? createLandmarks(scene.getObjectByName('Basin coordinates')!, environment.blossoms!) : undefined;
  const roamer = __GAME__ ? landmarks?.roamer : undefined;
  const flowers = __GAME__ ? scene.getObjectByName('Blood blossoms') : undefined;
  const samplePoint = __GAME__ ? new THREE.Vector3() : undefined!;
  const wreckTarget = __GAME__ ? wreck?.getObjectByName('Wreck log target') : undefined;
  const pilotGoggles = __GAME__ ? wreck?.getObjectByName('Pilot survey goggles') : undefined;
  const gogglesTarget = pilotGoggles?.getObjectByName('Wreck goggles target');
  if (pilotGoggles) pilotGoggles.visible = (fieldLog?.condition?.goggles ?? 'missing') === 'missing';
  const wreckPoint = __GAME__ ? new THREE.Vector3() : undefined;

  function canReachWreckItem(target: THREE.Object3D, x: number, z: number, ray?: THREE.Raycaster) {
    if (Math.hypot(dunePose.x - WRECK.x, dunePose.z - WRECK.z) > 24) return false;
    target.getWorldPosition(wreckPoint!);
    return Math.hypot(model.position.x + x - wreckPoint!.x, model.position.z + z - wreckPoint!.z) <= 3.2
      && (!ray || ray.intersectObject(target, false).length > 0);
  }
  const exterior = addExterior(model, dunes, __GAME__ && roamer ? () => roamer.position : undefined);
  openPortholes(model);
  const cockpit = addCockpit(model, dunes);
  const floorPlan = addInterior(model, dunes);
  const hatch = addHatch(model, dunes);
  const deckLights = floorPlan.lights.map((light) => ({ light, intensity: light.intensity }));
  model.getObjectByName('Weathered pilot cab')?.traverse((object) => {
    if (object instanceof THREE.Mesh) object.receiveShadow = true;
  });
  model.position.sub(new THREE.Vector3(origin.x, bounds.min.y, origin.z));
  const travelOrigin = model.position.clone();
  scene.add(model);
  const rearCamera = addRearCamera(model, scene, renderer, dunes ? 650 : 210);
  const quality = __GAME__ ? createQuality(renderer, scene, canvas) : undefined;
  const lowForestDetail = () => canvas.dataset.qualityPreset === 'low' ||
    (canvas.dataset.qualityPreset === 'auto' && renderer.getPixelRatio() < .85);
  let cultivationRig: ReturnType<typeof addCultivationRig> | undefined;
  let graft: ReturnType<typeof createGraftCampaign> | undefined;
  let attachGraftShutter: ReturnType<typeof createPhotos> | undefined;
  let seededAt = -Infinity;

  function updateCultivationRig(now: number) {
    if (fieldLog?.grafted) {
      const formerRig = model.getObjectByName('Gardener cultivation rig');
      if (formerRig) formerRig.visible = false;
      return;
    }
    const culture = fieldLog?.chapter?.culture;
    if (culture?.gardenerFrom === undefined) return;
    if (!cultivationRig) {
      cultivationRig = addCultivationRig(model, lowForestDetail());
      renderer.shadowMap.needsUpdate = true;
    }
    const time = gameTime(now);
    // A successful footfall releases a short pulse, even at slow throttle.
    const planting = !!culture.armed && drive === 'walking' && time - seededAt < 520;
    cultivationRig(time / 1000, renderer.getPixelRatio(), planting && !reducedMotion.matches);
  }


  function renderDrone(storm: number, draw: () => void) {
    const fog = scene.fog;
    if (!__GAME__ || !(fog instanceof THREE.Fog) || drone?.snapshot.preset !== 'periscope') return draw();
    // The elevated lens can see past the ground-level haze. Keep the far fog
    // inside the rendered terrain and preserve the visibility limits of storms.
    const altitude = drone.camera.position.y;
    const visibility = THREE.MathUtils.smoothstep(altitude, 8, 28)
      * (1 - THREE.MathUtils.smoothstep(storm, .06, .57));
    const { near, far } = fog;
    fog.near = THREE.MathUtils.lerp(near, 65, visibility);
    fog.far = THREE.MathUtils.lerp(far, 320, visibility);
    try { draw(); }
    finally { fog.near = near; fog.far = far; }
  }

  function refreshRear(feed?: Parameters<typeof rearCamera.refresh>[0]) {
    rearCamera.refresh(feed);
    if (params.has('measure') || exporting) canvas.dataset.monitorFeed = feed ? 'drone' : 'rear';
  }

  const size = bounds.getSize(new THREE.Vector3());
  const radius = size.length() / 2;
  const center = new THREE.Vector3(0, size.y / 2, 0);
  const cabinForward = cockpit.target.clone().sub(cockpit.eye).normalize();
  const cabinBearing = new THREE.Spherical().setFromVector3(cabinForward);
  const cabinLook = new THREE.Spherical().copy(cabinBearing);
  const lookTarget = new THREE.Vector3();
  const hullOrientation = new THREE.Quaternion();
  const cabinFillOffset = new THREE.Vector3(.32, .28, -.35);
  const cabinBounce = new THREE.PointLight('#ffca99', 0, 4, 2);
  model.localToWorld(cabinBounce.position.copy(cockpit.eye).add(cabinFillOffset));
  scene.add(cabinBounce);
  controls.minDistance = radius * 0.9;
  controls.maxDistance = radius * 7;

  let measure: ReturnType<typeof measureFrames> | null = null;
  let instruments: ReturnType<typeof inspection> | undefined;
  let cultureScene: ReturnType<typeof createCultureScene> | undefined;
  let drone: DroneController | undefined;
  let dronePanel: ReturnType<typeof createDronePanel> | undefined;
  let rearConsole: ReturnType<typeof createRearConsole> | undefined;
  let monitorTap: { id: number; x: number; y: number; distance: number; action: Action } | undefined;
  let scope: ReturnType<typeof createPeriscope> | undefined;
  let droneFrame: number | null = null;
  let droneChargeTimer = 0;
  let lastDroneRender = -Infinity;
  let droneFeed = false;
  const pausedFrames = __GAME__ ? new Set<FrameRequestCallback>() : undefined;
  let pausedAt: number | null = null;
  let pausedDuration = 0;
  let resumeSound = false;

  // View, hatch and stair transitions share a clock that excludes menu time.
  function gameTime(now = performance.now()) {
    return (pausedAt ?? now) - pausedDuration;
  }

  function deferUntilResume(frame: FrameRequestCallback) {
    if (pausedAt === null) return false;
    pausedFrames!.add(frame);
    return true;
  }

  const ambience = createAmbience(model, scene, camera, canvas, deckLights, render, dunes);
  const relay = __GAME__ && fieldLog
    ? createSurveyRelay(fieldLog, canvas, ambience.audioContext!) : undefined;
  const roamerCall = __GAME__ ? createRoamerCall(canvas, level => instruments?.setRadioDuck(level), gameTime, () => ambience.audioContext!()) : undefined;

  function renderCinematic(shot: THREE.PerspectiveCamera, now: number) {
    quality?.frame(now, true);
    const startMs = measure ? performance.now() : 0;
    renderer.render(scene, shot);
    measure?.(performance.now() - startMs);
  }

  let labFrame: number | undefined;
  let lastLabPaint = 0;
  function animateLab(labHaze: number) {
    if (!labHaze || drive !== 'parked' || canvas.dataset.camera !== 'outside' ||
        reducedMotion.matches || document.hidden || document.querySelector('dialog[open]')) return;
    if (labFrame !== undefined) return;
    labFrame = requestAnimationFrame(now => {
      labFrame = undefined;
      if (pausedAt !== null || document.hidden || canvas.dataset.camera !== 'outside' || drive !== 'parked') return;
      if (now - lastLabPaint >= 118) {
        lastLabPaint = now;
        render();
      } else animateLab(labHaze);
    });
  }

  function render() {
    if (__GAME__ && pausedAt !== null) return;
    if (__GAME__ && graft) {
      graft.render();
      return;
    }
    const now = performance.now();
    if (__GAME__) {
      updateCultivationRig(now);
      const openingShot = landing?.shot(now, camera.aspect);
      if (openingShot) {
        renderCinematic(openingShot, now);
        return;
      }
      if (arrivalScene?.active) {
        relay?.pause();
        if (instruments) {
          instruments.update(drive, dunePose, reducedMotion.matches);
          const { hour, storm, headlights, time } = instruments.ctx;
          environment.setAtmosphere(hour, storm, headlights, time, camera, __GAME__ && lowForestDetail());
        }
        // Instruments update the roaming Walker before the camera frames its seat.
        const shot = arrivalScene.shot(camera.aspect)!;
        const visible = model.visible;
        model.visible = visible && arrivalScene.showWalker;
        try { renderCinematic(shot, now); }
        finally { model.visible = visible; }
        return;
      }
    }
    const cultureShot = __GAME__ ? cultureScene?.shot(camera.aspect) : undefined;
    const view = canvas.dataset.camera;
    const labHaze = __GAME__ ? labHazeAt(dunePose) : 0;
    if (__GAME__) {
      const haze = labHaze.toFixed(2);
      if (canvas.dataset.labHaze !== haze) canvas.dataset.labHaze = haze;
      animateLab(labHaze);
    }
    let effectiveStorm = 0;
    let feedCpuMs = 0;
    let feedCalls = 0;
    let feedTriangles = 0;
    if (drone) {
      if (view !== 'monitor' && !(__GAME__ && dronePanel?.remote)) {
        drone.setExpanded(false);
        drone.recall(now);
      }
      drone.update(now, camera.aspect, dunePose.yaw, reducedMotion.matches);
      dronePanel?.update();
      queueDroneRefresh(drone.snapshot);
    }
    if (instruments) {
      if (instruments.update(drive, dunePose, reducedMotion.matches)) renderer.shadowMap.needsUpdate = true;
      const {hour, storm, headlights, time} = instruments.ctx;
      if (__GAME__) {
        relay?.update({ time: gameTime(now), walking: drive === 'walking', storm, sound: canvas.dataset.sound === 'on',
          volume: relayVolume, paused: pausedAt !== null || document.hidden || !!arrivalScene?.active || !!cultureShot });
        rearConsole?.update(time, reducedMotion.matches);
      }
      const localStorm = view === 'outside' && (!__GAME__ || !stormSheltered(fieldLog))
        ? Number(canvas.dataset.dust) * .92 * (__GAME__ ? 1 - labHaze : 1) : 0;
      effectiveStorm = Math.max(storm, localStorm);
      environment.setAtmosphere(hour, effectiveStorm, headlights, time, camera, __GAME__ && lowForestDetail());
      ambience.setHeadlights(headlights > 0);
      ambience.setWeather(effectiveStorm, instruments.ctx.flow);
      if (__GAME__) instruments.renderBench(cultureShot?.reveal);
      if (cultureShot) {
        ambience.update();
        renderCinematic(cultureShot.camera, now);
        return;
      }
      const sky = Math.floor(hour * 60) + '/' + storm;
      const droneState = drone?.snapshot;
      const useDrone = view === 'monitor' && !!dronePanel?.active && droneState?.phase !== 'docked';
      if (__GAME__ && rearConsole?.active) {
        if (measure || exporting) canvas.dataset.monitorFeed = canvas.dataset.rearPage;
        // Force a fresh frame when the console switches back to either camera.
        lastRearSky = '';
        droneFeed = false;
      } else if (useDrone && drone && droneState) {
        if (!drone.expanded && (!droneFeed || now - lastRearFrame >= 95)) {
          const label = droneState.phase === 'returning' ? (droneState.lowBattery ? 'LOW BAT · HOME' : 'RETURNING')
            : droneState.phase === 'launching' ? 'IN TRANSIT' : String(droneState.heading).padStart(3, '0') + '°';
          const feedStart = measure ? performance.now() : 0;
          if (__GAME__) {
            renderDrone(effectiveStorm, () => refreshRear({ camera: drone!.camera, craft: drone!.craft, label }));
          } else refreshRear({ camera: drone.camera, craft: drone.craft, label });
          if (measure) {
            feedCpuMs = performance.now() - feedStart;
            ({ calls: feedCalls, triangles: feedTriangles } = renderer.info.render);
          }
          lastRearFrame = now;
          droneFeed = true;
        }
      } else if ((view === 'monitor' || (view === 'deck' && rearCamera.inView(camera))) &&
          (droneFeed || sky !== lastRearSky || (drive !== 'parked' && now - lastRearFrame >= (view === 'monitor' ? 65 : 180)))) {
        refreshRear();
        lastRearFrame = now;
        lastRearSky = sky;
        droneFeed = false;
      }
    }
    ambience.update();
    if (__GAME__) quality?.frame(now, drive !== 'parked', drive === 'parked' && !!dronePanel?.active && drone?.snapshot.phase !== 'docked' ? (drone?.expanded ? 18 : 10) : 0);
    const startMs = measure ? performance.now() : 0;
    if (drone?.expanded && dronePanel?.active && (view === 'monitor' || (__GAME__ && dronePanel.remote))) {
      drone.craft.visible = false;
      try {
        if (__GAME__) renderDrone(effectiveStorm, () => renderer.render(scene, drone!.camera));
        else renderer.render(scene, drone.camera);
      }
      finally { drone.craft.visible = true; }
    } else {
      if (__GAME__ && scope) scope.update(now, camera.aspect, dunePose.yaw);
      renderer.render(scene, __GAME__ && scope?.viewing ? scope.camera : camera);
    }
    measure?.(performance.now() - startMs + feedCpuMs, feedCalls, feedTriangles);
  }

  function droneNeedsFrame(state: DroneController['snapshot']) {
    return state.phase !== 'docked' || (dronePanel?.active && state.battery < 1);
  }

  function queueDroneRefresh(state: DroneController['snapshot']) {
    if (document.hidden || drive !== 'parked') return;
    if (__GAME__ && state.phase === 'docked' && state.battery < .22 && !dronePanel?.active && waitingSurvey()) {
      if (!droneChargeTimer) droneChargeTimer = window.setTimeout(() => {
        droneChargeTimer = 0;
        if (pausedAt === null && !document.hidden && waitingSurvey()) render();
      }, 330);
    } else if (droneFrame === null && droneNeedsFrame(state)) {
      droneFrame = requestAnimationFrame(drawDrone);
    }
  }

  function stopDroneRefresh() {
    if (droneFrame !== null) cancelAnimationFrame(droneFrame);
    droneFrame = null;
    if (__GAME__) {
      clearTimeout(droneChargeTimer);
      droneChargeTimer = 0;
    }
  }

  function drawDrone(now: number) {
    droneFrame = null;
    if (__GAME__ && pausedAt !== null) return;
    if (document.hidden || drive !== 'parked') return;
    const state = drone?.snapshot;
    if (!state || !droneNeedsFrame(state)) return;
    const interval = state.phase === 'docked' ? 330 : drone?.expanded ? 55 : 95;
    if (now - lastDroneRender >= interval) {
      lastDroneRender = now;
      render();
    } else droneFrame = requestAnimationFrame(drawDrone);
  }

  let selectedView: View = 'threeQuarter';
  let freelyOrbiting = false;
  let dragStart: { id: number; x: number; y: number; distance: number } | null = null;
  let dialDrag: {
    id: number;
    x: number;
    y: number;
    turned: boolean;
    turn(pixels: number, released: boolean): void;
    tap(): void;
  } | null = null;

  function stopDialDrag() {
    if (!dialDrag) return;
    const { id } = dialDrag;
    dialDrag = null;
    canvas.classList.remove('turning-dial');
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  let hatchFraming = false;
  let hatchProgress = 0;
  let hatchOpen = false;
  let hatchFrame: number | null = null;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const landing = __GAME__ && !saved && !reducedMotion.matches
    ? createLandingIntro(model, canvas, render, () => instruments?.resetTimer())
    : undefined;
  const arrivalScene = __GAME__ && wreck
    ? createArrivalScene(canvas, wreck, gameTime, render, () => pausedAt !== null, reducedMotion,
      () => drone, event => ambience.droneSound(event), flowers, site => {
        if (site === 'roamer') roamerCall?.skip();
      })
    : undefined;
  let wreckSurveyFrame: number | null = null;
  let pendingSurvey: PendingSurvey | undefined;
  let avoidanceSteer = 0;
  canvas.dataset.hatch = 'closed';
  canvas.dataset.rearMode = 'color';
  canvas.dataset.stable = 'false';
  canvas.dataset.cabinLights = 'on';
  canvas.dataset.sound = 'off';
  let stabilized = false;
  let cabinLights = true;
  let nearHatch = false;
  let drive: 'parked' | 'walking' | 'parking' = 'parked';
  const syncTravelWakeLock = __GAME__ ? trackTravelWakeLock(() =>
    pausedAt === null && (graft?.driveState ?? drive) === 'walking') : undefined;
  let arrived = false;
  let landfallRecorded = false;
  let elapsed = 0;
  let stopAt = Infinity;
  let lastTick: number | null = null;
  let driveFrame: number | null = null;
  let previousDistance = 0;
  let lastRunDistance = 0;
  let currentSpeed = 0;
  let lastManualTime = 0;
  let throttle = .29;
  let cadence = 1;
  let dunePose = { x: 0, z: 0, yaw: 0 };
  let duneElevation = 0;
  let lastRearFrame = -Infinity;
  let lastRearSky = '';
  let throttleDrag: { id: number; x: number; y: number; value: number; moved: boolean } | null = null;
  let wheelDrag: { id: number; x: number; value: number } | null = null;
  const projectedHandle = new THREE.Vector3();
  const projectedRim = __GAME__ ? new THREE.Vector3() : undefined;
  canvas.dataset.throttle = String(throttle);
  const steeringKeys = new Set<string>();
  const heldSteering = __GAME__ ? heldControls(steeringKeys) : undefined;
  const heldTurns = new Map<number, number>();
  let requestedSteer = 0;
  canvas.dataset.drive = 'parked';
  canvas.dataset.heading = '0';
  canvas.dataset.worldX = '0';
  canvas.dataset.worldZ = '0';
  canvas.dataset.steer = '0';
  canvas.dataset.travel = '0';

  const cruise = __GAME__ && fieldLog ? createCruise(canvas, fieldLog) : undefined;
  const boundary = __GAME__ ? createSurveyBoundary(canvas) : undefined;

  function isPilotSeated() {
    return canvas.dataset.camera === 'cockpit' && !deck.isActive();
  }

  function updateSteeringInput() {
    const inputs = [...heldTurns.values()];
    const left = steeringKeys.has('a') || inputs.includes(1);
    const right = steeringKeys.has('d') || inputs.includes(-1);
    turnLeft.setAttribute('aria-pressed', String(left));
    turnRight.setAttribute('aria-pressed', String(right));
    const held = Number(left) - Number(right);
    requestedSteer = __GAME__ ? THREE.MathUtils.clamp(held + (wheelDrag?.value ?? 0), -1, 1) : held;
  }

  function stopWheelDrag() {
    if (!wheelDrag) return;
    const { id } = wheelDrag;
    wheelDrag = null;
    canvas.classList.remove('steering-wheel', 'over-wheel');
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    updateSteeringInput();
    if (!steeringKeys.size && !heldTurns.size) {
      exterior.holdCourse();
      cockpit.setSteering(0);
    }
  }

  function clearSteering() {
    steeringKeys.clear();
    if (__GAME__) heldSteering!.clear();
    heldTurns.clear();
    if (__GAME__) {
      stopWheelDrag();
      if (canvas.classList.contains('over-wheel')) document.getElementById('object-tag')!.hidden = true;
      canvas.classList.remove('over-wheel');
    }
    updateSteeringInput();
  }

  function canWalk() {
    return (__GAME__ ? !arrivalScene?.active && (!arrived || isPilotSeated()) : !arrived) && !stabilized && canvas.dataset.hatch === 'closed' && !deck.isActive();
  }

  function cadenceAt(value: number) {
    return value <= .29 ? .55 + .45 * value / .29 : 1 + 1.1 * (value - .29) / .71;
  }

  function setThrottle(value: number) {
    const cap = __GAME__ && fault(fieldLog,'throttle') ? .25 : 1;
    const percent = Math.round(THREE.MathUtils.clamp(value, 0, cap) * 100);
    throttle = percent / 100;
    throttleInput.value = String(percent);
    throttleValue.value = String(percent) + '%';
    canvas.dataset.throttle = String(throttle);
    cockpit.setThrottle(throttle);
    if (__GAME__) instruments?.refreshDrive();
    if (drive === 'parked') render();
  }

  function sampleGait(seconds: number, draw = true, parkRequest = Infinity, steer = 0,
    setting = throttle, frameSeconds = 0): GaitState {
    const state = exterior.setGait(seconds, parkRequest, steer, setting);
    const travel = previousDistance + state.distance;
    const culture = __GAME__ ? fieldLog?.chapter?.culture : undefined;
    const planting = culture?.gardenerFrom !== undefined ? culture : undefined;
    const lastTrail = planting?.trail?.at(-1);
    const footprints = environment.setPose(state.pose, travelOrigin, state.landings,
      __GAME__ ? gameTime() : undefined);
    if (__GAME__ && planting && planting.trail?.at(-1) !== lastTrail) seededAt = gameTime();
    if (dunes) {
      dunePose = state.pose;
      if (__GAME__ && fieldLog) {
        const range = Math.hypot(dunePose.x - WRECK.x, dunePose.z - WRECK.z);
        if (wreck) wreck.visible = range <= 55;
        if (!fieldLog.seen && range <= wreckSightingRange) {
          fieldLog.seen = true;
          fieldLog.seenHour = instruments?.ctx.hour ?? 15.5;
        }
        const here = withinSite(dunePose.x, dunePose.z);
        if (here) visit(fieldLog, here);
        const discovery = fieldLog.recovered ? 'recovered' : fieldLog.seen ? 'seen' : 'signal';
        if (canvas.dataset.discovery !== discovery) canvas.dataset.discovery = discovery;
      }
      if (__GAME__ && flowers && !fieldLog?.flowersShown &&
          !fieldLog?.chapter?.surveyed.includes(nearestWell(dunePose.x, dunePose.z, 'flower')) &&
          surveyDistance(nearestBlossoms(flowers, dunePose.x, dunePose.z).position) <= flowerSurveyRange) {
        if (!canvas.dataset.flowerNearby) canvas.dataset.flowerNearby = 'true';
      } else if (__GAME__ && canvas.dataset.flowerNearby) delete canvas.dataset.flowerNearby;
      duneElevation = state.elevation;
      // Speed reflects actual travel, including braking, measured against real time.
      if (frameSeconds > 0) currentSpeed = state.parked ? 0 : Math.max(0, (state.distance - lastRunDistance) * 1.5 / frameSeconds);
      if (frameSeconds > 0) lastRunDistance = state.distance;
      const grade = Math.round(state.grade * 100);
      const gradeText = grade === 0 ? 'Level' : Math.abs(grade) + '% ' + (grade > 0 ? 'uphill' : 'downhill');
      const speedText = currentSpeed.toFixed(2) + ' m/s';
      if (driveGrade.textContent !== gradeText) driveGrade.textContent = gradeText;
      if (driveSpeed.textContent !== speedText) driveSpeed.textContent = speedText;
      canvas.dataset.grade = state.grade.toFixed(4);
      canvas.dataset.elevation = (state.elevation * 1.5).toFixed(4);
      canvas.dataset.speed = currentSpeed.toFixed(4);
      canvas.dataset.footprints = String(footprints);
    }
    cockpit.setSteering(state.steer);
    ambience.setGait(state, seconds, parkRequest);
    renderer.shadowMap.needsUpdate = true;
    const heading = THREE.MathUtils.radToDeg(state.pose.yaw);
    canvas.dataset.heading = heading.toFixed(4);
    canvas.dataset.worldX = (state.pose.x * 1.5).toFixed(4);
    canvas.dataset.worldZ = (state.pose.z * 1.5).toFixed(4);
    canvas.dataset.steer = state.steer.toFixed(4);
    const bearing = THREE.MathUtils.euclideanModulo(Math.round(-heading), 360);
    const bearingText = 'Bearing ' + String(bearing).padStart(3, '0') + '°';
    const distanceText = (travel * 1.5).toFixed(1) + ' m traveled';
    if (driveBearing.textContent !== bearingText) driveBearing.textContent = bearingText;
    if (driveDistance.textContent !== distanceText) driveDistance.textContent = distanceText;
    canvas.dataset.travel = travel.toFixed(4);
    canvas.dataset.phase = state.phase.toFixed(4);
    if (deck.isActive()) {
      deck.followHull();
      const now = performance.now();
      const monitor = canvas.dataset.camera === 'monitor';
      if (!dunes && draw && (state.parked || now - lastRearFrame >= (monitor ? 40 : 100)) &&
          (monitor || (canvas.dataset.camera === 'deck' && rearCamera.inView(camera)))) {
        refreshRear();
        lastRearFrame = now;
      }
    } else if (selectedView === 'cockpit') {
      aimCabinCamera();
    }
    if (__GAME__) boundary?.update(dunePose, drive);
    if (draw) render();
    return state;
  }

  function animateDrive(now: number, preview = false) {
    driveFrame = null;
    if ((__GAME__ && pausedAt !== null) || drive === 'parked' || (document.hidden && !preview)) return;
    const frameSeconds = lastTick === null ? 0 : Math.max(0, (now - lastTick) / 1000);
    const steer = drive === 'walking' && isPilotSeated() ? requestedSteer : 0;
    let state: GaitState;
    if (dunes && drive === 'walking') {
      let leavingSirocco = __GAME__ && arrived;
      // Integrate the eased cadence across the whole frame, including dropped frames.
      const target = cadenceAt(__GAME__ && (leavingSirocco || boundary?.turn) && !fault(fieldLog, 'throttle') ? .70 : throttle);
      let travelSeconds = frameSeconds;
      const passing = __GAME__ ? roamer?.position : undefined;
      if (__GAME__ && !leavingSirocco && cruise && fieldLog?.cruiseSeconds) {
        const knownWreck = fieldLog.approachShown || fieldLog.wreckSurveyPending || fieldLog.recovered;
        const survey = nextSurvey(fieldLog, dunePose, true);
        const boundaryGap = perimeterWarning - (boundary?.distance ?? 0);
        const shoreAhead = onApproach(dunePose, sites.oasis);
        const approach = Math.min(shoreAhead ? approachGap(dunePose.x, dunePose.z) : Infinity, survey.gap,
          knownWreck ? Infinity : forwardGap(dunePose, WRECK, wreckParkRange),
          passing && !fieldLog.roamerSurveyed && !surveyWait()
            ? forwardGap(dunePose, passing, roamingSurveyRange + 12) : Infinity);
        // The safety buffer applies only while a known obstacle is ahead.
        const clearance = Math.min(survey.clearance, boundaryGap,
          knownWreck ? forwardGap(dunePose, WRECK, wreckSteeringRange) : Infinity,
          passing ? surveyDistance(passing) - roamingVehicleClearance - 6 : Infinity);
        travelSeconds = cruise.advance(frameSeconds, approach, clearance, pace * cadenceAt(1), !!boundary?.turn);
        const extra = travelSeconds - frameSeconds;
        if (instruments?.ctx.flow) instruments.ctx.hour = (instruments.ctx.hour + extra / 300) % 24;
        fieldLog.journeySeconds = (fieldLog.journeySeconds ?? 0) + extra;
      }
      if (__GAME__ && fieldLog && instruments) {
        landmarks?.updateRoamer(dunePose, instruments.ctx.storm, fieldLog, reducedMotion.matches, instruments.ctx.hour,
          !protectedSignal(instruments.ctx));
      }
      // Cruise advances the gait faster while keeping steering at the normal turn rate.
      const playerSteer = travelSeconds > frameSeconds ? steer * frameSeconds / travelSeconds : steer;
      const blend = 1 - Math.exp(-travelSeconds / .45);
      const next = elapsed + target * travelSeconds + (cadence - target) * .45 * blend;
      cadence += (target - cadence) * blend;
      do {
        const shoreGap = approachGap(dunePose.x, dunePose.z);
        if (__GAME__) {
          if (!leavingSirocco && shoreGap <= 35 && shoreGap > 0 && onApproach(dunePose, sites.oasis)) {
            if (!canvas.dataset.landfallApproach) canvas.dataset.landfallApproach = 'true';
          } else if (canvas.dataset.landfallApproach) delete canvas.dataset.landfallApproach;
        }
        const firstWreck = __GAME__ && fieldLog && !fieldLog.approachShown &&
          !fieldLog.wreckSurveyPending && !fieldLog.recovered;
        const approach = __GAME__ && fieldLog ? nextSurvey(fieldLog, dunePose) : undefined;
        const wreckGap = __GAME__
          ? surveyDistance(WRECK) - (firstWreck ? wreckParkRange : wreckSteeringRange) : Infinity;
        // A parked machine can start again facing a solid building. Allow a full
        // turn before reaching its collision radius, even on an uncharted route.
        let yardId: typeof landmarkIds[number] | undefined;
        let yardGap = Infinity;
        if (__GAME__) {
          for (const id of landmarkIds) {
            const gap = surveyDistance(sites[id]) - (sites[id].radius - 1);
            if (gap >= yardGap) continue;
            yardId = id;
            yardGap = gap;
          }
        }
        const passingGap = passing ? surveyDistance(passing) - roamingVehicleClearance - 4 : Infinity;
        const stopGap = __GAME__ ? Math.min(shoreGap, wreckGap, yardGap, passingGap, approach?.gap ?? Infinity) : shoreGap;
        const turn = __GAME__ && leavingSirocco ? departureSteer(dunePose)
          : __GAME__ && boundary?.turn ? boundary.turn
          : __GAME__ && passing && passingGap <= 0 ? steerAround(steer, passing, roamingVehicleClearance + 1)
          : __GAME__ && yardId && yardGap <= 0 ? steerAround(steer, sites[yardId], landmarkClearance(yardId) + .5)
          : __GAME__ && !firstWreck && wreckGap <= 0 ? steerAround(steer, WRECK, wreckVehicleClearance + .5) : playerSteer;
        if (__GAME__ && yardGap > 0 && wreckGap > 0 && passingGap > 0) avoidanceSteer = 0;
        const step = Math.max(.45, stopGap / (pace * 1.6));
        const limit = __GAME__ && boundary
          ? Math.min(avoidanceSteer ? 1.5 : Infinity, Math.max(.45, (perimeterWarning - boundary.distance) / pace)) : Infinity;
        elapsed = Math.min(next, elapsed + Math.min(step, limit));
        state = sampleGait(elapsed, elapsed === next, stopAt, turn, throttle, elapsed === next ? frameSeconds : 0);
        if (__GAME__ && boundary?.readyToPark) {
          toggleDrive();
          if (elapsed < next) {
            elapsed += (next - elapsed) / cadence;
            state = sampleGait(elapsed, true, stopAt, 0, throttle, frameSeconds);
          }
          break;
        }
        const gapAfter = approachGap(state.pose.x, state.pose.z);
        if (__GAME__ && leavingSirocco && gapAfter > departureClearance) {
          leavingSirocco = false;
          arrived = false;
          canvas.dataset.arrived = 'false';
          updateMachineControls();
        }
        const shoreReached = (__GAME__ ? !leavingSirocco && gapAfter <= berthContact : gapAfter <= 0);
        if (shoreReached) {
          if (__GAME__ && !landfallRecorded) {
            landfallRecorded = true;
            delete canvas.dataset.landfallApproach;
            if (beforeLandfall) canvas.dataset.returnCheckpoint = beforeLandfall(state.pose);
          }
          arrived = true;
          canvas.dataset.arrived = 'true';
          if (__GAME__ && fieldLog && !fieldLog.chapter?.surveyed.includes('oasis')) {
            visit(fieldLog, 'oasis');
            chapterFor(fieldLog).pending = 'oasis';
            pendingSurvey = { site: 'oasis', id: 'oasis' };
          }
        } else if (__GAME__ && firstWreck && surveyDistance(WRECK) <= wreckParkRange &&
            onApproach(state.pose, WRECK)) {
          fieldLog.wreckSurveyPending = true;
          pendingSurvey = { site: 'wreck' };
        } else if (__GAME__ && approach?.target && fieldLog) {
          const id = approach.target, point = sites[id];
          const d = surveyDistance(point) - point.radius;
          if (d <= 0 && d < approach.gap && onApproach(state.pose, point,
              point.kind === 'flower' ? flowerSightline : point.kind === 'worm' ? 4 : point.radius - 1)) {
            visit(fieldLog,id);
            chapterFor(fieldLog).pending = id;
            pendingSurvey = { site: surveyKind(id), id };
          }
        }
        if (__GAME__ && !shoreReached && !pendingSurvey && !fieldLog?.roamerSurveyed &&
            passing && yardGap > 6 && shoreGap > 15 && wreckGap > 8 && (approach?.gap ?? Infinity) > 6 &&
            surveyDistance(passing) <= roamingSurveyRange && onApproach(state.pose, passing, 27) &&
            automaticSurveyReady() && !canvas.dataset.droneLock) {
          pendingSurvey = { site: 'roamer' };
        }
        if (shoreReached || (__GAME__ && pendingSurvey)) {
          if (__GAME__ && pendingSurvey) {
            canvas.dataset.wreckScene = 'parking';
            dronePanel?.prepareSurvey!();
          }
          toggleDrive();
          elapsed += (next - elapsed) / cadence;
          state = sampleGait(elapsed, true, stopAt, 0, throttle, frameSeconds);
          break;
        }
      } while (elapsed < next);
    } else {
      elapsed += frameSeconds;
      state = sampleGait(elapsed, true, stopAt, steer, throttle, frameSeconds);
    }
    lastTick = now;
    if (drive === 'parking' && state.parked) {
      previousDistance += state.distance;
      currentSpeed = 0;
      if (dunes) canvas.dataset.speed = '0.0000';
      drive = 'parked';
      lastTick = null;
      if (__GAME__) boundary?.update(dunePose, drive);
      updateMachineControls();
      // Publish the return heading even if the parked scene has no more animation frames.
      if (__GAME__ && canvas.dataset.perimeter) render();
      if (__GAME__ && pendingSurvey) {
        const survey = pendingSurvey;
        pendingSurvey = undefined;
        startSurvey(survey);
      }
    } else {
      driveFrame = requestAnimationFrame(animateDrive);
    }
  }

  function toggleDrive() {
    if (drive === 'walking') {
      drive = 'parking';
      if (__GAME__) { delete canvas.dataset.landfallApproach; cruise?.setMoving(false); }
      stopAt = elapsed;
      ambience.setEngine(false);
      clearSteering();
    } else if (drive === 'parked' && canWalk()) {
      delete canvas.dataset.gaitSampling;
      if (__GAME__) {
        avoidanceSteer = 0;
        // Leaving during a weather hold should allow a fresh approach later.
        if (fieldLog?.chapter?.pending && fieldLog.chapter.pending !== 'oasis') delete fieldLog.chapter.pending;
      }
      drive = 'walking';
      if (__GAME__) cruise?.setMoving(true);
      elapsed = 0;
      cadence = 1;
      lastRunDistance = 0;
      lastTick = performance.now();
      if (__GAME__) relay?.beginWalk(gameTime(lastTick));
      stopAt = Infinity;
      stride.value = '0';
      if (!dunes) exterior.setLegPose(0);
      exterior.beginDrive();
      ambience.setEngine(true);
      if (!document.hidden) driveFrame = requestAnimationFrame(animateDrive);
    } else return;
    if (__GAME__) boundary?.update(dunePose, drive);
    updateMachineControls();
  }

  const hatchWarning = 'Close the side hatch to release stabilizers';
  const walkHatchWarning = 'Close the hatch to walk';
  const walkStabilizerWarning = 'Release stabilizers to walk';
  let warningTimer = 0;
  const blockedSwitch = __GAME__ ? document.createElement('span') : null;
  if (blockedSwitch) {
    blockedSwitch.id = 'switch-warning';
    blockedSwitch.setAttribute('role', 'status');
    canvas.parentElement!.append(blockedSwitch);
  }
  function showSwitchWarning(message: string, x: number, y: number) {
    if (!blockedSwitch) return;
    const rect = canvas.getBoundingClientRect();
    blockedSwitch.textContent = message;
    blockedSwitch.style.left = Math.max(6, Math.min(rect.width - blockedSwitch.offsetWidth - 6, x - rect.left + 12)) + 'px';
    blockedSwitch.style.top = Math.max(6, Math.min(rect.height - blockedSwitch.offsetHeight - 6,
      y - rect.top - blockedSwitch.offsetHeight - 15)) + 'px';
    window.clearTimeout(warningTimer);
    warningTimer = window.setTimeout(() => { blockedSwitch.textContent = ''; }, 3200);
  }

  function updateMachineControls() {
    const mode = canvas.dataset.camera;
    const outside = mode === 'outside' || mode === 'stairs';
    const cabin = selectedView === 'cockpit' && !outside;
    const offerHatch = selectedView === 'profile' || nearHatch;
    const hatchState = canvas.dataset.hatch;
    const securedDoor = hatchState === 'closed';
    if (__GAME__) {
      const locked = !stabilized || drive !== 'parked';
      hatch.updatePushbutton?.(hatchState === 'open' ? 'open' : !securedDoor ? 'moving' : locked ? 'locked' : 'ready');
      if (blockedSwitch?.textContent) {
        const message = blockedSwitch.textContent;
        const clear = message === hatchWarning || message === walkHatchWarning ? securedDoor || mode !== 'cockpit'
          : message === walkStabilizerWarning ? !stabilized || mode !== 'cockpit'
          : !locked || !securedDoor || mode !== 'deck' && mode !== 'hatch';
        if (clear) blockedSwitch.textContent = '';
      }
    }
    hatchToggle.hidden = !offerHatch || outside;
    hatchToggle.disabled = !stabilized || outside || drive !== 'parked';
    stabilize.hidden = !offerHatch && mode !== 'cockpit' && mode !== 'leg';
    stabilize.disabled = drive !== 'parked' || (stabilized && !securedDoor);
    stabilize.setAttribute('aria-pressed', String(stabilized));
    stabilize.textContent = stabilized ? 'Release stabilizers' : 'Stabilize';
    lightsSwitch.hidden = !cabin || (mode !== 'cockpit' && mode !== 'deck');
    stride.disabled = stabilized || drive !== 'parked';
    stand.disabled = drive === 'parking' || !dunes && drive !== 'parked';
    canvas.dataset.drive = drive;
    syncTravelWakeLock?.();
    if (__GAME__) ambience.setDriving?.(drive === 'walking');
    const courseHold = dunes && !outside && deck.isActive() && drive === 'walking';
    if (dunes) canvas.dataset.autopilot = courseHold ? 'on' : 'off';
    const belowDeck = deck.isActive() && (!dunes || drive === 'parked');
    walkToggle.hidden = outside || belowDeck || !__GAME__ && arrived && drive === 'parked';
    walkToggle.disabled = !__GAME__ && arrived || drive === 'parking' || (drive === 'parked' && (stabilized || !securedDoor));
    const pilot = isPilotSeated();
    steering.hidden = !pilot || drive !== 'walking';
    driveReadout.hidden = !pilot && !courseHold || !dunes && drive === 'parked';
    throttleControl.hidden = !dunes || (!pilot && mode !== 'trail' && mode !== 'profile');
    throttleInput.disabled = drive === 'parking';
    if (!pilot) {
      throttleDrag = null;
      stopDialDrag();
      if (__GAME__) stopWheelDrag();
    }
    if (pilot) {
      hint.textContent = arrived ? (__GAME__ ? keyLabel('w') + ' leave berth · ' + keyLabel('s') + ' park' : 'Drag or arrows') : drive === 'walking'
        ? (dunes ? (__GAME__ ? 'Drag wheel or ' + keyLabel('a') + '/' + keyLabel('d') + ' to steer · ' + keyLabel('s') + ' park' : 'A/D steer · Q/E throttle · S park') : 'A/D steer · S park · Drag or arrows to look')
        : (dunes ? (__GAME__ ? keyLabel('w') : 'W') + ' walk · Drag gear lever for throttle' : 'W walk · Drag or arrows to look');
    }
    const driveLabel = drive === 'parked' ? 'Walk' : drive === 'walking' ? 'Park' : 'Parking…';
    if (walkToggle.textContent !== driveLabel) walkToggle.textContent = driveLabel;
    const driveNote = arrived ? (drive === 'parking' ? 'Parking at Sirocco Oasis'
      : __GAME__ && drive === 'walking' ? 'Turning toward open sand' : 'Sirocco Oasis · Arrived')
      : drive === 'walking' ? (courseHold ? 'Course hold' : 'Under way') : drive === 'parking' ? (__GAME__ && pendingSurvey?.site === 'wreck' ? 'Parking near Walker 17'
        : __GAME__ && pendingSurvey ? 'Parking for a drone survey' : 'Settling the feet')
      : !securedDoor ? (__GAME__ && stabilized ? hatchWarning : walkHatchWarning) : stabilized ? walkStabilizerWarning : '';
    driveState.hidden = !driveNote || walkToggle.hidden && !arrived;
    if (driveState.textContent !== driveNote) driveState.textContent = driveNote;
    if (__GAME__) instruments?.refreshDrive();
    for (const button of presetButtons) button.disabled = outside;
    resetButton.disabled = outside;
    let note = '';
    if (mode === 'outside') note = 'Climb aboard to switch views.';
    else if (offerHatch && !stabilized) note = 'Stabilize to unlock the hatch.';
    else if (stabilized && !securedDoor && !stabilize.hidden) note = 'Close the hatch to release.';
    interlock.hidden = !note;
    if (interlock.textContent !== note) interlock.textContent = note;
  }

  function toggleStabilizers() {
    if (drive !== 'parked' || (stabilized && canvas.dataset.hatch !== 'closed')) return;
    stabilized = !stabilized;
    canvas.dataset.stable = String(stabilized);
    ambience.setStable(stabilized);
    if (stabilized) {
      stride.value = '0';
      if (!dunes) exterior.setLegPose(0);
      renderer.shadowMap.needsUpdate = true;
    }
    updateMachineControls();
    render();
  }

  function toggleCabinLights() {
    cabinLights = !cabinLights;
    canvas.dataset.cabinLights = cabinLights ? 'on' : 'off';
    lightsSwitch.setAttribute('aria-pressed', String(cabinLights));
    ambience.setLights(cabinLights);
    render();
  }

  function toBasin(x: number, z: number) {
    const c = Math.cos(dunePose.yaw);
    const s = Math.sin(dunePose.yaw);
    const dx = x - travelOrigin.x;
    const dz = z - travelOrigin.z;
    return { x: dunePose.x + c * dx + s * dz, z: dunePose.z - s * dx + c * dz };
  }

  function groundHeight(x: number, z: number) {
    const point = toBasin(x, z);
    return heightAt(point.x, point.z) - duneElevation - .012;
  }

  const shoreFrame = {
    toBasin(x: number, z: number) { return toBasin(model.position.x + x, model.position.z + z); },
    fromBasin(x: number, z: number) {
      const dx = x - dunePose.x;
      const dz = z - dunePose.z;
      const c = Math.cos(dunePose.yaw);
      const s = Math.sin(dunePose.yaw);
      return {
        x: c * dx - s * dz + travelOrigin.x - model.position.x,
        z: s * dx + c * dz + travelOrigin.z - model.position.z,
      };
    },
  };
  const deck = setupDeck(model, camera, canvas, hint, floorPlan,
    () => { if (drive === 'parked') render(); }, () => showView('cockpit'), {
    showHatch(nearby) {
      nearHatch = nearby;
      updateMachineControls();
    },
    refreshRear,
    ...(__GAME__ ? {
      gameTime, deferUntilResume,
      showHatchLock(message: string) {
        const point = model.localToWorld(new THREE.Vector3(...hatchPushbutton)).project(camera);
        const rect = canvas.getBoundingClientRect();
        showSwitchWarning(message, rect.left + (point.x + 1) * rect.width / 2, rect.top + (1 - point.y) * rect.height / 2);
      },
      nearbyWreck: () => drive === 'parked' && (surveyDistance(WRECK) <= wreckAccessRange || !!withinSite(dunePose.x,dunePose.z,6))
        ? shoreFrame : undefined,
      outsideHeight(x: number, z: number) {
        const point = toBasin(x, z);
        const lab = sites.lab;
        const floor = labFloor(point.x - lab.x, point.z - lab.z);
        return floor === undefined ? groundHeight(x, z) : heightAt(lab.x, lab.z) + floor - duneElevation;
      },
      outsideClear(x: number, z: number, fromX = x, fromZ = z) {
        const point = shoreFrame.toBasin(x, z);
        const from = shoreFrame.toBasin(fromX, fromZ);
        return canWalkPastWreck(point.x, point.z) && canWalkPastLandmarks(point.x, point.z, from.x, from.z) &&
          (!roamer || Math.hypot(point.x - roamer.position.x, point.z - roamer.position.z) >= 5);
      },
      equipmentPickup(x: number, z: number, ray?: THREE.Raycaster) {
        if (!pilotGoggles?.visible || !gogglesTarget || !canReachWreckItem(gogglesTarget, x, z, ray)) return;
        return {
          label: 'Pick up survey goggles',
          run() {
            if (!instruments!.recoverGoggles()) return;
            pilotGoggles.visible = false;
            deck.refreshDiscovery?.();
            render();
          },
        };
      },
      wreckDiscovery(x: number, z: number, ray?: THREE.Raycaster) {
        if (!wreckTarget || !fieldLog || !canReachWreckItem(wreckTarget, x, z, ray)) return;
        return {
          label: fieldLog.recovered ? 'Read recovered log' : 'Inspect the wreck',
          run() {
            const ctx = instruments!.ctx;
            if (!fieldLog.seen) { fieldLog.seen = true; fieldLog.seenHour = ctx.hour; }
            if (!fieldLog.recovered) {
              fieldLog.recovered = true;
              fieldLog.recoveredHour = ctx.hour;
              canvas.dataset.discovery = 'recovered';
            }
            deck.refreshDiscovery?.();
            showRecoveredPage(ctx);
          },
        };
      },
    } : {}),
    grateSound: ambience.grateSound,
    setRearZoom: dunes ? value => { rearCamera.setZoom(value); refreshRear(); } : undefined,
    groundHeight: dunes ? groundHeight : undefined,
    nearbyShore: dunes ? () => shoreDistance(dunePose.x, dunePose.z) < 23 ? shoreFrame : undefined : undefined,
    hatch: dunes ? hatch : undefined,
    toggleHatch: dunes ? toggleHatch : undefined,
    setRearNight(enabled) {
      rearCamera.setNight(enabled);
      canvas.dataset.rearMode = enabled ? 'night' : 'color';
    },
  });

  function aimCabinCamera() {
    // Widen the view in portrait so the main controls always fit.
    const neededAngle = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(57 / 2)) / camera.aspect));
    camera.fov = Math.min(90, Math.max(cockpit.fov, neededAngle));
    camera.updateProjectionMatrix();
    model.localToWorld(camera.position.copy(cockpit.eye));
    model.localToWorld(lookTarget.setFromSpherical(cabinLook).add(cockpit.eye));
    model.getWorldQuaternion(hullOrientation);
    camera.up.set(0, 1, 0).applyQuaternion(hullOrientation);
    camera.lookAt(lookTarget);
    model.localToWorld(cabinBounce.position.copy(cockpit.eye).add(cabinFillOffset));
  }

  function updateCabinCamera() {
    aimCabinCamera();
    render();
  }

  function lookAround(horizontal: number, vertical: number) {
    if (__GAME__) {
      const { sensitivity, invertY } = lookSettings();
      horizontal *= sensitivity / 100;
      vertical *= (invertY ? -sensitivity : sensitivity) / 100;
    }
    if (__GAME__ && scope?.active) {
      scope.pan(horizontal, vertical);
      return;
    }
    if (drone && dronePanel?.active && (canvas.dataset.camera === 'monitor' || (__GAME__ && dronePanel.remote))) {
      drone.pan(horizontal);
      if (drive === 'parked') {
        lastRearFrame = -Infinity;
        render();
      }
      return;
    }
    if (deck.isActive()) {
      deck.look(horizontal, vertical);
      return;
    }
    cabinLook.theta = THREE.MathUtils.clamp(cabinLook.theta + horizontal, cabinBearing.theta - 0.48, cabinBearing.theta + 0.48);
    cabinLook.phi = THREE.MathUtils.clamp(cabinLook.phi + vertical, cabinBearing.phi - 0.33, cabinBearing.phi + 0.33);
    updateCabinCamera();
  }

  function frameExterior(view: keyof typeof exteriorViews) {
    const { direction, offset, zoom } = exteriorViews[view];
    camera.up.set(0, 1, 0);
    if (view === 'trail' && arrived) {
      const lake = new THREE.Vector3(oasisX - dunePose.x, 0, oasisZ - dunePose.z)
        .applyAxisAngle(camera.up, -dunePose.yaw).add(travelOrigin);
      camera.fov = 53;
      camera.updateProjectionMatrix();
      controls.target.copy(center).lerp(lake, .59).setY(2.4);
      const perspective = Math.min(1, camera.aspect);
      controls.maxDistance = Math.max(radius * 7, 106 / perspective);
      camera.position.copy(controls.target).add(new THREE.Vector3(34, 33, 28).divideScalar(perspective));
      controls.update();
      render();
      return;
    }
    controls.maxDistance = radius * 7;
    camera.fov = view === 'trail' ? 39 : 34;
    camera.updateProjectionMatrix();
    const verticalHalfAngle = THREE.MathUtils.degToRad(camera.fov / 2);
    const horizontalHalfAngle = Math.atan(Math.tan(verticalHalfAngle) * camera.aspect);
    const distance = radius / Math.sin(Math.min(verticalHalfAngle, horizontalHalfAngle));
    controls.target.copy(center).add(new THREE.Vector3(...offset).multiplyScalar(size.x));
    controls.target.y = Math.max(0.35, controls.target.y);
    camera.position.copy(controls.target).add(
      new THREE.Vector3(...direction).normalize().multiplyScalar(distance * zoom),
    );
    controls.update();
    render();
  }

  function frameHatch() {
    camera.fov = 37;
    camera.updateProjectionMatrix();
    const perspective = Math.min(1, camera.aspect);
    controls.target.copy(model.localToWorld(new THREE.Vector3(-.3, 1.9, -2.1)));
    camera.position.copy(controls.target).add(new THREE.Vector3(arrived ? .46 : -.45, arrived ? .32 : .10, -1).multiplyScalar(7.4 / perspective));
    controls.update();
    render();
  }

  function showView(view: View) {
    if (deck.isOutside()) return;
    if (__GAME__) scope?.stow();
    clearSteering();
    camera.up.set(0, 1, 0);
    selectedView = view;
    freelyOrbiting = false;
    dragStart = null;
    stopDialDrag();
    hatchFraming = false;
    controls.enabled = view !== 'cockpit';
    deck.reset(view === 'cockpit');
    for (const { light, intensity } of deckLights) light.intensity = view === 'cockpit' ? intensity : 0;
    strideControl.hidden = view !== 'leg' || dunes;
    cabinBounce.intensity = view === 'cockpit' ? 1.7 : 0;
    stride.value = '0';
    if (!dunes && drive === 'parked') exterior.setLegPose(0);
    renderer.shadowMap.needsUpdate = true;
    canvas.dataset.camera = view;
    updateMachineControls();
    for (const button of presetButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.view === view));
    }
    if (view === 'cockpit') {
      cabinLook.copy(cabinBearing);
      updateCabinCamera();
    } else {
      hint.textContent = 'Drag to orbit · Scroll/pinch to zoom';
      frameExterior(view);
    }
  }

  let mergedShadowAt = -Infinity;
  let mergedLandmarksAt = -Infinity;
  let mergedExterior = true;
  function updateMergedTerrain(pose: typeof dunePose, eye: THREE.Camera, distance: number, frame: GraftFrame, film: boolean,
    exterior = true) {
    const now = performance.now();
    const reveal = exterior && !mergedExterior;
    let needsShadows = film;
    if (!film) {
      mergedExterior = exterior;
      dunePose = pose;
      duneElevation = heightAt(pose.x, pose.z);
      const nextDrive = graft!.driveState;
      const moving = nextDrive === 'walking' ||
        canvas.dataset.witness === 'unfurling' || canvas.dataset.witness === 'folding';
      needsShadows = reveal || canvas.dataset.drive !== nextDrive || now - mergedShadowAt >= (moving ? 66 : 500);
      if (canvas.dataset.drive !== nextDrive) {
        canvas.dataset.drive = nextDrive;
        syncTravelWakeLock?.();
      }
      canvas.dataset.travel = (previousDistance + distance).toFixed(4);
      canvas.dataset.heading = THREE.MathUtils.radToDeg(pose.yaw).toFixed(4);
      canvas.dataset.worldX = (pose.x * 1.5).toFixed(4);
      canvas.dataset.worldZ = (pose.z * 1.5).toFixed(4);
      canvas.dataset.speed = canvas.dataset.graftSpeed ?? '0';
      if (arrived && approachGap(pose.x, pose.z) > departureClearance) {
        arrived = false;
        canvas.dataset.arrived = 'false';
      }
      instruments!.update(nextDrive, pose, reducedMotion.matches);
      if (reveal || now - mergedLandmarksAt >= 85) {
        mergedLandmarksAt = now;
        const { time, reduced, hour } = instruments!.ctx;
        if (exterior) {
          wreckSite!.update(time, 0, reduced, hour);
          landmarks?.update(pose, time, 0, fieldLog!, reduced, undefined, hour);
        } else landmarks?.updateRoamer(pose, 0, fieldLog!, reduced, hour, false);
      }
    }
    const { hour, headlights, time } = instruments!.ctx;
    const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
    const contacts = film ? [] : frame.impacts.map((impact, index) => {
      const x = impact.x - travelOrigin.x, z = impact.z - travelOrigin.z;
      return { id: Math.floor(distance * 1000) * 4 + index, worldX: pose.x + x * c + z * s,
        worldZ: pose.z - x * s + z * c, yaw: pose.yaw };
    });
    if (!exterior) {
      if (contacts.length) environment.stampPrints!(contacts);
      if (!film) quality?.frame(now, graft!.driveState === 'walking');
      return;
    }
    environment.setPose(pose, travelOrigin, contacts, gameTime(now));
    environment.setAtmosphere(hour, 0, headlights, time, eye, lowForestDetail());
    if (!film) quality?.frame(now, graft!.driveState === 'walking');
    if (needsShadows) {
      mergedShadowAt = now;
      renderer.shadowMap.needsUpdate = true;
    }
  }


  function activateGraft() {
    if (!fieldLog?.grafted) return;
    if (graft) return graft;
    const sounding = canvas.dataset.sound === 'on';
    if (driveFrame !== null) cancelAnimationFrame(driveFrame);
    driveFrame = lastTick = null;
    previousDistance = Number(canvas.dataset.travel) || previousDistance;
    drive = 'parked';
    clearSteering();
    stopDialDrag();
    deck.stopInput();
    deck.reset(false);
    dronePanel?.close();
    drone?.setExpanded(false);
    scope?.stow();
    stopDroneRefresh();
    controls.enabled = false;
    relay?.pause();
    roamerCall?.pause(true);
    ambience.setEngine(false);
    ambience.pause!(true);
    ambience.setSound(false);
    instruments!.setSound(false);
    canvas.dataset.sound = sounding ? 'on' : 'off';
    stabilized = false;
    canvas.dataset.stable = 'false';
    const formerRig = model.getObjectByName('Gardener cultivation rig');
    if (formerRig) formerRig.visible = false;
    model.position.copy(travelOrigin);
    model.quaternion.identity();
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    hatch.setProgress(0);
    canvas.dataset.hatch = 'closed';
    activeGraftInputs();
    graft = createGraftCampaign({
      renderer, scene, walker: model, legs: exterior.studyLegs, canvas, pose: dunePose,
      log: fieldLog, low: lowForestDetail(), reduced: reducedMotion,
      updateTerrain: updateMergedTerrain,
      roamer: () => roamer?.position,
      openClipboard: () => instruments?.openClipboard?.(),
      paused: () => pausedAt !== null,
      sound: () => canvas.dataset.sound === 'on',
    });
    syncTravelWakeLock?.();
    const gear = document.getElementById('graft-photos');
    if (gear) attachGraftShutter?.(gear);
    if (exporting) Reflect.set(window, 'walkerGraft', graft.qa);
    graft.render();
    return graft;
  }

  function activeGraftInputs() {
    // Do not pass the original deck click, orbit, or contextual menu to the
    // fused Walker. The new camera controls install their own handlers.
    for (const type of ['click', 'dblclick', 'contextmenu', 'wheel'] as const) {
      canvas.addEventListener(type, event => {
        event.preventDefault();
        event.stopImmediatePropagation();
      }, { capture: true });
    }
  }

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    if (__GAME__ && (!clientWidth || !clientHeight)) return;
    renderer.setSize(clientWidth, clientHeight, false);
    if (__GAME__) quality?.reset();
    camera.aspect = clientWidth / Math.max(1, clientHeight);
    camera.updateProjectionMatrix();
    if (__GAME__ && graft) {
      graft.render();
      return;
    }
    if (deck.isActive()) deck.resize();
    else if (selectedView === 'cockpit') updateCabinCamera();
    else if (selectedView === 'profile' && hatchFraming && !freelyOrbiting) frameHatch();
    else if (!freelyOrbiting) frameExterior(selectedView);
    else render();
  }

  function surveyDistance(point: { x: number; z: number }) {
    return Math.hypot(dunePose.x - point.x, dunePose.z - point.z);
  }

  function onApproach(pose: typeof dunePose, point: { x: number; z: number }, maxOffset = Infinity) {
    const dx = point.x - pose.x;
    const dz = point.z - pose.z;
    const cos = Math.cos(pose.yaw);
    const sin = Math.sin(pose.yaw);
    return -dx * cos + dz * sin > 0 && Math.abs(dx * sin + dz * cos) <= maxOffset;
  }

  function steerAround(steer: number, obstacle: {x:number;z:number}, radius: number) {
    if (steer !== 0 || steeringKeys.size > 0 || heldTurns.size > 0 || wheelDrag ||
        !onApproach(dunePose, obstacle, radius)) {
      avoidanceSteer = 0;
      return steer;
    }
    if (!avoidanceSteer) {
      const offset = (obstacle.x - dunePose.x) * Math.sin(dunePose.yaw) +
        (obstacle.z - dunePose.z) * Math.cos(dunePose.yaw);
      avoidanceSteer = offset > 0 ? -.72 : .72;
    }
    return avoidanceSteer;
  }

  function nearbySurvey(): SurveySite | undefined {
    if (arrived) return 'oasis';
    if (wreck && fieldLog?.seen && surveyDistance(WRECK) <= wreckAccessRange) return 'wreck';
    const id = withinSite(dunePose.x, dunePose.z, 4);
    if (id) return surveyKind(id);
    if (roamer && !fieldLog?.roamerSurveyed && surveyDistance(roamer.position) <= roamingSurveyRange) return 'roamer';
  }

  function surveyWait(manual = false) {
    if (fault(fieldLog, 'drone')) return 'Repair the drone with Resonance.';
    if ((instruments?.ctx.storm ?? 0) > wreckSurveyWeatherLimit) return 'Wait for the sand to clear.';
    const flight = drone?.snapshot;
    if (flight?.phase === 'returning') return 'Wait for the drone to return.';
    if (flight?.phase !== 'docked') return 'Recall the drone.';
    if (flight.battery < .22) return 'Wait for the drone to charge.';
    if (!manual) {
      if (scope?.active) return 'Stow the periscope for the flyby.';
      if (dronePanel?.remote) return 'Leave drone view for the flyby.';
      switch (canvas.dataset.camera) {
        case 'monitor': return 'Step back for the flyby.';
        case 'bunk': return 'Get up from the bunk.';
        case 'service': return 'Close the engine cover.';
        case 'culture':
        case 'hatch':
        case 'porthole': return 'Step back into the aisle.';
        case 'cockpit':
        case 'deck': break;
        default: return 'Return to the cabin for the flyby.';
      }
    }
    if (hatchOpen || hatchProgress > 0) return 'Close the hatch for the flyby.';
    return '';
  }

  function waitingSurvey(): PendingSurvey | undefined {
    if (drive !== 'parked' || !fieldLog) return;
    if (fieldLog.wreckSurveyPending && surveyDistance(WRECK) <= wreckAccessRange) return { site: 'wreck' };
    const pending = fieldLog.chapter?.pending;
    if (pending && (pending === 'oasis' ? arrived : surveyDistance(sites[pending]) <= sites[pending].radius + 5)) return { site: surveyKind(pending), id: pending };
    if (fieldLog.wormSurveyPending && surveyDistance(sites.worm1) <= wormParkRange + 2) return { site: 'worms', id: 'worm1' };
    const bed = flowers?.children[fieldLog.flowerSurveyPending ?? -1];
    if (bed && surveyDistance(bed.position) <= flowerSurveyRange) return { site: 'flowers', flowers: bed };
  }

  function automaticSurveyReady() {
    return pausedAt === null && !document.hidden && !arrivalScene?.active && !cultureScene?.active &&
      !document.querySelector('dialog[open]') && !surveyWait();
  }

  function updateWaitingSurvey() {
    const survey = arrivalScene?.active ? undefined : waitingSurvey();
    if (!survey) {
      if (canvas.dataset.surveyHold) {
        delete canvas.dataset.surveyHold;
        delete canvas.dataset.surveySite;
      }
      return;
    }
    if (canvas.dataset.wreckScene !== 'waiting') canvas.dataset.wreckScene = 'waiting';
    const name = survey.id === 'ridge' ? 'White Ridge · Blood blossoms' : survey.id ? sites[survey.id].name : survey.site === 'wreck' ? 'Walker 17' : survey.site === 'worms' ? 'Worm bed' : 'Blood blossoms';
    const hold = surveyWait() || 'Flyby ready. Stay aboard.';
    if (canvas.dataset.surveySite !== name) canvas.dataset.surveySite = name;
    if (canvas.dataset.surveyHold !== hold) canvas.dataset.surveyHold = hold;
    // Start outside the render pass. The cutscene requests its own render.
    if (wreckSurveyFrame !== null || !automaticSurveyReady()) return;
    wreckSurveyFrame = requestAnimationFrame(() => {
      wreckSurveyFrame = null;
      const pending = waitingSurvey();
      if (pending && automaticSurveyReady()) startSurvey(pending);
    });
  }

  function startSurvey(survey: PendingSurvey, focus?: HTMLElement) {
    if (!arrivalScene || arrivalScene.active || cultureScene?.active || pausedAt !== null) return;
    if (survey.site === 'roamer' && (!roamer || fieldLog?.roamerSurveyed ||
        surveyDistance(roamer.position) > roamingSurveyRange + 10 || canvas.dataset.droneLock ||
        (!focus && !automaticSurveyReady()))) {
      delete canvas.dataset.wreckScene;
      return;
    }
    if (!focus && !automaticSurveyReady()) {
      canvas.dataset.wreckScene = 'waiting';
      render();
      return;
    }
    if (canvas.dataset.droneLock) {
      if (survey.site === 'oasis') canvas.dataset.wreckScene = 'complete';
      return;
    }
    if (fieldLog) {
      if (survey.id) {
        const chapter = chapterFor(fieldLog);
        visit(fieldLog,survey.id);
        if (!chapter.surveyed.includes(survey.id)) chapter.surveyed.push(survey.id);
        if (chapter.pending === survey.id) delete chapter.pending;
      }
      if (survey.site === 'wreck') {
        fieldLog.approachShown = true;
        delete fieldLog.wreckSurveyPending;
      } else if (survey.site === 'flowers') {
        fieldLog.flowersShown = true;
        delete fieldLog.flowerSurveyPending;
      } else if (survey.site === 'worms' || survey.site === 'hollow') {
        fieldLog.wormsShown = true;
        delete fieldLog.wormSurveyPending;
      }
    }
    if (survey.site === 'flowers') delete canvas.dataset.flowerNearby;
    delete canvas.dataset.surveyHold;
    delete canvas.dataset.surveySite;
    if (dronePanel?.remote) dronePanel.close();
    instruments?.stopResonance();
    deck.stopInput();
    stopDialDrag();
    const pointer = dragStart?.id ?? throttleDrag?.id ?? monitorTap?.id;
    dragStart = throttleDrag = null;
    monitorTap = undefined;
    if (pointer !== undefined && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    if (document.querySelector('#instrument[open]')) instruments?.ctx.close();
    scope?.stow();
    const target = survey.site === 'roamer' ? roamer : survey.id ? landmarks?.target(survey.id) : undefined;
    arrivalScene.begin(survey.site, focus, target ?? survey.flowers);
    if (survey.site === 'roamer' && arrivalScene.active && fieldLog) {
      fieldLog.roamerSurveyed = true;
      roamerCall?.begin(canvas.dataset.sound === 'on' ? relayVolume : 0);
    }
  }

  let session: Session | undefined;
  if (dunes) {
    drone = addDrone(model, groundHeight, event => ambience.droneSound(event));
    dronePanel = createDronePanel(drone, canvas, render, __GAME__ ? {
      nearby: nearbySurvey,
      blocked: () => surveyWait(true),
      start(site, focus) {
        if (surveyWait(true)) return;
        startSurvey({ site, id: site === 'wreck' || site === 'roamer' ? undefined : site === 'oasis' ? 'oasis' : withinSite(dunePose.x,dunePose.z,4), flowers: site === 'flowers' && flowers
          ? nearestBlossoms(flowers, dunePose.x, dunePose.z) : undefined }, focus);
      },
    } : undefined);
    if (__GAME__) {
      rearConsole = createRearConsole(canvas, camera, rearCamera, dronePanel,
        target => instruments?.repairAtMonitor(target), render, fieldLog!, () => instruments?.openLabRecording(),
        () => playRetrieval({
          ctx: instruments!.ctx, renderer, scene, model, reduced: reducedMotion, render,
          initialVolume: canvas.dataset.sound === 'on' ? relayVolume : 0,
          pause: value => session?.pause(value), persist: () => persist?.() ?? false, reportSlot,
        }));
      scope = createPeriscope({
        model, canvas, groundHeight, render,
        markSighting(x, z) {
          return instruments?.markWaypoint?.({ ...toBasin(x, z), name: 'Sighting', wellId: null }) ?? false;
        },
        sightingBlocked(distance) {
          if ((fieldLog?.pins?.length ?? 0) >= MAX_WAYPOINTS) return 'Chart full · Remove a waypoint';
          const storm = instruments?.ctx.storm ?? 0;
          if (storm >= .76 || (distance !== null && scene.fog instanceof THREE.Fog && distance >= scene.fog.far)) {
            return 'Ground obscured';
          }
          return distance === null ? 'Aim at the ground' : '';
        },
        sound(open) {
          if (pausedAt === null) ambience.grateSound(open, false);
        },
        reduced: () => reducedMotion.matches,
      });
    }
    instruments = inspection({
      scene, model, camera, canvas, render, fieldLog,
      ...(__GAME__ ? {
        pilotScope: () => ({
          label: scope?.active ? 'Stow periscope' : 'Periscope',
          run: toggleScope,
        }),
        waypointPosition() {
          const { x, z } = deck.isOutside() ? toBasin(camera.position.x, camera.position.z) : dunePose;
          const bed = flowers && nearestBlossoms(flowers, x, z);
          const nearFlowers = bed && Math.hypot(x - bed.position.x, z - bed.position.z) <= flowerSurveyRange;
          const wellId = nearestWell(x,z);
          const near = Math.hypot(x-sites[wellId].x,z-sites[wellId].z) <= sites[wellId].radius + 4;
          return { x, z, name: nearFlowers ? 'Blood blossoms' : near ? sites[wellId].name : undefined,
            ...(near ? {wellId} : {}) };
        },
      } : {}),
    }, deck, () => {
      clearSteering();
      stopDialDrag();
      if (drive === 'walking') exterior.holdCourse();
    }, event => {
      if (__GAME__ && scope?.hit(event, camera)) return { label: 'Pull down periscope', run: toggleScope };
      const toggle = ambience.hitSwitch(event);
      if (__GAME__ && toggle === 'stable' && stabilized && canvas.dataset.hatch !== 'closed') {
        return {label: hatchWarning, run: () => showSwitchWarning(hatchWarning, event.clientX, event.clientY)};
      }
      if (toggle === 'stable') return {label:stabilize.textContent!, run:toggleStabilizers};
      if (toggle === 'lights') return {label:'Deck lamps', run:toggleCabinLights};
      if (__GAME__ && toggle === 'drive') return {
        label: walkToggle.disabled && driveState.textContent ? driveState.textContent : walkToggle.textContent!,
        run: () => walkToggle.click(),
      };
      if (toggle === 'headlights') return {label:'Headlights', run:() => {
        const ctx = instruments!.ctx;
        ctx.headlights = ctx.headlights > 0 ? 0 : 1;
      }};
      if (overThrottle(event)) {
        return __GAME__ ? { label: 'Throttle · Tap or drag', run: () => instruments?.showThrottle() }
          : {label:'Drag throttle',run:()=>throttleInput.focus()};
      }
    }, __GAME__ ? {
      charge() {
        if (!arrived && drive !== 'parking' && !fault(fieldLog,'throttle') &&
            (instruments?.ctx.storm ?? 0) < .76) cruise?.charge();
      },
      toggleDrone() { clearSteering(); deck.stopInput(); dronePanel?.toggleRemote(); },
      cultureTime: gameTime,
      cultureBlocked: () => canvas.inert || pausedAt !== null || !!arrivalScene?.active || !!cultureScene?.active,
      persistCulture: () => persist?.() ?? false,
      revealCulture() {
        const saved = persist?.() ?? false;
        clearSteering();
        stopDialDrag();
        deck.stopInput();
        if (drive === 'walking') exterior.holdCourse();
        cultureScene?.begin(saved);
        return saved;
      },
      playGardener() {
        clearSteering();
        stopDialDrag();
        deck.stopInput();
        if (drive === 'walking') exterior.holdCourse();
        return playGardener({
          ctx: instruments!.ctx, renderer, scene, model, reduced: reducedMotion, render,
          initialVolume: canvas.dataset.sound === 'on' ? relayVolume : 0,
          pause: value => session?.pause(value), persist: () => persist?.() ?? false, reportSlot,
        });
      },
      exportBeforePublication: () => exportBeforePublication?.() ?? false,
      beforeGraft: () => beforeGraft?.() ?? false,
      playGraft() {
        const merged = activateGraft();
        if (!merged) return false;
        return playGraft({
          ctx: instruments!.ctx, renderer, scene, model, reduced: reducedMotion, render,
          initialVolume: canvas.dataset.sound === 'on' ? relayVolume : 0,
          pause: value => session?.pause(value), persist: () => persist?.() ?? false, reportSlot,
          drawGraft: merged.drawFilm,
        });
      },
      monitorHit: event => rearConsole?.hit(event),
      onWorms() {
        if (canvas.dataset.camera !== 'outside') return false;
        const p = toBasin(camera.position.x,camera.position.z);
        return onWormBed(p.x,p.z) && growth(fieldLog!,nearestWell(p.x,p.z,'worm')) >= 1;
      },
      tapFieldwork: ambience.fieldTap,
      refreshEquipment() {
        if (!instruments) return;
        const {time,storm,reduced,hour} = instruments.ctx;
        wreckSite!.update(time,storm,reduced,hour);
        const pedestrian = canvas.dataset.camera === 'outside' ? toBasin(camera.position.x, camera.position.z) : undefined;
        landmarks?.update(dunePose,time,storm,fieldLog!,reduced,pedestrian,hour,!protectedSignal(instruments.ctx));
        const locked = storm >= .76;
        const slow = fault(fieldLog,'throttle');
        cruise?.setBlock(slow ? 'Throttle fault' : locked ? 'Sandstorm' : '');
        if (slow && throttle > .25) setThrottle(.25);
        const block = fault(fieldLog,'drone') ? 'Drone offline · Repair with Resonance'
          : locked ? 'Sandstorm · Flight grounded' : '';
        if (canvas.dataset.droneLock !== block) {
          canvas.dataset.droneLock = block;
          if (block) {
            if (dronePanel?.remote) dronePanel.close();
            drone?.setExpanded(false);
            drone?.recall();
          }
          dronePanel?.update();
        }
        if (scope?.active && fault(fieldLog,'scope')) scope.stow();
        updateWaitingSurvey();
      },
      near() {
        if (drive !== 'parked' || arrivalScene?.active) return;
        if (deck.isOutside()) {
          const { x, z } = toBasin(camera.position.x, camera.position.z);
          if (canvas.dataset.camera === 'outside') {
            const wormId = nearestWell(x, z, 'worm');
            const wormBed = sites[wormId];
            // Small worms remain along the stain after harvesting.
            const inRegrowth = growth(fieldLog!, wormId) < 1;
            if (inRegrowth ? Math.hypot(x - wormBed.x, z - wormBed.z) <= 6 : onWormBed(x, z)) return 'worms';
          }
          for (const id of chapterSamples) {
            if (surveyDistance(sites[id]) > sites[id].radius + 8) continue;
            const anchor = landmarks?.target(id)?.getObjectByName('Field sample ' + id);
            if (anchor && anchor.getWorldPosition(samplePoint).distanceTo(camera.position) <= 3.5) return id;
          }
          if (Math.hypot(x-WRECK.x, z-WRECK.z) <= 6) return 'wreck';
          const bed = flowers && nearestBlossoms(flowers,x,z);
          if (bed && Math.hypot(x - bed.position.x, z - bed.position.z) <= 8) return 'flowers';
        } else if (!canvas.dataset.droneLock && dronePanel?.active && canvas.dataset.camera === 'monitor') {
          const site = nearbySurvey();
          if (site === 'wreck' || (site === 'flowers' && growth(fieldLog!, nearestWell(dunePose.x,dunePose.z,'flower')) >= 1)) return site;
        }
      },
    } : undefined);
    if (__GAME__) ambience.setJourney!(instruments.ctx);
    if (__GAME__ && instruments.bench) cultureScene = createCultureScene(canvas, instruments.bench, {
      time: gameTime,
      render,
      paused: () => pausedAt !== null,
      parked: () => drive === 'parked',
      reducedMotion: () => reducedMotion.matches,
      audio: () => ambience.audioContext!(),
      volume: () => canvas.dataset.sound === 'on' ? relayVolume : 0,
      duck(amount) {
        ambience.setSceneLevel!(amount);
        instruments!.ctx.sceneRadioLevel = amount < 1 ? amount * .4 : 1;
      },
    });
    if (__GAME__) installLookControls(canvas, { look: lookAround, actions: instruments.contextActions,
      hit: event => instruments?.hit(event), empty: event => !overThrottle(event) && !overWheel(event), render });
    if (__GAME__) attachGraftShutter = createPhotos(instruments.ctx, slotId, mode => {
      if (pausedAt !== null || (mode === 'survey') !== !!arrivalScene?.active) return;
      if (mode === 'graft') return graft?.photo();
      const aerial = mode === 'drone';
      const eye = mode === 'survey' ? arrivalScene?.shot(camera.aspect) : mode === 'goggles' ?
        (fieldLog?.condition?.goggles === 'worn' && !dronePanel?.remote &&
          ['deck','bunk','outside'].includes(canvas.dataset.camera ?? '') ? camera : undefined)
        : aerial ? (dronePanel?.active && drone?.snapshot.phase !== 'docked' ? drone?.camera : undefined)
        : (scope?.viewing ? scope.camera : undefined);
      if (!eye) return;
      // Capture just the camera's scene, including the view's current zoom.
      // Copy synchronously before WebGL discards its drawing buffer.
      const image = document.createElement('canvas');
      const width = Math.max(canvas.width, Math.round(canvas.height * eye.aspect));
      image.width = Math.min(1920, width);
      image.height = Math.round(image.width / eye.aspect);
      if (image.height > 1920) { image.height = 1920; image.width = Math.round(image.height * eye.aspect); }
      const craft = aerial ? drone?.craft : undefined;
      const visible = craft?.visible;
      const walkerVisible = model.visible;
      try {
        if (mode === 'survey') {
          model.visible = walkerVisible && arrivalScene!.showWalker;
          const direction = eye.getWorldDirection(new THREE.Vector3());
          const heading = Math.atan2(-direction.z, -direction.x) - dunePose.yaw;
          image.dataset.bearing = String((Math.round(THREE.MathUtils.radToDeg(heading)) + 360) % 360);
        }
        if (craft) craft.visible = false;
        renderer.render(scene,eye);
        image.getContext('2d')!.drawImage(canvas,0,0,image.width,image.height);
      } finally {
        model.visible = walkerVisible;
        if (craft) craft.visible = visible!;
        render();
      }
      return image;
    });
  }
  if (params.has('measure')) measure = measureFrames(canvas, renderer, model, scene);
  renderer.shadowMap.needsUpdate = true;
  if (__GAME__ && saved) {
    const { pose, hour, flow, storm, headlights } = saved;
    previousDistance = saved.distance;
    const berthGap = approachGap(pose.x, pose.z);
    const chapter = fieldLog?.chapter;
    landfallRecorded = saved.arrived || chapter?.pending === 'oasis' || !!chapter?.surveyed.includes('oasis');
    arrived = berthGap <= berthContact || landfallRecorded && berthGap <= departureClearance;
    stabilized = saved.stable;
    cabinLights = saved.cabinLights;
    canvas.dataset.arrived = String(arrived);
    canvas.dataset.stable = String(stabilized);
    canvas.dataset.cabinLights = cabinLights ? 'on' : 'off';
    lightsSwitch.setAttribute('aria-pressed', String(cabinLights));
    ambience.setStable(stabilized);
    ambience.setLights(cabinLights);
    exterior.resetDrive(pose);
    environment.restoreTerrain!(pose, saved.prints);
    Object.assign(instruments!.ctx, { pose, hour, flow, storm, headlights, manualStorm: storm });
    instruments!.restoreInstruments(saved);
    sampleGait(0, false, 0, 0, saved.throttle);
    setThrottle(saved.throttle);
    // Set the charge after initializing the restored scenery and instruments.
    drone!.restoreCharge!(saved.battery);
  } else if (dunes) sampleGait(0, false, 0);
  resize();
  if (shorePreview) {
    // The review starts at the same parked state produced by the crossing.
    setThrottle(1);
    toggleDrive();
    if (driveFrame !== null) cancelAnimationFrame(driveFrame);
    animateDrive(performance.now() + 1_080_000, true);
    setThrottle(.29);
  }
  showView(dunes || params.has('pilot') ? 'cockpit' : 'threeQuarter');
  if (__GAME__ && !saved) {
    deck.startAtMonitor!();
    rearConsole?.openBrief();
  }
  if (!__GAME__ || !fieldLog?.grafted) refreshRear();
  new ResizeObserver(resize).observe(canvas);
  controls.addEventListener('change', render);
  controls.addEventListener('start', () => {
    freelyOrbiting = true;
    for (const button of presetButtons) button.setAttribute('aria-pressed', 'false');
  });
  function overThrottle(event: PointerEvent) {
    if (__GAME__ && dronePanel?.remote) return false;
    if (!dunes || !isPilotSeated() || (!__GAME__ && drive === 'parking') || (__GAME__ && scope?.active)) return false;
    const bounds = canvas.getBoundingClientRect();
    cockpit.throttleCenter(projectedHandle).project(camera);
    const x = bounds.left + (projectedHandle.x + 1) * bounds.width / 2;
    const y = bounds.top + (1 - projectedHandle.y) * bounds.height / 2;
    return Math.abs(event.clientX - x) <= 21 && Math.abs(event.clientY - y) <= 21;
  }
  function overWheel(event: PointerEvent) {
    if (drive !== 'walking' || pausedAt !== null || !isPilotSeated() || scope?.active || (__GAME__ && dronePanel?.remote)) return false;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const tolerance = event.pointerType === 'touch' ? 24 : 18;
    const segments = 8;
    const halfArc = Math.PI / 3;
    const rim = projectedRim!;
    let fromX = 0;
    let fromY = 0;
    for (let index = 0; index <= segments; index++) {
      cockpit.wheelRimPoint!((index / segments * 2 - 1) * halfArc, rim).project(camera);
      const toX = (rim.x + 1) * rect.width / 2;
      const toY = (1 - rim.y) * rect.height / 2;
      if (index) {
        const dx = toX - fromX;
        const dy = toY - fromY;
        const offset = THREE.MathUtils.clamp(((x - fromX) * dx + (y - fromY) * dy)
          / (dx * dx + dy * dy || 1), 0, 1);
        if (Math.hypot(x - fromX - offset * dx, y - fromY - offset * dy) <= tolerance) return true;
      }
      fromX = toX;
      fromY = toY;
    }
    return false;
  }
  function showWheelHint(event: PointerEvent) {
    const tag = document.getElementById('object-tag')!;
    tag.textContent = 'Drag to steer';
    tag.hidden = false;
    const rect = canvas.getBoundingClientRect();
    tag.style.left = Math.max(5, Math.min(rect.width - tag.offsetWidth - 6, event.clientX - rect.left + 14)) + 'px';
    tag.style.top = Math.max(4, event.clientY - rect.top - 40) + 'px';
  }
  throttleInput.addEventListener('input', () => setThrottle(throttleInput.valueAsNumber / 100));
  // The console changes layout on pointerup. Prevent the compatibility click
  // from landing on a newly exposed camera button under the same finger.
  if (__GAME__) canvas.addEventListener('touchstart', event => {
    if (monitorTap && event.cancelable) event.preventDefault();
  }, { passive: false });
  canvas.addEventListener('pointerdown', (event) => {
    if (throttleDrag || dialDrag || dragStart || (__GAME__ && (wheelDrag || monitorTap)) || event.button !== 0) return;
    if (__GAME__ && event.isPrimary) {
      const action = rearConsole?.hit(event);
      if (action) {
        event.preventDefault();
        canvas.focus({ preventScroll: true });
        canvas.setPointerCapture(event.pointerId);
        monitorTap = { id: event.pointerId, x: event.clientX, y: event.clientY, distance: 0, action };
        return;
      }
    }
    if (overThrottle(event)) {
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      throttleDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, value: throttle, moved: false };
      return;
    }
    if (selectedView !== 'cockpit') return;
    const action = isPilotSeated() || deck.nearPilot() ? instruments?.hit(event) : undefined;
    if (action?.startDrag) {
      canvas.classList.remove('over-throttle');
      canvas.classList.add('turning-dial');
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      dialDrag = {
        id: event.pointerId, x: event.clientX, y: event.clientY, turned: false,
        turn: action.startDrag(), tap: action.run,
      };
      return;
    }
    if (__GAME__ && event.isPrimary && !action && overWheel(event)) {
      event.preventDefault();
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      wheelDrag = { id: event.pointerId, x: event.clientX, value: 0 };
      canvas.classList.add('steering-wheel');
      return;
    }
    canvas.setPointerCapture(event.pointerId);
    dragStart = { id: event.pointerId, x: event.clientX, y: event.clientY, distance: 0 };
  });
  function moveDial(drag: NonNullable<typeof dialDrag>, event: PointerEvent, released: boolean) {
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.turned && Math.hypot(dx, dy) < 5) return;
    drag.turned = true;
    drag.turn(dx - dy, released);
  }
  function moveThrottle(drag: NonNullable<typeof throttleDrag>, event: PointerEvent) {
    const dy = drag.y - event.clientY;
    if (__GAME__) {
      if (!drag.moved && Math.hypot(event.clientX - drag.x, dy) < 5) return;
      drag.moved = true;
      if (drive === 'parking') return;
    }
    const pixels = Math.max(100, canvas.clientHeight * .28);
    setThrottle(drag.value + dy / pixels);
  }
  canvas.addEventListener('pointermove', (event) => {
    if (__GAME__ && monitorTap?.id === event.pointerId) {
      monitorTap.distance = Math.max(monitorTap.distance, Math.hypot(event.clientX - monitorTap.x, event.clientY - monitorTap.y));
      return;
    }
    if (__GAME__ && wheelDrag) {
      if (wheelDrag.id === event.pointerId) {
        const dx = wheelDrag.x - event.clientX;
        const movement = Math.max(0, Math.abs(dx) - 5);
        wheelDrag.value = Math.sign(dx) * Math.min(1, movement / 95);
        updateSteeringInput();
      }
      return;
    }
    if (dialDrag) {
      if (dialDrag.id === event.pointerId) moveDial(dialDrag, event, false);
      return;
    }
    if (throttleDrag?.id === event.pointerId) {
      moveThrottle(throttleDrag, event);
      return;
    }
    const overLever = !dragStart && overThrottle(event);
    if (__GAME__) {
      const grab = !dragStart && !overLever && event.pointerType !== 'touch'
        && overWheel(event) && !instruments?.hit(event);
      canvas.classList.toggle('over-wheel', grab);
      instruments?.hover(event, !!dragStart || grab);
      if (grab) showWheelHint(event);
    } else {
      instruments?.hover(event, !!dragStart);
    }
    canvas.classList.toggle('over-throttle', overLever);
    if (event.pointerId !== dragStart?.id) return;
    const dx = event.clientX - dragStart.x;
    const dy = event.clientY - dragStart.y;
    dragStart.distance += Math.hypot(dx, dy);
    lookAround(-dx * 0.004, -dy * 0.004);
    dragStart.x = event.clientX;
    dragStart.y = event.clientY;
  });
  canvas.addEventListener('pointerup', (event) => {
    if (__GAME__ && monitorTap?.id === event.pointerId) {
      const tap = monitorTap;
      monitorTap = undefined;
      const displacement = Math.hypot(event.clientX - tap.x, event.clientY - tap.y);
      const tolerance = event.pointerType === 'touch' ? 14 : 7;
      if (!canvas.inert && canvas.dataset.camera === 'monitor' && !document.querySelector('dialog[open]') &&
          Math.max(tap.distance, displacement) <= tolerance) {
        tap.action.run();
        render();
      }
      return;
    }
    if (__GAME__ && wheelDrag?.id === event.pointerId) {
      stopWheelDrag();
      return;
    }
    if (__GAME__ && throttleDrag?.id === event.pointerId) {
      const drag = throttleDrag;
      throttleDrag = null;
      moveThrottle(drag, event);
      if (!drag.moved && isPilotSeated()) instruments?.showThrottle();
      return;
    }
    if (dialDrag?.id === event.pointerId) {
      const drag = dialDrag;
      stopDialDrag();
      moveDial(drag, event, true);
      if (!drag.turned) { drag.tap(); render(); }
      return;
    }
    if (drone?.expanded || event.pointerId !== dragStart?.id || dragStart.distance > 6) return;
    if (instruments) {
      const action = instruments.hit(event, false);
      if (action) { action.run(); render(); }
      return;
    }
    if (deck.isActive()) return;
    const clicked = ambience.hitSwitch(event);
    if (clicked === 'stable') toggleStabilizers();
    if (clicked === 'lights') toggleCabinLights();
  });
  for (const type of ['pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(type, (event) => {
      if (__GAME__ && monitorTap?.id === event.pointerId) monitorTap = undefined;
      if (dragStart?.id === event.pointerId) dragStart = null;
      if (throttleDrag?.id === event.pointerId) throttleDrag = null;
      if (dialDrag?.id === event.pointerId) stopDialDrag();
      if (__GAME__ && wheelDrag?.id === event.pointerId) stopWheelDrag();
    });
  }
  canvas.addEventListener('pointerleave', () => {
    canvas.classList.remove('over-throttle');
    if (__GAME__) canvas.classList.remove('over-wheel');
  });
  canvas.addEventListener('wheel', event => {
    if (__GAME__ && scope?.active) {
      event.preventDefault();
      scope.zoom(event.deltaY < 0 ? .20 : -.20);
      return;
    }
    if (!drone || !dronePanel?.active || (canvas.dataset.camera !== 'monitor' && !(__GAME__ && dronePanel.remote))) return;
    event.preventDefault();
    drone.zoom(event.deltaY < 0 ? .2 : -.2);
    lastRearFrame = -Infinity;
    if (drive === 'parked') render();
  }, { passive: false });
  function toggleScope() {
    if (!__GAME__ || !isPilotSeated() || pausedAt !== null || arrivalScene?.active || !scope || dronePanel?.remote) return;
    if (!scope.active && fault(fieldLog,'scope')) {
      const rect = canvas.getBoundingClientRect();
      showSwitchWarning('Periscope jammed · Repair with Resonance',rect.left+rect.width*.35,rect.top+rect.height*.4);
      return;
    }
    const pointer = dragStart?.id ?? throttleDrag?.id ?? monitorTap?.id;
    dragStart = throttleDrag = null;
    monitorTap = undefined;
    if (pointer !== undefined && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    stopDialDrag();
    stopWheelDrag();
    canvas.classList.remove('over-throttle', 'over-wheel', 'interactive');
    document.getElementById('object-tag')!.hidden = true;
    scope.toggle();
    canvas.focus({ preventScroll: true });
  }
  window.addEventListener('keydown', (event) => {
    if (selectedView !== 'cockpit' || (event.target !== throttleInput && (__GAME__ ? textEntry(event) : event.target instanceof HTMLInputElement)) ||
        event.metaKey || event.altKey || event.ctrlKey) return;
    const key = __GAME__ ? controlKey(event) : event.key.toLowerCase();
    if (__GAME__ && dronePanel?.remote) return;
    if (isPilotSeated()) {
      if (__GAME__) {
        if (key === 'p' || (key === 'escape' && scope?.active)) {
          event.preventDefault();
          if (!event.repeat) toggleScope();
          return;
        }
        if (scope?.active && ['+', '=', '-'].includes(key)) {
          event.preventDefault();
          scope.zoom(key === '-' ? -.25 : .25);
          return;
        }
      }
      if (dunes && drive !== 'parking' && (key === 'q' || key === 'e')) {
        event.preventDefault();
        setThrottle(throttle + (key === 'e' ? .1 : -.1));
        return;
      }
      if (key === 'w' || key === 's') {
        event.preventDefault();
        if (!event.repeat && ((key === 'w' && drive === 'parked') || (key === 's' && drive === 'walking'))) {
          if (__GAME__ && key === 'w' && !canWalk()) {
            const message = canvas.dataset.hatch !== 'closed' ? walkHatchWarning : stabilized ? walkStabilizerWarning : '';
            if (message) {
              const rect = canvas.getBoundingClientRect();
              showSwitchWarning(message, rect.left + rect.width * .32, rect.top + rect.height * .65);
            }
          } else toggleDrive();
        }
        return;
      }
      if (drive === 'walking' && (key === 'a' || key === 'd')) {
        event.preventDefault();
        if (__GAME__) heldSteering!.press(event, key);
        else steeringKeys.add(key);
        updateSteeringInput();
        return;
      }
    }
    if (event.target === throttleInput) return;
    const directions: Record<string, readonly [number, number]> = {
      ArrowLeft: [0.05, 0], ArrowRight: [-0.05, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05],
    };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    lookAround(...direction);
  });
  window.addEventListener('keyup', (event) => {
    if (__GAME__ ? heldSteering!.release(event) : steeringKeys.delete(event.key.toLowerCase())) updateSteeringInput();
  });
  window.addEventListener('blur', clearSteering);
  for (const [button, direction, key] of [[turnLeft, 1, 'a'], [turnRight, -1, 'd']] as const) {
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || steering.hidden) return;
      button.setPointerCapture(event.pointerId);
      heldTurns.set(event.pointerId, direction);
      updateSteeringInput();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      button.addEventListener(type, (event) => {
        heldTurns.delete(event.pointerId);
        updateSteeringInput();
      });
    }
    button.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (steering.hidden) return;
      steeringKeys.add(key);
      updateSteeringInput();
    });
    button.addEventListener('keyup', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      steeringKeys.delete(key);
      updateSteeringInput();
    });
    button.addEventListener('blur', () => {
      steeringKeys.delete(key);
      updateSteeringInput();
    });
  }
  for (const button of presetButtons) {
    button.addEventListener('click', () => {
      if (!dunes || button.dataset.view === 'cockpit') showView(button.dataset.view as View);
    });
  }
  resetButton.addEventListener('click', () => { if (!dunes) showView('threeQuarter'); });
  stabilize.addEventListener('click', toggleStabilizers);
  walkToggle.addEventListener('click', toggleDrive);
  // Native disabled buttons come first. The guard also covers synthetic events.
  stand.addEventListener('click', (event) => {
    if (drive === 'parking' || !dunes && drive !== 'parked') {
      event.stopImmediatePropagation();
    } else {
      if (__GAME__) scope?.stow();
      if (drive === 'walking') {
        clearSteering();
        exterior.holdCourse();
      }
    }
  }, { capture: true });
  document.addEventListener('visibilitychange', () => {
    syncTravelWakeLock?.();
    if (__GAME__ && pausedAt !== null) return;
    if (document.hidden) {
      if (__GAME__) relay?.pause();
      clearSteering();
      if (driveFrame !== null) cancelAnimationFrame(driveFrame);
      stopDroneRefresh();
      driveFrame = null;
      lastTick = null;
    } else if (drive === 'parked' && drone) {
      render();
    } else if (drive !== 'parked' && driveFrame === null) {
      lastTick = performance.now();
      driveFrame = requestAnimationFrame(animateDrive);
    }
  });
  lightsSwitch.addEventListener('click', toggleCabinLights);
  lightsSwitch.disabled = false;
  function updateSoundSwitch() {
    const sounding = canvas.dataset.sound === 'on';
    soundSwitch.setAttribute('aria-pressed', String(sounding));
    soundSwitch.textContent = sounding ? 'Sound on' : 'Sound off';
    soundSwitch.title = canvas.dataset.audioState === 'unavailable'
      ? 'Audio is unavailable. Select to retry.'
      : sounding ? 'Mute the Walker' : 'Listen to the Walker';
  }
  soundSwitch.addEventListener('click', () => {
    if (__GAME__ && graft) {
      canvas.dataset.sound = canvas.dataset.sound === 'on' ? 'off' : 'on';
      resumeSound = canvas.dataset.sound === 'on';
    } else ambience.setSound(canvas.dataset.sound !== 'on');
    if (__GAME__) roamerCall?.setVolume(canvas.dataset.sound === 'on' ? relayVolume : 0);
    updateSoundSwitch();
    // A parked Walker can have no animation frame pending.
    if (instruments) render();
  });
  new MutationObserver(updateSoundSwitch).observe(canvas, {
    attributes: true,
    attributeFilter: ['data-sound', 'data-audio-state'],
  });
  updateSoundSwitch();
  soundSwitch.disabled = false;
  function toggleHatch() {
    if (!stabilized || deck.isOutside() || drive !== 'parked') return;
    if (hatchFrame !== null) cancelAnimationFrame(hatchFrame);
    hatchOpen = !hatchOpen;
    if (dunes && hatchOpen) hatch.fitToGround(groundHeight);
    hatchToggle.textContent = hatchOpen ? 'Close side hatch' : 'Open side hatch';
    canvas.dataset.hatch = hatchOpen ? 'opening' : 'closing';
    deck.syncHatch();
    if (selectedView === 'profile' && hatchOpen) {
      hatchFraming = true;
      freelyOrbiting = false;
      frameHatch();
    } else if (deck.isActive() && hatchOpen) {
      deck.inspectHatch();
    }

    const initial = hatchProgress;
    const target = Number(hatchOpen);
    const duration = 950 * Math.abs(target - initial);
    const start = __GAME__ ? gameTime() : performance.now();
    function animate(now: number) {
      if (__GAME__ && deferUntilResume(animate)) return;
      const time = __GAME__ ? gameTime(now) : now;
      const fraction = reducedMotion.matches || !duration ? 1 : Math.min((time - start) / duration, 1);
      hatchProgress = THREE.MathUtils.lerp(initial, target, fraction);
      hatch.setProgress(hatchProgress);
      renderer.shadowMap.needsUpdate = true;
      render();
      if (fraction < 1) {
        hatchFrame = requestAnimationFrame(animate);
      } else {
        hatchFrame = null;
        canvas.dataset.hatch = hatchOpen ? 'open' : 'closed';
        deck.syncHatch();
        render();
      }
    }
    animate(__GAME__ ? performance.now() : start);
  }
  hatchToggle.addEventListener('click', toggleHatch);
  stride.addEventListener('input', () => {
    if (stabilized || drive !== 'parked') return;
    exterior.setLegPose(stride.valueAsNumber / 100);
    renderer.shadowMap.needsUpdate = true;
    render();
  });
  if (exporting) {
    window.walkerModel = model;
    window.walkerHatch = hatch;
    window.walkerDrone = drone;
    window.walkerGait = {
      camera,
      renderer,
      sample(seconds, draw = true, parkRequest = Infinity, steer = 0, setting = throttle) {
        if (driveFrame !== null) cancelAnimationFrame(driveFrame);
        driveFrame = null;
        lastTick = null;
        if (canvas.dataset.gaitSampling !== 'manual') {
          exterior.resetDrive();
          previousDistance = 0;
          lastManualTime = lastRunDistance = currentSpeed = 0;
        }
        const frameSeconds = Math.max(0, seconds - lastManualTime) / cadenceAt(setting);
        lastManualTime = seconds;
        canvas.dataset.gaitSampling = 'manual';
        return sampleGait(seconds, draw, parkRequest, steer, setting, frameSeconds);
      },
    };
  }
  if (measure) canvas.dataset.loadToReadyMs = String(performance.now());
  if (__GAME__) instruments!.resetTimer();
  canvas.dataset.ready = 'true';
  status.hidden = true;

  if (__GAME__) {
    function setSound(on: boolean) {
      resumeSound = on;
      if (pausedAt !== null) return;
      if (graft) canvas.dataset.sound = on ? 'on' : 'off';
      else {
        ambience.setSound(on);
        instruments!.setSound(on);
        roamerCall?.setVolume(on ? relayVolume : 0);
      }
      updateSoundSwitch();
      render();
    }
    session = {
      intro() { if (!graft) landing?.begin(ambience.audioContext!(), resumeSound ? relayVolume : 0); },
      capture() {
        const { hour, flow, storm, headlights, manualStorm } = instruments!.ctx;
        return {
          basinVersion: 2,
          pose: { ...dunePose, yaw: THREE.MathUtils.euclideanModulo(dunePose.yaw + Math.PI, Math.PI * 2) - Math.PI },
          distance: Number(canvas.dataset.travel) || 0,
          throttle, arrived, stable: stabilized, cabinLights,
          hour, flow, storm: stormSheltered(fieldLog) ? 0 : devControls() ? manualStorm ?? storm : storm,
          headlights, battery: drone!.snapshot.battery,
          ...instruments!.captureInstruments(),
          prints: environment.capturePrints!(),
          ...(fieldLog ? { fieldLog: copyFieldLog(fieldLog) } : {}),
        };
      },
      pause(value) {
        if (value === (pausedAt !== null)) return;
        quality?.reset();
        const now = performance.now();
        if (value) {
          pausedAt = now;
          syncTravelWakeLock?.();
          instruments!.stopResonance();
          cultureScene?.pause();
          scope?.stow();
          resumeSound = canvas.dataset.sound === 'on';
          clearSteering();
          stopDialDrag();
          deck.stopInput();
          const pointer = dragStart?.id ?? throttleDrag?.id ?? monitorTap?.id;
          dragStart = throttleDrag = null;
          monitorTap = undefined;
          if (pointer !== undefined && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
          if (driveFrame !== null) cancelAnimationFrame(driveFrame);
          stopDroneRefresh();
          driveFrame = lastTick = null;
          relay?.pause();
          roamerCall?.pause(true);
          ambience.pause!(true);
          ambience.setSound(false);
          instruments!.setSound(false);
          return;
        }

        const delay = now - pausedAt!;
        pausedDuration += delay;
        pausedAt = null;
        syncTravelWakeLock?.();
        drone!.resumeClock!(now, delay);
        instruments!.resetTimer();
        ambience.pause!(false);
        setSound(resumeSound);
        roamerCall?.pause(false);
        cultureScene?.resume();
        for (const frame of pausedFrames!) requestAnimationFrame(frame);
        pausedFrames!.clear();
        if (!document.hidden && drive !== 'parked' && driveFrame === null) {
          lastTick = now;
          driveFrame = requestAnimationFrame(animateDrive);
        }
      },
      replay(ending, snapshot, onExit) {
        return replayEnding({
          ctx: instruments!.ctx, renderer, scene, model, reduced: reducedMotion, render,
          initialVolume: canvas.dataset.sound === 'on' ? relayVolume : 0,
          pause: value => session?.pause(value), persist: () => false,
          drawGraft: ending === 'graft' ? graft?.drawFilm : undefined,
        }, ending, snapshot, onExit);
      },
      sound: setSound,
      graphics(settings) {
        quality?.apply(settings);
        if (fieldLog?.grafted && !graft) activateGraft();
        else render();
      },
      volume(value) {
        relayVolume = value;
        ambience.setVolume!(value);
        instruments!.setVolume(value);
        roamerCall?.setVolume(canvas.dataset.sound === 'on' ? value : 0);
      },
    };
    return session;
  }
}

if (__GAME__) bootGame(start);
else start().catch((error: unknown) => {
  status.textContent = 'Could not display the Walker.';
  status.setAttribute('role', 'alert');
  console.error(error);
});
