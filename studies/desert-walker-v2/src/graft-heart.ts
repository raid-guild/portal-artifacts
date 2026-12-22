import { dubDelay } from './graft-pulse';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeCabAtlases } from './cab-textures';
import { DetailBatch } from './exterior';
import { addInterior } from './interior';

type Point = [number, number, number];
const TAU = Math.PI * 2;
const point = (p: Point) => new THREE.Vector3(...p);
const { lerp } = THREE.MathUtils;
const axisX = new THREE.Vector3(1, 0, 0);

function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Draw parallel myofibers, bruising, branching capillaries and stippled highlights
// into one repeatable skin. The sculpt adds the larger grooves and ridges.
function heartSkin(low: boolean) {
  const size = low ? 384 : 768;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d')!;
  const random = randomSource(71623);
  const pixels = context.createImageData(size, size);
  for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
    const u = col / size * TAU;
    const v = row / size * Math.PI;
    const bunch = Math.sin(u * 7 - v * 9 + .65 * Math.cos(u * 5 + v * 4));
    const fiber = Math.sin(u * 43 - v * 66 + 1.6 * bunch + Math.sin(v * 17 + u * 12));
    const wide = 17 * Math.sin(u * 4 + Math.sin(v * 6)) * Math.sin(v * 5)
      + 15 * Math.sin(u * 3 - .8 * Math.cos(v * 7));
    const grain = (random() - .5) * 25;
    const color = wide + bunch * 7 + fiber * 5 + grain;
    const i = 4 * (row * size + col);
    pixels.data[i] = 140 + color;
    pixels.data[i + 1] = 66 + color * .71;
    pixels.data[i + 2] = 79 + color * .71;
    pixels.data[i + 3] = 255;
  }
  context.putImageData(pixels, 0, 0);
  context.scale(size, size);
  context.lineCap = 'round';

  const capillary = (x: number, y: number, reach: number, offset: number, width: number, pale: boolean) => {
    context.beginPath();
    context.moveTo(x + offset, y);
    for (let i = 1; i <= 10; i++) {
      x += (random() - .44) * reach * .26;
      y += reach / 10;
      context.lineTo(x + offset, y);
    }
    context.strokeStyle = pale ? 'rgba(232,175,153,.37)' : 'rgba(55,19,48,.57)';
    context.lineWidth = width;
    context.stroke();
    return [x, y];
  };
  for (let i = 0; i < (low ? 92 : 180); i++) {
    const x = random(), y = random();
    const [ex, ey] = capillary(x, y, .03 + .14 * random(), 0, .0007 + random() * .0011, i % 3 === 0);
    capillary(ex, ey, .014 + .034 * random(), .004, .00085, i % 2 === 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

function ventricleSurface(u: number, v: number, lift = 0): Point {
  // Narrow apical tip, broad uneven shoulders and a groove dividing the chambers.
  const a = u * TAU;
  const radial = Math.pow(Math.sin(v * Math.PI), .58) * (1.13 - v * .57);
  const ribbing = 1 + .08 * Math.sin(3 * a - v * 2.7)
    + .046 * Math.cos(7 * a + v * 9) + .019 * Math.sin(15 * a - v * 20);
  const groove = .146 * Math.exp(-Math.pow(Math.sin(a - .49 + v * 1.12) * 8, 2));
  const r = radial * ribbing - radial * groove;
  return [
    -(r * .456 + lift) * Math.cos(a) + .21 * v * v - .06 * Math.sin(5.2 * v),
    .73 - v * 1.46 + .077 * radial * Math.sin(a + .063),
    (r * .628 + lift) * Math.sin(a) - .252 * v * v,
  ];
}

function ventricleMesh(low: boolean, material: THREE.MeshPhysicalMaterial) {
  const columns = low ? 42 : 76;
  const rows = low ? 30 : 56;
  const positions = [], uv = [], indices = [];
  for (let row = 0; row <= rows; row++) for (let col = 0; col <= columns; col++) {
    const u = col / columns, v = row / rows;
    positions.push(...ventricleSurface(u, v));
    uv.push(u, 1 - v);
    if (row < rows && col < columns) {
      const i = row * (columns + 1) + col;
      indices.push(i, i + columns + 1, i + 1, i + columns + 1, i + columns + 2, i + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

function surfaceVeins(group: THREE.Group, low: boolean) {
  const coat = new THREE.MeshStandardMaterial({
    color: 0xf0c7aa, vertexColors: true, roughness: .48, emissive: 0xa43636, emissiveIntensity: .10,
  });
  const vessels = new DetailBatch(coat);
  const random = randomSource(224158);
  const dark = [0x503441, 0x672e3b, 0x7e4c53, 0xab6f65];
  const highlights = [0xad7468, 0xb6766b, 0x67485d, 0xce937b];
  for (let i = 0; i < (low ? 12 : 20); i++) {
    const root = i / (low ? 12 : 20) + (random() - .5) * .03;
    const start = .12 + random() * .19;
    const end = .64 + random() * .26;
    const drift = (random() - .5) * .21;
    const route = (t: number, off = .013) =>
      ventricleSurface(root + t * drift + Math.sin(t * 4.7 + i * 1.18) * .023, lerp(start, end, t), off);
    const points = Array.from({ length: 17 }, (_, n) => {
      const p = route(n / 16);
      p[1] += Math.sin(n * .85 + i) * .013;
      p[2] += Math.sin(n * .56 - i) * .009;
      return p;
    });
    const radius = .008 + random() * .011;
    vessels.tube(points, radius, dark[i % 4], 28);
    vessels.tube(points.map((p, n) => [p[0] - .004, p[1], p[2] + (n % 4 < 2 ? .001 : .004)]),
      radius * .33, highlights[i % 4], 24);
    for (let branch = 0; branch < 3; branch++) {
      const t = .22 + branch * .22;
      const from = root + t * drift + Math.sin(t * 4.7 + i * 1.18) * .023;
      const y = lerp(start, end, t);
      const direction = branch % 2 === 0 ? 1 : -1;
      const branchPoints = Array.from({ length: 7 }, (_, n) =>
        ventricleSurface(from + direction * n * .006, y + n * (.016 + Math.sin(n + i) * .003), .008));
      vessels.tube(branchPoints, .0035 + radius * .24, highlights[(i + branch) % 4], 13);
    }
  }
  vessels.mount(group, 'Epicardial vessels');
  return coat;
}

function graftVessels(scene: THREE.Scene, center: THREE.Vector3, low: boolean) {
  const wet = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .53, emissive: 0x511f2b, emissiveIntensity: .16,
  });
  const metal = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .47, metalness: .37,
  });
  const tissue = new DetailBatch(wet);
  const fittings = new DetailBatch(metal);
  const rootShapes: { points: Point[]; girth: number; tone: number }[] = [
    { points: [[0, .54, -.18], [-.20, .82, -.25], [-.57, .89, -.35], [-1.24, .69, -.65], [-1.95, .68, -.71]], girth: .092, tone: 0x91515b },
    { points: [[-.13, .50, .21], [-.23, .79, .53], [-.35, .74, .71], [-1.20, .65, .74], [-1.86, .62, .73]], girth: .106, tone: 0x83454d },
    { points: [[.12, .24, .43], [-.28, .29, .61], [-.14, .11, .86], [.25, -.09, 1.027]], girth: .075, tone: 0x9a5d6c },
    { points: [[.16, .45, -.37], [.45, .69, -.47], [.82, .65, -.71], [1.14, .16, -1.056]], girth: .088, tone: 0x804350 },
    { points: [[.15, .52, .12], [.44, .87, .04], [.78, .88, .28], [1.18, .74, .56], [1.85, .65, .70]], girth: .122, tone: 0x90505a },
    { points: [[.12, -.67, -.18], [.18, -.83, -.24], [-.16, -.925, -.12], [-.67, -.936, -.31], [-1.75, -.951, -.49]], girth: .038, tone: 0x773741 },
    { points: [[.14, -.58, -.18], [.34, -.84, -.20], [.81, -.915, .045], [1.32, -.94, .259], [2.01, -.95, .23]], girth: .026, tone: 0x863d4e },
    { points: [[-.31, .49, .14], [-.56, .55, .11], [-.84, .69, .08], [-1.28, 1.027, -.04]], girth: .057, tone: 0x683b49 },
  ];
  const random = randomSource(904329);
  for (const { points, girth, tone } of rootShapes) {
    const path = new THREE.CatmullRomCurve3(points.map(point).map(p => p.add(center)), false, 'centripetal');
    const count = low ? 28 : 48;
    const skin = new THREE.TubeGeometry(path, count, girth, low ? 8 : 13);
    const vertex = skin.getAttribute('position');
    const radial = low ? 8 : 13;
    for (let i = 0; i <= count; i++) {
      const base = path.getPointAt(i / count);
      const v = new THREE.Vector3();
      for (let j = 0; j <= radial; j++) {
        const k = i * (radial + 1) + j;
        const flare = 1 + .14 * Math.sin(j / radial * TAU * 3 + i * .54)
          + .08 * Math.cos(i * .88 + j / radial * TAU * 2);
        const thinning = (1 - .35 * i / count) * (1 - .85 * THREE.MathUtils.smoothstep(i / count, .94, 1));
        v.fromBufferAttribute(vertex, k).sub(base).multiplyScalar(flare * thinning).add(base);
        vertex.setXYZ(k, v.x, v.y, v.z);
      }
    }
    skin.computeVertexNormals();
    tissue.add(skin, tone, new THREE.Vector3());
    const segment = new THREE.Vector3();
    const axial = new THREE.Vector3();
    const circumferential = new THREE.Vector3();
    const rootSamples = path.getSpacedPoints(31);
    for (let i = 0; i < (low ? 6 : 10); i++) {
      const spin = i * TAU / (low ? 6 : 10);
      const start = Math.floor(random() * 9);
      const finish = 31 - Math.floor(random() * 7);
      const strand = rootSamples.slice(start, finish).map((p, j): Point => {
        const k = j + start;
        path.getTangentAt(k / 31, axial);
        segment.crossVectors(axial, Math.abs(axial.y) > .9 ? axisX : new THREE.Vector3(0, 1, 0)).normalize();
        circumferential.crossVectors(axial, segment).normalize();
        const offset = spin + k * .11 + Math.sin(k * .64 + i) * .12;
        const radius = girth * (1.013 - .34 * k / 31 + .055 * Math.sin(i * 8 + k * .8));
        return p.clone().addScaledVector(segment, radius * Math.cos(offset))
          .addScaledVector(circumferential, radius * Math.sin(offset)).toArray();
      });
      tissue.tube(strand, girth * (.027 + random() * .057), i % 2 ? 0xba7a80 : 0x65384e, 22);
    }
    if (girth > .05) {
      const end = path.getPointAt(.98);
      const tangent = path.getTangentAt(.98);
      fittings.cylinder(end, tangent, girth * .91, .055, 0x9c7252, 12);
      fittings.cylinder(end.clone().addScaledVector(tangent, -.043), tangent, girth * 1.02, .023, 0xb88a57, 10);
      fittings.cylinder(end.clone().addScaledVector(tangent, .047), tangent, girth * .84, .025, 0x5e4342, 10);
    }
  }

  // Dry capillaries spread across the deck and cling to the upholstered bunk.
  const reach = low ? 17 : 31;
  for (let i = 0; i < reach; i++) {
    const a = random() * TAU;
    const r = .22 + random() * .72;
    const endX = center.x + Math.cos(a) * r * 2.2;
    const endZ = Math.sin(a) * r * .84 - .15;
    const points: Point[] = [[center.x + .17, 2.682, center.z - .18], [
      center.x + .13 + Math.cos(a) * r * .79, 2.679, endZ * .58,
    ], [endX - .092 * Math.sin(i), 2.685, endZ * .78], [endX, 2.684, endZ]];
    tissue.tube(points, .003 + random() * .005, i % 3 ? 0x66414e : 0x965a62, 12);
  }
  const vascular = tissue.mount(scene, 'Arteries and feet of the graft');
  const surface = vascular.geometry.getAttribute('position');
  const pigment = vascular.geometry.getAttribute('color');
  for (let i = 0; i < surface.count; i++) {
    const [x, y, z] = [surface.getX(i), surface.getY(i), surface.getZ(i)];
    const streak = Math.sin(x * 31 + y * 29 + Math.cos(z * 19) * 1.37) * .085;
    const broad = .89 + .15 * Math.cos(x * 5 - y * 3.7 + z * 19);
    const variation = broad + streak + .082 * Math.sin(z * 62 + x * 19 + 3 * Math.sin(y * 11));
    pigment.setXYZ(i, pigment.getX(i) * variation, pigment.getY(i) * variation, pigment.getZ(i) * variation);
  }
  fittings.mount(scene, 'Artery unions');
  return wet;
}

function graftHatch(scene: THREE.Scene) {
  const finish = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .91, metalness: .12 });
  const hatch = new DetailBatch(finish);
  const ribs = 19;
  const curve = (row: number, inset = 0): Point => {
    const y = lerp(2.60, 4.064, row / ribs);
    return [-.31, y, -.039 - (1.139 - inset) * Math.sqrt(1 - ((y - 3.5) / 1.152) ** 2)];
  };
  const positions = [];
  const triangles = [];
  for (let i = 0; i <= ribs; i++) {
    const [, y, z] = curve(i, .004);
    positions.push(-.612, y, z, .017, y, z);
    if (i < ribs) {
      const a = i * 2;
      triangles.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const sheet = new THREE.BufferGeometry();
  sheet.setIndex(triangles);
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  sheet.computeVertexNormals();
  hatch.add(sheet, 0x593c36, new THREE.Vector3());
  for (const x of [-.605, -.017]) {
    hatch.tube(Array.from({ length: 13 }, (_, i): Point => {
      const [, y, z] = curve(i / 12 * ribs, .022);
      return [x, y, z + .018];
    }), .033, 0x775443, 22);
  }
  for (const row of [1, 6, 11, 16, 19]) {
    const [, y, z] = curve(row, .022);
    hatch.rod([-.591, y, z + .018], [-.025, y, z + .018], .016, 0x664a3f, 7);
  }
  const [, y, z] = curve(10, .036);
  hatch.box([-.262, y, z + .043], [.18, .10, .067], 0x967056);
  hatch.add(new THREE.TorusGeometry(.071, .012, 7, 18), 0xa07156, new THREE.Vector3(-.26, y, z + .086));
  for (let i = 0; i < 5; i++) {
    const angle = i * TAU / 5;
    hatch.rod([-.26, y, z + .085], [-.26 + Math.cos(angle) * .069, y + Math.sin(angle) * .069, z + .085],
      .009, 0x805b49, 5);
  }
  hatch.mount(scene, 'Sealed side hatch');
}

function cribDetails(scene: THREE.Scene) {
  const stock = new DetailBatch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .66, metalness: .22 }));
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xa8b4a9, metalness: .17, roughness: .24, transparent: true, opacity: .27, depthWrite: false,
  });
  const cylinder = (p: Point, radius: number, height: number, tint: number) =>
    stock.cylinder(point(p), new THREE.Vector3(0, 1, 0), radius, height, tint, 14);
  const stoolX = -.91, jarZ = -.91;
  stock.box([-.71, 3.21, jarZ], [.64, .04, .182], 0x745040);
  for (let i = 0; i < 3; i++) {
    const x = stoolX + i * .18, r = i === 1 ? .068 : .046;
    const height = i === 1 ? .20 : .143;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .92, height, 20, 1, true), glass);
    body.position.set(x, 3.226 + height * .5, jarZ);
    scene.add(body);
    cylinder([x, 3.223 + height, jarZ], r * 1.07, .024, 0x9e7948);
    cylinder([x, 3.234, jarZ], r * .99, .015, 0x59564c);
    if (i !== 1) continue;
    stock.tube([[x, 3.243, jarZ], [x - .014, 3.30, jarZ - .009], [x, 3.366, jarZ]], .006, 0x555c42, 8);
    for (let j = 0; j < 6; j++) {
      const a = j / 6 * TAU;
      const petal = new THREE.SphereGeometry(.023, 9, 7).scale(1, .38, .58);
      petal.rotateY(-a);
      stock.add(petal, [0x9f3434, 0xb94a36, 0x7c292e][j % 3], point([
        x + .021 * Math.cos(a), 3.368 + (j % 2) * .006, jarZ + .021 * Math.sin(a),
      ]));
    }
    cylinder([x, 3.368, jarZ], .016, .015, 0x432a25);
  }
  // Survey goggles on the berth and a pair of boots at its foot.
  const bootX = .47;
  function bootShape(width: number, height: number, depth: number, radius: number) {
    const geometry = new RoundedBoxGeometry(width, height, depth, 2, radius);
    geometry.setIndex(Array.from({ length: geometry.getAttribute("position").count }, (_, i) => i));
    return geometry;
  }
  for (const z of [.37, .49]) {
    stock.add(bootShape(.19, .078, .090, .024), 0x4e3830, point([bootX, 2.706, z]));
    stock.add(bootShape(.107, .143, .079, .02), 0x705343, point([bootX + .047, 2.777, z]));
    stock.box([bootX, 2.678, z], [.19, .025, .094], 0x362d29);
    for (let i = 0; i < 3; i++) {
      stock.rod([bootX - .016 + i * .015, 2.751 + i * .008, z - .023],
        [bootX - .008 + i * .015, 2.751 + i * .008, z + .023], .0024, 0xb39472, 5);
    }
  }
  const rim = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2.7, 0, -.26));
  for (const z of [.57, .667]) {
    stock.add(new THREE.TorusGeometry(.039, .008, 8, 20), 0xb49366, point([1.19, 3.019, z]), rim);
    stock.add(new THREE.CircleGeometry(.033, 19), 0x413c33, point([1.19, 3.019, z]), rim);
  }
  stock.tube([[1.194, 3.015, .542], [1.289, 2.993, .556], [1.306, 2.981, .658], [1.194, 3.015, .697]],
    .007, 0x43342c, 14);

  stock.mount(scene, 'Flower jar, boots and survey goggles');
}

