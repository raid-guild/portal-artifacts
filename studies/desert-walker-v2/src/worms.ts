import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt, stainLimit, updateNearbyStains } from './terrain';
import { sites, wormIds } from './chapter';

export const WORM_BED = sites.worm1;
const bedRadiusX = 3.4;
const bedRadiusZ = 2.65;

export function onWormBed(x: number, z: number) {
  return wormIds.some(id => {
    const u = (x - sites[id].x) / bedRadiusX;
    const v = (z - sites[id].z) / bedRadiusZ;
    return u * u + v * v < 1;
  });
}

function seededRandom() {
  let state = 14717;
  return () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 0x100000000);
}

function wormPigment() {
  const canvas = document.createElement('canvas');
  const size = 128;
  canvas.width = canvas.height = size;
  const ink = canvas.getContext('2d')!;
  const raster = ink.createImageData(size, size);
  const random = seededRandom();
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const u = (x - size * .5) / (size * .42);
      const v = (z - size * .5) / (size * .40);
      const radius = Math.hypot(u, v);
      const tongues = .10 * Math.sin(13 * u - 9 * v) + .045 * Math.cos(24 * u + 15 * v);
      const grit = random();
      const cover = 1 - THREE.MathUtils.smoothstep(radius + tongues + grit * .13, .72, 1.09);
      const shade = Math.round(18 + grit * 29 + 9 * Math.sin(35 * u - 17 * v) ** 2);
      raster.data.set([shade, shade - 5, shade - 6, Math.round(248 * cover)], (z * size + x) * 4);
    }
  }
  ink.putImageData(raster, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function tintWormSand(floor: THREE.MeshBasicMaterial) {
  const pigment = wormPigment();
  const buds = wormIds.map(id => sites[id]);
  const centers = buds.slice(0, stainLimit).map(site => new THREE.Vector2(site.x, site.z));
  Object.assign(floor, { wormPigment: pigment });
  // The blossom shader supplies the shared basin coordinates.
  const lightSand = floor.onBeforeCompile;
  const programKey = floor.customProgramCacheKey();
  floor.onBeforeCompile = (shader, renderer) => {
    lightSand(shader, renderer);
    shader.uniforms.wormPigment = { value: pigment };
    shader.uniforms.wormCenters = { value: centers };
    shader.fragmentShader = `
      uniform sampler2D wormPigment;
      uniform vec2 wormCenters[${centers.length}];
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      for (int i = 0; i < ${centers.length}; i++) {
        vec2 stainUV = (basinSand - wormCenters[i]) / vec2(${bedRadiusX * 2.5}, -${bedRadiusZ * 2.55}) + .5;
        if (all(greaterThan(stainUV, vec2(0.))) && all(lessThan(stainUV, vec2(1.)))) {
          vec4 stain = texture2D(wormPigment, stainUV);
          diffuseColor.rgb *= mix(vec3(1.), stain.rgb, stain.a);
        }
      }`);
  };
  floor.customProgramCacheKey = () => `${programKey}-worm-stains-${centers.length}`;
  return updateNearbyStains(buds, site => site, (site, index) => centers[index].set(site.x, site.z));
}

type Ground = (x: number, z: number) => number;
type Random = ReturnType<typeof seededRandom>;
const up = new THREE.Vector3(0, 1, 0);

function wormPath(random: Random, ground: Ground, thickness: number, i: number) {
  const angle = random() * Math.PI * 2;
  const radius = Math.sqrt(random()) * .82;
  const centerX = Math.cos(angle) * radius * bedRadiusX;
  const centerZ = Math.sin(angle) * radius * bedRadiusZ;
  const yaw = random() * Math.PI * 2;
  const faceX = Math.cos(yaw), faceZ = Math.sin(yaw);
  const size = .47 + .71 * random() + (i % 4 === 0 ? .3 : 0);
  const wave = random() * Math.PI * 2;
  const twist = random() < .5 ? -1 : 1;
  const knotted = i % 4 === 1;
  const lift = i % 13 === 0 ? .22 : .055 * random();
  const points = [];
  for (let j = 0; j <= 10; j++) {
    const t = j / 10;
    const turn = (t - .5) * 4.7;
    const forward = knotted
      ? Math.cos(turn) * (.21 + .36 * t) * size - size * .19
      : (t - .5) * size;
    const side = knotted
      ? Math.sin(turn) * (.21 + .36 * t) * size * twist
      : Math.sin(t * 5.7 + wave) * size * .23 + Math.sin(t * 10.8 + wave * 1.6) * size * .055;
    const x = centerX + forward * faceX - side * faceZ;
    const z = centerZ + forward * faceZ + side * faceX;
    const arch = .06 * (i % 3) * Math.sin(Math.PI * t) ** 2;
    points.push(new THREE.Vector3(x, ground(x, z) + thickness * .49 + arch + lift * t ** 5, z));
  }
  return { path: new THREE.CatmullRomCurve3(points), phase: yaw + wave };
}

