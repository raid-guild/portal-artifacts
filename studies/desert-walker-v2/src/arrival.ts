import { MathUtils, Object3D, PerspectiveCamera, Vector3 } from 'three';
import type { DroneController } from './drone';
import type { BlossomCloseup } from './blossoms';
import { heightAt } from './terrain';
import { sites } from './chapter';
import './arrival.css';

let skipScene: (() => void) | undefined;

export type SurveySite = 'wreck' | 'flowers' | 'worms' | 'oasis' | 'pump' | 'hollow' | 'archive' | 'greenhouse' | 'relay' | 'watchtower' | 'lab' | 'roamer';

export function surveyName(site: SurveySite) {
  if (site === 'wreck') return 'Survey Walker 17';
  if (site === 'flowers') return 'Blood blossoms';
  if (site === 'worms') return 'Worm bed';
  if (site === 'roamer') return 'Unidentified Walker';
  return sites[site].name;
}

// Install before the game's pause shortcut so Escape can skip the reveal.
if (__GAME__) window.addEventListener('keydown', event => {
  if (!skipScene || document.querySelector('#game-dialog[open]')) return;
  const target = event.target;
  if (event.key === 'Tab' || ((event.key === ' ' || event.key === 'Enter') &&
      target instanceof HTMLElement && ['skip-wreck-scene', 'game-menu', 'survey-shutter'].includes(target.id))) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'Escape' && !event.repeat) skipScene();
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);