function windowLandscape(scene: THREE.Scene, low: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = low ? 512 : 1024;
  canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.scale(canvas.width / 1024, 1);
  const sky = c.createLinearGradient(0, 0, 0, 234);
  sky.addColorStop(0, '#d5947a');
  sky.addColorStop(.57, '#f6bb90');
  sky.addColorStop(.67, '#efd1a3');
  sky.addColorStop(1, '#a56c59');
  c.fillStyle = sky;
  c.fillRect(0, 0, 1024, 256);
  const random = randomSource(22340);
  for (let layer = 0; layer < 4; layer++) {
    let x = -40, y = 0;
    c.beginPath();
    c.moveTo(0, 256);
    for (let i = 0; i < 17; i++) {
      y = 141 + layer * 19 - (11 + (layer === 0 ? 27 : 4) * random()) * random();
      c.lineTo(x, y + 16);
      c.lineTo(x + 13 * random(), y - 3);
      c.lineTo(x + 23 + random() * 26, y - 5);
      c.lineTo(x + 51, y + 18);
      x += 44 + random() * 43;
    }
    c.lineTo(1024, 256);
    c.closePath();
    c.fillStyle = ['#988083', '#af8c83', '#c39378', '#cd9b73'][layer];
    c.fill();
  }
  for (let i = 0; i < 130; i++) {
    c.fillStyle = i % 3 ? '#82584d28' : '#ffe0a935';
    c.fillRect(random() * 1024, 185 + random() * 71, 17 + random() * 91, 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
  const geometry = new THREE.PlaneGeometry(15, 4.85);
  for (const side of [-1, 1]) {
    const landscape = new THREE.Mesh(geometry, material);
    landscape.position.set(2.2, 3.85, side * 2.24);
    scene.add(landscape);
  }
  return texture;
}

function crtDisplay(scene: THREE.Scene) {
  // The scan trace is drawn in glass coordinates and is timed by the same input
  // phase as the ventricle. One buffer is reused throughout the session.
  const consoleHousing = new DetailBatch(new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .64, metalness: .23,
  }));
  const faceX = 1.63, y = 3.56, z = .587;
  consoleHousing.box([faceX + .12, y, z], [.22, .335, .42], 0x4a3a34);
  consoleHousing.box([faceX + .035, y, z], [.054, .31, .396], 0xa28364);
  for (const dy of [-.127, .127]) for (const dz of [-.172, .172]) {
    consoleHousing.cylinder(point([faceX + .004, y + dy, z + dz]), axisX, .012, .015, 0xbb9d78, 8);
  }
  consoleHousing.tube([[faceX + .15, y - .14, z], [faceX + .30, y - .235, z + .05],
    [faceX + .43, y - .23, z + .13], [2.40, y + .20, z + .11]], .017, 0x2d2829, 18);
  consoleHousing.mount(scene, 'Cabin signal repeater');
  const backing = new THREE.Mesh(new THREE.PlaneGeometry(.320, .225),
    new THREE.MeshBasicMaterial({ color: 0x1b2721 }));
  backing.rotation.y = -Math.PI / 2;
  backing.position.set(faceX + .003, y, z);
  scene.add(backing);
  const grid: number[] = [];
  for (let i = 0; i <= 10; i++) {
    const x = (i / 10 - .5) * .279;
    grid.push(x, -.093, 0, x, .093, 0);
  }
  for (let i = 0; i <= 4; i++) {
    const y = (i / 4 - .5) * .186;
    grid.push(-.1395, y, 0, .1395, y, 0);
  }
  const gridGeometry = new THREE.BufferGeometry();
  gridGeometry.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
  const lines = new THREE.LineSegments(gridGeometry, new THREE.LineBasicMaterial({ color: 0x334238 }));
  lines.position.z = .002;
  backing.add(lines);
  const samples = new Float32Array(110 * 3);
  const signal = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(samples, 3).setUsage(THREE.DynamicDrawUsage);
  signal.setAttribute('position', position);
  const ink = new THREE.LineBasicMaterial({ color: 0x94cf78 });
  const trace = new THREE.Line(signal, ink);
  trace.frustumCulled = false;
  backing.add(trace);
  const bump = (p: number, t: number, w: number) => Math.exp(-((p - t) ** 2) / (w * w));
  return (phase: number, charge: number) => {
    for (let i = 0; i < position.count; i++) {
      const u = i / (position.count - 1);
      const t = (1 + phase - (1 - u) * 1.35) % 1;
      const y = (.022 * bump(t, .78, .047) - .027 * bump(t, .91, .025) + .11 * bump(t, .988, .029)
        - .057 * bump(t, .045, .034) + .034 * bump(t, .23, .068)) * (1 + charge * .17);
      position.setXYZ(i, -.14 + u * .28, y * .69 - .006, .005);
    }
    position.needsUpdate = true;
  };
}

