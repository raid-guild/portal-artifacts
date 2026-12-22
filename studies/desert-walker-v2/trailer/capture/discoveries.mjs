import { mkdir, readFile, writeFile, copyFile, rename, mkdtemp, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const game = resolve(here, process.env.WALKER_GAME_DIR || '../..');
const require = createRequire(join(game, 'package.json'));
const { chromium } = require('playwright');

async function capture(page, shot, phase, width, height) {
  const data = await page.evaluate(({ shot, phase, width, height }) => {
    const { camera, renderer } = window.walkerGait;
    const model = window.walkerModel;
    const scene = model.parent;
    const anchor = scene.getObjectByName(shot.anchor);
    if (!anchor) throw new Error('Unknown camera anchor ' + shot.anchor);

    const vector = (a, b) => camera.position.clone().set(...a.map((v, i) => v + (b[i] - v) * phase));
    const eye = vector(shot.start.eye, shot.end.eye);
    const aim = vector(shot.start.aim, shot.end.aim);
    const lens = camera.clone();
    lens.fov = shot.start.fov + (shot.end.fov - shot.start.fov) * phase;
    lens.aspect = width / height;
    lens.up.set(0, 1, 0);
    lens.updateProjectionMatrix();

    if (shot.groundRelative) {
      const sampler = anchor.children.find(child => child.type === 'Group' && child.position.y !== 0);
      if (sampler) {
        eye.y += sampler.position.y;
        aim.y += sampler.position.y;
      }
    }
    if (shot.forestOrigin) {
      const ground = anchor.worldToLocal(model.getWorldPosition(camera.position.clone())).y;
      eye.set(eye.x + shot.pose[0], eye.y + ground, eye.z + shot.pose[1]);
      aim.set(aim.x + shot.pose[0], aim.y + ground, aim.z + shot.pose[1]);
    }
    lens.position.copy(anchor.localToWorld(eye));
    lens.lookAt(anchor.localToWorld(aim));
    if (renderer.getPixelRatio() !== 1) renderer.setPixelRatio(1);
    if (renderer.domElement.width !== width || renderer.domElement.height !== height) renderer.setSize(width, height, false);

    // The player vehicle is outside most frames. Exclude it from tight set coverage.
    const smoke = anchor.getObjectByName('Walker 17 smoke plume');
    if (smoke) smoke.material.uniforms.plumeSeconds.value = 12 + phase * shot.frames / 24;
    const wormClock = anchor.isMesh ? renderer.properties.get(anchor.material).uniforms?.wormTime : undefined;
    if (wormClock) wormClock.value = 1.5 + phase * shot.frames / 24;
    const priorVisibility = model.visible;
    model.visible = !!shot.keepWalker;
    renderer.render(scene, lens);
    model.visible = priorVisibility;
    if (!renderer.info.render.calls) throw new Error('Empty shot at ' + shot.anchor);
    return renderer.domElement.toDataURL('image/jpeg', .95).split(',')[1];
  }, { shot, phase, width, height });
  return Buffer.from(data, 'base64');
}

async function renderTake(page, out, name, shot, fps, width, height) {
  const frameCount = Math.ceil(shot.frames * fps / 24);
  const temp = await mkdtemp(join(tmpdir(), 'walker-discovery-'));
  try {
    for (let frame = 0; frame < frameCount; frame++) {
      const bytes = await capture(page, shot, frame / frameCount, width, height);
      await writeFile(join(temp, String(frame).padStart(4, '0') + '.jpg'), bytes);
    }
    const video = join(temp, 'take.mp4');
    const result = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(fps),
      '-i', join(temp, '%04d.jpg'), '-vf', 'fps=24,format=yuv420p', '-frames:v', String(shot.frames),
      '-c:v', 'libx264', '-preset', 'fast', '-threads', '2', '-crf', '17', '-movflags', '+faststart', video],
    { stdio: 'inherit' });
    if (result.status !== 0) throw result.error ?? new Error('FFmpeg failed for ' + name);
    const destination = join(out, name + '.mp4');
    await copyFile(video, destination + '.partial');
    await rename(destination + '.partial', destination);
    console.log('Captured', name, frameCount, 'distinct samples', shot.frames, 'delivery frames');
  } finally {
    await rm(temp, {recursive: true, force: true});
  }
}

