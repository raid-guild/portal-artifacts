import { mkdir, readFile, writeFile, copyFile, rename, mkdtemp, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { shots } from './shots.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const game = resolve(here, process.env.WALKER_GAME_DIR || '../..');
const require = createRequire(join(game, 'package.json'));
const { chromium } = require('playwright');
const out = resolve(process.env.CAPTURE_OUTPUT || resolve(here, '../public/shots'));
const [mode, ...names] = process.argv.slice(2);
if (!['stills', 'motion'].includes(mode) || names.some(name => !Object.hasOwn(shots, name))) {
  console.error('Usage: node director.mjs stills|motion [shot names]');
  console.error(Object.keys(shots).join(' '));
  process.exit(2);
}

async function setShot(page, name, shot) {
  const weather = shot.storm ?? 0;
  const changed = await page.evaluate(({ hour, weather }) => {
    const { dataset } = document.querySelector('#walker');
    return Math.abs(Number(dataset.hour) - hour) > .012 ||
      Math.abs(Number(dataset.storm) - weather) > .012;
  }, { hour: shot.hour, weather });
  if (changed) {
    await page.keyboard.press('t');
    await page.evaluate(({ hour, weather }) => {
      const clock = document.querySelector('#hours');
      const wind = document.querySelector('#storm');
      if (!clock || !wind) throw new Error('The dev clock panel is unavailable');
      if (Number(clock.value) !== Math.round(hour * 60)) {
        clock.value = String(Math.round(hour * 60));
        clock.dispatchEvent(new Event('input'));
      }
      if (Number(wind.value) !== Math.round(weather * 100)) {
        wind.value = String(Math.round(weather * 100));
        wind.dispatchEvent(new Event('input'));
      }
      document.querySelector('dialog[open]')?.close();
    }, { hour: shot.hour, weather });
  }
  await page.evaluate(({ name, drone, gait, storm }) => {
    const canvas = document.querySelector('#walker');
    if (gait) delete canvas.dataset.gaitSampling;
    const scene = window.walkerModel.parent;
    const flight = window.walkerDrone;
    const now = performance.now();
    const prior = window.captureReference;
    prior?.restore?.();
    const actorName = name === 'switches' ? 'Drive toggle lever' :
      name === 'radio' ? 'Radio tuning knob' :
      name === 'sunset' ? 'Moored survey balloon' : null;
    const actor = actorName ? scene.getObjectByName(actorName) : null;
    const base = actor && { rotation: actor.rotation.clone(), position: actor.position.clone() };
    const haze = scene.getObjectByName('Desert dust haze');
    const grain = scene.getObjectByName('Drifting salt grit');
    const grainPosition = grain?.geometry.attributes.position;
    const offsets = storm && grainPosition ? grainPosition.array.slice() : null;
    const hazeVisible = haze?.visible;
    const hazeDensity = haze?.material.uniforms.density.value;
    const hazeClock = haze?.material.uniforms.clock.value;
    const grainOpacity = grain?.material.opacity;
    window.captureReference = { now, actor, base, haze, grain, grainPosition, offsets, restore() {
      if (actor && base) {
        actor.rotation.copy(base.rotation);
        actor.position.copy(base.position);
      }
      if (offsets) {
        grainPosition.array.set(offsets);
        grainPosition.needsUpdate = true;
        grain.material.opacity = grainOpacity;
        haze.visible = hazeVisible;
        haze.material.uniforms.density.value = hazeDensity;
        haze.material.uniforms.clock.value = hazeClock;
      }
    } };
    if (drone) {
      flight.recall(now);
      flight.update(now + 5000, 1280 / 536, 0, false);
      flight.launch('threeQuarter');
    } else {
      flight?.recall(now);
      flight?.update(now + 5000, 1280 / 536, 0, false);
    }
  }, { ...shot, name });
}

async function capture(page, name, shot, phase, width, height) {
  const data = await page.evaluate(({ name, shot, phase, width, height }) => {
    const { camera, renderer, sample } = window.walkerGait;
    const model = window.walkerModel;
    const scene = model.parent;
    const time = phase * shot.seconds;
    const smooth = (value, from, to) => {
      const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
      return t * t * (3 - 2 * t);
    };
    if (shot.gait) {
      const [start, end] = shot.gait;
      sample(start + (end - start) * phase, false, Infinity, (shot.steer ?? 0) * smooth(phase, .18, .76), .70);
    }
    const { now, actor, base, haze, grain, grainPosition, offsets } = window.captureReference;
    if (shot.drone) window.walkerDrone.update(now + time * 1000, width / height, 0, false);
    if (actor && base) {
      if (name === 'switches') actor.rotation.z = base.rotation.z + 1.12 * smooth(time, 1.27, 1.49);
      if (name === 'radio') actor.rotation.x = base.rotation.x + .64 * smooth(time, .4, 1.1) - .14 * smooth(time, 1.45, 1.65);
      if (name === 'sunset') actor.position.y = base.position.y + .23 * Math.sin(time * .84);
    }
    if (shot.storm && haze && grain && offsets) {
      haze.visible = true;
      haze.material.uniforms.density.value = .39 + .16 * Math.sin(time * 1.5);
      haze.material.uniforms.clock.value = time + 2;
      grain.material.opacity = .48 + .14 * Math.sin(time * 2.3);
      for (let i = 0; i < offsets.length; i += 6) {
        const root = offsets[i];
        const moved = ((root + time * 5.6 + 8.5) % 17 + 17) % 17 - 8.5;
        grainPosition.array[i] = moved;
        grainPosition.array[i + 3] = moved + offsets[i + 3] - root;
      }
      grainPosition.needsUpdate = true;
    }
    const blend = (first, last) => first + (last - first) * phase;
    const compose = (first, last) => camera.position.clone().set(...first.map((value, i) => blend(value, last[i])));
    const position = compose(shot.start.position, shot.end.position);
    const target = compose(shot.start.target, shot.end.target);
    const anchor = shot.anchor ? scene.getObjectByName(shot.anchor) : model;
    if (!anchor) throw new Error('Unknown camera anchor ' + shot.anchor);
    const lens = camera.clone();
    lens.fov = blend(shot.start.fov, shot.end.fov);
    lens.aspect = width / height;
    lens.updateProjectionMatrix();
    lens.up.set(0, 1, 0);
    lens.position.copy(anchor.localToWorld(position));
    if (shot.lookAt) {
      const landmark = scene.getObjectByName(shot.lookAt);
      if (!landmark) throw new Error('Unknown landmark ' + shot.lookAt);
      lens.lookAt(landmark.localToWorld(target));
    } else {
      lens.lookAt(anchor.localToWorld(target));
    }
    if (name === 'smoke') {
      const smoke = scene.getObjectByName('Walker 17 smoke plume');
      smoke.material.uniforms.plumeSeconds.value = 12 + time;
    }
    if (renderer.getPixelRatio() !== 1) renderer.setPixelRatio(1);
    if (renderer.domElement.width !== width || renderer.domElement.height !== height) renderer.setSize(width, height, false);
    if (shot.gait) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, lens);
    if (renderer.info.render.calls < 1) throw new Error('Empty shot ' + name);
    return renderer.domElement.toDataURL('image/jpeg', .93).split(',')[1];
  }, { name, shot, phase, width, height });
  return Buffer.from(data, 'base64');
}

