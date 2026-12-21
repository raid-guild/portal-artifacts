import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flowerIds, nearestWell, sites, wormIds, type SiteId } from './chapter';
import type { FieldLog } from './discovery';
import type { createBlossoms } from './blossoms';
import { growth } from './harvest';
import { heightAt } from './terrain';
import { buildPerimeterSite, type PerimeterId } from './perimeter-art';
import { buildLab } from './lab-art';
import { createAutomaticWalker } from './automatic-walker';
import { createBuriedFossil } from './buried-fossil';
import { createWormBed } from './worms';
import { duskWeight, dustyLampBeam, lampPulse, signalLights } from './world-quiet';

type Point = { x: number; z: number };

const rust = '#a0644b';
const oxide = '#82543e';
const steel = '#5c574d';
const iron = '#332e2a';
const cream = '#c4b291';
const enamel = '#d8bd8e';
const jade = '#639375';
const bronze = '#746850';
const paper = '#caac7e';

let panelMaterial: THREE.MeshStandardMaterial | undefined;

function weatheredMetal() {
  if (panelMaterial) return panelMaterial;
  const image = document.createElement('canvas');
  image.width = image.height = 128;
  const ctx = image.getContext('2d')!;
  const pixels = ctx.createImageData(128, 128);
  const tau = Math.PI * 2;
  let seed = 48731;
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grain = seed / 4294967296;
      const u = x / 128 * tau;
      const v = y / 128 * tau;
      const patches = .5 + .16 * Math.sin(u * 3 + .7 * Math.cos(v * 2))
        + .14 * Math.cos(v * 6 - u * 5) + .09 * Math.sin(u * 7 + v * 11);
      const runs = .5 + .5 * Math.sin(u * 17 + .58 * Math.cos(v * 2) + .21 * Math.sin(v * 7));
      const corrosion = THREE.MathUtils.smoothstep(patches + .15 * (grain - .5), .51, .82);
      const dark = THREE.MathUtils.smoothstep(runs, .80, .99) * patches;
      const value = 242 - 90 * corrosion - 49 * dark - 29 * grain;
      pixels.data.set([value, value - 15 * corrosion, value - 32 * corrosion, 255], (y * 128 + x) * 4);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  const map = new THREE.CanvasTexture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  panelMaterial = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .88 });
  return panelMaterial;
}

function batch(parent: THREE.Object3D, name: string) {
  const geometries: THREE.BufferGeometry[] = [];
  const color = new THREE.Color();

  function shape(geometry: THREE.BufferGeometry, paint: string) {
    const surface = geometry.index ? geometry.toNonIndexed() : geometry;
    if (surface !== geometry) geometry.dispose();
    const position = surface.getAttribute('position');
    const normal = surface.getAttribute('normal');
    const tint = new Float32Array(position.count * 3);
    const uv = new Float32Array(position.count * 2);
    color.set(paint);
    for (let i = 0; i < position.count; i += 3) {
      const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i)), nz = Math.abs(normal.getZ(i));
      const across = nx > Math.max(ny, nz) ? 2 : 0;
      const height = ny > Math.max(nx, nz) ? 2 : 1;
      const grain = .92 + .08 * Math.sin(position.getX(i) * 32 + position.getY(i) * 13 + position.getZ(i) * 43);
      for (let vertex = i; vertex < i + 3; vertex++) {
        tint.set([color.r * grain, color.g * grain, color.b * grain], vertex * 3);
        uv.set([position.array[vertex * 3 + across] * .69, position.array[vertex * 3 + height] * .57], vertex * 2);
      }
    }
    surface.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    surface.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometries.push(surface);
  }

  return {
    box(x: number, y: number, z: number, w: number, h: number, d: number, paint: string, yaw = 0) {
      shape(new THREE.BoxGeometry(w, h, d).rotateY(yaw).translate(x, y, z), paint);
    },
    tube(a: THREE.Vector3, b: THREE.Vector3, r: number, paint: string, top = r, steps = 9) {
      const toward = b.clone().sub(a);
      const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), toward.clone().normalize());
      const midpoint = a.clone().lerp(b, .5);
      shape(new THREE.CylinderGeometry(top, r, toward.length(), steps)
        .applyQuaternion(rotation).translate(midpoint.x, midpoint.y, midpoint.z), paint);
    },
    shape,
    finish() {
      const merged = mergeGeometries(geometries);
      geometries.forEach(geometry => geometry.dispose());
      geometries.length = 0;
      if (!merged) throw new Error('Could not assemble ' + name);
      const mesh = new THREE.Mesh(merged, weatheredMetal());
      mesh.name = name;
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
    },
  };
}

const xyz = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function atGround(origin: Point, x: number, z: number) {
  return heightAt(origin.x + x, origin.z + z) - heightAt(origin.x, origin.z);
}

function place(parent: THREE.Object3D, name: string, shape: THREE.BufferGeometry, paint: string,
  x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: paint, roughness: .79 }));
  mesh.name = name;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function plate(parent: THREE.Object3D, name: string, lines: [string, string], x: number, y: number, z: number,
  w: number, h = w * .4, yaw = 0) {
  const card = document.createElement('canvas');
  // Small perimeter placards occupy a fraction of the original archive sign.
  const scale = parent.name === 'Sirocco intake station' ? .5
    : w < 2 && parent.name === 'Perimeter site detail' ? .75 : 1;
  card.width = 160 * scale;
  card.height = 64 * scale;
  const paint = card.getContext('2d')!;
  paint.scale(scale, scale);
  paint.fillStyle = '#9d8961';
  paint.fillRect(0, 0, 160, 64);
  paint.fillStyle = '#393126';
  paint.fillRect(4, 4, 152, 56);
  paint.textAlign = 'center';
  paint.fillStyle = '#ddcaa4';
  paint.font = 'bold 22px monospace';
  paint.fillText(lines[0], 80, 30, 145);
  paint.font = '11px monospace';
  paint.fillText(lines[1], 80, 48);
  // Fade the stencil along the edges and around the fasteners.
  for (let i = 0; i < 330; i++) {
    paint.fillStyle = i % 3 ? '#6756385b' : '#c5ae834f';
    paint.fillRect((i * 233) % 159, (i * 2339) % 63, 1 + i % 4, 1);
  }
  const texture = new THREE.CanvasTexture(card);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: texture, roughness: .94 }));
  mesh.position.set(x, y, z);
  mesh.rotation.y = yaw;
  mesh.name = name;
  parent.add(mesh);
}

