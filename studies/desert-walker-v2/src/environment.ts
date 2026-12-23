import type { FieldLog } from './discovery';
import { createCultureTrail } from './culture-trail';
import { createCampaignForest } from './campaign-forest';
import { isPropagationEnabled } from './culture';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tintWormSand } from './worms';
import { heightAt } from './terrain';
import { createOasis } from './oasis';
import { createBlossoms } from './blossoms';
import { oasisX, oasisZ } from './shore';
import { makeAtmosphere } from './atmosphere';
import { makeLabAtmosphere } from './lab-atmosphere';
import { createBasinDrift } from './world-quiet';
import { labHazeAt } from './lab-conditions';
import horizonUrl from './horizon.png?url';

type BasinPose = { x: number; z: number; yaw: number };
type Landing = { id: number; worldX: number; worldZ: number; yaw: number };
const saltWidth = 191;
const up = new THREE.Vector3(0, 1, 0);

function saltTexture() {
  const surface = document.createElement('canvas');
  surface.width = surface.height = 512;
  const ctx = surface.getContext('2d')!;
  const pixels = ctx.createImageData(surface.width, surface.height);
  const cells = 10;
  let seed = 14091;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const points = Array.from({ length: cells * cells }, () => [rand() * 0.78 + 0.11, rand() * 0.78 + 0.11]);
  for (let y = 0; y < surface.height; y++) {
    for (let x = 0; x < surface.width; x++) {
      const u = x * cells / surface.width;
      const v = y * cells / surface.height;
      const col = Math.floor(u);
      const row = Math.floor(v);
      let nearest = Infinity;
      let second = Infinity;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const index = ((row + dy + cells) % cells) * cells + ((col + dx + cells) % cells);
          const [px, py] = points[index];
          const distance = (col + dx + px - u) ** 2 + (row + dy + py - v) ** 2;
          if (distance < nearest) {
            second = nearest;
            nearest = distance;
          } else if (distance < second) {
            second = distance;
          }
        }
      }
      const edge = Math.max(0, 1 - (Math.sqrt(second) - Math.sqrt(nearest)) * 26);
      const grain = (rand() - 0.5) * 7;
      const value = 248 - edge * 23 + grain;
      const offset = (y * surface.width + x) * 4;
      pixels.data.set([value, value, value, 255], offset);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(surface);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(12, 12);
  texture.anisotropy = 4;
  return texture;
}

