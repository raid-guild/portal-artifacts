import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createServer } from 'vite';

const root = new URL('../', import.meta.url);

async function checkPackage() {
  let html;
  try {
    html = await readFile(new URL('dist-graft/Graft.html', root), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('Run npm run build:graft before verifying the study.');
    throw error;
  }
  assert.match(html, /data:model\/gltf-binary;base64,/);
  assert.match(html, /<script type="module">[\s\S]*<\/script>/);
  assert.match(html, /<style>[\s\S]*<\/style>/);
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc=|<link\b[^>]*\brel="(?:stylesheet|modulepreload)"/i);
}

async function readKinematicWalker() {
  const file = await readFile(new URL('../../public/desert-walker/assets/walker.glb', root));
  const jsonLength = file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, 20 + jsonLength));
  // Retain the real mesh hierarchy and pivots. There is no image decoder in Node.
  delete json.images;
  delete json.textures;
  for (const material of json.materials) {
    delete material.normalTexture;
    delete material.emissiveTexture;
    delete material.occlusionTexture;
    if (material.pbrMetallicRoughness) {
      delete material.pbrMetallicRoughness.baseColorTexture;
      delete material.pbrMetallicRoughness.metallicRoughnessTexture;
    }
  }
  const rewritten = Buffer.from(JSON.stringify(json));
  const padded = Math.ceil(rewritten.length / 4) * 4;
  const geometry = file.subarray(20 + jsonLength);
  const buffer = Buffer.alloc(20 + padded + geometry.length, 32);
  file.copy(buffer, 0, 0, 20);
  buffer.writeUInt32LE(buffer.length, 8);
  buffer.writeUInt32LE(padded, 12);
  rewritten.copy(buffer, 20);
  geometry.copy(buffer, 20 + padded);
  const data = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  return (await new GLTFLoader().parseAsync(data, '')).scene;
}

function legParts(walker) {
  const legs = [];
  walker.traverse(root => {
    if (root.userData.role !== 'leg-assembly') return;
    const name = root.name;
    const hip = new Vector3(...root.userData.restHip);
    const knee = new Vector3(...root.userData.restKnee);
    const side = Math.sign(hip.z);
    const bend = Math.sign(knee.x - hip.x);
    legs.push({
      name,
      foot: root.getObjectByName(name + '_Foot'),
      ram: root.getObjectByName(name + ' · telescoping ram'),
      rod: root.getObjectByName(name + ' · hydraulic rod'),
      upper: root.getObjectByName(name + '_Upper'),
      lower: root.getObjectByName(name + '_Lower'),
      lugStart: new Vector3(-bend * .105, .105, side * .298),
      lugEnd: new Vector3(-bend * .08, -.262, side * .297),
    });
  });
  assert.equal(legs.length, 4);
  return legs;
}

function checkMotion(drive, walker, legs, name, count, pace) {
  const previous = new Map();
  const ankle = new Vector3();
  const orientation = new Quaternion();
  const point = new Vector3();
  const lug = new Vector3();
  const summary = {
    name, frames: count, maximumDrift: 0, maximumPenetration: 0, maximumRamError: 0,
    airborneFrames: 0, pairedSupportFrames: 0, contacts: 0,
  };
  let priorDistance = 0;
  let priorPhase = 0;
  drive.reset();
  for (let i = 0; i < count; i++) {
    const dt = name === 'rapid changes' && i % 63 === 17 ? .075 : 1 / 60;
    const frame = drive.update(dt, pace(i));
    walker.updateMatrixWorld(true);
    const increment = (frame.phase - priorPhase + 1) % 1;
    assert.ok(frame.distance >= priorDistance && increment < .1, name + ' advances continuously');
    assert.ok(Number.isFinite(walker.position.y), name + ' keeps a finite hull pose');
    priorDistance = frame.distance;
    priorPhase = frame.phase;
    summary.contacts += frame.impacts.length;

    let planted = 0;
    for (const { name: leg, foot, ram, rod, upper, lower, lugStart, lugEnd } of legs) {
      foot.getWorldPosition(ankle);
      foot.getWorldQuaternion(orientation);
      let sole = Infinity;
      for (const x of [-.455, .455]) for (const z of [-.40, .40]) {
        sole = Math.min(sole, point.set(x, -.32, z).applyQuaternion(orientation).add(ankle).y);
      }
      summary.maximumPenetration = Math.max(summary.maximumPenetration, -sole);
      const x = ankle.x - frame.distance;
      const grounded = Math.abs(sole) < .001;
      const prior = previous.get(leg);
      const contact = frame.impacts.some(event => event.name === leg);
      if (grounded) planted++;
      if (grounded && prior?.grounded && !contact) {
        const drift = Math.hypot(x - prior.x, ankle.z - prior.z);
        summary.maximumDrift = Math.max(summary.maximumDrift, drift);
      }
      if (contact) assert.ok(Math.abs(sole) < .012, leg + ' lands before its impact sound');
      previous.set(leg, { x, z: ankle.z, grounded });
      upper.localToWorld(lug.copy(lugStart));
      summary.maximumRamError = Math.max(summary.maximumRamError, lug.distanceTo(ram.getWorldPosition(point)));
      lower.localToWorld(lug.copy(lugEnd));
      summary.maximumRamError = Math.max(summary.maximumRamError, lug.distanceTo(rod.localToWorld(point.set(0, .5, 0))));
    }
    if (i > 100 && planted === 0) summary.airborneFrames++;
    if (i > 100 && planted >= 2) summary.pairedSupportFrames++;
  }
  assert.ok(summary.maximumDrift < .02, name + ' keeps stance feet anchored');
  assert.ok(summary.maximumPenetration < .015, name + ' keeps soles above the sand');
  assert.ok(summary.maximumRamError < .00001, name + ' keeps both piston ends seated');
  if (name === 'gallop') assert.ok(summary.airborneFrames > 0 && summary.pairedSupportFrames > 0);
  if (name === 'walk') assert.equal(summary.airborneFrames, 0);
  const paused = drive.update(0, pace(count - 1));
  assert.equal(paused.distance, priorDistance);
  assert.equal(paused.phase, priorPhase);
  assert.deepEqual(paused.impacts, []);
  return summary;
}

