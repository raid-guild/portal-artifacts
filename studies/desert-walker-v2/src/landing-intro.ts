import { MathUtils, Object3D, PerspectiveCamera, Vector3 } from 'three';
import callUrl from './landing-call.mp3?url';
import './landing-intro.css';

const dishTime = 2.7;
const horizonTime = 10;
const endTime = 21;
const captions = [
  [3, '[Incoming signal crackles]'],
  [3.4, 'Contract surveyor, this is Tyrell Control.'],
  [6, 'Your Survey Walker, model X19, has landed on AdaCol2.'],
  [10, 'Chart the line to Sirocco Oasis. Verify surface water.'],
  [13.9, 'Do not stray from your course.'],
  [15.9, 'Your original nondisclosure agreement covers everything you see.'],
] as const;

let skipOpening: (() => void) | undefined;

// Capture before the monitor has a chance to interpret Escape as stepping back.
if (__GAME__) window.addEventListener('keydown', event => {
  if (!skipOpening || event.ctrlKey || event.metaKey || event.altKey || event.key === 'Tab') return;
  if (event.target instanceof HTMLElement && event.target.id === 'skip-landing-intro' &&
      (event.key === ' ' || event.key === 'Enter')) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (event.key === 'Escape' && !event.repeat) skipOpening();
}, true);

export function createLandingIntro(
  model: Object3D, canvas: HTMLCanvasElement, render: () => void, restore: () => void,
) {
  const camera = new PerspectiveCamera(45, 1, .035, 780);
  const wideStart = new Vector3(-9.5, 8.1, 10.2);
  const wideEnd = new Vector3(-7.5, 6.9, 9.3);
  const closeStart = new Vector3(-3.78, 6.25, 1.18);
  const closeEnd = new Vector3(-3.65, 6.18, 1.08);
  const trailStart = new Vector3(8, 7.25, 7.9);
  const trailEnd = new Vector3(9.6, 8.55, 9.8);
  const walkerCenter = new Vector3(0, 2.9, 0);
  const dishCenter = new Vector3(-2.18, 5.48, .36);
  const horizon = new Vector3(-10, 4, -2.2);
  const target = new Vector3();

  const overlay = document.createElement('section');
  overlay.id = 'landing-intro';
  overlay.setAttribute('aria-label', 'Opening transmission');
  const location = document.createElement('p');
  location.textContent = 'AdaCol2 · Landing zone';
  const caption = document.createElement('p');
  caption.id = 'landing-caption';
  caption.setAttribute('aria-live', 'polite');
  const skip = document.createElement('button');
  skip.id = 'skip-landing-intro';
  skip.type = 'button';
  skip.textContent = 'Skip opening';
  skip.setAttribute('aria-keyshortcuts', 'Escape');
  overlay.append(location, caption, skip);

  const listeners = new AbortController();
  const { signal } = listeners;
  let start = 0;
  let hiddenAt: number | undefined;
  let frame: number | undefined;
  let active = false;
  let volume = 0;
  let context: AudioContext | undefined;
  let buffer: AudioBuffer | undefined;
  let voice: AudioBufferSourceNode | undefined;
  let gain: GainNode | undefined;

  function stopVoice() {
    if (!voice) return;
    voice.stop();
    voice.disconnect();
    gain?.disconnect();
    voice = gain = undefined;
  }

  function finish(refresh = true) {
    if (!active) return;
    active = false;
    skipOpening = undefined;
    listeners.abort();
    if (frame !== undefined) cancelAnimationFrame(frame);
    stopVoice();
    buffer = undefined;
    overlay.remove();
    canvas.inert = false;
    delete canvas.dataset.landingShot;
    restore();
    if (refresh) render();
    canvas.focus({ preventScroll: true });
  }

  function schedule() {
    if (frame !== undefined || document.hidden) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      render();
    });
  }

  function playVoice(time: number) {
    if (!buffer || voice || !volume || time >= buffer.duration || context?.state !== 'running') return;
    voice = context.createBufferSource();
    gain = context.createGain();
    voice.buffer = buffer;
    gain.gain.value = volume;
    voice.connect(gain).connect(context.destination);
    voice.start(0, time);
  }

  function visibility() {
    const now = performance.now();
    if (document.hidden) {
      hiddenAt = now;
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      stopVoice();
    } else {
      if (hiddenAt !== undefined) start += now - hiddenAt;
      hiddenAt = undefined;
      schedule();
    }
  }

  skip.onclick = () => finish();
  return {
    begin(audioContext: AudioContext | undefined, audioVolume: number) {
      if (active) return;
      active = true;
      skipOpening = finish;
      start = performance.now();
      context = audioContext;
      volume = audioVolume;
      canvas.parentElement!.append(overlay);
      canvas.inert = true;
      canvas.dataset.landingShot = 'wide';
      skip.focus({ preventScroll: true });
      document.addEventListener('visibilitychange', visibility, { signal });
      if (context && volume) {
        const ctx = context;
        void fetch(callUrl, { signal }).then(response => response.ok ? response.arrayBuffer() : undefined)
          .then(bytes => bytes && ctx.decodeAudioData(bytes))
          .then(decoded => { if (active) buffer = decoded; })
          .catch(() => { /* Captions carry the call if the recording cannot play. */ });
      }
      if (document.hidden) hiddenAt = start;
      render();
    },
    shot(now: number, aspect: number) {
      if (!active) return;
      const time = ((hiddenAt ?? now) - start) / 1000;
      if (time >= endTime) {
        finish(false);
        return;
      }
      if (!document.hidden) playVoice(time);
      const key = time < dishTime ? 'wide' : time < horizonTime ? 'dish' : 'horizon';
      if (canvas.dataset.landingShot !== key) {
        canvas.dataset.landingShot = key;
        location.textContent = 'Tyrell Control · Incoming call';
      }
      let line = '';
      for (const [at, words] of captions) {
        if (at > time) break;
        line = words;
      }
      if (caption.textContent !== line) caption.textContent = line;
      if (key === 'wide') {
        camera.position.lerpVectors(wideStart, wideEnd, time / dishTime);
        target.copy(walkerCenter);
      } else if (key === 'dish') {
        camera.position.lerpVectors(closeStart, closeEnd, (time - dishTime) / (horizonTime - dishTime));
        target.copy(dishCenter);
      } else {
        camera.position.lerpVectors(trailStart, trailEnd, (time - horizonTime) / (endTime - horizonTime));
        target.copy(horizon);
      }
      model.localToWorld(camera.position);
      model.localToWorld(target);
      camera.aspect = aspect;
      const horizontal = key === 'dish' ? 28 : 53;
      const portraitFov = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(horizontal / 2)) / aspect));
      camera.fov = Math.min(102, Math.max(key === 'dish' ? 36 : 43, portraitFov));
      camera.updateProjectionMatrix();
      camera.lookAt(target);
      schedule();
      return camera;
    },
  };
}
