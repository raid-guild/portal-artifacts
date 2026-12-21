import {
  BufferGeometry, Camera, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Group,
  InstancedMesh, MathUtils, Mesh, MeshStandardMaterial, Object3D, ShaderMaterial, UniformsLib, UniformsUtils, Vector3,
} from 'three';
import type { CultureContact } from './culture';
import type { FieldLog } from './discovery';
import { collectGroves, type Grove, type GroveAnchor } from './gardener-history';
import { randomSequence, tree } from './gardener-flora';
import { createLife, type GroveLifeAnchor } from './gardener-life';
import { fern, fiddleheads, flowers, grass, shrub } from './gardener-understory';

type Terrain = { sample(x: number, z: number): number; revision(): number };
type VisibleGrove = { grove: Grove; distance: number };
type PlantGeometry = (low: boolean) => BufferGeometry;
type PlantBank = ReturnType<typeof createBank>;

const capacity = 36;
const rootClearance = 1.8;
const contactCell = 4;

function mapTreads(trail: readonly CultureContact[]) {
  const cells = new Map<string, CultureContact[]>();
  for (const contact of trail) {
    const key = Math.floor(contact.worldX / contactCell) + '/' + Math.floor(contact.worldZ / contactCell);
    const cell = cells.get(key);
    if (cell) cell.push(contact);
    else cells.set(key, [contact]);
  }
  return cells;
}
const turn = Math.PI * 2;
const smooth = (from: number, through: number, value: number) => MathUtils.smoothstep(value, from, through);

function createBank(parent: Group, material: MeshStandardMaterial, name: string, build: PlantGeometry, count: number) {
  const place = (simplified: boolean) => {
    const geometry = build(simplified);
    const batch = new InstancedMesh(geometry, material, count);
    batch.name = name + (simplified ? ' · distant' : '');
    batch.instanceMatrix.setUsage(DynamicDrawUsage);
    batch.count = 0;
    batch.visible = false;
    batch.frustumCulled = false;
    parent.add(batch);
    return batch;
  };
  const far = place(true);
  let near: InstancedMesh | undefined;
  return {
    reset() {
      far.count = 0;
      if (near) near.count = 0;
    },
    append(detailed: boolean, plant: Object3D, color: Color) {
      const mesh = detailed ? near ??= place(false) : far;
      mesh.setMatrixAt(mesh.count, plant.matrix);
      mesh.setColorAt(mesh.count++, color);
    },
    flush() {
      for (const mesh of near ? [near, far] : [far]) {
        mesh.visible = mesh.count > 0;
        if (mesh.visible) {
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        }
      }
    },
  };
}