export async function runDiscoveries(takes) {
  const [mode, ...ids] = process.argv.slice(2);
  const names = ids.length ? ids : Object.keys(takes);
  const width = Number(process.env.DISCOVERY_WIDTH || 1280);
  const height = Math.round(width / 2.39 / 2) * 2;
  const fps = Number(process.env.DISCOVERY_FPS || 24);
  if (!['stills', 'motion'].includes(mode) || names.some(name => !Object.hasOwn(takes, name))) {
    throw new Error('Usage: node landmarks.mjs stills|motion [' + Object.keys(takes).join(' ') + ']');
  }
  if (fps !== 12 && fps !== 24) throw new Error('DISCOVERY_FPS must be 12 or 24');
  if (!Number.isInteger(width) || width < 320 || width % 2) throw new Error('DISCOVERY_WIDTH must be an even integer ≥ 320');
  const out = resolve(process.env.CAPTURE_OUTPUT || resolve(here, '../public/shots'));
  await mkdir(out, {recursive: true});
  const gpu = process.env.CAPTURE_GPU === '1';
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
    headless: !gpu,
    args: gpu
      ? ['--enable-gpu', '--ignore-gpu-blocklist', '--window-position=-3000,-3000', '--ozone-platform=x11', '--disable-backgrounding-occluded-windows']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  try {
    const batches = new Map();
    for (const name of names) {
      const {fixture} = takes[name];
      if (!batches.has(fixture)) batches.set(fixture, []);
      batches.get(fixture).push(name);
    }
    let failures = 0;
    for (const [fixture, group] of batches) {
      const started = Date.now();
      const page = await browser.newPage({viewport: {width: 1024, height: 700}, offline: true});
      page.setDefaultTimeout(100_000);
      page.on('pageerror', error => console.error(error.message));
      try {
        const slot = JSON.parse(await readFile(join(game, 'game-tests/fixtures', 'Walker-' + fixture + '.json'), 'utf8'));
        const {pose} = takes[group[0]];
        if (pose) {
          slot.journey.pose.x = pose[0];
          slot.journey.pose.z = pose[1];
        }
        if (takes[group[0]].journeySeconds !== undefined) slot.journey.fieldLog.journeySeconds = takes[group[0]].journeySeconds;
        if (fixture === '90-Gardener') slot.journey.fieldLog.journeySeconds += 180;
        Object.assign(slot.journey, {flow: false, storm: 0});
        await page.addInitScript(saved => {
          // An offscreen GPU window can suppress native animation frames before a save loads.
          window.requestAnimationFrame = callback => window.setTimeout(() => callback(performance.now()), 16);
          window.cancelAnimationFrame = id => window.clearTimeout(id);
          localStorage.setItem('walker:game-settings:v1', JSON.stringify({sound: false, volume: .5, quality: 'high'}));
          localStorage.setItem('the-long-crossing.journeys.v1', JSON.stringify([saved]));
        }, slot);
        await page.goto(pathToFileURL(resolve(game, 'dist-game/Walker-Game.html')).href + '?export&dev=1');
        await page.locator('#continue-journey').evaluate(button => button.click());
        await page.locator('#walker[data-ready="true"]').waitFor({state: 'attached'});
        await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
        console.log('Loaded', fixture, 'in', Date.now() - started, 'ms');
        for (const name of group) {
          const shot = takes[name];
          try {
            if (mode === 'stills') {
              await writeFile(join(out, name + '.jpg'), await capture(page, shot, .5, width, height));
              console.log('Captured', name);
            } else {
              await renderTake(page, out, name, shot, fps, width, height);
            }
          } catch (error) {
            console.error(name, error.message);
            failures++;
          }
        }
      } catch (error) {
        console.error(fixture, error.message);
        failures++;
      } finally {
        await page.close();
      }
    }
    if (failures) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}