function clipboard(parent: THREE.Object3D, id: SiteId, x: number, y: number, z: number) {
  const note = place(parent, 'Field paper ' + id, new THREE.BoxGeometry(.34, .022, .48), paper, x, y, z);
  note.rotation.y = -.19;
  const ink = batch(note, 'Handwritten readings and ruled columns');
  ink.box(0, .012, -.17, .25, .004, .027, '#62533b');
  for (let i = 0; i < 8; i++) ink.box(-.018, .012, -.113 + .035 * i, .24 - (i % 3) * .035, .003, .006, '#7b6049');
  ink.finish();
  return note;
}

function openWorkbench(parent: THREE.Object3D, origin: Point, x: number, z: number, width: number) {
  const bench = batch(parent, 'Survey workbench');
  const y = atGround(origin, x, z);
  bench.box(x, y + .78, z, width, .095, .62, steel);
  bench.box(x, y + .809, z + .307, width, .034, .023, bronze);
  for (const dx of [-.42, .42]) {
    for (const dz of [-.21, .21]) {
      bench.box(x + width * dx, y + .375, z + dz, .065, .75, .063, steel);
      bench.box(x + width * dx, y + .028, z + dz, .12, .05, .109, iron);
    }
    bench.box(x + width * dx, y + .27, z, .055, .054, .49, oxide);
  }
  bench.box(x, y + .27, z - .19, width * .87, .05, .05, iron);
  bench.box(x - width * .19, y + .35, z - .09, width * .46, .15, .33, oxide);
  bench.box(x - width * .19, y + .43, z - .09, width * .46, .035, .35, steel);
  bench.box(x - width * .19, y + .373, z + .09, .16, .041, .03, iron);
  bench.finish();
  return y + .835;
}


function serviceYard(parent: THREE.Object3D, site: 'pump' | 'archive') {
  // Vertex alpha creates a soft contact stain with a worn apron. Keep the
  // stain a single draw and leave the sand and the vehicle shadows beneath.
  const apron = new THREE.PlaneGeometry(21, 15, 28, 22).rotateX(-Math.PI / 2).translate(0, .026, .5);
  const verts = apron.getAttribute('position');
  const tones = new Float32Array(verts.count * 4);
  const tint = new THREE.Color();
  const dark = new THREE.Color(site === 'pump' ? '#503b34' : '#4a4239');
  const light = new THREE.Color('#b69b7d');
  for (let i = 0; i < verts.count; i++) {
    const x = verts.getX(i), z = verts.getZ(i);
    const edge = Math.hypot(x / 9.7, (z - .2) / 6.9);
    const grain = .16 * Math.sin(x * 5.2 + z * 2.8) + .1 * Math.cos(x * 11.1 - z * 8.7);
    const under = Math.hypot(x / 4.6, (z + 1.35) / 2.8);
    const stains = .17 * Math.sin(x * 1.38 + z * .71) + .13 * Math.sin(x * .58 - z * 3.85);
    const opacity = (1 - THREE.MathUtils.smoothstep(edge + grain, .4, .99)) *
      (.14 + .17 * stains + .42 * (1 - THREE.MathUtils.smoothstep(under, .18, 1.45)));
    tint.copy(light).lerp(dark, .5 + stains);
    tones.set([tint.r, tint.g, tint.b, opacity], i * 4);
    verts.setY(i, atGround(sites[site], x, z) + .021);
  }
  apron.setAttribute('color', new THREE.BufferAttribute(tones, 4));
  const stain = new THREE.Mesh(apron, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  }));
  stain.name = 'Windblown stains around the maintenance apron';
  stain.renderOrder = -1;
  parent.add(stain);

  const yard = batch(parent, 'Broken tile, survey lines and iron offcuts');
  for (let i = 0; i < 36; i++) {
    const x = Math.sin(i * 4.091) * (3.74 + (i % 6) * .68);
    const z = Math.cos(i * 3.123) * (2.4 + (i % 9) * .51) + 1.17;
    if (z > 1.05 && z < 3.9 && Math.abs(x) < 3.66) continue;
    const y = atGround(sites[site], x, z);
    yard.shape(new THREE.IcosahedronGeometry(1, 0).scale(.14 + i % 5 * .037, .046 + i % 3 * .029, .092 + i % 4 * .064)
      .rotateY(i * .97).translate(x, y + .017, z), i % 3 === 0 ? oxide : i % 3 === 1 ? '#a38160' : '#c3a982');
  }
  // Low, broken guides imply the former unloading pad and leave a clear route between them.
  for (const [index, z] of [3.88, 4.54, 5.26, 5.95].entries()) {
    for (const x of [-3.8, 3.7]) {
      yard.box(x + .058 * (index % 2), atGround(sites[site], x, z) + .015, z, .115, .034, .46, bronze, (index - 1) * .053);
    }
  }
  yard.finish();
}

function corrugatedCanopy(parent: THREE.Object3D, xLimit: number, ridgeZ: number, eaveZ: number, ridgeY: number, eaveY: number) {
  const roof = batch(parent, 'Wind-scored corrugated roof and folded eaves');
  const roofSlope = (end: number, flip: boolean) => {
    const profile = new THREE.BufferGeometry();
    const positions: number[] = [];
    const segments = 64;
    const height = (index: number) => [.007, .037, .037, .003][index % 4];
    for (let i = 0; i < segments; i++) {
      const x = -xLimit + 2 * xLimit * i / segments;
      const n = -xLimit + 2 * xLimit * (i + 1) / segments;
      const a = [x, ridgeY + height(i), ridgeZ];
      const b = [n, ridgeY + height(i + 1), ridgeZ];
      const c = [x, eaveY + height(i), end];
      const d = [n, eaveY + height(i + 1), end];
      positions.push(...(flip ? [...a, ...b, ...c, ...b, ...d, ...c] : [...a, ...c, ...b, ...b, ...c, ...d]));
    }
    profile.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    profile.computeVertexNormals();
    roof.shape(profile, '#736957');
    roof.box(0, eaveY - .064, end, 2 * xLimit, .13, .15, steel);
    for (let i = 0; i < 15; i++) {
      const x = -xLimit + .24 + (2 * xLimit - .48) * i / 14;
      roof.box(x, eaveY - .063, end + (flip ? -.082 : .082), .041, .043, .02, cream);
    }
    for (const x of [-xLimit, xLimit]) roof.tube(xyz(x, eaveY, end), xyz(x, ridgeY, ridgeZ), .049, iron, .049, 4);
  };
  roofSlope(eaveZ, false);
  roofSlope(2 * ridgeZ - eaveZ, true);
  roof.box(0, ridgeY + .027, ridgeZ, 2 * xLimit, .064, .175, oxide);
  roof.finish();
}

