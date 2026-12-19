import { MathUtils, PerspectiveCamera } from 'three';
import type { createCultureBench } from './culture-bench';
import './culture-scene.css';

type Bench = ReturnType<typeof createCultureBench>;

let skipScene: (() => void) | undefined;

if (__GAME__) window.addEventListener('keydown', event => {
  if (!skipScene || document.querySelector('#game-dialog[open]')) return;
  if (event.key === 'Tab' || event.metaKey || event.ctrlKey || event.altKey) return;
  if ((event.key === ' ' || event.key === 'Enter') && event.target instanceof HTMLElement &&
      event.target.id === 'skip-culture') return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (event.key === 'Escape' && !event.repeat) skipScene();
}, true);

type SceneControls = {
  time(): number;
  render(): void;
  paused(): boolean;
  parked(): boolean;
  reducedMotion(): boolean;
  audio(): AudioContext | undefined;
  volume(): number;
  duck(amount: number): void;
};

export function createCultureScene(canvas: HTMLCanvasElement, bench: Bench, controls: SceneControls) {
  const camera = new PerspectiveCamera(36, 1, .005, 30);
  const overlay = document.createElement('section');
  overlay.id = 'culture-scene';
  overlay.hidden = true;
  overlay.setAttribute('aria-label', 'Culture bench experiment');
  const caption = document.createElement('p');
  caption.setAttribute('role', 'status');
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.id = 'skip-culture';
  skip.textContent = 'Skip scene';
  skip.setAttribute('aria-keyshortcuts', 'Escape');
  overlay.append(caption, skip);
  canvas.parentElement!.append(overlay);

  let startTime = 0;
  let hiddenAt: number | undefined;
  let frame: number | undefined;
  let still = false;
  let cuePlayed = false;
  let grains: AudioBufferSourceNode | undefined;

  function stopCue() {
    grains?.stop();
    grains = undefined;
  }

  function playCue() {
    const context = controls.audio();
    const volume = controls.volume();
    if (!context || context.state !== 'running' || !volume || document.hidden) return;
    // Three short bursts of filtered sand shifting in the dish.
    const rate = context.sampleRate;
    const buffer = context.createBuffer(1, Math.floor(rate * .36), rate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate;
      const envelope = Math.exp(-Math.abs(t - .03) * 120)
        + .54 * Math.exp(-Math.abs(t - .105) * 105)
        + .34 * Math.exp(-Math.abs(t - .23) * 94);
      samples[i] = (Math.random() * 2 - 1) * envelope;
    }
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = buffer;
    filter.type = 'bandpass';
    filter.frequency.value = 1660;
    filter.Q.value = .64;
    gain.gain.value = .14 * volume;
    source.connect(filter).connect(gain).connect(context.destination);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
      if (grains === source) grains = undefined;
    };
    grains = source;
    source.start();
  }

  function cancelFrame() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
  }

  function finish(refresh = true) {
    if (overlay.hidden) return;
    cancelFrame();
    stopCue();
    skipScene = undefined;
    overlay.hidden = true;
    canvas.inert = false;
    canvas.dataset.cultureScene = 'complete';
    controls.duck(1);
    if (refresh) controls.render();
    if (document.activeElement === skip || document.activeElement === document.body) {
      canvas.focus({preventScroll:true});
    }
  }

  skip.onclick = () => finish();
  document.addEventListener('visibilitychange', () => {
    if (overlay.hidden) return;
    // time() already excludes pause-menu time, even if the tab was hidden while paused.
    if (document.hidden) {
      hiddenAt ??= controls.time();
      cancelFrame();
      stopCue();
    } else {
      if (hiddenAt !== undefined) startTime += controls.time() - hiddenAt;
      hiddenAt = undefined;
      if (!controls.paused()) controls.render();
    }
  });

  return {
    get active() { return !overlay.hidden; },
    pause() { cancelFrame(); stopCue(); },
    resume() { if (!overlay.hidden && !document.hidden) skip.focus({preventScroll:true}); },
    begin(saved: boolean) {
      if (!overlay.hidden) return;
      still = controls.reducedMotion();
      caption.textContent = saved ? '' : 'Save unavailable. Export your journey from the pause menu.';
      startTime = controls.time();
      hiddenAt = document.hidden ? startTime : undefined;
      cuePlayed = false;
      overlay.hidden = false;
      skipScene = finish;
      canvas.inert = true;
      canvas.dataset.cultureScene = still ? 'still' : 'playing';
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      controls.duck(.22);
      skip.focus({preventScroll:true});
      controls.render();
    },
    shot(aspect: number) {
      if (overlay.hidden) return;
      const seconds = Math.max(0, ((hiddenAt ?? controls.time()) - startTime) / 1000);
      if (seconds >= (still ? 5 : 9)) {
        finish(false);
        return;
      }
      if (frame === undefined && controls.parked() && !document.hidden && !controls.paused()) {
        frame = requestAnimationFrame(() => {
          frame = undefined;
          if (!document.hidden && !controls.paused()) controls.render();
        });
      }
      if (!still && !cuePlayed && seconds >= 2.25) {
        cuePlayed = true;
        if (seconds < 2.8) playCue();
      }
      const progress = still ? 1 : MathUtils.smoothstep(seconds, 0, 7.6);
      // Hold on the undisturbed dish, then let the emergence play before the still.
      const reveal = still ? 1 : MathUtils.smoothstep(seconds, 1.6, 6.25);
      bench.frame(camera, progress, aspect);
      return { camera, reveal };
    },
  };
}