function wormGeometry(path: THREE.CatmullRomCurve3, thickness: number, phase: number, i: number) {
  const length = path.getLength();
  const sides = i % 4 === 0 ? 10 : 8;
  const segments = Math.max(14, Math.ceil(length * 18));
  const tail = thickness * .70;
  const head = thickness * .94;
  const tailRun = tail / length;
  const headRun = head / length;
  const rings: { t: number; radius: number; slope: number }[] = [];

  // Sample the end caps along the arc of a hemisphere to keep the tips rounded.
  for (let j = 0; j < 3; j++) {
    const angle = Math.PI * j / 6;
    rings.push({ t: tailRun * (1 - Math.cos(angle)), radius: Math.sin(angle) * tail, slope: -Math.cos(angle) });
  }
  for (let j = 0; j <= segments; j++) {
    const t = j / segments;
    const girth = THREE.MathUtils.lerp(tail, head, t) + thickness * .19 * Math.sin(Math.PI * t) ** 2;
    rings.push({ t: THREE.MathUtils.lerp(tailRun, 1 - headRun, t), radius: girth, slope: 0 });
  }
  for (let j = 2; j >= 0; j--) {
    const angle = Math.PI * j / 6;
    rings.push({ t: 1 - headRun * (1 - Math.cos(angle)), radius: Math.sin(angle) * head, slope: Math.cos(angle) });
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const progress: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const point = new THREE.Vector3(), tangent = new THREE.Vector3(), across = new THREE.Vector3();
  const above = new THREE.Vector3(), radial = new THREE.Vector3(), normal = new THREE.Vector3();
  const slate = new THREE.Color(i % 5 === 0 ? '#242c32' : '#191d21');
  for (const { t, radius, slope } of rings) {
    path.getPointAt(t, point);
    path.getTangentAt(t, tangent);
    across.crossVectors(up, tangent).normalize();
    above.crossVectors(tangent, across);
    for (let side = 0; side <= sides; side++) {
      const a = 2 * Math.PI * side / sides;
      radial.copy(across).multiplyScalar(Math.cos(a)).addScaledVector(above, Math.sin(a));
      positions.push(point.x + radial.x * radius, point.y + radial.y * radius, point.z + radial.z * radius);
      normal.copy(radial).multiplyScalar(Math.sqrt(1 - slope * slope)).addScaledVector(tangent, slope);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(side / sides, t * length);
      progress.push(t);
      const mottling = .82 + .18 * Math.sin(7 * t + phase + Math.cos(a)) ** 2;
      colors.push(slate.r * mottling, slate.g * mottling, slate.b * mottling);
    }
  }
  for (let j = 0; j < rings.length - 1; j++) {
    for (let side = 0; side < sides; side++) {
      const first = j * (sides + 1) + side;
      const second = first + sides + 1;
      if (j > 0) indices.push(first, first + 1, second);
      if (j < rings.length - 2) indices.push(first + 1, second + 1, second);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('bend', new THREE.Float32BufferAttribute(progress, 1));
  geometry.setAttribute('wormPhase', new THREE.BufferAttribute(new Float32Array(progress.length).fill(phase), 1));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function ribbedSkin() {
  const width = 16, height = 64;
  const values = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const band = Math.sin(y * 2 * Math.PI / 8 + .16 * Math.sin(x * Math.PI / 8));
      const value = Math.round(128 + 35 * band);
      values.set([value, value, value, 255], (y * width + x) * 4);
    }
  }
  const skin = new THREE.DataTexture(values, width, height);
  skin.wrapS = skin.wrapT = THREE.RepeatWrapping;
  skin.magFilter = THREE.LinearFilter;
  skin.minFilter = THREE.LinearMipmapLinearFilter;
  skin.generateMipmaps = true;
  skin.repeat.y = 6;
  skin.needsUpdate = true;
  return skin;
}

export function createWormBed(center = WORM_BED) {
  const mesh = new THREE.Group();
  mesh.name = 'Worm bed';
  const ground = () => 0;

  const random = seededRandom();
  const tubes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 148; i++) {
    const thickness = .034 + .041 * random();
    const { path, phase } = wormPath(random, ground, thickness, i);
    tubes.push(wormGeometry(path, thickness, phase, i));
  }
  const colonyMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .32, metalness: .035, bumpMap: ribbedSkin(), bumpScale: .008,
  });
  const clock = { value: 0 };
  const moving = { value: 0 };
  colonyMaterial.onBeforeCompile = shader => {
    shader.uniforms.wormTime = clock;
    shader.uniforms.wormMotion = moving;
    shader.vertexShader = `
      attribute float bend;
      attribute float wormPhase;
      uniform float wormTime;
      uniform float wormMotion;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float wave = 7.0 * bend - wormTime * 1.74 + wormPhase;
      float stroke = sin(wave) * (0.018 + 0.043 * bend) * wormMotion;
      transformed.x += sin(wormPhase) * stroke;
      transformed.y += (0.5 + 0.5 * cos(wave)) * 0.035 * bend * wormMotion;
      transformed.z += cos(wormPhase) * stroke;
    `);
  };
  let totalIndices = 0;
  const growthIndices = [0, ...tubes.map(tube => totalIndices += tube.index!.count)];
  const merged = mergeGeometries(tubes)!;
  for (const tube of tubes) tube.dispose();
  const colony = new THREE.Mesh(merged, colonyMaterial);
  colony.name = 'Tangled worm colony';
  mesh.add(colony);

  // Reuse the nearby colony mesh on each bed. The stain is part of the sand itself.
  const position = merged.getAttribute('position') as THREE.BufferAttribute;
  const flat = position.array.slice();
  function setCenter(point: { x: number; z: number }) {
    const base = heightAt(point.x, point.z);
    mesh.position.set(point.x, base, point.z);
    for (let i = 0; i < position.count; i++) {
      const j = i * 3;
      position.setY(i, flat[j + 1] + heightAt(point.x + flat[j], point.z + flat[j + 2]) - base);
    }
    position.needsUpdate = true;
    merged.computeBoundingSphere();
  }
  setCenter(center);
  return {
    mesh, setCenter,
    update(time: number, reduced: boolean, amount = 1, remnant = false) {
      clock.value = time;
      moving.value = reduced ? 0 : 1;
      const drawnWorms = Math.max(Math.round(amount * tubes.length), remnant ? 2 : 0);
      colony.visible = drawnWorms > 0;
      merged.setDrawRange(0, growthIndices[drawnWorms]);
    },
  };
}