export function createArrivalScene(
  canvas: HTMLCanvasElement, wreck: Object3D, time: () => number, render: () => void,
  paused: () => boolean, reducedMotion: MediaQueryList, getDrone: () => DroneController | undefined,
  cue: (event: 'release' | 'flight' | 'idle' | 'latch') => void,
  flowers?: Object3D, skipped?: (site: SurveySite) => void,
) {
  const camera = new PerspectiveCamera(44, 1, .035, 650);
  const target = new Vector3();
  const origin = new Vector3();
  const endpoint = new Vector3();
  const dronePosition = new Vector3();
  const direction = new Vector3();
  const side = new Vector3();
  const page = new Vector3();
  const up = new Vector3(0, 1, 0);
  const goggles = wreck.getObjectByName('Pilot survey goggles')!;
  const log = wreck.getObjectByName('Wreck log target')!;
  const snapshot = wreck.getObjectByName('Snapshot of the Survey 17 crew with their first seedlings')!;
  const oasis = wreck.parent?.getObjectByName('Sirocco oasis and moored survey airship');
  const intake = oasis?.getObjectByName('Sirocco intake readings');
  const overlay = document.createElement('section');
  overlay.id = 'wreck-scene';
  overlay.hidden = true;
  overlay.setAttribute('aria-label', 'Drone survey');
  const title = document.createElement('p');
  title.textContent = 'Survey Walker 17';
  title.setAttribute('role', 'status');
  const skip = document.createElement('button');
  skip.id = 'skip-wreck-scene';
  skip.type = 'button';
  skip.textContent = 'Skip scene';
  skip.setAttribute('aria-keyshortcuts', 'Escape');
  overlay.append(title, skip);
  canvas.parentElement!.append(overlay);

  let startTime = 0;
  let droneFrozenSince = 0;
  let frame: number | null = null;
  let hiddenAt: number | null = null;
  let still = false;
  let stagedDrone: ReturnType<NonNullable<DroneController['stageForScene']>> | undefined;
  let motor = false;
  let showWalker = false;
  let site: SurveySite = 'wreck';
  let wildlife: Object3D | undefined;
  let patrol: Object3D | undefined;
  let emptySeat: Object3D | undefined;
  let lifted = false;
  let returnFocus: HTMLElement | undefined;

  function wildlifeHeight(x: number, z: number) {
    return heightAt(wildlife!.position.x + x, wildlife!.position.z + z) - wildlife!.position.y;
  }

  function finish() {
    if (overlay.hidden) return;
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    overlay.hidden = true;
    patrol = emptySeat = undefined;
    canvas.inert = false;
    canvas.dataset.wreckScene = 'complete';
    stagedDrone?.restore();
    stagedDrone = undefined;
    const drone = getDrone();
    drone?.resumeClock?.(performance.now(), time() - droneFrozenSince);
    cue(drone && drone.snapshot.phase !== 'docked' ? 'flight' : lifted ? 'latch' : 'idle');
    skipScene = undefined;
    const restoreFocus = document.activeElement === skip || document.activeElement === document.body;
    render();
    if (restoreFocus) (returnFocus?.isConnected ? returnFocus : canvas).focus({ preventScroll: true });
    returnFocus = undefined;
  }

  function skipSurvey() {
    skipped?.(site);
    finish();
  }
  skip.onclick = skipSurvey;
  function tick() {
    frame = null;
    if (overlay.hidden || document.hidden || paused()) return;
    if (time() - startTime >= (still ? 5500 : 18_000)) finish();
    else render();
  }

  document.addEventListener('visibilitychange', () => {
    if (overlay.hidden) return;
    if (document.hidden) {
      hiddenAt = time();
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    } else {
      if (hiddenAt !== null) startTime += time() - hiddenAt;
      hiddenAt = null;
      if (!paused()) render();
    }
  });

  return {
    get active() { return !overlay.hidden; },
    get showWalker() { return showWalker; },
    begin(nextSite: SurveySite = 'wreck', focus?: HTMLElement, wildlifeTarget?: Object3D) {
      wildlifeTarget ??= nextSite === 'flowers' ? flowers?.children[0] : undefined;
      if (!overlay.hidden || (nextSite === 'oasis' ? !oasis : nextSite !== 'wreck' && !wildlifeTarget)) return;
      wildlife = wildlifeTarget;
      patrol = nextSite === 'roamer' ? wildlifeTarget : undefined;
      emptySeat = patrol?.getObjectByName('Automatic Walker empty seat');
      site = nextSite;
      returnFocus = focus;
      title.textContent = surveyName(site);
      overlay.dataset.site = site;
      lifted = false;
      startTime = time();
      droneFrozenSince = startTime;
      hiddenAt = document.hidden ? startTime : null;
      stagedDrone = reducedMotion.matches ? undefined : getDrone()?.stageForScene?.();
      still = !stagedDrone;
      stagedDrone?.craft.getWorldPosition(origin);
      motor = false;
      overlay.hidden = false;
      canvas.inert = true;
      canvas.dataset.wreckScene = 'playing';
      skipScene = skipSurvey;
      skip.focus({ preventScroll: true });
      render();
    },
    shot(aspect: number) {
      if (overlay.hidden) return;
      if (frame === null && !document.hidden && !paused()) frame = requestAnimationFrame(tick);
      const seconds = still ? (site === 'watchtower' ? 14.4 : site === 'lab' ? 11.7 : 18) : (time() - startTime) / 1000;
      const portrait = 1 - MathUtils.clamp(aspect, .48, 1);
      const overWorms = site === 'worms' || site === 'hollow';
      const overWildlife = overWorms || site === 'flowers';
      const overPerimeter = site === 'greenhouse' || site === 'relay' || site === 'watchtower';
      const overStructure = site === 'pump' || site === 'archive' || site === 'lab' || overPerimeter;
      const overOasis = site === 'oasis';
      const shot = seconds < 4 ? 'launch' : seconds < 8 ? 'chase' : seconds < 13 ? 'flyby'
        : site === 'wreck' ? 'pilot' : site === 'lab' && seconds >= 13 ? 'roof-breach' : site === 'watchtower' && seconds >= 15.25 ? 'padlock' : site;
      if (overlay.dataset.shot !== shot) overlay.dataset.shot = shot;
      showWalker = seconds < 8;
      const powered = seconds >= .63 && seconds < 13;
      if (powered !== motor) {
        motor = powered;
        cue(powered ? 'release' : 'idle');
      }

      if (showWalker && stagedDrone) {
        // The live flight controller stays suspended while the reveal poses its craft.
        if (overWildlife) {
          wildlife!.localToWorld(endpoint.set(.5, wildlifeHeight(.5, 2.8) + 4.8, 2.8));
          endpoint.y = Math.max(endpoint.y, origin.y + 2.1);
        } else if (overOasis) {
          oasis!.localToWorld(endpoint.set(16.5, 12.1, 12.5));
        } else if (patrol) {
          patrol.localToWorld(endpoint.set(-10.8, 6.6, 8.4));
        } else if (site === 'lab') {
          wildlife!.localToWorld(endpoint.set(19, 12, 23));
        } else if (overStructure) {
          wildlife!.localToWorld(endpoint.set(13.7, 8.7, 20.2));
        } else {
          wreck.localToWorld(endpoint.set(-4.8, 3.7, 7.4));
        }
        direction.copy(endpoint).sub(origin).setY(0);
        if (direction.lengthSq() < .01) direction.set(0, 0, -1);
        direction.normalize();
        side.crossVectors(direction, up);
        const lift = MathUtils.smoothstep(seconds, 1.2, 3.7);
        if (lift > 0) lifted = true;
        const travel = MathUtils.smoothstep(seconds, 3.35, 8.0);
        dronePosition.copy(origin).addScaledVector(up, 2.3 * lift).lerp(endpoint, travel);
        dronePosition.y += .9 * Math.sin(Math.PI * travel);
        if (travel > 0) {
          const distanceFromDock = Math.hypot(dronePosition.x - origin.x, dronePosition.z - origin.z);
          const roofClearance = 1 - MathUtils.smoothstep(distanceFromDock, 4.5, 7.5);
          dronePosition.y = MathUtils.lerp(dronePosition.y, Math.max(dronePosition.y, origin.y + 2 * lift), roofClearance);
        }
        const craft = stagedDrone.craft;
        craft.parent!.worldToLocal(craft.position.copy(dronePosition));
        if (seconds > 3.05) {
          target.copy(dronePosition).addScaledVector(direction, 4);
          craft.lookAt(target);
          craft.rotateZ(-.22 * Math.sin(Math.PI * travel));
        }
        stagedDrone.spin(seconds, MathUtils.smoothstep(seconds, .63, 1.3));
        if (shot === 'launch') {
          camera.position.copy(origin).addScaledVector(direction, -5.0).addScaledVector(side, 5.1);
          camera.position.y += 2.05 + .32 * lift;
          target.copy(dronePosition).addScaledVector(up, -.85 - .4 * lift);
          camera.fov = 40 + 35 * portrait;
        } else {
          const pullback = MathUtils.smoothstep(seconds, 4.8, 7.6);
          camera.position.copy(dronePosition).addScaledVector(direction, -4.5 - 1.8 * pullback)
            .addScaledVector(side, 1.65 - .45 * pullback);
          camera.position.y += 3.55 + .8 * pullback;
          const landmark = patrol ?? (overWildlife || overStructure ? wildlife! : overOasis ? oasis! : wreck);
          landmark.getWorldPosition(target);
          target.y += patrol ? 1.7 : overWildlife ? wildlifeHeight(0, 0) : overOasis ? 9.5 : overStructure ? 5.8 : 1.1;
          target.lerp(dronePosition, .55 + .28 * pullback);
          camera.fov = 58 + 35 * portrait;
        }
      } else if (site === 'flowers') {
        // Hold the whole patch against open sand before dropping to petal height.
        const pass = MathUtils.smoothstep(seconds, 9.55, 15.65);
        const closeup = wildlife!.userData.blossomCloseup as BlossomCloseup;
        const x = MathUtils.lerp(9, closeup.eye[0], pass) + .28 * Math.sin(pass * Math.PI);
        const z = MathUtils.lerp(20 + 13 * portrait, closeup.eye[1], pass);
        const y = wildlifeHeight(x, z) + MathUtils.lerp(5.5 + 3 * portrait, .91, pass);
        const aimX = MathUtils.lerp(.4, closeup.aim[0], pass);
        const aimZ = MathUtils.lerp(0, closeup.aim[1], pass);
        const aimHeight = wildlifeHeight(aimX, aimZ) + MathUtils.lerp(.95, .24, pass);
        wildlife!.localToWorld(camera.position.set(x, y, z));
        wildlife!.localToWorld(target.set(aimX, aimHeight, aimZ));
        camera.fov = MathUtils.lerp(46, 40, pass) + portrait * 37;
      } else if (overWorms) {
        const progress = MathUtils.smoothstep(seconds, 8, 14.4);
        const x = MathUtils.lerp(.5, 1.3, progress) + .28 * Math.sin(progress * Math.PI);
        const z = MathUtils.lerp(8.7, 3.2, progress);
        const aimX = MathUtils.lerp(.4, .1, progress);
        const y = wildlifeHeight(x, z) + MathUtils.lerp(3.5, 2.0, progress);
        wildlife!.localToWorld(camera.position.set(x, y, z));
        wildlife!.localToWorld(target.set(aimX, wildlifeHeight(aimX, 0) + .15, 0));
        camera.fov = MathUtils.lerp(54, 40, progress) + portrait * 37;
      } else if (overOasis) {
        if (seconds < 14.2 || !intake) {
          // Glide across the lake and climb until the mooring lines lead up
          // to the retrieval gondola. The envelope stays readable on phones.
          const cross = MathUtils.smoothstep(seconds, 8, 11.1);
          const climb = MathUtils.smoothstep(seconds, 9.1, 13.8);
          const x = 16.5 - 15 * cross + 5 * climb;
          const z = 12.5 - 5 * cross + (31 + 25 * portrait) * climb;
          const y = 12.1 - 4 * cross + 23 * climb;
          oasis!.localToWorld(camera.position.set(x, y, z));
          oasis!.localToWorld(target.set(-8 * climb, MathUtils.lerp(2.5, 35.1, climb), -1 - 3 * climb));
          camera.fov = MathUtils.lerp(55, 53, climb) + 21 * portrait;
        } else {
          // Hold on the stopped flow and high-water dials near the sealed return.
          const close = MathUtils.smoothstep(seconds, 14.2, 17.1);
          intake.localToWorld(camera.position.set(-1.92 + 1.34 * close, 1.48 - .82 * close, 4.9 - 1.63 * close + 1.25 * portrait));
          intake.localToWorld(target.set(-.62 + .38 * close, -.34 + .16 * close, -.16));
          camera.fov = 34 + 15 * portrait;
        }
      } else if (site === 'greenhouse') {
        // Stay outside the frame as the broken front bays bring the planting into view.
        const pass = MathUtils.smoothstep(seconds, 8, 15.1);
        wildlife!.localToWorld(camera.position.set(
          MathUtils.lerp(13.7, .8, pass), MathUtils.lerp(8.7, 3.38, pass),
          MathUtils.lerp(20.2, 8.2 + 4 * portrait, pass),
        ));
        wildlife!.localToWorld(target.set(-.7, MathUtils.lerp(4.3, 2.37, pass), -1.8));
        camera.fov = MathUtils.lerp(48, 59, pass) + portrait * 23;
      } else if (patrol && emptySeat) {
        // Match the second Walker's course before holding on the unoccupied cab.
        const pass = MathUtils.smoothstep(seconds, 8, 13.6);
        const x = MathUtils.lerp(-10.8, -2.55, pass);
        const y = MathUtils.lerp(6.6, 2.20, pass);
        const z = MathUtils.lerp(8.4, 2.10 + portrait, pass);
        patrol.localToWorld(camera.position.set(x, y, z));
        patrol.localToWorld(target.set(-.5, 1.57, 0));
        emptySeat.getWorldPosition(endpoint);
        target.lerp(endpoint, pass);
        camera.fov = MathUtils.lerp(49, 37, pass) + 22 * portrait;
      } else if (site === 'relay') {
        // Pass the bent gantry, then settle on the service papers and timing wheel.
        const pass = MathUtils.smoothstep(seconds, 8, 14.5);
        wildlife!.localToWorld(camera.position.set(
          MathUtils.lerp(13.7, 2.35 + 1.6 * portrait, pass),
          MathUtils.lerp(8.7, wildlifeHeight(2.35, 13.7) + 2.7, pass),
          MathUtils.lerp(20.2, 13.7 + 2.3 * portrait, pass),
        ));
        wildlife!.localToWorld(target.set(
          MathUtils.lerp(-4.2, 0, pass),
          MathUtils.lerp(2.9, wildlifeHeight(0, 10.7) + .85, pass),
          MathUtils.lerp(-4.25, 10.7, pass),
        ));
        camera.fov = MathUtils.lerp(50, 47, pass) + portrait * 22;
      } else if (site === 'lab') {
        // The front flight shows the stair approach. The reverse shot looks
        // down through the broken roof toward the lower construction bay.
        const pass = MathUtils.smoothstep(seconds, 8, 13);
        if (seconds < 13) {
          wildlife!.localToWorld(camera.position.set(19 + 8 * pass - portrait * 23, 12 + 2 * pass, 23 - 16 * pass + portrait * (20 + 22 * pass)));
          wildlife!.localToWorld(target.set(0, 5.5, 1 + portrait * 8));
          camera.fov = 47 + 28 * portrait;
        } else {
          const descend = MathUtils.smoothstep(seconds, 13, 17.6);
          wildlife!.localToWorld(camera.position.set(14 - 7 * descend, 17 - 5 * descend, -27 + 3 * descend - portrait * 4));
          wildlife!.localToWorld(target.set(.8, 4 - 2.3 * descend, -9.8));
          camera.fov = 49 + 24 * portrait;
        }
      } else if (site === 'watchtower') {
        if (shot !== 'padlock') {
          // Pass above the gate to see the lamps from inside the fence.
          const pass = MathUtils.smoothstep(seconds, 8, 13.1);
          wildlife!.localToWorld(camera.position.set(
            MathUtils.lerp(13.7, 5.3 + 5 * portrait, pass), MathUtils.lerp(8.7, 9.0, pass),
            MathUtils.lerp(20.2, -12.4, pass),
          ));
          wildlife!.localToWorld(target.set(0, MathUtils.lerp(4.2, 6.8, pass), -2.9));
          camera.fov = MathUtils.lerp(51, 44, pass) + 25 * portrait;
        } else {
          // Cut to the other side and hold where the shackle and keyhole are visible.
          const close = MathUtils.smoothstep(seconds, 15.25, 16.55);
          wildlife!.localToWorld(camera.position.set(
            MathUtils.lerp(2.84, 2.42, close), MathUtils.lerp(1.72, 1.29, close),
            MathUtils.lerp(7.65, 7.31 + .36 * portrait, close),
          ));
          wildlife!.localToWorld(target.set(2.10, 1.16, 6.20));
          camera.fov = 33 + portrait * 16;
        }
      } else if (site === 'archive' && seconds >= 14) {
        // Cut inside the doorway and drift toward the two editions of the chart.
        const drift = MathUtils.smoothstep(seconds, 14, 17.8);
        wildlife!.localToWorld(camera.position.set(1.9 - .48 * drift, 1.64, .65));
        wildlife!.localToWorld(target.set(-.43 + .42 * drift, 1.42, -2.7));
        camera.fov = 65 - 6 * drift + 23 * portrait;
      } else if (site === 'pump' && seconds >= 14) {
        // The return line still registers pressure, even with the drive belt off.
        const drift = MathUtils.smoothstep(seconds, 14, 17.8);
        wildlife!.localToWorld(camera.position.set(5.9 - .48 * drift, 1.87, 6.12 - .45 * drift));
        wildlife!.localToWorld(target.set(4.23 + .55 * portrait, 1.26, 4));
        camera.fov = 46 + 24 * portrait;
      } else if (overStructure) {
        // Hold the entire silhouette against the basin before approaching the yard.
        const pass = MathUtils.smoothstep(seconds, 9.35, 13.95);
        const x = MathUtils.lerp(13.7, site === 'pump' ? -2.3 : 1.8, pass);
        const z = MathUtils.lerp(20.2, 12.6 + 13 * portrait, pass);
        const y = Math.max(wildlifeHeight(x, z) + 2.35, MathUtils.lerp(8.7, 3.04, pass));
        const tower = site === 'pump' ? 7.75 : 5.41;
        wildlife!.localToWorld(camera.position.set(x, y, z));
        wildlife!.localToWorld(target.set(MathUtils.lerp(-.36, .32, pass), MathUtils.lerp(tower, 1.44, pass), -1.2 + 2.75 * pass));
        camera.fov = MathUtils.lerp(54, 56, pass) + 22 * portrait;
      } else {
        // Follow the exposed side, then settle on the pilot and journal.
        const flyby = MathUtils.smoothstep(seconds, 8, 13.4);
        const close = MathUtils.smoothstep(seconds, 12.9, 14.0);
        const x = MathUtils.lerp(-4.8, 4.72, flyby) + .26 * close;
        const z = MathUtils.lerp(7.4, 3.72, flyby) - 1.38 * close;
        const ground = heightAt(wreck.position.x + x, wreck.position.z + z) - wreck.position.y;
        const y = Math.max(MathUtils.lerp(3.7, 1.73, flyby) - .26 * close, ground + .5);
        wreck.localToWorld(camera.position.set(x, y, z));
        wreck.localToWorld(target.set(MathUtils.lerp(-1.9, 2.55, flyby) + portrait * 1.4, 1.18, .25));
        goggles.getWorldPosition(endpoint);
        log.getWorldPosition(page);
        endpoint.lerp(page, .28 - portrait * .1);
        snapshot.getWorldPosition(page);
        target.lerp(endpoint.lerp(page, .24 + .09 * portrait), close);
        camera.fov = MathUtils.lerp(53, 24, close) + portrait * MathUtils.lerp(48, 25, close);
      }
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      camera.lookAt(target);
      return camera;
    },
  };
}