function header(parent: THREE.Object3D, x: number, z: number, h: number) {
  const stack = batch(parent, 'Riveted exhaust stacks');
  stack.tube(xyz(x, -.55, z), xyz(x, h, z), .52, rust, .25, 12);
  stack.tube(xyz(x, h - .26, z), xyz(x, h + .13, z), .36, iron, .37, 12);
  stack.tube(xyz(x, 3.0, z), xyz(x, 3.49, z), .82, iron, .47, 12);
  for (const ring of [3.46, 4.1, 7.3, 10, 13.2].filter(altitude => altitude < h - 1)) {
    const width = THREE.MathUtils.lerp(.52, .25, ring / h);
    stack.tube(xyz(x, ring, z), xyz(x, ring + .17, z), width + .063, steel);
    for (let i = 0; i < 8; i++) {
      const angle = i / 8 * Math.PI * 2;
      stack.box(x + Math.sin(angle) * (width + .06), ring + .19, z + Math.cos(angle) * (width + .06),
        .071, .065, .063, bronze, angle);
    }
  }
  stack.tube(xyz(x, h - .92, z), xyz(x, h + .03, z), .32, steel, .34, 12);
  stack.tube(xyz(x, h + .135, z), xyz(x, h + .142, z), .309, '#241e1c', .309, 12);
  stack.finish();
}

function pumpHouse(parent: THREE.Object3D) {
  const body = batch(parent, 'Pump house bunker and pressure machinery');
  body.box(0, .015, -1.24, 8.32, .29, 4.64, '#806d5b');
  body.box(0, 1.36, -1.22, 7.78, 2.71, 4.24, rust);
  body.box(0, 2.72, -1.24, 8.27, .17, 4.61, iron);
  body.box(.10, 2.43, .984, 3.25, .48, .10, oxide);
  body.box(0, .32, .96, 7.97, .14, .12, iron);
  for (const face of [-1, 1]) {
    for (let i = 0; i < 38; i++) {
      const x = -3.79 + .20 * i;
      if (face > 0 && x < -1.95 && x > -3.43) continue;
      const paint = i % 7 === 3 ? '#ad7e56' : i % 5 === 2 ? oxide : '#b07353';
      body.box(x, 1.22, face === 1 ? .926 : -3.383, .103, 1.97 + (i % 3) * .045, .04, paint);
    }
    for (let i = 0; i < 20; i++) {
      const z = -3.29 + .21 * i;
      body.box(face * 3.92, 1.38, z, .066, 2.41, .095, i % 5 === 1 ? bronze : '#b27a52');
    }
  }
  // Patches follow adjoining sheet edges. Bolts and distorted flanges
  // make the replacement panels distinct at the yard's walking distance.
  for (const [x, y, width, height, paint] of [
    [-1.19, .78, .76, .57, '#96694d'],
    [.13, 1.08, .83, .86, '#c98b64'],
    [2.13, .82, 1.24, .71, '#785847'],
    [3.41, 2.15, .42, .55, '#c99869'],
  ] as const) {
    body.box(x, y, .975, width, height, .059, paint);
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
      body.box(x + (width / 2 - .047) * dx, y + (height / 2 - .044) * dy, 1.016, .044, .042, .024, steel);
    }
  }
  body.box(-2.7, .102, 1.013, 1.14, .205, .166, bronze);
  body.box(-2.7, 1.08, .965, 1.2, 2.07, .12, iron);
  body.box(-2.7, 1.08, 1.026, 1.01, 1.86, .04, steel);
  body.box(-2.37, 1.01, 1.064, .055, .23, .075, bronze);
  for (const y of [.43, 1.78]) body.box(-3.17, y, 1.073, .21, .09, .06, iron);
  for (const x of [-3.54, -1.49, 1.8, 3.51]) {
    body.box(x, 1.24, 1.004, .079, 2.36, .18, oxide);
    for (let y = .23; y < 2.16; y += .28) body.box(x, y, 1.103, .058, .065, .038, bronze);
  }
  for (const x of [-.81, .75, 2.47]) {
    body.box(x, 1.72, .986, .97, .61, .12, iron);
    body.box(x, 1.72, 1.051, .87, .51, .025, steel);
    for (let y = 1.52; y < 1.97; y += .095) body.box(x, y, 1.074, .77, .045, .043, bronze);
  }
  // The return header comes through the foundation, changes direction at a
  // bolted elbow, and runs low against the sand into two braced risers.
  for (const [height, z, radius] of [[.30, -2.7, .26], [.66, -1.85, .16]]) {
    body.tube(xyz(3.28, height, z), xyz(4.28, height, z), radius, steel);
    body.tube(xyz(4.22, height, z), xyz(4.62, height - .09, z + .36), radius, oxide);
    body.tube(xyz(4.58, height - .07, z + .33), xyz(4.70, radius * .48, 2.25 + z * .13), radius, steel);
    body.tube(xyz(4.68, radius * .48, 2.02 + z * .13), xyz(4.70, -.32, 2.7 + z * .13), radius, oxide);
    for (const at of [z + .53, z + 1.24, 1.55 + z * .18]) {
      body.tube(xyz(4.64, Math.max(radius * .6, height - .14), at),
        xyz(4.65, Math.max(radius * .6, height - .14), at + .11), radius + .072, oxide, radius + .072);
      body.box(4.65, .037, at, .61, .081, .28, bronze);
    }
    body.tube(xyz(3.74, height, z), xyz(3.98, height, z), radius + .09, iron, radius + .09, 11);
  }
  body.box(3.881, .65, -.4, .066, 1.4, 1.17, '#925c44');
  body.tube(xyz(3.976, .05, -1.17), xyz(3.976, 2.97, -1.17), .042, steel);
  body.tube(xyz(3.976, .05, -.63), xyz(3.976, 2.97, -.63), .042, steel);
  for (let r = 0; r < 12; r++) {
    const y = .19 + .235 * r;
    body.tube(xyz(3.996, y, -1.17), xyz(3.996, y, -.63), .029, bronze, .029, 6);
    if (r % 3 === 0) body.box(3.921, y, -.9, .15, .073, .75, iron);
  }
  // The wall-mounted pressure return and its faded needle face the workbench.
  body.tube(xyz(3.06, .16, 1.045), xyz(3.06, 1.40, 1.045), .10, bronze);
  body.tube(xyz(3.06, 1.45, 1.018), xyz(3.06, 1.45, 1.176), .185, iron, .18, 16);
  body.tube(xyz(3.06, 1.45, 1.178), xyz(3.06, 1.45, 1.188), .146, enamel, .146, 16);
  body.tube(xyz(3.06, 1.45, 1.198), xyz(3.14, 1.52, 1.20), .012, oxide, .008, 5);
  body.finish();
  corrugatedCanopy(parent, 4.16, -1.26, 1.09, 3.27, 2.86);
  header(parent, -1.8, -2.8, 16.7);
  header(parent, 1.6, -2.45, 14.9);
  plate(parent, 'Pump house stenciled number', ['PUMP HOUSE  6', 'BASIN RETURN'], .10, 2.44, 1.131, 3.16, .53);
  plate(parent, 'Pump discharge side panel', ['06', 'RETURN'], 3.967, 1.83, -.06, 1.23, .73, Math.PI / 2);
  serviceYard(parent, 'pump');

  const level = openWorkbench(parent, sites.pump, 1.5, 2.45, 2.55);
  clipboard(parent, 'pump', 1.05, level, 2.49);
  const caseMesh = place(parent, 'Field harvester', new THREE.BoxGeometry(.57, .27, .44), '#3a4a41', 2.06, level + .125, 2.42);
  const caseHardware = batch(caseMesh, 'Harvester clamps and nozzle');
  for (const x of [-.22, .22]) {
    caseHardware.box(x, .14, 0, .078, .028, .47, bronze);
    caseHardware.box(x, .053, .23, .076, .10, .044, enamel);
  }
  caseHardware.tube(xyz(.12, .195, .04), xyz(-.34, .195, .04), .063, iron, .043);
  caseHardware.tube(xyz(-.31, .195, .04), xyz(-.39, .195, .04), .073, cream, .097);
  caseHardware.finish();
  const mineral = batch(parent, 'Braced pipe elbow and mineral deposits');
  mineral.box(-2.34, .08, 2.6, 1.42, .18, .55, steel);
  mineral.box(-2.46, .20, 2.6, .32, .23, .45, oxide);
  mineral.tube(xyz(-2.91, -.16, 2.6), xyz(-2.69, .33, 2.6), .22, oxide, .26);
  mineral.tube(xyz(-2.71, .33, 2.6), xyz(-2.15, .37, 2.6), .26, rust);
  mineral.tube(xyz(-2.29, .37, 2.6), xyz(-2.06, .45, 2.6), .30, steel);
  mineral.tube(xyz(-2.16, .45, 2.6), xyz(-1.76, .625, 2.6), .25, '#9d684a');
  mineral.tube(xyz(-1.85, .59, 2.6), xyz(-1.73, .638, 2.6), .241, iron);
  for (let i = 0; i < 7; i++) {
    const angle = i * Math.PI * 2 / 7;
    const tip = xyz(-1.72 + Math.sin(angle) * .037, .64 + Math.sin(angle) * .14, 2.60 + Math.cos(angle) * .15);
    mineral.tube(tip.clone().add(xyz(-.051, -.032, .025)), tip, .065, '#829672', .012, 5);
  }
  mineral.finish();
  place(parent, 'Field sample pump', new THREE.DodecahedronGeometry(.142, 0), jade, -1.72, .685, 2.61);
}