function basinLandmarks(dunes: boolean) {
  const pieces: THREE.BufferGeometry[] = [];
  const stakes: { base: THREE.Vector3; first: number; end: number; hit: number; axis: THREE.Vector3; angle: number }[] = [];
  let vertices = 0;
  function add(shape: THREE.BufferGeometry, color: string) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    if (geometry !== shape) shape.dispose();
    geometry.deleteAttribute('uv');
    const positions = geometry.getAttribute('position');
    vertices += positions.count;
    const colors = new Float32Array(positions.count * 3);
    const base = new THREE.Color(color);
    for (let i = 0; i < positions.count; i += 3) {
      const shade = .86 + .14 * Math.sin(positions.getX(i) * 47 + positions.getY(i) * 23 + positions.getZ(i) * 59);
      for (let j = i; j < i + 3; j++) {
        colors[j * 3] = base.r * shade;
        colors[j * 3 + 1] = base.g * shade;
        colors[j * 3 + 2] = base.b * shade;
      }
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    pieces.push(geometry);
  }

  function surveyStake(x: number, z: number, height: number, lean: number) {
    const base = new THREE.Vector3(x, dunes ? heightAt(x, z) : 0, z);
    const first = vertices;
    const stake = new THREE.Matrix4().compose(
      base,
      new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, .25, -.045)),
      new THREE.Vector3(1, height, 1),
    );
    function band(top: number, bottom: number, width: number, color: string) {
      const segment = new THREE.BoxGeometry(width, top - bottom, width * .83)
        .translate(0, (top + bottom) * .5, 0).applyMatrix4(stake);
      add(segment, color);
    }
    band(1.22, 0, .13, '#78513d');
    band(1.71, 1.22, .124, '#bdab88');
    band(2.12, 1.71, .130, '#9d4932');
    band(2.51, 2.12, .122, '#e0cca0');
    band(2.91, 2.51, .126, '#a24d34');
    band(3.08, 2.91, .120, '#d3b88c');
    band(3.14, 3.08, .143, '#685040');
    band(2.65, 2.615, .141, '#674837');

    // A folded, torn cloth pennant caught crosswise in the basin wind.
    const upper = [[0, 3.05, .025], [.047, 3.015, .32], [-.064, 2.965, .68], [-.105, 2.925, 1.08]];
    const lower = [[0, 2.65, .025], [.067, 2.729, .32], [-.037, 2.82, .68], [-.086, 2.872, .93]];
    const colors = ['#975435', '#b06c49', '#a45c3b'];
    for (let column = 0; column < 3; column++) {
      const points = [upper[column], lower[column], lower[column + 1], upper[column + 1]];
      const triangles = [0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0];
      const shape = new THREE.BufferGeometry();
      shape.setAttribute('position', new THREE.Float32BufferAttribute(
        triangles.flatMap((index) => points[index]), 3,
      ));
      shape.computeVertexNormals();
      add(shape.applyMatrix4(stake), colors[column]);
    }
    if (dunes) stakes.push({ base, first, end: vertices, hit: Infinity, axis: new THREE.Vector3(), angle: 0 });
  }
  surveyStake(-18, dunes ? 1.85 : 4.35, 1, .07);
  surveyStake(-39, -6.45, 1.02, .038);
  surveyStake(-65, -23, .98, -.038);
  surveyStake(-82, 16.6, 1.06, .049);

  const chips = [
    [-12.4, -5.8, .22, .070, .16], [-12.7, -5.6, .14, .039, .12],
    [-13.3, -5.55, .38, .087, .14], [-16.8, -1.2, .25, .072, .20],
    [-17.2, 4.12, .12, .034, .103], [-18.0, 4.24, .29, .083, .26],
    [-18.2, 4.35, .21, .090, .16], [-18.6, 4.18, .16, .047, .15],
    [-24, 3.2, .43, .106, .32], [-23.7, 3.66, .18, .058, .11],
    [-25.7, -9.27, .46, .110, .27], [-26.4, -9.1, .22, .075, .16],
    [-32, -.8, .42, .085, .18], [-38.6, 9.3, .39, .106, .22],
    [14.7, -6.9, .32, .100, .24], [16.9, 17.1, .51, .131, .26],
  ];
  for (const [index, [x, z, length, height, width]] of chips.entries()) {
    const stone = new THREE.IcosahedronGeometry(1, 0)
      .scale(length, height, width).rotateY(index * .78).translate(x, height * .32 + (dunes ? heightAt(x, z) : 0), z);
    add(stone, index % 4 ? '#be9a79' : '#9c7960');
  }
  const geometry = mergeGeometries(pieces);
  pieces.forEach((piece) => piece.dispose());
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Weathered survey stake and salt chips';
  const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normals = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const originalPositions = dunes ? positions.clone() : positions;
  const originalNormals = dunes ? normals.clone() : normals;
  if (dunes) {
    positions.setUsage(THREE.DynamicDrawUsage);
    normals.setUsage(THREE.DynamicDrawUsage);
    geometry.computeBoundingSphere();
    geometry.boundingSphere!.radius += 3.5;
  }
  const vertex = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const previous = { x: 0, z: 0, yaw: 0 };

  function update(pose: BasinPose, clock?: number) {
    const dx = pose.x - previous.x;
    const dz = pose.z - previous.z;
    const turn = pose.yaw - previous.yaw;
    const steps = Math.ceil(4 * Math.hypot(dx, dz, 4 * turn));
    const now = (__GAME__ ? clock : undefined) ?? performance.now();
    for (const stake of stakes) {
      if (stake.hit === -Infinity) continue;
      // Sweep the hull and four foot pads in basin coordinates. The open space
      // between the front and rear pads keeps a close pass from toppling a post.
      if (stake.hit === Infinity) {
        for (let step = 1; step <= steps; step++) {
          const fraction = step / steps;
          const yaw = previous.yaw + turn * fraction;
          const c = Math.cos(yaw);
          const s = Math.sin(yaw);
          const x = stake.base.x - previous.x - dx * fraction;
          const z = stake.base.z - previous.z - dz * fraction;
          const fore = x * c - z * s;
          const side = x * s + z * c;
          const hull = fore > -4.12 && fore < 4.38 && Math.abs(side) < 1.52;
          const foot = Math.abs(Math.abs(fore) - 2.91) < .79 && Math.abs(Math.abs(side) - 1.94) < .48;
          if (!hull && !foot) continue;
          const away = Math.sign(side) * .7;
          const angle = yaw + Math.atan(away);
          const ax = -Math.cos(angle);
          const az = Math.sin(angle);
          stake.axis.set(az, 0, -ax);
          const tipHeight = heightAt(stake.base.x + ax * 3, stake.base.z + az * 3) - stake.base.y;
          stake.angle = Math.PI * .5 - Math.atan2(tipHeight + .13, 3);
          stake.hit = now;
          break;
        }
      }
      if (stake.hit === Infinity) continue;
      const fraction = Math.min(1, (now - stake.hit) / 530);
      rotation.setFromAxisAngle(stake.axis, stake.angle * fraction ** .63);
      for (let i = stake.first; i < stake.end; i++) {
        vertex.fromBufferAttribute(originalPositions, i).sub(stake.base)
          .applyQuaternion(rotation).add(stake.base);
        positions.setXYZ(i, vertex.x, vertex.y, vertex.z);
        vertex.fromBufferAttribute(originalNormals, i).applyQuaternion(rotation);
        normals.setXYZ(i, vertex.x, vertex.y, vertex.z);
      }
      positions.needsUpdate = normals.needsUpdate = true;
      if (fraction === 1) {
        stake.hit = -Infinity;
        mesh.userData.fallenStakes = (mesh.userData.fallenStakes ?? 0) + 1;
      }
    }
    Object.assign(previous, pose);
  }
  return { mesh, update, ...(__GAME__ ? { resetPose: (pose: BasinPose) => Object.assign(previous, pose) } : {}) };
}

