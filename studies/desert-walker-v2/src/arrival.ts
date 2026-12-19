import { MathUtils, Object3D, PerspectiveCamera, Vector3 } from 'three';
import type { DroneController } from './drone';
import type { BlossomCloseup } from './blossoms';
import { heightAt } from './terrain';
import { sites } from './chapter';
import './arrival.css';

let skipScene: (() => void) | undefined;

export type SurveySite = 'wreck' | 'flowers' | 'worms' | 'oasis' | 'pump' | 'hollow' | 'archive';

export function surveyName(site: SurveySite) {
  if (site === 'wreck') return 'Survey Walker 17';
  if (site === 'flowers') return 'Blood blossoms';
  if (site === 'worms') return 'Worm bed';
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
  flowers?: Object3D,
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
  const oasis = wreck.parent?.getObjectByName('Sirocco oasis and moored survey airship');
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

  skip.onclick = finish;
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
      skipScene = finish;
      skip.focus({ preventScroll: true });
      render();
    },
    shot(aspect: number) {
      if (overlay.hidden) return;
      if (frame === null && !document.hidden && !paused()) frame = requestAnimationFrame(tick);
      const seconds = still ? 18 : (time() - startTime) / 1000;
      const portrait = 1 - MathUtils.clamp(aspect, .48, 1);
      const overWorms = site === 'worms' || site === 'hollow';
      const overWildlife = overWorms || site === 'flowers';
      const overStructure = site === 'pump' || site === 'archive';
      const overOasis = site === 'oasis';
      const shot = seconds < 4 ? 'launch' : seconds < 8 ? 'chase' : seconds < 13 ? 'flyby'
        : site === 'wreck' ? 'pilot' : site;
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
          const landmark = overWildlife || overStructure ? wildlife! : overOasis ? oasis! : wreck;
          landmark.getWorldPosition(target);
          target.y += overWildlife ? wildlifeHeight(0, 0) : overOasis ? 9.5 : overStructure ? 5.8 : 1.1;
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
        // Cross the near waterline, then bank out to hold the lake and
        // the moored balloon in the same composition.
        const cross = MathUtils.smoothstep(seconds, 8, 11);
        const reveal = MathUtils.smoothstep(seconds, 10, 15.8);
        const x = 16.5 - 15 * cross - 8 * reveal;
        const z = 12.5 - 5 * cross + 63 * reveal;
        const y = 12.1 - 4 * cross + 15 * reveal;
        oasis!.localToWorld(camera.position.set(x, y, z));
        oasis!.localToWorld(target.set(-8 * reveal, MathUtils.lerp(2.5, 24, reveal), -1 - 3 * reveal));
        camera.fov = MathUtils.lerp(55, 49, reveal) + 36 * portrait;
      } else if (overStructure) {
        // Hold the entire silhouette against the basin before approaching the yard.
        const pass = MathUtils.smoothstep(seconds, 9.35, 15.5);
        const x = MathUtils.lerp(13.7, 1.8, pass);
        const z = MathUtils.lerp(20.2, 9.3 + 16 * portrait, pass);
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
        target.lerp(endpoint.lerp(page, .28 - portrait * .1), close);
        camera.fov = MathUtils.lerp(53, 22, close) + portrait * MathUtils.lerp(48, 21, close);
      }
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      camera.lookAt(target);
      return camera;
    },
  };
}