function archive(parent: THREE.Object3D) {
  const building = batch(parent, 'Archive retaining walls and ventilated roof');
  building.box(0, .064, -1.21, 7.4, .21, 5.05, '#9d856b');
  building.box(0, 1.24, -1.35, 6.9, 2.58, 4.6, '#ad9772');
  building.box(0, 2.60, -1.34, 7.18, .22, 4.92, steel);
  building.box(0, 2.73, -1.5, 6.97, .14, 4.36, '#938671');
  building.box(0, .24, 1.02, 7.17, .16, .2, '#7e6651');
  // Reinforced buttresses taper toward the eaves and frame the vault door.
  for (const x of [-3.17, -1.07, 2.93]) {
    const support = new THREE.CylinderGeometry(.21, .40, 2.52, 4).rotateY(Math.PI / 4).translate(x, 1.28, 1.04);
    building.shape(support, '#938063');
    building.box(x, .16, 1.06, .72, .27, .62, oxide);
    for (let row = 0; row < 5; row++) {
      const y = .48 + row * .392;
      building.box(x, y, 1.319 - row * .026, .24, .063, .026, bronze);
    }
  }
  for (let i = 0; i < 12; i++) {
    const z = -3.47 + i * .37;
    building.box(0, 2.836, z, 6.7, .073, .072, i % 4 === 0 ? bronze : steel);
    for (const x of [-3.45, 3.45]) building.box(x, 1.44, z, .075, 2.21, .094, i % 3 ? cream : '#9e8f73');
  }
  building.box(0, 2.875, -1.33, .265, .076, 4.65, '#7e6e60');
  building.box(-1.95, 1.178, .983, 1.32, 2.11, .12, iron);
  building.box(-1.95, 1.16, 1.058, 1.16, 1.98, .061, steel);
  building.box(-1.57, 1.26, 1.099, .07, .20, .061, bronze);
  for (const y of [.44, 1.58]) building.box(-2.49, y, 1.092, .18, .077, .06, iron);
  building.box(-1.95, .095, 1.12, 1.25, .18, .55, steel);
  for (let step = 0; step < 5; step++) building.box(-1.95, .188, .91 + .093 * step, 1.12, .025, .04, bronze);
  for (const x of [-.48, 2.46]) {
    building.box(x, 2.26, 1.04, .62, .37, .13, '#9eb0a0');
    for (const dx of [-.23, .22]) building.box(x + dx, 2.26, 1.12, .087, .31, .028, iron);
  }
  // Steel troughs intercept sand in front of the record vault's small windows.
  for (const x of [0, 1.68]) {
    building.box(x, 1.61, .99, 1.38, .84, .19, iron);
    building.box(x, 1.64, 1.096, 1.21, .53, .038, '#34403b');
    building.box(x, 1.17, 1.20, 1.45, .14, .43, steel);
    for (let slat = 0; slat < 5; slat++) building.box(x, 1.45 + slat * .09, 1.128, 1.14, .03, .08, bronze);
  }
  const mast = (base: number, y: number) => base * (10.9 - y) / 8.03;
  for (const x of [-2.70, 2.70]) {
    for (const z of [-2.65, -.75]) {
      building.box(x, 2.91, z, .73, .18, .69, oxide);
      building.tube(xyz(x, 2.94, z), xyz(x * .115, 10.9, -1.7 + (z + 1.7) * .21), .09, steel, .055, 6);
    }
  }
  for (const y of [3.25, 5.45, 7.62, 9.35]) {
    const r = mast(2.76, y) + .22;
    const half = .32 + r * .23;
    building.box(0, y, -1.7 + half, r * 2, .071, .065, iron);
    building.box(0, y, -1.7 - half, r * 2, .071, .065, iron);
    for (const x of [-r, r]) building.box(x, y, -1.7, .065, .07, half * 2, iron);
    if (y < 8) {
      const high = y + 1.95;
      building.tube(xyz(-r, y, -1.7 + half), xyz(mast(2.7, high) + .21, high, -1.7 + half * .76), .038, bronze, .036, 5);
      building.tube(xyz(r, y, -1.7 + half), xyz(-mast(2.7, high) - .21, high, -1.7 + half * .76), .038, bronze, .036, 5);
    }
  }
  building.box(0, 10.9, -1.7, .84, .18, .67, iron);
  building.finish();
  plate(parent, 'Archive stencil', ['ARCHIVE', 'SURFACE SURVEY'], 1.03, 2.27, 1.137, 2.31, .47);
  serviceYard(parent, 'archive');

  const lens = place(parent, 'Archive slow survey reflector', new THREE.BoxGeometry(.53, 2.15, .139), '#a9a185', 0, 10.06, -1.69);
  lens.material.metalness = .72;
  lens.material.roughness = .16;
  lens.rotation.x = -.1;
  const reflector = batch(lens, 'Segmented reflector backing and hinge');
  for (const y of [-1.04, -.52, 0, .52, 1.04]) reflector.box(0, y, -.073, .565, .061, .044, oxide);
  for (const x of [-.282, .282]) reflector.box(x, 0, -.056, .052, 2.17, .038, iron);
  reflector.finish();
  place(parent, 'Archive snapped marker', new THREE.BoxGeometry(.08, .56, .082), oxide, -3, .32, 2.05).rotation.z = .37;
  const level = openWorkbench(parent, sites.archive, .82, 2.18, 2.1);
  clipboard(parent, 'archive', .56, level, 2.14);
  const foil = place(parent, 'Field sample archive', new THREE.IcosahedronGeometry(.105, 1), '#d5ccc1', 1.40, level + .07, 2.21);
  foil.scale.set(1.5, .46, 1);
  foil.rotation.set(.32, -.2, -.4);
  foil.material.metalness = .61;
  return lens;
}