function sandReliefTexture() {
  const size = 256;
  const rgba = new Uint8Array(size * size * 4);
  const tau = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const across = y / size;
    for (let x = 0; x < size; x++) {
      const along = x / size;
      const gust = Math.sin(tau * (across + .13 * Math.sin(tau * along)));
      const ripple = Math.sin(tau * (14 * along + 2 * across + .68 * gust));
      const drift = Math.sin(tau * (3 * along - across + .55 * gust));
      const grain = ((Math.imul(x + 5, 4093) ^ Math.imul(y + 11, 8387)) & 255) / 255;
      const value = 244 + drift * 4 + (grain - .5) * 7 - Math.pow(Math.max(0, ripple), 6) * (5 + 5 * gust);
      const index = (y * size + x) * 4;
      rgba[index] = rgba[index + 1] = rgba[index + 2] = value;
      rgba[index + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(rgba, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(12, 12);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function duneSurface() {
  // Fine spacing under the vessel, opening out toward the horizon. The
  // centre advances by a multiple of that spacing to preserve contact detail.
  // The survey view can look past the far bank from above the Walker.
  // Keep the edges beyond the clear-weather fog even at full orbit zoom.
  const far = [11.9, 14, 17.4, 22.7, 31, 43, 66, 103, 164, 256, 390];
  const step = .58;
  const axis = [...far.map((value) => -value).reverse(), ...Array.from({ length: 37 }, (_, i) => (i - 18) * step), ...far];
  const size = axis.length;
  const geometry = new THREE.PlaneGeometry(saltWidth, saltWidth, size - 1, size - 1);
  const positions = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const tints = new Float32Array(positions.count * 3);
  const color = new THREE.BufferAttribute(tints, 3);
  geometry.setAttribute('color', color);
  const wash = new THREE.Color('#f2c797');
  const lee = new THREE.Color('#c18c65');
  const rim = new THREE.Color('#fbd9a9');
  const tint = new THREE.Color();
  let centerX = NaN;
  let centerZ = NaN;
  let revision = 0;

  function move(x: number, z: number) {
    const snap = step * 5;
    const nextX = Math.round(x / snap) * snap;
    const nextZ = Math.round(z / snap) * snap;
    if (nextX === centerX && nextZ === centerZ) return;
    centerX = nextX;
    centerZ = nextZ;
    revision++;
    for (let row = 0; row < size; row++) {
      const wz = centerZ + axis[row];
      for (let col = 0; col < size; col++) {
        const index = row * size + col;
        const wx = centerX + axis[col];
        const height = heightAt(wx, wz);
        const slope = (heightAt(wx + .27, wz) - heightAt(wx - .27, wz)) / .54;
        const shadow = THREE.MathUtils.smoothstep(-slope, .012, .21);
        const edge = Math.max(0, 1 - Math.abs(slope) * 10) * THREE.MathUtils.smoothstep(height, .28, 1.6);
        tint.copy(wash).lerp(lee, shadow * .85).lerp(rim, edge * .66);
        const sediment = .95 + .035 * Math.sin(wx * .43 - wz * .16 + height * 5)
          + .015 * Math.sin(wz * .49 + wx * .74 + height * 9);
        tint.multiplyScalar(sediment).toArray(tints, index * 3);
        positions.setXYZ(index, wx, height, wz);
        uv.setXY(index, .5 + wx / saltWidth, .5 - wz / saltWidth);
      }
    }
    color.needsUpdate = positions.needsUpdate = uv.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }

  function lowerIndex(value: number) {
    let left = 0, right = size - 1;
    while (right - left > 1) {
      const mid = (left + right) >>> 1;
      if (axis[mid] <= value) left = mid;
      else right = mid;
    }
    return left;
  }

  function sample(x: number, z: number) {
    const localX = x - centerX, localZ = z - centerZ;
    if (!revision || Math.max(Math.abs(localX), Math.abs(localZ)) >= axis[size - 1]) return heightAt(x, z);
    const col = lowerIndex(localX), row = lowerIndex(localZ);
    const u = (localX - axis[col]) / (axis[col + 1] - axis[col]);
    const v = (localZ - axis[row]) / (axis[row + 1] - axis[row]);
    const corner = row * size + col;
    const south = positions.getY(corner + size);
    const east = positions.getY(corner + 1);
    // PlaneGeometry splits each cell along the south-to-east diagonal.
    if (u + v <= 1) return positions.getY(corner) * (1 - u - v) + east * u + south * v;
    return positions.getY(corner + size + 1) * (u + v - 1) + east * (1 - v) + south * (1 - u);
  }

  return { geometry, move, sample, revision: () => revision };
}

function treadTexture() {
  const size = 96;
  const rgba = new Uint8Array(size * size * 4);
  // Only the weight-bearing middle of each shoe cuts a deep print. Front
  // and rear pads overlap on straight runs, so leave the ends lightly scuffed.
  const teeth = [-.15, .01, .17];
  for (let row = 0; row < size; row++) {
    const z = (row / (size - 1) - .5) * .99;
    for (let col = 0; col < size; col++) {
      const x = (col / (size - 1) - .5) * 1.1;
      const grain = ((Math.imul(row + 17, 6317) ^ Math.imul(col + 7, 461)) & 255) / 255;
      const edge = ((x / .258) ** 4 + (z / .407) ** 4) ** .25 + (grain - .5) * .075;
      const fringe = 1 - THREE.MathUtils.smoothstep(edge, .86, 1.02);
      const tooth = Math.min(...teeth.map((value) => Math.abs(x - value + Math.abs(z) * .12)));
      const packed = (1 - THREE.MathUtils.smoothstep(tooth, .021, .045))
        * (1 - THREE.MathUtils.smoothstep(Math.abs(z), .28, .35));
      const lip = Math.exp(-((edge - .995) ** 2) * 257) * (.48 + .48 * Math.abs(x) / .55)
        * (.68 + .32 * Math.sin(z * 81 + x * 13 + grain * 2));
      const index = (row * size + col) * 4;
      rgba[index] = 112 + 140 * lip + grain * 17;
      rgba[index + 1] = 69 + 127 * lip + grain * 16;
      rgba[index + 2] = 37 + 96 * lip + grain * 18;
      rgba[index + 3] = (fringe * (.31 + .32 * packed) + lip * .64) * (212 + grain * 43);
    }
  }
  const texture = new THREE.DataTexture(rgba, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function basinFootprints(plant?: (contact: Landing) => void) {
  const capacity = 96;
  const geometry = new THREE.BufferGeometry();
  const xyz = new THREE.BufferAttribute(new Float32Array(capacity * 6 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const uv = new THREE.BufferAttribute(new Float32Array(capacity * 6 * 2), 2);
  const corners = [[0, 0], [0, 1], [1, 0], [0, 1], [1, 1], [1, 0]];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ...corners[i % 6] as [number, number]);
  geometry.setAttribute('position', xyz);
  geometry.setAttribute('uv', uv);
  geometry.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    map: treadTexture(), transparent: true, depthWrite: false, toneMapped: false,
  }));
  mesh.name = 'Pressed tread marks in the sand';
  mesh.frustumCulled = false;
  mesh.visible = false;
  const keys = new Set<string>();
  const slots: string[] = [];
  const history: Landing[] | undefined = __GAME__ ? [] : undefined;
  let head = 0;

  function stamp(contacts: readonly Landing[], restoring = false) {
    for (const contact of contacts) {
      const { worldX, worldZ, yaw, id } = contact;
      const key = id + '/' + worldX.toFixed(3) + '/' + worldZ.toFixed(3);
      if (keys.has(key)) continue;
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      for (let i = 0; i < corners.length; i++) {
        const [u, v] = corners[i];
        const x = (u - .5) * 1.1;
        const z = (v - .5) * .99;
        const px = worldX + x * c + z * s;
        const pz = worldZ - x * s + z * c;
        xyz.setXYZ(head * 6 + i, px, heightAt(px, pz) + .018, pz);
      }
      if (slots[head]) keys.delete(slots[head]);
      slots[head] = key;
      if (__GAME__) history![head] = { id, worldX, worldZ, yaw };
      keys.add(key);
      if (__GAME__ && !restoring) plant?.(contact);
      head = (head + 1) % capacity;
      xyz.needsUpdate = true;
    }
    mesh.visible = keys.size > 0;
    geometry.setDrawRange(0, keys.size * 6);
    return keys.size;
  }

  return {
    mesh, stamp,
    ...(__GAME__ ? {
      capture: () => history!.length < capacity ? history!.slice()
        : history!.slice(head).concat(history!.slice(0, head)),
    } : {}),
  };
}

export async function addEnvironment(scene: THREE.Scene, dunes = false, log?: FieldLog) {
  const paleSand = new THREE.Color('#fbd1a6');
  scene.background = new THREE.Color(dunes ? '#b3c19f' : '#b4c4ac');
  scene.fog = new THREE.Fog(paleSand, 24, 104);

  const panorama = await new THREE.TextureLoader().loadAsync(horizonUrl);
  panorama.colorSpace = THREE.SRGBColorSpace;
  panorama.wrapS = THREE.MirroredRepeatWrapping;
  panorama.repeat.x = 4;
  const horizon = new THREE.Mesh(
    new THREE.CylinderGeometry(96, 96, 90, 72, 1, true),
    new THREE.MeshBasicMaterial({
      map: panorama, side: THREE.BackSide, toneMapped: false, fog: false, depthWrite: false,
    }),
  );
  horizon.name = 'Painted salt basin horizon';
  horizon.position.y = 12;
  horizon.rotation.y = 0.4;
  horizon.renderOrder = -1;
  if (!dunes) scene.add(horizon);

  const sun = new THREE.DirectionalLight('#ffe3bc', 2.65);
  sun.position.set(-8, 6, -7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.camera.left = -13;
  sun.shadow.camera.right = 13;
  sun.shadow.camera.top = 10;
  sun.shadow.camera.bottom = -10;
  sun.shadow.camera.near = 0.15;
  sun.shadow.camera.far = 27;
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.00015;
  scene.add(sun);
  const fill = new THREE.HemisphereLight('#d4e0ef', '#a1877c', 2.30);
  scene.add(fill);
  const bounce = new THREE.DirectionalLight('#c8d7ef', 0.68);
  bounce.position.set(-2, 3, 8);
  scene.add(bounce);

  const terrain = dunes ? duneSurface() : undefined;
  const floorGeometry = terrain?.geometry ?? new THREE.PlaneGeometry(saltWidth, saltWidth);
  if (!terrain) floorGeometry.rotateX(-Math.PI / 2);
  else terrain.move(0, 0);
  const salt = dunes ? sandReliefTexture() : saltTexture();
  const floor = new THREE.Mesh(floorGeometry, new THREE.MeshBasicMaterial({
    color: dunes ? '#ffffff' : '#f4d1aa', vertexColors: dunes, map: salt, toneMapped: false,
  }));
  floor.position.y = -0.012;
  floor.name = 'Salt and wind-sculpted dunes';
  const shadow = new THREE.Mesh(floorGeometry, new THREE.ShadowMaterial({
    color: '#544666', opacity: 0.48, depthWrite: false,
  }));
  shadow.position.y = -0.004;
  shadow.receiveShadow = true;
  const { mesh: landmarks, update: updateStakes, resetPose } = basinLandmarks(dunes);
  const basin = new THREE.Group();
  basin.name = 'Basin coordinates';
  let trail: ReturnType<typeof createCultureTrail> | undefined;
  let forest: ReturnType<typeof createCampaignForest> | undefined;
  const basinLight = __GAME__ ? new THREE.Vector3() : undefined;
  let trailX = 0, trailZ = 0;
  const cultureTrail = () => trail ??= createCultureTrail(basin, log!, terrain);
  const prints = dunes ? basinFootprints(__GAME__ && log ? contact => {
    if (!log.grafted && isPropagationEnabled(log)) cultureTrail().stamp(contact);
  } : undefined) : undefined;
  let updateGraftTrail: ReturnType<typeof graftTrail> | undefined;
  const reducedTrail = __GAME__ ? matchMedia('(prefers-reduced-motion: reduce)') : undefined;
  const oasis = terrain ? await createOasis() : undefined;
  const blossoms = __GAME__ && terrain ? createBlossoms() : undefined;
  if (terrain) {
    floor.frustumCulled = shadow.frustumCulled = false;
    // Let the vehicle's shadow darken any footprints beneath it.
    shadow.renderOrder = 1;
    basin.add(floor, shadow);
    if (oasis) basin.add(oasis.mesh);
    if (__GAME__ && blossoms) basin.add(blossoms.mesh);
    if (prints) basin.add(prints.mesh);
  } else {
    scene.add(floor, shadow);
  }
  scene.add(basin, landmarks);
  const sunBearing = sun.position.clone();
  const bounceBearing = bounce.position.clone();
  const originOffset = new THREE.Vector3();
  const updateAtmosphere = dunes ? makeAtmosphere({
    scene, panorama, floor: floor.material, sun, fill, bounce, shadow: shadow.material,
  }) : undefined;
  const updateLabAtmosphere = __GAME__ && dunes
    ? makeLabAtmosphere({ scene, floor: floor.material, sun, fill, bounce, shadow: shadow.material })
    : undefined;
  if (__GAME__ && blossoms) blossoms.tintSand(floor.material, saltWidth);
  const updateWormStains = __GAME__ && blossoms ? tintWormSand(floor.material) : undefined;
  let yaw = 0;
  let oasisClarity = 0;
  let labHaze = 0;
  let drift: ReturnType<typeof createBasinDrift> | undefined;

  return {
    ...(__GAME__ ? {
      blossoms,
      capturePrints: () => prints?.capture?.() ?? [],
      stampPrints: (contacts: readonly Landing[]) => prints?.stamp(contacts),
      restoreTerrain(pose: BasinPose, landings: readonly Landing[]) {
        resetPose?.(pose);
        prints?.stamp(landings, true);
      },
    } : {}),
    setAtmosphere(hour: number, storm: number, headlights: number, seconds: number,
      camera?: THREE.Camera, low = false) {
      const night = updateAtmosphere?.(hour, storm, headlights, seconds, yaw, oasisClarity);
      if (__GAME__ && night !== undefined) updateLabAtmosphere?.(labHaze, night);
      if (night !== undefined) oasis?.setLight(night, storm, seconds);
      if (__GAME__ && dunes && log?.chapter?.culture?.trail?.length) {
        cultureTrail().update(trailX, trailZ, reducedTrail?.matches, night, storm, low && !!log.grafted);
      }
      if (__GAME__ && terrain && log) {
        drift ??= createBasinDrift(basin, heightAt);
        drift(trailX, trailZ, yaw, hour, night ?? 0, storm, seconds, low, reducedTrail?.matches ?? false, log);
        if (log.graftTrail?.length) {
          updateGraftTrail ??= graftTrail(basin);
          updateGraftTrail(log.graftTrail, trailX, trailZ, low);
        }
        if (!forest && log.chapter?.culture?.gardenerFrom !== undefined) {
          forest = createCampaignForest(basin, log, terrain);
        }
        if (forest && basinLight) {
          basinLight.copy(sun.position).applyAxisAngle(up, yaw);
          forest.update(trailX, trailZ, camera, basinLight, night ?? 0, storm, seconds,
            low, reducedTrail?.matches ?? false);
        }
      }
    },
    setPose(pose: BasinPose, origin: THREE.Vector3, contacts: readonly Landing[] = [], clock?: number) {
      const { x, z } = pose;
      if (__GAME__) labHaze = labHazeAt(pose) * (log?.grafted ? .16 : 1);
      yaw = pose.yaw;
      // The Walker and shadow volume stay near the camera. Convert fixed basin
      // landmarks to this moving frame, and let the floor sample the same basin.
      originOffset.set(origin.x, 0, origin.z);
      if (terrain) {
        if (__GAME__) {
          trailX = x;
          trailZ = z;
          updateWormStains?.(x, z);
        }
        oasisClarity = 1 - THREE.MathUtils.smoothstep(Math.hypot(x - oasisX, z - oasisZ), 64, 145);
        oasis?.update(x, z);
        updateStakes(pose, __GAME__ ? clock : undefined);
        terrain.move(x, z);
        // Terrain and prints are relative to the model's departure point.
        basin.position.set(-x, -heightAt(x, z), -z).applyAxisAngle(up, -yaw).add(originOffset);
        basin.rotation.y = -yaw;
        landmarks.position.copy(basin.position);
        landmarks.rotation.y = -yaw;
      } else {
        landmarks.position.set(-x - origin.x, 0, -z - origin.z)
          .applyAxisAngle(up, -yaw).add(originOffset);
        landmarks.rotation.y = -yaw;
        originOffset.applyAxisAngle(up, yaw);
        floor.rotation.y = shadow.rotation.y = -yaw;
        salt.offset.set(
          (x + origin.x - originOffset.x) * salt.repeat.x / saltWidth,
          -(z + origin.z - originOffset.z) * salt.repeat.y / saltWidth,
        );
      }
      // Distant mountains turn with heading. Their distance makes their travel
      // parallax negligible within the scale of this salt basin study.
      if (!dunes) {
        horizon.rotation.y = .4 - yaw;
        sun.position.copy(sunBearing).applyAxisAngle(up, -yaw);
      }
      bounce.position.copy(bounceBearing).applyAxisAngle(up, -yaw);
      return prints?.stamp(contacts) ?? 0;
    },
  };
}

function graftTrail(basin: THREE.Object3D) {
  const segments = 4;
  const patch = new THREE.PlaneGeometry(1, 1, segments, segments).rotateX(-Math.PI / 2);
  const positions = patch.getAttribute('position');
  const slots = 160;
  const vertices = slots * patch.index!.count;
  const xyz = new THREE.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const uv = new THREE.BufferAttribute(new Float32Array(vertices * 2), 2);
  for (let slot = 0; slot < slots; slot++) for (let i = 0; i < patch.index!.count; i++) {
    const vertex = patch.index!.getX(i);
    uv.setXY(slot * patch.index!.count + i, positions.getX(vertex) + .5, positions.getZ(vertex) + .5);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', xyz);
  geometry.setAttribute('uv', uv);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 grit;
      void main() {
        grit = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 grit;
      void main() {
        vec2 delta = grit * 2. - 1.;
        float fiber = sin(grit.x * 24. + sin(grit.y * 18.) * 2.3) * sin(grit.y * 49. + grit.x * 31.);
        float teeth = .11 * sin(grit.x * 62. + grit.y * 49.) + .23 * fiber;
        float density = 1. - smoothstep(.15, .94, length(delta) + teeth);
        gl_FragColor = vec4(mix(vec3(.07, .022, .084), vec3(.25, .083, .24), .47 + .41 * fiber), density * .88);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Graft contamination';
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  basin.add(mesh);
  let last: {x:number; z:number} | undefined;
  let lastX = Infinity, lastZ = Infinity;
  let lastLow = false;
  return (points: {x:number; z:number}[], x: number, z: number, low: boolean) => {
    if (points.at(-1) === last && (x - lastX) ** 2 + (z - lastZ) ** 2 < 20 ** 2 && low === lastLow) return;
    last = points.at(-1);
    lastX = x;
    lastZ = z;
    lastLow = low;
    const radius = low ? 135 : 235;
    let count = 0;
    for (let index = points.length - 1; index >= 0 && count < (low ? 74 : slots); index--) {
      const point = points[index];
      if ((point.x - x) ** 2 + (point.z - z) ** 2 > radius ** 2) continue;
      const size = 10 + 1.6 * Math.sin(point.x * .34 + point.z * .22);
      for (let i = 0; i < patch.index!.count; i++) {
        const vertex = patch.index!.getX(i);
        const px = point.x + size * positions.getX(vertex);
        const pz = point.z + size * positions.getZ(vertex);
        xyz.setXYZ(count * patch.index!.count + i, px, heightAt(px, pz) + .045, pz);
      }
      count++;
    }
    geometry.setDrawRange(0, count * patch.index!.count);
    xyz.needsUpdate = true;
  };
}