export function createGraftHeart(low: boolean) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1d1320);
  const cabin = new THREE.Group();
  // Reuse the real Walker's panels, slits, deck grates, berth and rear monitor.
  const atlas = makeCabAtlases().skin;
  const atlasMarker = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map: atlas }));
  atlasMarker.name = 'Salt-scoured finish atlas';
  cabin.add(atlasMarker);
  scene.add(cabin);
  const { lights: stockLights } = addInterior(cabin);
  cabin.remove(atlasMarker);
  atlasMarker.material.dispose();
  atlasMarker.geometry.dispose();
  for (const lamp of stockLights) lamp.intensity *= .46;

  const sky = new THREE.HemisphereLight(0xf2b899, 0x52344d, 1.22);
  const soft = new THREE.PointLight(0xffae79, 5.25, 5.3, 2);
  soft.position.set(-2.31, 3.52, .23);
  const edge = new THREE.PointLight(0xd794b7, 2.05, 5, 2);
  edge.position.set(.61, 4.05, -.50);
  const warm = new THREE.PointLight(0xff925c, 1.95, 3.25, 2);
  warm.position.set(-.60, 3.50, .49);
  scene.add(sky, soft, edge, warm);
  windowLandscape(scene, low);

  const center = new THREE.Vector3(-.14, 3.62, -.225);
  const heart = new THREE.Group();
  heart.name = 'Main chambers';
  heart.position.copy(center);
  scene.add(heart);
  const skin = heartSkin(low);
  const muscle = new THREE.MeshPhysicalMaterial({
    map: skin, bumpMap: skin, bumpScale: .038, color: 0xbd8d98,
    roughness: .54, metalness: .02, clearcoat: .32, clearcoatRoughness: .49,
    emissive: 0x9c323e, emissiveIntensity: .12,
  });
  heart.add(ventricleMesh(low, muscle));
  const glow = muscle.clone();
  glow.color.setHex(0xd18b70);
  glow.emissive.setHex(0xd85c41);
  glow.emissiveIntensity = .15;
  const atria: THREE.Mesh[] = [];
  for (const [position, scale, angle, lit] of [
    [[.038, .455, -.278], [.355, .344, .354], .19, false],
    [[-.005, .385, .267], [.283, .353, .319], -.32, true],
    [[.196, .305, -.332], [.27, .29, .25], -.14, false],
    [[-.233, .409, -.012], [.265, .23, .21], .21, false],
  ] as const) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, low ? 28 : 44, low ? 18 : 29), lit ? glow : muscle);
    const verts = mesh.geometry.getAttribute('position');
    for (let i = 0; i < verts.count; i++) {
      const x = verts.getX(i), y = verts.getY(i), z = verts.getZ(i);
      const radius = 1 + .025 * Math.sin(x * 10 + y * 9) * Math.cos(z * 7 + y * 7)
        + .018 * Math.sin(z * 12 + x * 9);
      verts.setXYZ(i, x * radius, y * radius, z * radius);
    }
    mesh.geometry.computeVertexNormals();
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.rotation.x = angle;
    heart.add(mesh);
    atria.push(mesh);
  }

  const network = surfaceVeins(heart, low);
  const roots = graftVessels(scene, center, low);
  graftHatch(scene);
  cribDetails(scene);
  const trace = crtDisplay(scene);

  const gauge = new THREE.Group();
  gauge.position.set(-.53, 4.21, .429);
  scene.add(gauge);
  const gaugeBody = new DetailBatch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .53, metalness: .40 }));
  gaugeBody.cylinder(new THREE.Vector3(), axisX, .104, .058, 0x82593d, 30);
  gaugeBody.cylinder(new THREE.Vector3(-.034, 0, 0), axisX, .096, .026, 0xcc9260, 30);
  gaugeBody.cylinder(new THREE.Vector3(-.049, 0, 0), axisX, .078, .013, 0xd1b285, 30);
  for (let i = 0; i < 9; i++) {
    const a = -.77 - i * .413;
    gaugeBody.rod([-.058, Math.cos(a) * .067, Math.sin(a) * .067],
      [-.058, Math.cos(a) * .074, Math.sin(a) * .074], .003, 0x6c5240, 4);
  }
  gaugeBody.tube([[.01, -.095, 0], [.027, -.163, .011], [.04, -.204, -.069]], .019, 0xa06948, 14);
  gaugeBody.mount(gauge, 'Brass artery pressure gauge');
  const needle = new THREE.Mesh(new THREE.BoxGeometry(.009, .049, .009),
    new THREE.MeshBasicMaterial({ color: 0x643530 }));
  needle.geometry.translate(-.060, .023, 0);
  gauge.add(needle);

  const dustCount = low ? 37 : 84;
  const dust = new THREE.BufferGeometry();
  const specks = new THREE.BufferAttribute(new Float32Array(dustCount * 3), 3).setUsage(THREE.DynamicDrawUsage);
  dust.setAttribute('position', specks);
  const mote = new THREE.Points(dust, new THREE.PointsMaterial({
    color: 0xf2ac84, size: .009, transparent: true, opacity: .4, depthWrite: false,
  }));
  mote.frustumCulled = false;
  scene.add(mote);
  const random = randomSource(62533);
  const drift = Array.from({ length: dustCount }, () => [random() * 4.22, random() * 1.51, random() * 1.88]);

  const camera = new THREE.PerspectiveCamera(56, 1, .045, 36);
  const look = new THREE.Vector3();
  function update(time: number, phase: number, charge: number, hit: number, surge: number, aspect: number, bpm = 68, perfectSync = false) {
    const tension = Math.exp(-Math.min(phase + .02, 1.02 - phase) * 18);
    const sinceDub = phase * 60 / bpm - dubDelay(bpm);
    const kick = .46 * Math.exp(-Math.abs(sinceDub) * (sinceDub < 0 ? 48 : 23));
    const pressure = Math.min(1, tension + kick + hit * .44);
    const breathing = Math.sin(time * 1.22);
    heart.scale.set(1 + pressure * (.093 + charge * .036), 1 - pressure * .054, 1 + pressure * (.101 + surge * .045));
    heart.position.y = center.y - pressure * .018;
    heart.rotation.x = -.06 + breathing * .018;
    heart.rotation.z = pressure * .022;
    atria[1].rotation.x = -.32 - pressure * .084;
    muscle.emissiveIntensity = .075 + pressure * (.06 + charge * .15) + surge * .24;
    const syncLight = perfectSync ? hit : 0;
    network.emissiveIntensity = .10 + pressure * .22 + charge * .24 + hit * .36 + surge * .34 + syncLight * .65;
    glow.emissiveIntensity = .17 + pressure * (.3 + charge * .44) + surge * .54;
    roots.emissiveIntensity = .16 + pressure * (.23 + charge * .15) + surge * .44 + hit * charge * .15 + syncLight * .35;
    warm.intensity = 1.75 + pressure * (.38 + .8 * charge) + surge * 1.4;
    for (const lamp of stockLights) lamp.intensity = 1.47 - pressure * (.22 + charge * .25);
    needle.rotation.x = -.72 + pressure * 1.91 + charge * .44;
    trace(phase, charge);
    const motesSpeed = time * (.083 + .042 * surge);
    for (let i = 0; i < dustCount; i++) {
      const [x, y, z] = drift[i];
      specks.setXYZ(i, -2.18 + (x + motesSpeed) % 4.22,
        2.89 + y + Math.sin(time * .34 + i) * .065 - pressure * .022,
        -.94 + z + Math.sin(time * .28 + i * .5) * .027);
    }
    specks.needsUpdate = true;

    const portrait = THREE.MathUtils.smoothstep(1.10 - aspect, 0, .53);
    camera.position.set(-2.65 - portrait * .30 + pressure * .009,
      3.72 + portrait * .006 + breathing * .009,
      -.020 - portrait * .105 + breathing * .007);
    look.set(.82, 3.68 + portrait * .048, -.020 - portrait * .105);
    camera.lookAt(look);
    const fov = 55 + 15 * portrait;
    if (camera.aspect !== aspect || camera.fov !== fov) {
      camera.aspect = aspect;
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  update(0, .54, 0, 0, 0, 1.78);
  return { scene, camera, update };
}