function sampler(parent: THREE.Object3D, id: 'hollow' | 'ridge') {
  const hollow = id === 'hollow';
  const x = hollow ? 4.85 : 5.15;
  const z = hollow ? 1.7 : 3.7;
  const y = atGround(sites[id], x, z);
  const post = batch(parent, hollow ? 'Black Hollow sampling stake' : 'Weathered flower plot stake');
  post.box(x, y + .48, z, .13, 1.19, .13, oxide, -.17);
  post.box(x, y + .65, z, .153, .24, .16, enamel, -.17);
  post.box(x, y + 1.065, z, .58, .08, .52, steel, -.17);
  post.finish();
  clipboard(parent, id, x - .016, y + 1.118, z + .032);
}

function intakeDial(parent: THREE.Object3D, label: string, reading: string, x: number, y: number, z: number, fraction: number) {
  const face = document.createElement('canvas');
  face.width = face.height = 96;
  const ink = face.getContext('2d')!;
  ink.scale(.75, .75);
  const angle = (point: number) => Math.PI * (.77 + 1.46 * point);
  ink.fillStyle = '#b19d70';
  ink.fillRect(0, 0, 128, 128);
  ink.beginPath();
  ink.arc(64, 64, 59, 0, Math.PI * 2);
  ink.fillStyle = '#ded0a2';
  ink.fill();
  ink.lineWidth = 3;
  ink.strokeStyle = '#695740';
  ink.stroke();
  for (let i = 0; i <= 20; i++) {
    const at = angle(i / 20);
    const radius = i % 5 ? 47 : 42;
    ink.beginPath();
    ink.moveTo(64 + Math.cos(at) * radius, 61 + Math.sin(at) * radius);
    ink.lineTo(64 + Math.cos(at) * 52, 61 + Math.sin(at) * 52);
    ink.lineWidth = i % 5 ? 1.2 : 2.6;
    ink.stroke();
  }
  ink.textAlign = 'center';
  ink.fillStyle = '#473b2d';
  ink.font = 'bold 16px monospace';
  ink.fillText(label, 64, 85);
  ink.fillText(reading, 64, 105);
  ink.beginPath();
  ink.moveTo(64, 61);
  ink.lineTo(64 + 42 * Math.cos(angle(fraction)), 61 + 42 * Math.sin(angle(fraction)));
  ink.lineWidth = 3.5;
  ink.strokeStyle = '#923e30';
  ink.stroke();
  ink.beginPath();
  ink.arc(64, 61, 6, 0, Math.PI * 2);
  ink.fillStyle = '#433c33';
  ink.fill();
  const map = new THREE.CanvasTexture(face);
  map.colorSpace = THREE.SRGBColorSpace;
  const dial = new THREE.Mesh(new THREE.CircleGeometry(.187, 24),
    new THREE.MeshStandardMaterial({ map, roughness: .77, emissive: '#81734e', emissiveIntensity: .26 }));
  dial.name = label + ' · ' + reading;
  dial.position.set(x, y, z);
  parent.add(dial);
}

