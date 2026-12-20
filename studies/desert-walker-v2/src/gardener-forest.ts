import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute,
  InstancedMesh, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Scene,
} from 'three';
import { randomSequence, tree } from './gardener-flora';
import { fern, fiddleheads, flowers, grass, shrub } from './gardener-understory';
import type { Vector3 } from 'three';

const startX = -95;
const endX = 160;
const tau = Math.PI * 2;

type Plant = {
  x: number;
  z: number;
  spread: number;
  height: number;
  rotation: number;
  threshold: number;
  tone: number;
};

type Uniforms = {
  forestHead: { value: number };
  forestAge: { value: number };
  forestTime: { value: number };
  forestBounds: { value: number[] };
};

const growthClock = /* glsl */ `
  uniform float forestHead;
  uniform float forestAge;
  uniform float forestTime;
  float soilAge(vec2 p) {
    // Seed lands first near the spray bar's center, then spreads toward the wind-cut shoulders.
    float center = sin(p.x * .073) * 2.95 + sin(p.x * .032) * 2.05;
    float across = abs(p.y - center) / 10.0;
    float arc = 8.5 * pow(across, 1.65)
      + across * 2.1 * sin(p.y * 1.1 + p.x * .11) + 1.1 * (1.0 + sin(p.y * .61 + p.x * .11));
    float trail = p.x - forestHead - 5.0 - arc;
    float age = max(0.0, forestAge + trail * 1.8) * smoothstep(0.0, 15.0, forestAge);
    // Acceleration shortens the visible succession from seed bed to old growth.
    // Newly planted seeds at the rear of the Walker still need a short distance to sprout.
    float rate = mix(2.35, 12.35, smoothstep(15.0, 180.0, forestAge));
    return min(age, max(0.0, trail) * rate);
  }
`;

// Sun breaks through at the same sites as the shafts. Warped leaf-sized gaps pick out
// petal rims and the shallow curves of individual fronds under the larger window of light.
const dappledLight = /* glsl */ `
  float dapple(vec3 p, float mature) {
    vec2 floorSpot = p.xz + p.y * vec2(1.19, .71);
    float windowId = floor((floorSpot.x - 26.0) / 23.0 + .5);
    vec2 center = vec2(26.0 + 23.0 * windowId, .5 + 2.8 * sin(windowId * 1.73));
    vec2 offset = floorSpot - center;
    float sunWindow = 1.0 - smoothstep(.24, 1.0, length(offset / vec2(7.3, 5.4)));
    float sway = forestTime * .63;
    float leafGaps = sin(floorSpot.x * 2.4 - floorSpot.y * 3.1 + sway + .63 * cos(floorSpot.y * 3.9))
      * sin(floorSpot.y * 4.8 + floorSpot.x * 1.7 + .3 * cos(floorSpot.x * 5.4 - sway));
    float dappleWindow = smoothstep(-.21, .48, leafGaps + sunWindow * .38);
    float sky = smoothstep(2.7, 8.1, p.y);
    float lit = mix(dappleWindow * (.21 + sunWindow * .79), .78, sky);
    return mix(.83, lit, mature);
  }

  vec3 forestLight(vec3 color, vec3 p, float mature) {
    float lit = dapple(p, mature);
    return color * mix(vec3(.39, .60, .63), vec3(1.48, 1.21, .86), lit);
  }
`;

function corridor(x: number) {
  const center = Math.sin(x * .073) * 2.95 + Math.sin(x * .032) * 2.05;
  const radius = 9.3 + 1.95 * Math.sin(x * .11 + .1) + 1.16 * Math.sin(x * .19 + .7) + .85 * Math.sin(x * .47);
  return { center, radius };
}

// The outer edge swells into a bank on the approach side of the lower camera.
function bedHalfWidth(x: number, side: number) {
  const { center, radius } = corridor(x);
  const scallop = Math.pow(.5 + .5 * Math.cos((x - 27) / 23 * tau), 1.35);
  const flatMargin = 16.5 - Math.sign(side) * center;
  return Math.min(flatMargin, radius * 1.23 + 1.35 + (side < 0 ? .96 + 3.8 * scallop : .6 * scallop));
}