const useGpu = process.env.CAPTURE_GPU === '1';
const captureWidth = Number(process.env.CAPTURE_WIDTH ?? (useGpu ? 1280 : 960));
if (!Number.isInteger(captureWidth) || captureWidth < 320 || captureWidth % 2) throw new Error('CAPTURE_WIDTH must be an even integer of at least 320');
const captureHeight = Math.round(captureWidth / 2.39 / 2) * 2;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
  headless: !useGpu,
  args: useGpu ?
    ['--enable-gpu', '--ignore-gpu-blocklist', '--window-position=-3000,-3000', '--ozone-platform=x11',
      '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling'] :
    ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
let page;
try {
  await mkdir(out, { recursive: true });
  const requested = names.length ? names : Object.keys(shots);
  const batches = new Map();
  for (const name of requested) {
    const shot = shots[name];
    const key = [shot.fixture ?? '7-Landfall', Boolean(shot.fixture), Boolean(shot.gait), JSON.stringify(shot.pose)].join('/');
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(name);
  }
  for (const group of batches.values()) {
    const first = shots[group[0]];
    const fixture = first.fixture ?? '7-Landfall';
    const slot = JSON.parse(await readFile(join(game, 'game-tests/fixtures', 'Walker-' + fixture + '.json'), 'utf8'));
    if (!first.fixture) {
      slot.journey.pose = first.pose ?? { x: 0, z: 0, yaw: 0 };
      slot.journey.distance = 0;
      slot.journey.route = [{ x: 0, z: 0 }];
    }
    Object.assign(slot.journey, { hour: first.hour, flow: false, storm: first.storm ?? 0, stable: false });
    page = await browser.newPage({ viewport: { width: 1280, height: 740 }, offline: true });
    page.setDefaultTimeout(100_000);
    page.on('pageerror', error => console.error(error.message));
    await page.addInitScript(saved => {
      // The title screen waits for two animation frames before loading a save.
      // Use a timer for that handshake when Chrome's window is offscreen.
      window.requestAnimationFrame = callback => window.setTimeout(() => callback(performance.now()), 16);
      window.cancelAnimationFrame = id => window.clearTimeout(id);
      localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound: false, volume: .5, quality: 'high' }));
      localStorage.setItem('the-long-crossing.journeys.v1', JSON.stringify([saved]));
    }, slot);
    await page.goto(pathToFileURL(resolve(game, 'dist-game/Walker-Game.html')).href + '?export&dev=1');
    await page.locator('#continue-journey').evaluate(button => button.click());
    console.log('Loading capture scene', group.join(', '));
    await page.locator('#walker[data-ready="true"]').waitFor({ state: 'attached' });
    console.log('Loaded capture scene', group.join(', '));
    await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
    for (const name of group) {
      const shot = shots[name];
      await setShot(page, name, shot);
      if (mode === 'stills') {
        const image = await capture(page, name, shot, shot.drone ? .42 : .45, 1280, 536);
        await writeFile(join(out, name + '.jpg'), image);
        console.log('Captured still', name);
        continue;
      }
      const fps = Number(process.env.CAPTURE_FPS ?? (useGpu ? 24 : 12));
      if (!Number.isInteger(fps) || fps < 1 || fps > 30) throw new Error('CAPTURE_FPS must be an integer from 1 to 30');
      const frames = Math.ceil(shot.seconds * fps);
      const temp = await mkdtemp(join(tmpdir(), 'walker-shot-'));
      try {
        for (let frame = 0; frame < frames; frame++) {
          const bytes = await capture(page, name, shot, frame / (shot.seconds * fps), captureWidth, captureHeight);
          await writeFile(join(temp, String(frame).padStart(4, '0') + '.jpg'), bytes);
        }
        const video = join(temp, 'capture.mp4');
        const ffmpeg = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(fps),
          '-i', join(temp, '%04d.jpg'), '-vf', 'fps=24,format=yuv420p', '-frames:v', String(Math.round(shot.seconds * 24)), '-c:v', 'libx264',
          '-preset', 'fast', '-threads', '2', '-crf', '17', '-movflags', '+faststart', video], { stdio: 'inherit' });
        if (ffmpeg.status !== 0) throw ffmpeg.error || new Error('FFmpeg failed for ' + name);
        const destination = join(out, name + '.mp4');
        const pending = destination + '.partial';
        await copyFile(video, pending);
        await rename(pending, destination);
        console.log('Captured motion', name, frames, 'source frames');
      } finally {
        await rm(temp, { recursive: true, force: true });
      }
    }
    await page.close();
    page = undefined;
  }
} finally {
  await browser.close();
}