function addIntake(oasis: THREE.Object3D) {
  const coast = oasis.getObjectByName('Sirocco shore')!;
  const intake = new THREE.Group();
  intake.name = 'Sirocco intake station';
  coast.add(intake);
  const origin = sites.oasis;
  const x = 27;
  const z = -5;
  const y = atGround(origin, x, z);
  const dock = batch(intake, 'Intake pump, sealed return, and worn siding');
  const darkPaint = '#302e2b';
  const mineral = '#a2a092';
  for (let i = 0; i < 9; i++) {
    const plank = x + .11 - i * .49;
    dock.box(plank, y + .045, z, .465, .07, 1.17, i % 3 === 0 ? bronze : steel);
    for (const side of [-1, 1]) {
      dock.box(plank, y + .083, z + .47 * side, .044, .011, .044, iron);
      dock.box(plank - .15, y + .082, z + .29 * side, .15, .007, .042, oxide);
    }
  }
  const housing = x - .87;
  const pipes = z - 1.53;
  dock.box(housing, y + .088, pipes, 2.37, .18, 1.23, mineral);
  dock.box(housing, y + .27, pipes, 1.99, .29, .94, iron);
  for (const dx of [-.64, .64]) {
    dock.box(housing + dx, y + .67, pipes, .88, .78, .90, jade);
    dock.box(housing + dx, y + 1.04, pipes, .91, .083, .94, iron);
    dock.box(housing + dx, y + .755, pipes + .458, .744, .46, .028, steel);
    for (let i = 0; i < 6; i++) {
      dock.box(housing + dx - .28 + i * .11, y + .47, pipes + .46, .055, .12, .018, darkPaint);
    }
    for (const dz of [-.385, .38]) {
      dock.tube(xyz(housing + dx, y + 1.05, pipes + dz), xyz(housing + dx, y + 1.108, pipes + dz), .052, bronze, .038, 6);
    }
  }
  dock.tube(xyz(housing - .64, y + 1.03, pipes + .29), xyz(housing - .64, y + 1.38, pipes + .29), .055, bronze);
  dock.tube(xyz(housing + .10, y + 1.03, pipes + .29), xyz(housing + .10, y + 1.38, pipes + .29), .055, bronze);
  dock.box(housing - .27, y + 1.38, pipes + .28, 1.12, .48, .15, iron);
  for (const dx of [-.56, .02]) {
    dock.tube(xyz(housing + dx, y + 1.395, pipes + .32), xyz(housing + dx, y + 1.395, pipes + .409), .221, bronze, .208, 24);
    dock.tube(xyz(housing + dx, y + 1.395, pipes + .42), xyz(housing + dx, y + 1.395, pipes + .438), .199, iron, .200, 24);
  }

  const discharge = [
    [x - 1.62, y + .57, pipes], [x - 2.29, y + .57, pipes], [x - 2.65, y + .41, pipes + .12],
    [x - 3.13, y + .24, pipes + .51], [x - 4.69, y + .19, pipes + .78], [x - 5.45, y + .06, pipes + .78],
  ] as const;
  const returnLine = [
    [x - 1.76, y + .36, pipes - .35], [x - 2.50, y + .36, pipes - .35], [x - 2.78, y + .32, pipes - .55],
    [x - 3.06, y + .21, pipes - .72], [x - 4.49, y + .21, pipes - .72], [x - 4.66, y + .02, pipes - .72],
  ] as const;
  for (const [path, radius, paint] of [[discharge, .174, steel], [returnLine, .106, oxide]] as const) {
    const points = path.map(point => new THREE.Vector3(...point));
    const route = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    dock.shape(new THREE.TubeGeometry(route, 30, radius, 11, false), paint);
    for (const at of [.17, .54, .78, .95]) {
      const center = route.getPointAt(at);
      const tangent = route.getTangentAt(at).multiplyScalar(.028);
      dock.tube(center.clone().sub(tangent), center.clone().add(tangent), radius + .040, iron);
    }
  }
  const sealedX = x - 2.45;
  const sealedZ = pipes - .36;
  dock.tube(xyz(sealedX - .14, y + .37, sealedZ), xyz(sealedX + .14, y + .37, sealedZ), .238, iron);
  dock.tube(xyz(sealedX - .09, y + .37, sealedZ), xyz(sealedX + .09, y + .37, sealedZ), .246, oxide);
  for (let index = 0; index < 8; index++) {
    const angle = index * Math.PI / 4;
    const boltY = y + .37 + Math.cos(angle) * .202;
    const boltZ = sealedZ + Math.sin(angle) * .202;
    dock.tube(xyz(sealedX - .165, boltY, boltZ), xyz(sealedX + .165, boltY, boltZ), .025, bronze, .024, 6);
  }
  dock.tube(xyz(sealedX, y + .49, sealedZ), xyz(sealedX, y + .78, sealedZ), .037, steel);
  dock.shape(new THREE.TorusGeometry(.175, .023, 6, 15).rotateX(Math.PI / 2).translate(sealedX, y + .78, sealedZ), oxide);
  dock.box(sealedX + .101, y + .64, sealedZ + .083, .159, .096, .047, enamel, -.11);
  dock.tube(xyz(sealedX + .035, y + .68, sealedZ + .088), xyz(sealedX - .038, y + .543, sealedZ + .14), .009, iron);
  dock.box(x - 3.81, y + .04, pipes - .68, .52, .091, .35, mineral);
  dock.box(x - 3.69, y + .058, pipes + .57, .41, .117, .40, mineral);

  // Lamp, level rod and sample table all sit inside the previous dock footprint.
  const lampX = housing + .15;
  const lampZ = pipes - .37;
  dock.tube(xyz(lampX, y + .79, lampZ), xyz(lampX, y + 2.12, lampZ), .026, steel);
  dock.tube(xyz(lampX, y + 2.12, lampZ), xyz(lampX, y + 2.12, pipes + .21), .023, iron);
  dock.tube(xyz(lampX, y + 1.998, pipes + .21), xyz(lampX, y + 2.12, pipes + .21), .15, iron, .053, 12);
  const levelX = x - 4.48;
  const levelZ = pipes + .81;
  dock.box(levelX, y + .47, levelZ, .074, 1.02, .084, iron);
  dock.box(levelX, y + .51, levelZ + .041, .136, .91, .026, enamel);
  for (let i = 0; i < 11; i++) {
    dock.box(levelX - .021, y + .14 + i * .068, levelZ + .057, i % 2 ? .047 : .077, .017, .008, darkPaint);
  }
  dock.box(levelX, y + .82, levelZ + .057, .137, .039, .012, oxide);
  dock.finish();
  intakeDial(intake, 'FLOW', '0.00', housing - .56, y + 1.395, pipes + .448, 0);
  intakeDial(intake, 'LEVEL', 'HIGH', housing + .02, y + 1.395, pipes + .448, .89);
  plate(intake, 'Sirocco intake stencil', ['C6-41 INTAKE', 'SURFACE WATER'], housing - .64, y + .81, pipes + .486, .72);
  plate(intake, 'Intact return seal', ['C6-41', 'SEALED 04:13'], sealedX, y + .54, sealedZ + .206, .43);
  const lamp = place(intake, 'Sirocco intake lamp', new THREE.CylinderGeometry(.092, .112, .036, 12), '#ffda8e',
    lampX, y + 1.989, pipes + .21);
  lamp.material.emissive.set('#fb9638');
  lamp.material.emissiveIntensity = 1.09;
  const spill = new THREE.PointLight('#ffaf62', 3.3, 4.8, 2);
  spill.position.set(lampX, y + 1.94, pipes + .23);
  intake.add(spill);
  const sight = new THREE.Object3D();
  sight.name = 'Sirocco intake readings';
  sight.position.set(housing - .22, y + 1.32, pipes + .45);
  intake.add(sight);
  const level = openWorkbench(intake, origin, x + .3, z - .8, 1.18);
  clipboard(intake, 'oasis', x + .16, level, z - .83);
  const vial = place(intake, 'Field sample oasis', new THREE.CylinderGeometry(.056, .056, .24, 12), '#74ab9b',
    x + .64, level + .105, z - .82);
  vial.material.emissive = new THREE.Color('#246056');
  vial.material.emissiveIntensity = .31;
}