function soil(scene: Scene, uniforms: Uniforms, from: number, through: number) {
  const geometry = new BufferGeometry();
  const vertices: number[] = [];
  const across: number[] = [];
  const indices: number[] = [];
  const columns = 12;
  for (let x = from; x <= through; x++) {
    const { center } = corridor(x);
    for (let j = 0; j <= columns; j++) {
      const side = j * 2 / columns - 1;
      vertices.push(x, .019, center + side * bedHalfWidth(x, side));
      across.push(side);
      if (x === from || j === 0) continue;
      const c = across.length - 1;
      const a = c - (columns + 2);
      indices.push(a, c - 1, c, a, c, a + 1);
    }
  }
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('soilEdge', new Float32BufferAttribute(across, 1));
  geometry.setIndex(indices);
  const material = new MeshBasicMaterial({
    side: DoubleSide, color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      attribute float soilEdge;
      varying vec3 groundPosition;
      varying float edge;
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      groundPosition = position;
      edge = soilEdge;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      ${growthClock}
      ${dappledLight}
      varying vec3 groundPosition;
      varying float edge;
      uniform vec2 forestBounds;
      float groundRand(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float groundNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(groundRand(i), groundRand(i+vec2(1,0)), u.x),
                   mix(groundRand(i+vec2(0,1)), groundRand(i+vec2(1)), u.x), u.y);
      }
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = groundPosition.xz;
      float t = soilAge(p);
      float endFade = smoothstep(forestBounds.x, forestBounds.x + 6.0, p.x)
        * (1.0 - smoothstep(forestBounds.y - 8.0, forestBounds.y, p.x));
      float mottling = .54 * groundNoise(p * 1.5) + .30 * groundNoise(p * 6.5) + .16 * groundNoise(p * 22.0);
      float border = 0.87 + (groundNoise(p*.53)-.5)*.30 + (groundNoise(p*1.23)-.5)*.12;
      float expansion = smoothstep(0.0, 9.0, t);
      float margin = abs(edge) / max(.1, expansion);
      float verge = 1.0 - smoothstep(border - .30, border + .15, margin);
      verge *= mix(1.0, smoothstep(.11, .66, groundNoise(p*3.2)), smoothstep(.54, .96, margin));
      float roots = smoothstep(.33, .64, 1.0 - abs(groundNoise(vec2(p.x*2.0, p.y*2.8))-.49)*8.0);
      vec3 wetSand = mix(vec3(.106, .072, .032), vec3(.153, .126, .052), mottling);
      float banks = groundNoise(p * .39 + vec2(0.2, 2.4));
      float tussocks = groundNoise(p * vec2(3.8, 5.0));
      vec2 strokes = vec2(p.x * 13.0 + p.y * 2.1, p.y * 34.0 - p.x * 4.2);
      float blades = groundNoise(strokes) * (1.0 - smoothstep(.24, 1.6, fwidth(strokes.y)));
      float intensity = clamp(banks * .4 + tussocks * .34 + blades * .26, 0.0, 1.0);
      vec3 moss = mix(vec3(.024, .082, .047), vec3(.177, .343, .065), intensity);
      float shade = .74 + mottling * .47;
      diffuseColor.rgb = mix(wetSand, moss * shade, smoothstep(2.0, 10.0, t));
      diffuseColor.rgb *= mix(1.0 - .22 * roots, 1.0, smoothstep(11.0, 24.0, t));
      diffuseColor.rgb = forestLight(diffuseColor.rgb, groundPosition, smoothstep(17.0, 55.0, t));
      diffuseColor.a *= smoothstep(.0, .85, t) * verge * endFade * (.78 + .22 * mottling);
    `);
  };
  const ground = new Mesh(geometry, material);
  ground.name = 'Gardener / moss and root mat';
  ground.renderOrder = 1;
  scene.add(ground);
}

function scatter(
  count: number, seed: number, minimum: number, maximum: number, spread: number,
  treeLines = 0,
): Plant[] {
  const random = randomSequence(seed);
  const result: Plant[] = [];
  for (let i = 0; i < count; i++) {
    const row = treeLines > 0 ? i % treeLines : 0;
    const lanes = Math.ceil(count / treeLines);
    const along = treeLines > 0 ? (Math.floor(i / treeLines) + random()) / lanes : random();
    const x = startX + (endX - startX) * along;
    const { center, radius } = corridor(x);
    const offset = treeLines > 0 ? ((row + .45 + (random() - .5) * .9) / treeLines) * 2 - 1 : random() * 2 - 1;
    const halfWidth = spread > 1 ? bedHalfWidth(x, offset) * .83 : radius * spread;
    const z = center + offset * halfWidth;
    const size = minimum + random() * (maximum - minimum);
    // Gaps and overlapping crowns persist when the density slider changes.
    const shoulder = 1 - .18 * Math.pow(Math.abs(offset), 2.5);
    result.push({
      x, z, spread: size * (.8 + random() * .30) * shoulder, height: size * shoulder,
      rotation: random() * tau, threshold: random(), tone: .79 + random() * .35,
    });
  }
  return result;
}

function place(
  scene: Scene, geometry: BufferGeometry, material: MeshBasicMaterial | MeshStandardMaterial,
  plants: Plant[], label: string, shadow = false,
) {
  const batch = new InstancedMesh(geometry, material, plants.length);
  batch.name = 'Gardener / ' + label;
  const object = new Object3D();
  const tint = new Color();
  for (let i = 0; i < plants.length; i++) {
    const plant = plants[i];
    object.rotation.y = plant.rotation;
    object.position.set(plant.x, shadow ? .032 : 0, plant.z);
    object.scale.set(plant.spread, shadow ? 1 : plant.height, plant.spread);
    object.updateMatrix();
    batch.setMatrixAt(i, object.matrix);
    if (!shadow) batch.setColorAt(i, tint.setScalar(plant.tone));
  }
  batch.computeBoundingSphere();
  batch.renderOrder = shadow ? 2 : 0;
  scene.add(batch);
  return batch;
}

function plantMaterial(uniforms: Uniforms, growStart: number, growEnd: number) {
  const material = new MeshStandardMaterial({
    color: 0xffffff, vertexColors: true, side: DoubleSide, roughness: .92,
  });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      ${growthClock}
      attribute float windFlex;
      varying vec3 dapplePosition;
      varying float canopyMaturity;
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 plantRoot = instanceMatrix[3].xyz;
      float age = soilAge(plantRoot.xz);
      float growth = smoothstep(${growStart.toFixed(2)}, ${growEnd.toFixed(2)}, age);
      float gust = sin(forestTime * 1.9 + plantRoot.x * .46 + plantRoot.z * .31)
                 + .4 * sin(forestTime * 4.3 + position.y * 2.1 + plantRoot.z);
      transformed.xz += gust * windFlex * vec2(.54, .8);
      // Collapse dormant geometry to degenerate triangles to leave the fresh sand bare.
      transformed *= growth;
      dapplePosition = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      canopyMaturity = smoothstep(17.0, 55.0, age);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      uniform float forestTime;
      ${dappledLight}
      varying vec3 dapplePosition;
      varying float canopyMaturity;
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      diffuseColor.rgb = forestLight(diffuseColor.rgb, dapplePosition, canopyMaturity);
    `);
  };
  material.customProgramCacheKey = () => 'gardener-growth-' + growStart + '-' + growEnd;
  return material;
}

