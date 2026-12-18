import type { DirectionalLight, Scene, WebGLRenderer } from 'three';

export const graphicsPresets = ['auto', 'low', 'medium', 'high'] as const;
export type GraphicsPreset = typeof graphicsPresets[number];
export type GraphicsSettings = { quality: GraphicsPreset; fps: boolean };

export function isGraphicsPreset(value: unknown): value is GraphicsPreset {
  return graphicsPresets.some(preset => preset === value);
}

export function createQuality(renderer: WebGLRenderer, scene: Scene, canvas: HTMLCanvasElement) {
  const meter = document.createElement('output');
  meter.id = 'walker-fps';
  meter.hidden = true;
  meter.setAttribute('aria-label', 'Frame rate');
  meter.setAttribute('aria-live', 'off');
  meter.title = 'Rendered frames per second. Parked drone feeds have a deliberate frame limit.';
  canvas.after(meter);

  const lights: DirectionalLight[] = [];
  scene.traverse(object => {
    const light = object as DirectionalLight;
    if (light.isDirectionalLight && light.castShadow) lights.push(light);
  });
  let preset: GraphicsPreset | undefined;
  let scale = 1;
  let lastFrame = 0;
  let fpsMs = 0;
  let fpsFrames = 0;
  let sampleMs = 0;
  let sampleFrames = 0;
  let tuneAfter = 0;
  let wasMoving = false;
  let previousCap: 0 | 10 | 18 = 0;

  function reset() {
    lastFrame = fpsMs = fpsFrames = sampleMs = sampleFrames = 0;
    wasMoving = false;
    previousCap = 0;
    meter.textContent = 'Idle';
  }

  function tune(nextScale: number) {
    scale = nextScale;
    if (renderer.getPixelRatio() !== scale) renderer.setPixelRatio(scale);
    const low = preset === 'low' || (preset === 'auto' && scale < .85);
    const size = Math.min(renderer.capabilities.maxTextureSize, preset === 'high' ? 1536 : low ? 512 : 1024);
    for (const { shadow } of lights) {
      if (shadow.mapSize.x === size && shadow.mapSize.y === size) continue;
      shadow.map?.depthTexture?.dispose();
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.set(size, size);
      shadow.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
    }
    canvas.dataset.qualityPreset = preset;
    canvas.dataset.renderScale = scale.toFixed(2);
    canvas.dataset.shadowSize = String(size);
    canvas.dataset.graphicsDust = preset === 'high' ? '1' : low ? '.40' : '.75';
  }

  document.addEventListener('visibilitychange', reset);

  return {
    apply(settings: GraphicsSettings) {
      const visible = Boolean(settings.fps);
      if (visible !== !meter.hidden) reset();
      meter.hidden = !visible;
      if (preset === settings.quality) return;
      preset = settings.quality;
      const limit = preset === 'high' ? 2 : preset === 'auto' ? 1.5 : 1.25;
      tune(preset === 'low' ? Math.min(devicePixelRatio, .75) : Math.min(devicePixelRatio, limit));
      reset();
      tuneAfter = performance.now() + 3500;
    },
    frame(now: number, moving: boolean, cap: 0 | 10 | 18 = 0) {
      if (document.hidden || (preset !== 'auto' && meter.hidden)) return;
      const dt = lastFrame ? now - lastFrame : 0;
      // One displayed frame may involve synchronous back-to-back redraws.
      if (lastFrame && dt < 4) return;
      lastFrame = now;
      const modeChanged = moving !== wasMoving || cap !== previousCap;
      if (!meter.hidden) {
        if (modeChanged) {
          fpsMs = fpsFrames = 0;
          meter.textContent = cap ? 'Drone · Capped' : moving ? 'Measuring FPS' : 'Idle';
        } else if ((moving || cap) && dt > 0) {
          fpsMs += dt;
          fpsFrames++;
          if (fpsMs >= 500) {
            const fps = Math.round(fpsFrames * 1000 / fpsMs);
            meter.textContent = cap ? `${fps} FPS · Drone cap` : `${fps} FPS`;
            fpsMs = fpsFrames = 0;
          }
        }
      }
      const continuous = !modeChanged && (moving || cap > 0);
      if (!continuous) sampleMs = sampleFrames = 0;
      wasMoving = moving;
      previousCap = cap;
      if (!continuous || preset !== 'auto' || now < tuneAfter) return;
      sampleMs += dt;
      sampleFrames++;
      if (sampleMs < 2200) return;

      const fps = sampleFrames * 1000 / sampleMs;
      const ceiling = Math.min(devicePixelRatio, 1.5);
      const minimum = Math.min(.65, ceiling);
      // A limited feed can expose sustained slow rendering, but reaching its
      // cap tells us little about how much rendering capacity is available.
      const lowFps = cap ? cap * .7 : 28;
      const nextScale = fps < lowFps ? Math.max(minimum, scale - .125)
        : !cap && fps > 43 ? Math.min(ceiling, scale + .125) : scale;
      sampleMs = sampleFrames = 0;
      if (nextScale !== scale) {
        tune(nextScale);
        tuneAfter = now + 3200;
      }
    },
    reset,
  };
}
