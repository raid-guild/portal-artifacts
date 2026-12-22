import { MathUtils, PCFShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { createGraftAudio } from './graft-audio';
import { createGraftDrive, type GraftPace } from './graft-drive';
import { addGraftRig } from './graft-rig';
import { addGraftEyes } from './graft-eyes';
import { createGraftHeart } from './graft-heart';
import { createGraftPulse, pulseGoal, pulseWindow, type PulseStage, type PulseStrike } from './graft-pulse';
import { createGraftWake } from './graft-wake';
import { createGraftWorld } from './graft-world';
import './graft.css';

const views = {
  gallop: { target: [1.65, 3.42, 0], eye: [-6.25, 1.15, -18.7], fov: 33 },
  side: { target: [.4, 3.44, 0], eye: [-.25, 1.96, -19.1], fov: 33 },
  rear: { target: [1.9, 3.29, 0], eye: [11.8, 4.7, -14.4], fov: 36 },
} as const;
type View = keyof typeof views | 'heart' | 'face';

const query = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const low = query.has('low') || (!query.has('full') && matchMedia('(max-width: 600px)').matches);
const stageElement = document.querySelector<HTMLElement>('#graft-stage')!;
const vignette = document.querySelector<HTMLElement>('#graft-vignette')!;
const pulsePanel = document.querySelector<HTMLElement>('#graft-pulse')!;
const pulseFeedback = document.querySelector<HTMLElement>('#graft-pulse-feedback')!;
const pulseMeter = pulsePanel.querySelector<HTMLElement>('[role="meter"]')!;
const pips = Array.from({ length: pulseGoal }, () => document.createElement('i'));
pulseMeter.setAttribute('aria-valuemax', String(pulseGoal));
for (const pip of pips) pip.setAttribute('aria-hidden', 'true');
pulseMeter.append(...pips);
const phasePanel = document.querySelector<HTMLElement>('#graft-phase')!;
const phaseLabel = document.querySelector<HTMLElement>('#graft-stage-label')!;
const phaseDetail = document.querySelector<HTMLElement>('#graft-stage-detail')!;
const canvas = document.querySelector<HTMLCanvasElement>('#graft-canvas')!;
const controls = document.querySelector<HTMLElement>('#graft-controls')!;
const notice = document.querySelector<HTMLElement>('#graft-notice')!;
const title = document.querySelector<HTMLElement>('.graft-title')!;
const button = (id: string) => document.querySelector<HTMLButtonElement>('#graft-' + id)!;
const play = button('play');
const slow = button('slow');
const sound = button('sound');
const detail = button('detail');
const detailTitle = low ? 'Switch to full graphics detail' : 'Switch to low graphics detail';
const lockedDetailTitle = 'Graphics detail is available after the pulse settles. Replay clears the current run.';
const hide = button('hide');
const show = button('show');
const strikeButton = button('strike');
const modes = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-mode]'));
const forms = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-graft]'));
const cameras = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-view]'));

type Metrics = {
  width: number; height: number; calls: number; triangles: number; points: number; frameMs: number;
  time: number; phase: number; speed: number; distance: number; impacts: number;
  mode: GraftPace; intensity: number; rate: number; playing: boolean; view: View; low: boolean;
  beatPhase: number; bpm: number; charge: number; surge: number; stage: PulseStage; stageTime: number;
  nextBeatSeconds: number; effectiveSpeed: number; perfectSync: boolean;
};

type GraftStudy = {
  seek(seconds: number): void;
  step(seconds?: number): void;
  reset(): void;
  setMode(next: GraftPace): void;
  setIntensity(next: number): void;
  setView(next: View): void;
  setPlaying(next: boolean): void;
  setRate(next: number): void;
  strike(): PulseStrike;
  measure(): Metrics;
};
declare global {
  interface Window { graft?: GraftStudy }
}