function dustCue(parent: THREE.Object3D, shape: THREE.BufferGeometry, paint: string) {
  const material = new THREE.MeshBasicMaterial({
    color: paint, fog: false, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(shape, material);
  parent.add(mesh);
  return mesh;
}

function birds(parent: THREE.Object3D) {
  // Each bird has two angular, slightly raised wings and a narrow head.
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute([
    -.83, .091, .13, -.22, .025, -.22, 0, 0, .18,
    .83, .091, .13, .22, .025, -.22, 0, 0, .18,
    -.12, 0, .21, 0, .027, -.31, .12, 0, .21,
  ], 3));
  const flock = Array.from({ length: 4 }, () => dustCue(parent, shape, '#47382d'));
  flock.forEach((bird, i) => bird.scale.setScalar(.8 + i * .12));
  return flock;
}

export function createLandmarks(basin: THREE.Object3D, blossoms: ReturnType<typeof createBlossoms>) {
  const book = new Map<SiteId, THREE.Object3D>();
  const makeSite = (id: SiteId) => {
    const { x, z, name } = sites[id];
    const root = new THREE.Group();
    root.name = name;
    root.position.set(x, heightAt(x, z), z);
    basin.add(root);
    book.set(id, root);
    return root;
  };

  const pump = makeSite('pump');
  const archiveSite = makeSite('archive');
  const pumpDetail = new THREE.Group();
  const archiveDetail = new THREE.Group();
  pump.add(pumpDetail);
  archiveSite.add(archiveDetail);
  pumpHouse(pumpDetail);
  const lens = archive(archiveDetail);
  const stacks = [-1.8, 1.6].map((x, i) => dustCue(pump, new THREE.CylinderGeometry(.26, .51, 15.7 - i * 1.8, 7)
    .translate(x, 8.84 - i * .9, i ? -2.45 : -2.8), '#846754'));
  const reflection = dustCue(archiveSite, new THREE.PlaneGeometry(.63, 2.85).translate(0, 10.05, -1.61), '#fff2cd');
  const reflectorMast = dustCue(archiveSite, new THREE.CylinderGeometry(.07, .16, 10.9, 5).translate(0, 5.45, -1.7), '#927e6e');

  for (const id of wormIds) makeSite(id);
  const hollow = book.get('hollow')!;
  const hollowPin = new THREE.Group();
  hollow.add(hollowPin);
  sampler(hollowPin, 'hollow');
  const birdFlight = new THREE.Group();
  birdFlight.name = 'Circling desert birds';
  basin.add(birdFlight);
  const flock = birds(birdFlight);
  const birdSites = ['hollow', 'ridge', 'greenhouse', 'oasis'] as const;
  let retreat = 0, lastFlight = 0;
  let lastBirdSite: SiteId | undefined;
  flowerIds.forEach((id, index) => book.set(id, blossoms.mesh.children[index]));
  const plotCard = new THREE.Group();
  // Flower roots are at absolute height, unlike the worm and building roots.
  const ridge = book.get('ridge')!;
  plotCard.position.y = heightAt(ridge.position.x, ridge.position.z);
  ridge.add(plotCard);
  sampler(plotCard, 'ridge');
  const oasis = basin.getObjectByName('Sirocco oasis and moored survey airship')!;
  book.set('oasis', oasis);
  addIntake(oasis);

  const tools = { batch, plate, openWorkbench, clipboard, atGround };
  const perimeter = (['greenhouse', 'relay', 'watchtower'] as const).map((id: PerimeterId) => {
    const root = makeSite(id);
    const update = buildPerimeterSite(id, root, sites[id], tools);
    return { id, update };
  });

  const tower = book.get('watchtower')!;
  const lightLenses = tower.getObjectByName('Pale floodlight reflectors') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  const towerGlow = signalLights(tower, 'Watchtower inward floodlight glow', [[-1.51, 7.03, -4.12], [1.51, 7.03, -4.12]], [1, .65, .22], .81);
  const towerBeam = dustyLampBeam(tower, 'Watchtower light aimed into the yard',
    new THREE.Vector3(.15, 7.04, -4.05), new THREE.Vector3(.15, -.77, -22), 4.2);

  const lab = buildLab(makeSite('lab'));
  const roamer = createAutomaticWalker(basin);
  const updateFossil = createBuriedFossil(basin);
  function updateRoamer(pose: Point, storm: number, log: FieldLog, reduced: boolean, hour: number, clearScene: boolean) {
    roamer.update(log.journeySeconds ?? 0, log.chapter?.layout?.seed ?? 0, pose, storm, reduced, undefined, hour,
      clearScene && !log.grafted);
  }

  let colony: ReturnType<typeof createWormBed> | undefined;
  let activeColony: SiteId | undefined;
  const distance = (pose: Point, id: SiteId) => Math.hypot(pose.x - sites[id].x, pose.z - sites[id].z);

  function updateStructure(pose: Point, id: 'pump' | 'archive', detail: THREE.Object3D, storm: number, range: number) {
    const gap = distance(pose, id);
    detail.visible = gap < 66;
    const silhouette = (1 - THREE.MathUtils.smoothstep(gap, 68, range))
      * (1 - THREE.MathUtils.smoothstep(storm * gap, 10, 100));
    return detail.visible ? 0 : silhouette;
  }

  return {
    roamer: roamer.walker,
    updateRoamer,
    target: (id: SiteId) => book.get(id),
    update(pose: Point, time: number, storm: number, log: FieldLog, reduced = false, pedestrian?: Point, hour = 15.5, clearScene = true) {
      updateFossil(pose, storm);
      roamer.update(log.journeySeconds ?? 0, log.chapter?.layout?.seed ?? 0, pose, storm, reduced, pedestrian, hour,
        clearScene && !log.grafted);
      const darkness = duskWeight(hour);
      const shade = updateStructure(pose, 'pump', pumpDetail, storm, 240);
      for (const stack of stacks) {
        stack.visible = shade > .015;
        stack.material.opacity = shade * .77;
      }
      const glint = updateStructure(pose, 'archive', archiveDetail, storm, 205);
      reflection.visible = reflectorMast.visible = glint > .015;
      const angle = reduced ? .4 : time * .028;
      const sunward = .32 + .68 * Math.pow(.5 + Math.cos(angle * 3) * .5, 6);
      lens.rotation.y = angle;
      reflection.rotation.y = angle * 3;
      reflection.material.opacity = glint * sunward;
      reflectorMast.material.opacity = glint * .59;

      hollowPin.visible = distance(pose, 'hollow') < 66;
      const observer = pedestrian ?? pose;
      let nearestBirdSite: SiteId = 'hollow';
      let flockDistance = Infinity;
      for (const id of birdSites) {
        const gap = distance(observer, id);
        if (gap < flockDistance) {
          nearestBirdSite = id;
          flockDistance = gap;
        }
      }
      const birdsAt = sites[nearestBirdSite];
      if (nearestBirdSite !== lastBirdSite) {
        lastBirdSite = nearestBirdSite;
        birdFlight.position.set(birdsAt.x, heightAt(birdsAt.x, birdsAt.z), birdsAt.z);
        retreat = 0;
      }
      const dt = Math.min(.2, Math.max(0, time - lastFlight));
      lastFlight = time;
      const startled = !reduced && flockDistance < (log.grafted ? 55 : 19);
      retreat += ((startled ? 1 : 0) - retreat) * Math.min(1, dt * (startled ? .8 : .22));
      const circling = (1 - THREE.MathUtils.smoothstep(flockDistance, 95, 200)) * (1 - storm)
        * (1 - darkness * .92) * (1 - retreat * (log.grafted ? 1 : .58));
      birdFlight.visible = circling > .05;
      if (birdFlight.visible) {
        const dx = birdsAt.x - observer.x, dz = birdsAt.z - observer.z;
        const flee = retreat * 23 / Math.max(flockDistance, 1);
        for (let i = 0; i < flock.length; i++) {
          const bird = flock[i];
          bird.material.opacity = circling * .79;
          const azimuth = .98 * i + (reduced ? .5 : time * (.26 + .15 * retreat));
          const radius = 6.7 + i * 2.3 + retreat * (9 + 4 * i);
          bird.position.set(Math.cos(azimuth) * radius + dx * flee,
            9 + i * .9 + .32 * Math.cos(azimuth * 2) + retreat * 8,
            Math.sin(azimuth) * radius + dz * flee);
          bird.rotation.set(.05, -azimuth, reduced ? .18 : Math.sin(time * (1.3 + retreat * 1.7) + i) * .30);
        }
      }

      for (const { id, update } of perimeter) update(distance(pose, id), storm);
      const towerRange = distance(pose, 'watchtower');
      const towerLight = darkness * lampPulse(time, reduced) * (1 - storm * .75);
      towerGlow(towerLight * (1 - THREE.MathUtils.smoothstep(towerRange, 104, 204)));
      towerBeam(towerLight * .29 * (1 - THREE.MathUtils.smoothstep(towerRange, 35, 81)));
      lightLenses.material.color.setRGB(.86 + .14 * towerLight, .71 + .14 * towerLight, .39 + .23 * towerLight);

      lab.update(distance(pose, 'lab'), pedestrian ? distance(pedestrian, 'lab') : Infinity, time, reduced);
      blossoms.update(pose.x, pose.z, log);

      const nearest = nearestWell(pose.x, pose.z, 'worm');
      const visible = distance(pose, nearest) < 62;
      if (visible) {
        if (!colony) colony = createWormBed(sites[nearest]);
        else if (activeColony !== nearest) colony.setCenter(sites[nearest]);
        if (activeColony !== nearest) {
          colony.mesh.position.set(0, 0, 0);
          book.get(nearest)!.add(colony.mesh);
          activeColony = nearest;
        }
        const remnant = !!log.chapter?.harvests?.[nearest] && !log.samples?.includes('worm');
        colony.update(time, reduced, growth(log, nearest), remnant);
      }
      if (colony) colony.mesh.visible = visible;
    },
  };
}