function shadows(uniforms: Uniforms) {
  const material = new MeshBasicMaterial({
    color: 0x2e3240, transparent: true, depthWrite: false, opacity: .49,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      ${growthClock}
      varying vec2 shadeUV;
      varying float shadeAlpha;
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 root = instanceMatrix[3].xyz;
      float age = soilAge(root.xz);
      // The hollow beneath a canopy darkens as the crown thickens.
      float growth = smoothstep(22.0, 76.0, age);
      transformed *= growth;
      shadeAlpha = growth;
      shadeUV = uv;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      varying vec2 shadeUV;
      varying float shadeAlpha;
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = shadeUV * 2.0 - 1.0;
      float shade = 1.0 - smoothstep(.21, 1.0, length(p));
      shade *= .82 + .18 * sin(p.x*18.0+p.y*12.5) * sin(p.y*23.0-p.x*11.0);
      diffuseColor.a *= shade * shadeAlpha;
    `);
  };
  return material;
}

// Preserve the same seeded positions across detail levels. Chunks let far geometry use simple
// silhouettes and give Three a tighter frustum bound than a single strip across the entire basin.
const chunkSpan = 24;
type Batch = {
  near?: InstancedMesh;
  far: InstancedMesh;
  threshold: number[];
  length: number;
  center: number;
  detail: boolean;
};

function visiblePlants(thresholds: number[], density: number) {
  let start = 0;
  let end = thresholds.length;
  while (start < end) {
    const middle = (start + end) >>> 1;
    if (thresholds[middle] <= density) start = middle + 1;
    else end = middle;
  }
  return start;
}

function bell(x: number, center: number, width: number) {
  const normalized = (x - center) / width;
  return Math.exp(-normalized * normalized);
}

function clearForestFloorView(tree: Plant) {
  const { x, z, spread, rotation } = tree;
  const rail = MathUtils.smoothstep(x, -44, -40) * (1 - MathUtils.smoothstep(x, 35, 39));
  const view = MathUtils.smoothstep(x, 0, 4) * (1 - MathUtils.smoothstep(x, 30, 34));
  const blocked: [number, number][] = [];
  const trunkClearance = Math.max(1.85, spread * 1.17);
  if (rail > 0) {
    // The desktop rail is at -8, and the portrait rail is 0.4 units farther inside.
    blocked.push([-7.8 - (trunkClearance + .2) * rail, -7.8 + (trunkClearance + .2) * rail]);
  }
  if (view > 0) {
    const bearing = -8 * x / 34;
    const width = (trunkClearance + .62 * (1 - x / 34)) * view;
    blocked.push([bearing - width, bearing + width]);
  }
  const outside = (candidate: number) => blocked.every(([from, to]) => candidate <= from || candidate >= to);
  if (outside(z)) return;
  const margin = .13 + .22 * (.5 + .5 * Math.sin(rotation * 7 + x * .93));
  const { center } = corridor(x);
  let next = z;
  let best = Infinity;
  // Pick the nearest safe side of the union, with slight offsets so the resulting trunks
  // still look scattered. The inner side remains viable even at the narrowest banks.
  for (const [from, to] of blocked) {
    for (const candidate of [from - margin, to + margin]) {
      if (!outside(candidate)) continue;
      const side = Math.sign(candidate - center);
      const excursion = Math.max(0, Math.abs(candidate - center) - bedHalfWidth(x, side) * .87);
      const cost = Math.abs(candidate - z) + excursion * 4;
      if (cost < best) {
        best = cost;
        next = candidate;
      }
    }
  }
  tree.z = next;
}

function flowerDrift(count: number, kind: number): Plant[] {
  const seed = 1582 + kind * 543;
  const random = randomSequence(seed + 1);
  const scatterings = scatter(count, seed, .68, kind === 0 ? 1.49 : 1.36, 1.18);
  for (const point of scatterings) {
    const { center, radius } = corridor(point.x);
    const bank = Math.sin(point.x * .19 + kind * 2.3) * radius * .96;
    const width = kind === 0 ? 2.8 : 3.7;
    const edge = center + bank + (random() + random() - 1) * width;
    const margin = bedHalfWidth(point.x, edge - center) * .84;
    point.z = Math.max(center - margin, Math.min(center + margin, point.z * .22 + edge * .78));
  }
  return scatterings;
}

function outerBanks(low: boolean, kind: number) {
  const random = randomSequence(10941 + kind * 31);
  const plants: Plant[] = [];
  for (let x = startX + 2; x < endX - 2; x += 6.9) {
    const count = low ? 1 : 2;
    for (let i = 0; i < count; i++) {
      const offsetX = x + 2.4 * random();
      const { center } = corridor(offsetX);
      // Forest floor view looks through this shoulder toward the seed bar.
      const shoulder = kind ? .57 + random() * .19 : -.64 - random() * .15;
      const height = .76 + random() * .65;
      plants.push({
        x: offsetX, z: center + bedHalfWidth(offsetX, shoulder) * shoulder,
        spread: .86 + random() * .54, height, rotation: random() * tau,
        threshold: .16 + random() * .84, tone: .74 + random() * .33,
      });
    }
  }
  return plants;
}

// Large fronds and flowers frame the near side of the sunny breaks in the canopy.
function gladePlants(low: boolean, kind: 'fern' | 'shoot' | 'flower') {
  const random = randomSequence(52478);
  const plants: Plant[] = [];
  const layerShift = kind === 'fern' ? 0 : kind === 'shoot' ? 1.25 : -2.65;
  const count = kind === 'fern' ? (low ? 2 : 4) : kind === 'shoot' ? 2 : (low ? 4 : 8);
  for (let glade = -5; glade <= 5; glade++) {
    const centerX = 28.2 + glade * 23.0;
    for (let i = 0; i < count; i++) {
      const x = centerX + layerShift + (random() - .5) * (kind === 'shoot' ? 3.1 : 6.1);
      const bed = corridor(x);
      const nearEdge = bed.center - bedHalfWidth(x, -1) * (.59 + random() * .24);
      const z = Math.max(-16.5, nearEdge);
      plants.push({
        x, z, spread: .83 + random() * .50,
        height: kind === 'shoot' ? 1.36 + random() * .52 : .91 + random() * .48,
        rotation: random() * tau, threshold: random() * .8, tone: .94 + random() * .25,
      });
    }
  }
  return plants;
}

type ForestLimits = {
  from: number;
  through: number;
  clearing?: (x: number, z: number) => boolean;
};

export function createForest(scene: Scene, low: boolean, limits?: ForestLimits) {
  const from = limits?.from ?? startX;
  const through = limits?.through ?? endX;
  const uniforms: Uniforms = {
    forestHead: { value: 0 }, forestAge: { value: 15 },
    forestTime: { value: 0 },
    forestBounds: { value: [from, through] },
  };
  soil(scene, uniforms, from, through);
  const tall = plantMaterial(uniforms, 20, 76);
  const undergrowth = plantMaterial(uniforms, 9, 33);
  const swards = plantMaterial(uniforms, 1.8, 9.5);
  const flowerbed = plantMaterial(uniforms, 3.6, 14);
  const batches: Batch[] = [];

  function layer(plants: Plant[], geometry: (lowDetail: boolean) => BufferGeometry,
    material: MeshBasicMaterial | MeshStandardMaterial, label: string, length: number, shadow = false) {
    if (limits?.clearing && (label === 'fern banks' || label === 'shrubs' || label === 'sunlit fronds' || label === 'fiddleheads')) {
      plants = plants.map(plant => limits.clearing!(plant.x, plant.z)
        ? { ...plant, height: plant.height * .40 } : plant);
    }
    const nearGeometry = low || shadow ? undefined : geometry(false);
    const farGeometry = geometry(true);
    for (let x = startX; x <= endX; x += chunkSpan) {
      const rows = plants.filter(plant => plant.x >= from && plant.x <= through && plant.x >= x && plant.x < x + chunkSpan)
        .sort((a, b) => a.threshold - b.threshold);
      if (!rows.length) continue;
      batches.push({
        near: nearGeometry ? place(scene, nearGeometry, material, rows, label) : undefined,
        far: place(scene, farGeometry, material, rows, shadow ? label : label + ' distant', shadow),
        threshold: rows.map(plant => plant.threshold),
        length, center: x + chunkSpan / 2, detail: false,
      });
    }
  }

  const forest = scatter(low ? 156 : 246, 7401, .73, 1.53, .95, low ? 4 : 5);
  const species = randomSequence(447);
  const types: Plant[][] = [[], [], [], []];
  for (const position of forest) {
    const roll = species();
    const { center, radius } = corridor(position.x);
    const lateral = (position.z - center) / radius;
    const oldGrowth = .91 * bell(position.x, 31, 11) * bell(lateral, -.38, .57)
      + .80 * bell(position.x, 71, 10) * bell(lateral, .32, .63)
      + .83 * bell(position.x, 111, 15) * bell(lateral, -.22, .54)
      + .62 * bell(position.x, -43, 12) * bell(lateral, .26, .6);
    const glade = .37 * bell(position.x, 49, 5) + .32 * bell(position.x, 93, 7)
      + .36 * bell(position.x, -17, 9);
    position.height *= .94 + oldGrowth - glade;
    position.spread *= 1 + .28 * oldGrowth - .38 * glade;
    const kind = oldGrowth > .46
      ? (roll < .57 ? 1 : roll < .8 ? 2 : 3)
      : (roll < .42 ? 0 : roll < .69 ? 1 : roll < .82 ? 2 : 3);
    if (kind === 2) position.spread *= .78;
    clearForestFloorView(position);
    if (limits?.clearing?.(position.x, position.z)) continue;
    types[kind].push(position);
  }
  types.forEach((plants, kind) => layer(plants, detail => tree(kind, detail), tall,
    ['broadleaf canopy', 'teal crowns', 'spires', 'river trees'][kind], 47));
  layer(forest.filter(position => !limits?.clearing?.(position.x, position.z)), () => new PlaneGeometry(9.6, 7.8).rotateX(-Math.PI / 2),
    shadows(uniforms), 'canopy shadows', 0, true);
  for (let kind = 0; kind < 2; kind++) {
    layer(scatter(low ? 1270 : 3270, 421 + kind * 79, .64, 1.6, 1.205), detail => grass(kind, detail),
      swards, 'grass', 24);
    const ferns = [...scatter(low ? 54 : 94, 534 + kind * 611, .50, 1.27, .99), ...outerBanks(low, kind)];
    layer(ferns, detail => fern(kind, detail), undergrowth, 'fern banks', 23);
    layer(scatter(low ? 95 : 166, 3124 + kind * 59, .51, 1.54, 1), detail => shrub(kind, detail),
      undergrowth, 'shrubs', 26);
  }
  for (let kind = 0; kind < 4; kind++) {
    const count = kind === 0 ? (low ? 340 : 850) : (low ? 95 : 220);
    layer(flowerDrift(count, kind), detail => flowers(kind, detail), flowerbed,
      ['poppies', 'gold flowers', 'lupines', 'white flowers'][kind], 28);
  }
  layer(gladePlants(low, 'fern'), detail => fern(1, detail), undergrowth, 'sunlit fronds', 18);
  layer(gladePlants(low, 'shoot'), fiddleheads, undergrowth, 'fiddleheads', 18);
  layer(gladePlants(low, 'flower'), detail => flowers(3, detail), flowerbed, 'sunlit daisies', 18);
  let visibleDensity = -1;
  return {
    update(headX: number, age: number, time: number, density: number, camera?: Vector3) {
      uniforms.forestHead.value = headX;
      uniforms.forestAge.value = age;
      uniforms.forestTime.value = time;
      const fraction = Math.max(0, Math.min(1, density / 1.5));
      const densityChanged = fraction !== visibleDensity;
      visibleDensity = fraction;
      for (const batch of batches) {
        if (densityChanged) {
          const count = visiblePlants(batch.threshold, fraction);
          batch.far.count = count;
          if (batch.near) batch.near.count = count;
        }
        const live = batch.far.count > 0 && age > 0 && batch.center + chunkSpan / 2 > headX + 5;
        const x = camera?.x ?? headX + 11;
        const y = camera?.y ?? 3;
        const z = camera?.z ?? 9;
        const distanceToChunk = Math.hypot(Math.max(0, Math.abs(x - batch.center) - chunkSpan / 2),
          y * .76, Math.max(0, Math.abs(z) - 8));
        batch.detail = !!batch.near && distanceToChunk < batch.length + (batch.detail ? 3 : -3);
        if (batch.near) batch.near.visible = live && batch.detail;
        batch.far.visible = live && !batch.detail;
      }
    },
  };
}