function isView(name: string | undefined | null): name is View {
  return name === 'heart' || name === 'face' || name === 'gallop' || name === 'side' || name === 'rear';
}

async function start() {
  const renderer = new WebGLRenderer({
    canvas, antialias: !low, powerPreference: low ? 'low-power' : 'high-performance',
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 1 : 1.38));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, .15, 510);
  const world = await createGraftWorld(scene, low);
  const drive = createGraftDrive(world.walker);
  const body = addGraftRig(world.walker, low);
  const eyes = addGraftEyes(world.walker, low);
  const heart = createGraftHeart(low);
  const pulse = createGraftPulse();
  const wake = createGraftWake(scene, low);
  const audio = createGraftAudio();
  const focal = new Vector3();
  const eye = new Vector3();
  const offset = new Vector3();
  const faceCenter = new Vector3();
  const faceNormal = new Vector3();
  const facePosition = new Vector3();
  const faceTarget = new Vector3();
  const startingView = query.get('view');
  let view: View = isView(startingView) ? startingView : query.has('qa') ? 'gallop' : 'heart';
  let manualCamera = false;
  let hasFrenzied = false;
  let reportedView: View | undefined;
  let reportedStage: PulseStage | undefined;
  let reportedCharge = -1;
  let reportedDetailLocked: boolean | undefined;
  let mode: GraftPace = query.get('mode') === 'walk' ? 'walk' : 'gallop';
  let time = 0;
  let frame = drive.update(0, mode);
  let metrics: Metrics;
  let intensity = query.has('first') ? 0 : 1;
  let desiredIntensity = intensity;
  let playing = !query.has('qa') && !query.has('paused') && !reducedMotion.matches;
  let rate = query.has('slow') ? .35 : 1;
  let soundEnabled = false;
  let needsRender = true;
  let yaw = 0;
  let pitch = 0;
  let zoom = 1;
  let impacts = 0;

  function render() {
    if (renderer.getContext().isContextLost()) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const started = performance.now();
    const pixelRatio = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(width * pixelRatio) || canvas.height !== Math.floor(height * pixelRatio)) {
      renderer.setSize(width, height, false);
    }
    const aspect = width / height;
    const rhythm = pulse.measure();
    const shot = currentView(rhythm.stage);
    const rush = rhythm.surge;
    if (shot === 'heart') {
      heart.update(time, rhythm.beatPhase, rhythm.charge / pulseGoal, rhythm.hit, rush, aspect, rhythm.bpm, rhythm.perfectSync);
      renderer.render(heart.scene, heart.camera);
    } else {
      world.update(frame.distance);
      body.update(time, frame.phase, intensity);
      eyes.update(time, intensity, rhythm.beatPhase, rush);
      wake.draw(time, frame, intensity, canvas.height, rush);
      const portrait = MathUtils.clamp((1.22 - aspect) / .67, 0, 1);
      let fieldOfView: number;
      if (shot === 'face') {
        eyeCamera(aspect, rhythm.stageTime);
        focal.copy(faceTarget);
        camera.position.copy(facePosition);
        fieldOfView = 37 + portrait * 8;
      } else {
        const preset = views[shot];
        focal.fromArray(preset.target);
        eye.fromArray(preset.eye);
        focal.x += portrait * (shot === 'side' ? .5 : shot === 'gallop' ? -.35 : 0);
        eye.sub(focal);
        const orbit = Math.atan2(eye.x, eye.z) + yaw;
        const distance = Math.hypot(eye.x, eye.z) * zoom * Math.max(1, .97 / aspect);
        offset.set(Math.sin(orbit) * distance, Math.max(.77 - focal.y, eye.y + pitch), Math.cos(orbit) * distance);
        camera.position.copy(focal).add(offset);
        fieldOfView = preset.fov + portrait * 9;
        if (shot === 'gallop' && rush > 0 && !manualCamera) {
          camera.position.y -= rush * .44;
          camera.position.z -= rush * 2.1;
          focal.x += .85 * rush;
          fieldOfView += 4 * rush;
        }
        if (rhythm.stage === 'release' && !reducedMotion.matches && !manualCamera) {
          eyeCamera(aspect, rhythm.stageTime);
          const departure = MathUtils.smoothstep(rhythm.stageTime, 1, 2.1);
          camera.position.lerp(facePosition, 1 - departure);
          focal.lerp(faceTarget, 1 - departure);
          fieldOfView = MathUtils.lerp(37 + portrait * 8, fieldOfView, departure);
        }
      }
      camera.lookAt(focal);
      camera.aspect = aspect;
      camera.fov = fieldOfView;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    }
    updateInterface(shot, rhythm);

    metrics = {
      width, height, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
      points: renderer.info.render.points, frameMs: performance.now() - started,
      time, phase: frame.phase, speed: frame.speed, distance: frame.distance,
      impacts, mode, intensity, rate, playing, view: shot, low,
      beatPhase: rhythm.beatPhase, bpm: rhythm.bpm, charge: rhythm.charge,
      surge: rush, stage: rhythm.stage, stageTime: rhythm.stageTime, nextBeatSeconds: rhythm.nextBeatSeconds,
      effectiveSpeed: frame.speed * (1 + rush * .6), perfectSync: rhythm.perfectSync,
    };
    needsRender = false;
  }

  function currentView(stage: PulseStage): View {
    if (stage === 'ready' || manualCamera) return view;
    if (stage === 'contraction') return 'heart';
    if (stage === 'face') return 'face';
    return 'gallop';
  }

  function eyeCamera(aspect: number, elapsed: number) {
    eyes.focus.getWorldPosition(faceCenter);
    eyes.focus.localToWorld(faceNormal.set(0, 0, 1)).sub(faceCenter).normalize();
    const closeness = elapsed > 0 && !reducedMotion.matches ? MathUtils.smoothstep(elapsed, .32, 1) : 0;
    const distance = (4.8 - .39 * closeness) * Math.max(1, .72 / aspect);
    faceTarget.copy(faceCenter).addScaledVector(faceNormal, -.34);
    faceTarget.y -= .20;
    facePosition.copy(faceCenter).addScaledVector(faceNormal, distance);
    // The offset shows the depth of the glass cage and leaves an unbroken
    // sightline along the cabin when this camera pulls wide.
    facePosition.x += faceNormal.z * 1.22;
    facePosition.z -= faceNormal.x * 1.22;
    facePosition.y += .28;
  }

  const phaseWords: Partial<Record<PulseStage, [string, string]>> = {
    contraction: ['Synchronized', 'Pulse locked'],
    face: ['Frenzy', ''],
    release: ['Frenzy', ''],
    frenzy: ['Frenzy', ''],
    recovery: ['', 'Pulse settling'],
  };

  function updateInterface(shot: View, rhythm: ReturnType<typeof pulse.measure>) {
    if (reportedView !== shot || reportedStage !== rhythm.stage) {
      stageElement.dataset.view = shot;
      canvas.setAttribute('aria-label', shot === 'heart' ? 'The beating heart inside the X19' :
        shot === 'face' ? 'The grafted eyes of the X19' : 'The grafted X19 crossing the salt basin');
      for (const control of cameras) control.setAttribute('aria-pressed', String(control.dataset.view === shot));
      strikeButton.setAttribute('aria-disabled', String(rhythm.stage !== 'ready'));
      const words = phaseWords[rhythm.stage];
      phaseLabel.textContent = rhythm.stage === 'contraction' && rhythm.perfectSync ? 'Perfect Sync' : words?.[0] ?? '';
      phaseDetail.textContent = words?.[1] ?? '';
      reportedView = shot;
      reportedStage = rhythm.stage;
    }
    const detailLocked = rhythm.charge > 0 || rhythm.stage !== 'ready';
    if (reportedDetailLocked !== detailLocked) {
      detail.setAttribute('aria-disabled', String(detailLocked));
      detail.title = detailLocked ? lockedDetailTitle : detailTitle;
      if (detailLocked) detail.setAttribute('aria-description', lockedDetailTitle);
      else detail.removeAttribute('aria-description');
      reportedDetailLocked = detailLocked;
    }
    pulsePanel.hidden = controls.hidden || shot !== 'heart';
    phasePanel.hidden = controls.hidden || rhythm.stage === 'ready';
    const fade = rhythm.stage === 'contraction' ? .44 + MathUtils.smoothstep(rhythm.stageTime, 0, .32) * .46 :
      rhythm.stage === 'face' ? .52 - MathUtils.smoothstep(rhythm.stageTime, .32, .63) * .27 : rhythm.surge * .24;
    vignette.style.setProperty('--dark', String(reducedMotion.matches ? fade * .55 : fade));
    if (pulsePanel.hidden) return;
    if (reportedCharge !== rhythm.charge) {
      pulseMeter.setAttribute('aria-valuenow', String(rhythm.charge));
      pips.forEach((pip, index) => pip.toggleAttribute('data-hit', index < rhythm.charge));
      reportedCharge = rhythm.charge;
    }
    pulsePanel.toggleAttribute('data-sync', rhythm.perfectSync);
    strikeButton.style.setProperty('--beat-phase', rhythm.beatPhase.toFixed(3) + 'turn');
    const onBeat = Math.max(1 - rhythm.beatPhase * 3, 1 - rhythm.nextBeatSeconds / pulseWindow, 0);
    strikeButton.style.setProperty('--beat-open', onBeat.toFixed(3));
    strikeButton.style.setProperty('--beat-hit', rhythm.hit.toFixed(3));
    const message = !playing && rhythm.stage === 'ready' ? 'Play to begin' :
      rhythm.stage === 'contraction' ? rhythm.perfectSync ? 'Perfect Sync' : 'Pulse locked' :
      rhythm.hit > 0 ? rhythm.outcome === 'perfect' ? 'Perfect' : 'Good' : rhythm.miss > 0 ? 'Find the next beat' : 'Strike on the beat';
    if (pulseFeedback.textContent !== message) pulseFeedback.textContent = message;
  }

  function advance(seconds: number, audible: boolean) {
    let remaining = MathUtils.clamp(seconds, 0, 120);
    impacts = 0;
    while (remaining > 1e-7) {
      // Leave margin for a 1.6× gait step while keeping the solver at 60 Hz.
      const dt = Math.min(pulse.active ? 1 / 96 : 1 / 60, remaining);
      time += dt;
      remaining -= dt;
      const beat = pulse.update(dt, view === 'heart');
      const rush = pulse.surge;
      frame = drive.update(dt * (1 + rush * .6), pulse.active ? 'gallop' : mode);
      impacts += frame.impacts.length;
      wake.step(time, frame);
      intensity = MathUtils.damp(intensity, desiredIntensity, 7, dt);
      if (audible) {
        const inside = currentView(pulse.stage) === 'heart';
        audio.update(frame, false, inside, rush);
        if (beat && (inside || pulse.active)) audio.pulseBeat(pulse.charge / pulseGoal, rush, pulse.measure().bpm, rate);
      }
    }
  }

  function strike(fromPlayback: boolean): PulseStrike {
    if (currentView(pulse.stage) !== 'heart' || (fromPlayback && document.hidden)) return 'ignored';
    if (fromPlayback && !playing) {
      setPlaying(true);
      return 'ignored';
    }
    const outcome = pulse.strike();
    const struck = outcome === 'perfect' || outcome === 'good';
    if (struck && pulse.active) {
      hasFrenzied = true;
      setMode('gallop');
      setIntensity(1, true);
      setView('gallop', false);
      manualCamera = false;
    }
    if (struck && playing) audio.accent(pulse.active, pulse.charge / pulseGoal, pulse.measure().perfectSync);
    needsRender = true;
    return outcome;
  }

  function setMode(next: GraftPace) {
    mode = next;
    for (const control of modes) control.setAttribute('aria-pressed', String(control.dataset.mode === mode));
    needsRender = true;
  }

  function setIntensity(next: number, immediate = false) {
    desiredIntensity = MathUtils.clamp(next, 0, 1);
    if (immediate || !playing) intensity = desiredIntensity;
    for (const control of forms) control.setAttribute('aria-pressed', String(
      (control.dataset.graft === 'full') === (desiredIntensity > .5)));
    needsRender = true;
  }

  function setView(next: View, manual = true) {
    view = next;
    if (manual && pulse.active) manualCamera = true;
    yaw = pitch = 0;
    zoom = 1;
    reportedView = undefined;
    needsRender = true;
  }

  function setPlaying(next: boolean) {
    playing = next;
    play.textContent = playing ? 'Pause' : 'Play';
    audio.update(frame, !playing || document.hidden, currentView(pulse.stage) === 'heart', pulse.surge);
    needsRender = true;
  }

  function setRate(next: number) {
    rate = next < .9 ? .35 : 1;
    slow.setAttribute('aria-pressed', String(rate < 1));
    needsRender = true;
  }

  function seek(seconds: number) {
    time = 0;
    drive.reset();
    wake.reset();
    pulse.reset();
    manualCamera = false;
    frame = drive.update(0, mode);
    advance(seconds, false);
    hasFrenzied = false;
    needsRender = true;
  }

  function toggleControls(hidden: boolean) {
    controls.hidden = title.hidden = hidden;
    needsRender = true;
    show.hidden = !hidden;
    (hidden ? show : hide).focus({ preventScroll: true });
  }

  function switchDetail() {
    if (pulse.charge > 0 || pulse.active) return;
    const next = new URL(location.href);
    next.searchParams.delete(low ? 'low' : 'full');
    next.searchParams.set(low ? 'full' : 'low', '');
    next.searchParams.set('time', Math.min(time, 120).toFixed(3));
    next.searchParams.set('mode', mode);
    next.searchParams.set('view', view);
    if (desiredIntensity < .5) next.searchParams.set('first', '');
    else next.searchParams.delete('first');
    if (rate < 1) next.searchParams.set('slow', '');
    else next.searchParams.delete('slow');
    if (!playing) next.searchParams.set('paused', '');
    else next.searchParams.delete('paused');
    location.replace(next.href);
  }

  let pointer: { id: number; x: number; y: number } | undefined;
  canvas.addEventListener('pointerdown', event => {
    if (pointer || event.button !== 0 || reportedView === 'heart' || reportedView === 'face') return;
    canvas.setPointerCapture(event.pointerId);
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    yaw -= (event.clientX - pointer.x) * .007;
    pitch = MathUtils.clamp(pitch + (event.clientY - pointer.y) * .065, -12, 15);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    needsRender = true;
  });
  canvas.addEventListener('lostpointercapture', () => { pointer = undefined; });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    if (reportedView === 'heart' || reportedView === 'face') return;
    zoom = MathUtils.clamp(zoom * Math.exp(event.deltaY * .001), .52, 2.4);
    needsRender = true;
  }, { passive: false });

  for (const control of modes) control.addEventListener('click', () => setMode(control.dataset.mode === 'walk' ? 'walk' : 'gallop'));
  for (const control of forms) control.addEventListener('click', () => setIntensity(control.dataset.graft === 'full' ? 1 : 0));
  for (const control of cameras) {
    control.addEventListener('click', () => { if (isView(control.dataset.view)) setView(control.dataset.view); });
  }
  strikeButton.addEventListener('click', () => strike(true));
  // Activating a control from Heart View returns Space to the heartbeat.
  for (const panel of [controls, pulsePanel]) panel.addEventListener('click', event => {
    const activated = event.target instanceof Element && event.target.closest('button');
    if (activated && activated.getAttribute('aria-disabled') !== 'true' &&
      currentView(pulse.stage) === 'heart' && !controls.hidden) {
      canvas.focus({ preventScroll: true });
    }
  });
  play.addEventListener('click', () => setPlaying(!playing));
  slow.addEventListener('click', () => setRate(rate === 1 ? .35 : 1));
  sound.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    audio.setEnabled(soundEnabled);
    audio.update(frame, !playing, currentView(pulse.stage) === 'heart', pulse.surge);
    sound.textContent = soundEnabled ? 'Sound on' : 'Sound off';
    sound.setAttribute('aria-pressed', String(soundEnabled));
  });
  button('reset').addEventListener('click', () => {
    const replayPulse = view === 'heart' || hasFrenzied;
    seek(0);
    if (replayPulse) setView('heart');
  });
  button('reset-view').addEventListener('click', () => setView(view));
  detail.textContent = low ? 'Low detail' : 'Full detail';
  detail.addEventListener('click', switchDetail);
  hide.addEventListener('click', () => toggleControls(true));
  show.addEventListener('click', () => toggleControls(false));
  window.addEventListener('keydown', event => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.toLowerCase() === 'h') toggleControls(!controls.hidden);
    else if (event.key.toLowerCase() === 'r') setView(view);
    else if (event.code === 'Space' && reportedView === 'heart' &&
      (!(event.target instanceof HTMLButtonElement) || event.target === strikeButton || event.target.dataset.view === 'heart')) strike(true);
    else if (event.code === 'Space' && !(event.target instanceof HTMLButtonElement)) setPlaying(!playing);
    else return;
    event.preventDefault();
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    setPlaying(false);
    notice.textContent = 'The graphics context was interrupted. Wait for it to recover, then resume the study.';
    notice.hidden = false;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    notice.hidden = true;
    needsRender = true;
  });
  new ResizeObserver(() => { needsRender = true; }).observe(canvas);
  document.addEventListener('visibilitychange', () => {
    audio.setEnabled(soundEnabled && !document.hidden);
    audio.update(frame, !playing || document.hidden, currentView(pulse.stage) === 'heart', pulse.surge);
    previous = performance.now();
  });
  window.addEventListener('pagehide', event => { if (!event.persisted) audio.dispose(); });

  const initialTime = query.has('time') ? Number(query.get('time')) : query.has('qa') || view === 'heart' ? 0 : 2.65;
  seek(Number.isFinite(initialTime) ? initialTime : 0);
  setRate(rate);
  setMode(mode);
  setIntensity(intensity, true);
  setView(view);
  setPlaying(playing);
  render();
  notice.hidden = true;
  controls.inert = false;
  if (query.has('qa')) {
    window.graft = {
      seek(seconds) { setPlaying(false); seek(Number.isFinite(seconds) ? seconds : 0); render(); },
      reset() { seek(0); render(); },
      step(seconds = 1 / 60) { setPlaying(false); advance(Number.isFinite(seconds) ? seconds : 0, false); render(); },
      setMode(next) { setMode(next); render(); },
      setIntensity(next) { setIntensity(Number.isFinite(next) ? next : 1, true); render(); },
      setView(next) { setView(next); render(); },
      setPlaying,
      setRate,
      strike() { const outcome = strike(false); render(); return outcome; },
      measure: () => ({ ...metrics, time, mode, intensity, rate, playing }),
    };
  }

  let previous = performance.now();
  function tick(now: number) {
    const elapsed = MathUtils.clamp((now - previous) / 1000, 0, .09);
    previous = now;
    if (playing && !document.hidden) {
      advance(elapsed * rate, true);
      needsRender = true;
    }
    if (needsRender) render();
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

controls.inert = true;
void start().catch(error => {
  console.error(error);
  notice.textContent = 'Project Graft could not start. Open the study in a browser with WebGL 2 enabled.';
});