function forestSoil(parent: Group) {
  // The patch is subdivided so its surface follows the sampled dunes.
  const strips = 9, bands = 10, stride = 6 * strips * bands;
  const positions = new Float32BufferAttribute(new Float32Array(capacity * stride * 3), 3).setUsage(DynamicDrawUsage);
  const edge = new Float32BufferAttribute(new Float32Array(capacity * stride), 1).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry().setAttribute('position', positions).setAttribute('edge', edge);
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    uniforms: UniformsUtils.merge([UniformsLib.fog, { daylight: { value: 1 } }]),
    vertexShader: /* glsl */ `
      attribute float edge;
      varying float fade;
      varying vec2 ground;
      #include <fog_pars_vertex>
      void main() {
        fade = edge;
        ground = position.xz;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float daylight;
      varying float fade;
      varying vec2 ground;
      #include <fog_pars_fragment>
      void main() {
        float waves = sin(ground.x * 1.37 + ground.y * .77) * sin(ground.y * 1.41);
        float flecks = sin(ground.x * 53.1 + ground.y * 43.7) * sin(ground.x * 31.3 - ground.y * 18.6);
        vec3 lo = vec3(.071, .100, .034);
        vec3 hi = vec3(.115, .173, .043);
        gl_FragColor = vec4(mix(lo, hi, .52 + .27 * waves + .19 * flecks) * daylight, fade);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    fog: true,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Gardener meadow floor';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;
  parent.add(mesh);
  let count = 0;
  return {
    reset(daylight: number) {
      count = 0;
      material.uniforms.daylight.value = daylight;
    },
    light(daylight: number) { material.uniforms.daylight.value = daylight; },
    add(grove: Grove, spread: number, sample: Terrain['sample']) {
      const c = Math.cos(grove.yaw), s = Math.sin(grove.yaw);
      const vertex = (u: number, v: number) => {
        const rim = Math.max(Math.abs(u), Math.abs(v));
        const along = u * 4.4 * spread;
        const across = v * (8.3 + .9 * Math.sin(u * 2.7 + grove.seed)) * spread;
        const x = grove.worldX + along * c + across * s;
        const z = grove.worldZ - along * s + across * c;
        // The same edge field at the shared vertices keeps the tiled patch continuous.
        positions.setXYZ(count, x, sample(x, z) + .048, z);
        edge.setX(count++, .94 * (1 - smooth(.58, .99, rim)));
      };
      for (let ix = 0; ix < strips; ix++) {
        for (let iz = 0; iz < bands; iz++) {
          const u = -1 + 2 * ix / strips, nextU = -1 + 2 * (ix + 1) / strips;
          const v = -1 + 2 * iz / bands, nextV = -1 + 2 * (iz + 1) / bands;
          vertex(u, v); vertex(nextU, v); vertex(u, nextV);
          vertex(nextU, v); vertex(nextU, nextV); vertex(u, nextV);
        }
      }
    },
    flush() {
      mesh.visible = count > 0;
      geometry.setDrawRange(0, count);
      if (count) positions.needsUpdate = edge.needsUpdate = true;
    },
  };
}

export function createCampaignForest(parent: Object3D, log: FieldLog, terrain: Terrain) {
  const group = new Group();
  group.name = 'Gardener forest';
  group.visible = false;
  parent.add(group);

  const clock = { value: 0 };
  const breeze = { value: .4 };
  const material = new MeshStandardMaterial({ color: 0xffffff, vertexColors: true, side: DoubleSide, roughness: .94 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { gardenerClock: clock, gardenerWind: breeze });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      uniform float gardenerClock;
      uniform float gardenerWind;
      attribute float windFlex;
      varying vec3 gardenerPoint;
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 root = instanceMatrix[3].xyz;
      float wind = sin(gardenerClock * 1.9 + root.x * .46 + root.z * .31)
        + .4 * sin(gardenerClock * 4.3 + position.y * 2.1 + root.z);
      transformed.xz += wind * gardenerWind * windFlex * vec2(.48, .75);
      gardenerPoint = (instanceMatrix * vec4(transformed, 1.)).xyz;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      varying vec3 gardenerPoint;
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 q = gardenerPoint.xz + .27 * gardenerPoint.y;
      float leafShade = sin(q.x * 1.9 + q.y * .65) * sin(q.y * 1.62 - q.x * .51)
        + .56 * sin(q.x * 3.8 - q.y * 2.1);
      float dapple = mix(.72, 1.12, smoothstep(-.33, .56, leafShade));
      diffuseColor.rgb *= mix(dapple, 1., smoothstep(2., 7., vViewPosition.y));
    `);
  };
  const bank = (name: string, geometry: PlantGeometry, slots: number) =>
    createBank(group, material, name, geometry, capacity * slots);
  const trees = ['Broadleaf canopy', 'Teal crowns', 'Spires', 'River trees']
    .map((name, kind) => bank(name, low => tree(kind, low), 5));
  const ferns = [0, 1].map(kind => bank('Bank of ferns', low => fern(kind, low), 10));
  const shrubs = [0, 1].map(kind => bank('Forest shrubs', low => shrub(kind, low), 8));
  const grasses = [0, 1].map(kind => bank('Forest grasses', low => grass(kind, low), 100));
  const shoots = bank('Curled fiddleheads', fiddleheads, 6);
  const blooms = ['Poppy drift', 'Golden flowers', 'Lupines', 'White flowers']
    .map((name, kind) => bank(name, low => flowers(kind, low), 32));
  const banks = [...trees, ...ferns, ...shrubs, ...grasses, shoots, ...blooms];
  const soil = forestSoil(group);
  const life = createLife(group, true);
  const anchors: GroveLifeAnchor[] = [];
  const object = new Object3D();
  const color = new Color();
  const blight = new Color('#281536');
  const blightCells = new Map<string, { x: number; z: number }[]>();
  let blightFrom: { x: number; z: number } | undefined;
  let blightTo: { x: number; z: number } | undefined;

  function blightPending() {
    const trail = log.graftTrail;
    return trail?.[0] !== blightFrom || trail?.at(-1) !== blightTo;
  }

  function syncBlight() {
    if (!blightPending()) return;
    const trail = log.graftTrail;
    blightFrom = trail?.[0];
    blightTo = trail?.at(-1);
    blightCells.clear();
    for (const point of trail ?? []) {
      const key = Math.floor(point.x / 7) + '/' + Math.floor(point.z / 7);
      if (!blightCells.has(key)) blightCells.set(key, []);
      blightCells.get(key)!.push(point);
    }
  }

  function blightAt(x: number, z: number) {
    let distance = 36;
    if (!blightCells.size) return 0;
    const ix = Math.floor(x / 7), iz = Math.floor(z / 7);
    for (let bx = ix - 1; bx <= ix + 1; bx++) for (let bz = iz - 1; bz <= iz + 1; bz++) {
      const cell = blightCells.get(bx + '/' + bz);
      if (!cell) continue;
      for (const point of cell) distance = Math.min(distance, (x - point.x) ** 2 + (z - point.z) ** 2);
    }
    return 1 - MathUtils.smoothstep(distance, 4, 36);
  }
  const viewer = new Vector3();
  const lastViewer = new Vector3(Infinity, Infinity, Infinity);
  const sample = (x: number, z: number) => terrain.sample(x, z);
  let groves: Grove[] = [];
  let treads = new Map<string, CultureContact[]>();
  let trailLength = -1, discarded = -1, first = -1, terrainRevision = -1;
  let previousTrail: readonly CultureContact[] | undefined;
  let previousStart: CultureContact | undefined;
  let previousArchive: readonly GroveAnchor[] | undefined;
  let lastTime = -Infinity;
  let previousLow = false;
  let previousCompact = false;
  let organismMotion = true;

  function populate(entry: VisibleGrove, now: number, low: boolean, compact: boolean) {
    const { grove, distance } = entry;
    const age = now - grove.at;
    if (age < 1) return;
    let random = randomSequence(grove.seed * 12553 + 27631);
    const c = Math.cos(grove.yaw), s = Math.sin(grove.yaw);
    const detail = !low && distance < 21;
    const nearby = distance < (compact ? 16 : low ? 21 : 34);
    const scale = smooth(1, 18, age);
    if (age >= 2) soil.add(grove, .40 + .60 * smooth(2, 31, age), sample);
    function clearTreads(x: number, z: number) {
      const cellX = Math.floor(x / contactCell), cellZ = Math.floor(z / contactCell);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const cell = treads.get((cellX + dx) + '/' + (cellZ + dz));
          if (cell?.some(point => point.at <= grove.at + 13 &&
            (point.worldX - x) ** 2 + (point.worldZ - z) ** 2 < rootClearance ** 2)) return false;
        }
      }
      return true;
    }
    function plant(to: PlantBank, along: number, across: number, width: number, height: number, trunk = false) {
      let x = grove.worldX + along * c + across * s;
      let z = grove.worldZ - along * s + across * c;
      object.rotation.y = random() * turn;
      color.setScalar(.77 + random() * .27);
      if (trunk) {
        // Open the tread lane where a tight turn brings the next leg placement into this grove.
        const step = Math.sign(across) * 1.15;
        for (let shift = 0; shift < 3 && !clearTreads(x, z); shift++) {
          x += step * s;
          z += step * c;
        }
        if (!clearTreads(x, z)) return;
      }
      object.position.set(x, sample(x, z) - .028, z);
      object.scale.set(width, height, width);
      object.updateMatrix();
      color.lerp(blight, blightAt(x, z) * .93);
      to.append(detail, object, color);
    }
    const treeGrowth = smooth(13, 64, age);
    const treeCount = 4;
    if (treeGrowth > .02) for (let i = 0; i < treeCount; i++) {
      const kind = (i + Math.floor(random() * 4)) % 4;
      const side = i % 2 ? 1 : -1;
      const offset = side * (4.25 + Math.floor(i / 2) * 2.85 + random() * 1.33);
      const height = (.82 + random() * .43) * treeGrowth;
      const width = (.72 + random() * .38) * treeGrowth;
      plant(trees[kind], (random() - .5) * 4.6, offset, width, height, true);
    }
    if (!nearby) return;
    // Independent sequences keep mature plants fixed when another layer first appears.
    random = randomSequence(grove.seed * 7177 + 821);
    const fernGrowth = smooth(5, 33, age);
    if (fernGrowth > .015) for (let i = 0; i < (compact ? 4 : 8); i++) {
      const kind = i % 2;
      const width = (.74 + random() * .58) * fernGrowth;
      plant(ferns[kind], (random() - .5) * 5.5, (random() - .5) * 14.4, width, width);
    }
    random = randomSequence(grove.seed * 24151 + 853);
    if (fernGrowth > .015) for (let i = 0; i < (compact ? 3 : 6); i++) {
      const width = (.71 + random() * .64) * fernGrowth;
      plant(shrubs[i % 2], (random() - .5) * 5.35, (random() - .5) * 15.7, width, width);
    }
    random = randomSequence(grove.seed * 3457 + 12497);
    const sprout = smooth(4, 25, age);
    if (sprout > .02) for (let i = 0; i < (compact ? 1 : 3); i++) {
      const width = (.75 + random() * .42) * sprout;
      plant(shoots, (random() - .5) * 4.9, (random() - .5) * 15.2, width, width);
    }
    random = randomSequence(grove.seed * 72689 + 25673);
    const flowerGrowth = smooth(4, 24, age);
    const cluster = random() * 11.3 - 5.7;
    if (flowerGrowth > .02) for (let i = 0; i < (compact ? 10 : detail ? 30 : 20); i++) {
      const kind = i % 6 < 3 ? 0 : i % 6 - 2;
      const width = (.78 + random() * .54) * flowerGrowth;
      plant(blooms[kind], (random() - .5) * 5.7, cluster + (random() - .5) * 5.4, width, width);
    }
    // Full detail adds instances without moving the first plants in each group.
    random = randomSequence(grove.seed * 61169 + 4357);
    for (let i = 0; i < (compact ? 40 : detail ? 128 : 72); i++) {
      const width = (.88 + 1.17 * random()) * scale;
      plant(grasses[i % 2], (random() - .5) * 6.8, (random() - .5) * 15.5, width, width);
    }
  }

  return {
    update(walkerX: number, walkerZ: number, camera: Camera | undefined, light: Vector3, night: number,
      storm: number, time: number, low: boolean, reducedMotion: boolean) {
      const culture = log.chapter?.culture;
      const trail = culture?.trail;
      if (culture?.gardenerFrom === undefined || !trail?.length) {
        group.visible = false;
        return;
      }
      const start = culture.gardenerFrom;
      const removed = culture.discardedSteps ?? 0;
      const changed = trail !== previousTrail || trail[0] !== previousStart || trail.length !== trailLength ||
        removed !== discarded || first !== start || culture.groves !== previousArchive;
      if (changed) {
        previousTrail = trail;
        previousStart = trail[0];
        trailLength = trail.length;
        discarded = removed;
        first = start;
        previousArchive = culture.groves;
        groves = collectGroves(trail, start, removed, previousArchive);
        // Older routes retain a sparse record of the tread lane along with their groves.
        treads = mapTreads(previousArchive?.length
          ? [...groves.slice(0, previousArchive.length), ...trail] : trail);
      }
      group.visible = groves.length > 0;
      if (!group.visible) return;
      const age = log.journeySeconds ?? 0;
      const compact = low && !!log.grafted;
      if (camera) parent.worldToLocal(viewer.copy(camera.position));
      else viewer.set(walkerX, sample(walkerX, walkerZ) + 4, walkerZ);
      // Include the Walker's vicinity for the rear feed while letting an elevated drone look farther.
      const distance = (grove: Grove) => Math.min(
        Math.hypot(grove.worldX - viewer.x, grove.worldZ - viewer.z),
        Math.hypot(grove.worldX - walkerX, grove.worldZ - walkerZ));
      const moving = lastViewer.distanceToSquared(viewer) >= (compact ? 5.5 ** 2 : 4);
      const revision = terrain.revision();
      const elapsed = age - lastTime;
      // Fold nearby wake changes into a terrain, movement or growth update when possible.
      // The time bound also paints the last wake after parking short of the movement threshold.
      const blightDue = (!compact || elapsed >= .5) && blightPending();
      const rebuild = changed || blightDue || terrainRevision !== revision || moving ||
        previousLow !== low || previousCompact !== compact || elapsed < 0 ||
        (elapsed >= .3 && age - groves[groves.length - 1].at < 65);
      const daylight = (1 - night * .94) * (1 - storm * .95);
      clock.value = reducedMotion ? 0 : time;
      breeze.value = .43 + storm * .34;
      soil.light(.20 + .80 * daylight);
      if (rebuild) {
        syncBlight();
        lastViewer.copy(viewer);
        lastTime = age;
        previousLow = low;
        previousCompact = compact;
        terrainRevision = revision;
        const range = low ? 87 : 134;
        const visible: VisibleGrove[] = [];
        for (const grove of groves) {
          const d = distance(grove);
          if (d < range) visible.push({ grove, distance: d });
        }
        visible.sort((a, b) => a.distance - b.distance || a.grove.seed - b.grove.seed);
        const limit = Math.min(low ? 22 : capacity, visible.length);
        for (const instances of banks) instances.reset();
        soil.reset(.20 + .80 * daylight);
        anchors.length = 0;
        for (let i = 0; i < limit; i++) {
          const entry = visible[i];
          populate(entry, age, low, compact);
          const { grove } = entry;
          if (anchors.length >= (low ? 3 : 6) || entry.distance > 92 || age - grove.at < 22) continue;
          const lateral = grove.seed % 2 ? 4.5 : -4.5;
          const x = grove.worldX + Math.sin(grove.yaw) * lateral;
          const z = grove.worldZ + Math.cos(grove.yaw) * lateral;
          if (anchors.some(anchor => Math.hypot(anchor.x - x, anchor.z - z) < 17)) continue;
          anchors.push({ x, y: sample(x, z), z, age: age - grove.at, seed: grove.seed });
        }
        for (const instances of banks) instances.flush();
        soil.flush();
      }
      const motionChanged = organismMotion !== !reducedMotion;
      organismMotion = !reducedMotion;
      if (organismMotion || rebuild || motionChanged) {
        life.updateCampaign(anchors, reducedMotion ? 0 : time, viewer, light, daylight,
          (1 - smooth(.08, .94, storm)) * (1 - smooth(.26, .92, night)), sample);
      }
    },
  };
}