function checkPulse(createGraftPulse, pulseWindow) {
  const pulse = createGraftPulse();
  const beat = () => {
    pulse.update(pulse.measure().nextBeatSeconds, true);
    return pulse.strike();
  };

  pulse.update(2.1, true);
  assert.equal(pulse.measure().outcome, 'ignored', 'Opening Heart does not start scoring');
  assert.equal(pulse.charge, 0);
  assert.equal(beat(), 'perfect');
  assert.equal(pulse.strike(), 'ignored');
  assert.equal(pulse.charge, 2);
  pulse.update(pulse.measure().nextBeatSeconds + pulseWindow + .035, true);
  assert.equal(pulse.charge, 1, 'An unplayed beat removes exactly one charge');
  assert.equal(pulse.strike(), 'ignored', 'An expired beat cannot score twice');
  assert.equal(pulse.measure().perfectChain, 0);
  assert.equal(beat(), 'perfect');
  pulse.update(.31, true);
  assert.equal(pulse.strike(), 'ignored', 'A tap between beats cannot re-score the previous beat');
  pulse.update(.03, false);
  assert.equal(pulse.charge, 0, 'Leaving Heart clears the attempt');

  pulse.reset();
  for (let i = 1; i <= 12; i++) {
    pulse.update(pulse.measure().nextBeatSeconds - .175, true);
    assert.equal(pulse.strike(), 'good');
    assert.equal(pulse.charge, i);
    pulse.update(pulse.measure().nextBeatSeconds, true);
  }
  assert.equal(pulse.measure().perfectSync, false);

  pulse.reset();
  for (let i = 1; i <= 6; i++) {
    assert.equal(beat(), 'perfect');
    assert.equal(pulse.charge, i * 2);
  }
  assert.equal(pulse.measure().perfectSync, true);
  assert.equal(pulse.stage, 'contraction');
  assert.equal(pulse.strike(), 'ignored');
  pulse.update(.4, false);
  assert.equal(pulse.stage, 'face');
  pulse.update(.72, false);
  assert.equal(pulse.stage, 'release');
  pulse.update(1, false);
  assert.equal(pulse.stage, 'frenzy');
  assert.equal(pulse.surge, 1);
  pulse.update(7.6, false);
  assert.equal(pulse.stage, 'recovery');
  assert.ok(pulse.surge < 1 && pulse.surge > 0);
  pulse.update(1.6, false);
  assert.equal(pulse.stage, 'ready');
  assert.equal(pulse.surge, 0);
  assert.equal(pulse.charge, 0);
  pulse.reset();
  assert.equal(beat(), 'perfect', 'The study can be played again after replay');
}

await checkPackage();
globalThis.ProgressEvent ??= class ProgressEvent {};
globalThis.__GAME__ = false;
const vite = await createServer({
  root: fileURLToPath(root),
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
try {
  const { createGraftDrive } = await vite.ssrLoadModule('/src/graft-drive.ts');
  const { createGraftPulse, pulseWindow } = await vite.ssrLoadModule('/src/graft-pulse.ts');
  checkPulse(createGraftPulse, pulseWindow);
  const walker = await readKinematicWalker();
  const drive = createGraftDrive(walker);
  const legs = legParts(walker);
  const summaries = [
    checkMotion(drive, walker, legs, 'gallop', 720, () => 'gallop'),
    checkMotion(drive, walker, legs, 'walk', 360, () => 'walk'),
    checkMotion(drive, walker, legs, 'rapid changes', 900,
      i => (i > 125 && i < 220) || (i > 350 && i < 680) || i % 24 < 12 ? 'gallop' : 'walk'),
  ];
  console.table(summaries);
  console.log('Offline Graft package, kinematic and Pulse checks passed.');
} finally {
  await vite.close();
}
