import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cabRandom, surfaces, type Region } from './cab-textures';
import { portholes, portholeHeight } from './portholes';
import { rearSpeaker } from './speaker';

type Point = readonly [number, number, number];
type Finish = 'enamel' | 'bare' | 'leather' | 'canvas' | 'liner' | 'metal' | 'light' | 'service';
type Obstacle = { minX: number; maxX: number; minZ: number; maxZ: number };

const barrelY = 3.50;
const liningHeight = 1.152;
const forwardEdge = -2.53;
const aftEdge = 2.47;
const floorY = 2.66;
export const floorGrates = [
  { x: -.63, length: .53, travel: -.55 },
  { x: .84, length: .66, travel: .68 },
] as const;
export const grateDeck = { y: floorY, z: .04, width: .55, rim: .026 };
const hatchLeft = -.59;
const hatchRight = -.01;
const hatchTop = 4.01;
const floorWidths = [1.78, 1.73, 1.61, 1.43] as const;
const brass = '#ab8360';
const trim = '#594537';
const black = '#312c28';
const iron = '#777166';

function radiusAt(x: number) {
  return 1.157 - Math.max(0, x - 1.52) * .096;
}

function liningPaint() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d')!;
  const random = cabRandom(20234);
  const pixels = context.createImageData(256, 256);
  const coarse = Array.from({ length: 64 }, () => random());
  const smooth = (a: number) => a * a * (3 - 2 * a);
  function value(x: number, y: number) {
    return coarse[(y % 8) * 8 + (x % 8)];
  }
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.floor(x / 32);
    const v = Math.floor(y / 32);
    const blendX = smooth(x / 32 - u);
    const blendY = smooth(y / 32 - v);
    const a = THREE.MathUtils.lerp(value(u, v), value(u + 1, v), blendX);
    const b = THREE.MathUtils.lerp(value(u, v + 1), value(u + 1, v + 1), blendX);
    const mottling = THREE.MathUtils.lerp(a, b, blendY);
    const grain = (random() - .5) * 20;
    const pit = Math.max(0, mottling - .55) * 55 + (random() < .042 ? 24 : 0);
    const index = (y * 256 + x) * 4;
    pixels.data.set([218 + grain - pit, 203 + grain - pit * 1.16, 176 + grain - pit * 1.22, 255], index);
  }
  context.putImageData(pixels, 0, 0);
  for (let i = 0; i < 140; i++) {
    const x = random() * 256;
    const y = random() * 256;
    const length = 1.5 + random() ** 2 * 8.5;
    context.fillStyle = i % 3 ? 'rgba(88,58,42,.13)' : 'rgba(252,238,209,.25)';
    context.fillRect(x, y, length, 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function makeBatch(texture: THREE.Texture | null) {
  const batches: Record<Finish, THREE.BufferGeometry[]> = {
    enamel: [], bare: [], leather: [], canvas: [], liner: [], metal: [], light: [], service: [],
  };
  const stockMaterial = new THREE.MeshStandardMaterial({
    name: 'Cabin weathered surfaces', map: texture, roughness: .91,
    metalness: .09, vertexColors: true,
  });
  const linerMaterial = new THREE.MeshStandardMaterial({
    name: 'Dusty original paint on the pressure lining',
    map: liningPaint(), roughness: .95, vertexColors: true,
  });
  const metalMaterial = new THREE.MeshStandardMaterial({
    name: 'Cabin fittings and floor rails', vertexColors: true,
    metalness: .18, roughness: .8,
  });
  const lightMaterial = new THREE.MeshStandardMaterial({
    name: 'Porcelain and warm cabin lamps', vertexColors: true,
    roughness: .55, emissive: '#ffd496', emissiveIntensity: 1.45,
  });

  function add(geometry: THREE.BufferGeometry, finish: Finish, color: string, center: Point = [0, 0, 0]) {
    geometry.translate(...center);
    const surface = finish === 'service' ? 'enamel' : finish;
    if (surface in surfaces) {
      const [x, y, w, h] = surfaces[surface as keyof typeof surfaces] as Region;
      const uv = geometry.getAttribute('uv');
      for (let index = 0; index < uv.count; index++) {
        uv.setXY(index, (x + 1 + uv.getX(index) * (w - 2)) / 512,
          1 - (y + 1 + (1 - uv.getY(index)) * (h - 2)) / 512);
      }
    }
    const vertex = new THREE.Color(color);
    const count = geometry.getAttribute('position').count;
    const rgb = new Float32Array(count * 3);
    for (let index = 0; index < count; index++) vertex.toArray(rgb, index * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    if (geometry.index) {
      const expanded = geometry.toNonIndexed();
      geometry.dispose();
      geometry = expanded;
    }
    batches[finish].push(geometry);
  }

  function box(center: Point, size: Point, finish: Finish, color: string, angle = 0) {
    const geometry = new THREE.BoxGeometry(...size);
    if (angle) geometry.rotateY(angle);
    add(geometry, finish, color, center);
  }

  function rounded(center: Point, size: Point, bevel: number, finish: Finish, color: string, angle = 0) {
    const geometry = new RoundedBoxGeometry(...size, 1, bevel);
    if (angle) geometry.rotateY(angle);
    add(geometry, finish, color, center);
  }

  function pipe(a: Point, b: Point, radius: number, color: string, sides = 8, finish: Finish = 'metal') {
    const pointA = new THREE.Vector3(...a);
    const pointB = new THREE.Vector3(...b);
    const axis = pointB.clone().sub(pointA);
    const geometry = new THREE.CylinderGeometry(radius, radius, axis.length(), sides);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), axis.normalize(),
    ));
    add(geometry, finish, color, pointA.lerp(pointB, .5).toArray());
  }

  function hose(points: Point[], radius: number, color: string, length = 16) {
    const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
    add(new THREE.TubeGeometry(curve, length, radius, 6, false), 'metal', color);
  }

  function finish() {
    const cabin = new THREE.Group();
    cabin.name = 'Walking deck · lining, furniture and pressure fittings';
    for (const [pieces, material, name] of [
      [[...batches.enamel, ...batches.bare, ...batches.leather, ...batches.canvas], stockMaterial, 'Aged panels, deck and furnishings'],
      [batches.liner, linerMaterial, 'Pressure lining · worn enamel'],
      [batches.metal, metalMaterial, 'Ribs, plumbing, fasteners and grilles'],
      [batches.light, lightMaterial, 'Warm cabin lamp filaments'],
      [batches.service, stockMaterial, 'Loose aft service cover'],
    ] as const) {
      const merged = mergeGeometries([...pieces]);
      if (merged) {
        const mesh = new THREE.Mesh(merged, material);
        mesh.name = name;
        if (name === 'Loose aft service cover') {
          // Keep the hinge pivot at the left edge while the fasteners stay fixed.
          mesh.position.set(2.409, 3.012, -.24);
          merged.translate(-mesh.position.x, -mesh.position.y, -mesh.position.z);
        }
        mesh.receiveShadow = material !== lightMaterial;
        cabin.add(mesh);
      }
      for (const piece of pieces) piece.dispose();
    }
    return cabin;
  }

  return { add, box, rounded, pipe, hose, finish };
}

type Batch = ReturnType<typeof makeBatch>;

function barrelPoint(x: number, theta: number, inset = 0): Point {
  return [x, barrelY + (liningHeight - inset) * Math.sin(theta),
    (radiusAt(x) - inset) * Math.cos(theta)];
}

function curvedSheet(x0: number, x1: number, angle0: number, angle1: number, inset = 0) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const sections = Math.max(1, Math.ceil((angle1 - angle0) / .115));
  for (let step = 0; step <= sections; step++) {
    const v = step / sections;
    const theta = THREE.MathUtils.lerp(angle0, angle1, v);
    positions.push(...barrelPoint(x0, theta, inset), ...barrelPoint(x1, theta, inset));
    uvs.push(x0 * 1.67, theta * 1.86, x1 * 1.67, theta * 1.86);
    if (step === sections) continue;
    const i = step * 2;
    indices.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
  }
  const sheet = new THREE.BufferGeometry();
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  sheet.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  sheet.setIndex(indices);
  sheet.computeVertexNormals();
  return sheet;
}

function lining({ add, pipe, hose, rounded, box }: Batch) {
  const lowest = Math.asin((floorY - .055 - barrelY) / liningHeight);
  const thetaAt = (y: number) => Math.asin((y - barrelY) / liningHeight);
  const cuts = [lowest, -.60, -.38, .47, .76, 1.16].concat(
    portholes.flatMap(({ y }) => [thetaAt(y - portholeHeight / 2), thetaAt(y + portholeHeight / 2)]),
  );
  const angles = [...cuts, Math.PI / 2, ...cuts.map((x) => Math.PI - x),
    Math.PI - thetaAt(floorY), Math.PI - thetaAt(hatchTop)].sort((a, b) => a - b);
  const xCoordinates = [forwardEdge, -2.26, -1.56, -.622, hatchLeft, hatchRight, .015, .94, 1.42, 2.16, aftEdge].concat(
    portholes.flatMap(({ x, width }) => [x - width / 2, x + width / 2]),
  ).sort((a, b) => a - b);
  const lowerTints = ['#ac8e70', '#978a77', '#a69580', '#90816f'];
  const upperTints = ['#f3e0c2', '#eee4d4', '#e4cdb6', '#e3d7bd'];

  // Through-holes line up with the same XY opening dimensions as the outer shell.
  for (let column = 0; column < xCoordinates.length - 1; column++) {
    const left = xCoordinates[column];
    const right = xCoordinates[column + 1];
    for (let row = 0; row < angles.length - 1; row++) {
      const low = angles[row];
      const high = angles[row + 1];
      const x = (left + right) / 2;
      const y = barrelY + liningHeight * Math.sin((low + high) / 2);
      if (portholes.some((port) => Math.abs(x - port.x) < port.width / 2 &&
          Math.abs(y - port.y) < portholeHeight / 2)) continue;
      const isHatch = low >= Math.PI / 2 && x > hatchLeft && x < hatchRight && y > floorY && y < hatchTop;
      if (isHatch) continue;
      const palette = y < 3.11 ? lowerTints : upperTints;
      // Same physical sheet continues across the rows required for cutting the apertures.
      const tint = palette[(Math.floor((x + 2.7) * 2.7) + (row > angles.length / 2 ? 2 : 0)) % palette.length];
      add(curvedSheet(left, right, low, high), 'liner', tint);
    }
  }

  for (const x of [-2.42, -1.58, -.617, .026, .925, 1.425, 2.16, 2.433]) {
    add(curvedSheet(x - .027, x + .027, lowest, Math.PI - lowest, .031), 'metal', trim);
    add(curvedSheet(x - .017, x + .020, lowest, Math.PI - lowest, .038), 'liner', '#9a7556');
    for (let theta = lowest + .114; theta < Math.PI - lowest; theta += .24) {
      const p = barrelPoint(x, theta, .04);
      const q = barrelPoint(x, theta, .052);
      pipe(p, q, .010, theta % .5 < .25 ? brass : iron, 6);
    }
  }

  for (const side of [-1, 1]) {
    // Slim interior lip reaches inward from the exterior framing and follows its through-hole.
    for (const port of portholes) {
      const { x, y, width } = port;
      const height = portholeHeight;
      const edgeZ = side * Math.min(1.05, radiusAt(x) * Math.sqrt(1 - ((y - barrelY) / liningHeight) ** 2) - .042);
      for (const direction of [-1, 1]) {
        rounded([x, y + (height / 2 + .019) * direction, edgeZ], [width + .106, .038, .051], .01, 'bare', '#c4ad90');
        rounded([x + (width / 2 + .015) * direction, y, edgeZ], [.034, height + .03, .046], .008, 'bare', '#c4ad90');
      }
      box([x, y - height / 2 - .042, edgeZ - side * .021], [width + .147, .025, .102], 'metal', trim);
      for (const ex of [-1, 1]) for (const ey of [-1, 1]) {
        const screwX = x + ex * (width / 2 + .022);
        const screwY = y + ey * (height / 2 + .020);
        pipe([screwX, screwY, edgeZ], [screwX, screwY, edgeZ - .031 * side], .009, brass, 6);
      }
    }

    // Continuous rails with exposed brackets and cable clips.
    const railY = 3.085;
    const railDepth = (x: number) => side * (.993 - (x + 2.44) / 4.79 * .079);
    const railRuns = side < 0 ? [[-2.44, hatchLeft - .055], [hatchRight + .055, 2.35]] : [[-2.44, 2.35]];
    for (const [start, end] of railRuns) pipe([start, railY, railDepth(start)], [end, railY, railDepth(end)], .020, brass, 10);
    pipe([-2.45, 4.312, side * .723], [2.35, 4.312, side * .665], .027, black, 8);
    pipe([-2.45, 4.238, side * .789], [2.36, 4.238, side * .752], .019, '#594339', 8);
    pipe([-2.45, 4.191, side * .805], [2.36, 4.191, side * .760], .009, brass, 8);
    for (const x of [-2.1, -1.28, -.48, .30, 1.18, 2.05]) {
      const delta = (x + 2.45) / 4.8;
      box([x, 4.253, side * (.773 - .047 * delta)], [.041, .173, .069], 'metal', trim);
      if (side < 0 && x > hatchLeft && x < hatchRight) continue;
      pipe([x, railY - .04, side * (.997 - .080 * delta)],
        [x, railY + .034, side * (.997 - .080 * delta)], .024, iron, 8);
    }
    hose([[2.31, 4.312, side * .67], [2.37, 4.21, side * .748],
      [2.39, 3.84, side * .867], [2.39, 3.23, side * .807]], .028, black);
    hose([[-2.45, 4.237, side * .79], [-2.35, 4.098, side * .882],
      [-2.32, 3.867, side * 1.01], [-2.39, 3.58, side * 1.045]], .018, '#6b4a35');
  }
}

type DeckRectangle = [left: number, right: number, port: number, starboard: number];

function aroundGrate(rect: DeckRectangle, x: number, length: number): DeckRectangle[] {
  const [a, b, c, d] = rect;
  const left = Math.max(a, x - length / 2 + grateDeck.rim);
  const right = Math.min(b, x + length / 2 - grateDeck.rim);
  const port = Math.max(c, grateDeck.z - grateDeck.width / 2 + grateDeck.rim);
  const starboard = Math.min(d, grateDeck.z + grateDeck.width / 2 - grateDeck.rim);
  if (left >= right || port >= starboard) return [rect];
  return ([[a, left, c, d], [right, b, c, d], [left, right, c, port], [left, right, starboard, d]] as DeckRectangle[])
    .filter(([minX, maxX, minZ, maxZ]) => maxX - minX > .002 && maxZ - minZ > .002);
}

function deck({ add, box, pipe }: Batch, interactive: boolean) {
  const random = cabRandom(43105);
  function cutFloor(rect: DeckRectangle) {
    return interactive
      ? floorGrates.reduce<DeckRectangle[]>((pieces, { x, length }) =>
        pieces.flatMap(piece => aroundGrate(piece, x, length)), [rect])
      : [rect];
  }
  const segments = [
    { start: -2.525, end: -2.35, y: 2.96 },
    { start: -2.35, end: -2.125, y: 2.81 },
    { start: -2.125, end: 1.55, y: floorY },
    { start: 1.55, end: aftEdge, y: floorY },
  ];
  for (const [index, { start, end, y }] of segments.entries()) {
    const width = floorWidths[index];
    const span = end - start;
    const halfBacking = (width - .035) / 2;
    for (const [a, b, c, d] of cutFloor([start - .0005, end + .0005, -halfBacking, halfBacking])) {
      box([(a + b) / 2, y - .057, (c + d) / 2], [b - a, .063, d - c], 'metal', trim);
    }
    for (let row = 0; row < 10; row++) {
      const z = (row - 4.5) * width / 10;
      const division = span > 2 ? start + span * (.36 + random() * .29) : end;
      const boards = division === end ? [[start, end]] : [[start, division], [division, end]];
      for (const [a, b] of boards) {
        const color = ['#b6a286', '#9e8a71', '#a9977f', '#9d907e', '#b6a991'][Math.floor(random() * 5)];
        const halfBoard = (width / 10 - .008) / 2;
        for (const [left, right, port, starboard] of cutFloor([a + .003, b - .003, z - halfBoard, z + halfBoard])) {
          const midZ = (port + starboard) / 2;
          box([(left + right) / 2, y - .026, midZ], [right - left, .052, starboard - port], 'bare', color);
          if (right - left < .05 || starboard - port < .026) continue;
          for (const x of [left + .02, right - .02]) {
            pipe([x, y - .002, midZ], [x, y + .001, midZ], .012, black, 7);
          }
        }
      }
    }
  }
  for (const [x, y] of [[-2.35, 2.959], [-2.125, 2.81]]) {
    box([x, y - .018, 0], [.038, .04, x < -2.2 ? 1.76 : 1.70], 'metal', brass);
    for (const z of [-.77, -.5, -.23, .23, .5, .77]) {
      pipe([x - .009, y, z], [x - .009, y + .004, z], .010, black, 7);
    }
  }
  for (const x of [-1.60, -.615, .936, 2.156]) {
    for (const [a, b, c, d] of cutFloor([x - .0215, x + .0215, -.835, .835])) {
      box([(a + b) / 2, floorY + .003, (c + d) / 2], [b - a, .010, d - c], 'metal', '#63554b');
    }
  }
  if (interactive) return;
  for (const { x: center, length } of floorGrates) {
    box([center, floorY + .005, .04], [length, .013, .55], 'metal', '#342e2b');
    for (let i = 0; i < 8; i++) {
      const x = center - length / 2 + (i + .5) * length / 8;
      box([x, floorY + .012, .04], [.023, .013, .516], 'metal', iron);
    }
    const grip = new THREE.BoxGeometry(length - .015, .006, .026);
    add(grip, 'metal', brass, [center, floorY + .016, .32]);
  }
}

function stowage({ add, box, pipe, rounded }: Batch, interactive: boolean) {
  // The berth side faces the aisle and sits between the floor rail and the window ledge.
  rounded([1.179, 2.795, .625], [1.43, .15, .479], .025, 'bare', '#a39784');
  rounded([1.187, 2.899, .624], [1.42, .102, .455], .036, 'canvas', '#b0a799');
  rounded([1.721, 2.968, .625], [.287, .12, .389], .054, 'canvas', '#e0c8a9', -.078);
  for (const x of [.516, 1.847]) for (const z of [.415, .807]) {
    pipe([x, floorY, z], [x, 2.832, z], .017, black);
  }
  pipe([.48, 2.785, .387], [1.89, 2.785, .387], .017, brass);
  pipe([.456, 2.80, .861], [1.91, 2.80, .861], .017, trim);
  // A folded field blanket creases over the edge of the mattress.
  const blanket = new THREE.PlaneGeometry(.62, .56, 18, 12).rotateX(-Math.PI / 2);
  const positions = blanket.getAttribute('position');
  for (let vertex = 0; vertex < positions.count; vertex++) {
    const x = positions.getX(vertex);
    const z = positions.getZ(vertex);
    const overhang = Math.pow(Math.max(0, .02 - (z + .216)) / .085, .83);
    const wrinkle = Math.cos(z * 53 + x * 12) * .009 + Math.sin(x * 33 - z * 11) * .008;
    positions.setY(vertex, wrinkle - Math.min(overhang, 1) * (.118 + .03 * Math.cos(x * 27)));
  }
  blanket.computeVertexNormals();
  add(blanket, 'canvas', '#836a56', [.86, 2.967, .622]);
  for (let n = 0; n < 3; n++) {
    const z = .435 + n * .025;
    const x = .57 + n * .02;
    pipe([x, 2.967, z], [x + .47, 2.968, z + .008], .0058, '#d0a57b', 5);
  }

  // Short lockboxes beneath the front and opposite ledges leave standing room at the glass.
  if (!interactive) for (const [x, z, rotation] of [[-.98, .64, .02], [.94, -.651, -.03], [1.55, -.646, .025]]) {
    rounded([x, 2.795, z], [.413, .262, .397], .019, 'enamel', '#a39c90', rotation);
    rounded([x, 2.944, z], [.434, .061, .411], .014, 'bare', '#c1a891', rotation);
    const facingZ = z - Math.sign(z) * .201;
    for (const dx of [-.126, .126]) {
      box([x + dx, 2.885, facingZ], [.053, .105, .028], 'metal', trim, rotation);
      box([x + dx, 2.9, facingZ - Math.sign(z) * .017], [.039, .051, .017], 'metal', brass, rotation);
    }
    const inside = facingZ - Math.sign(z) * .012;
    pipe([x - .052, 2.838, inside], [x + .052, 2.838, inside], .014, black);
    pipe([x - .052, 2.838, inside], [x - .052, 2.838, facingZ], .010, trim);
    pipe([x + .052, 2.838, inside], [x + .052, 2.838, facingZ], .010, trim);
  }
  rounded([1.88, 2.788, -.56], [.263, .238, .281], .071, 'canvas', '#6e604e', -.19);
  pipe([1.839, 2.901, -.595], [1.925, 2.901, -.567], .020, trim);
  for (const x of [1.797, 1.933]) {
    box([x, 2.809, -.56], [.027, .193, .304], 'metal', '#8c6a4d', -.19);
  }
}

function aftBulkhead({ add, rounded, box, pipe, hose }: Batch) {
  const plane = new THREE.Shape();
  const roofStart = Math.asin((floorY - barrelY) / liningHeight);
  const r = radiusAt(aftEdge);
  for (let i = 0; i <= 48; i++) {
    const theta = THREE.MathUtils.lerp(roofStart, Math.PI - roofStart, i / 48);
    const z = r * Math.cos(theta);
    const y = barrelY + liningHeight * Math.sin(theta);
    if (i === 0) plane.moveTo(z, y);
    else plane.lineTo(z, y);
  }
  plane.closePath();
  const panel = new THREE.ShapeGeometry(plane);
  const uv = panel.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) + r) / (2 * r), (uv.getY(i) - floorY) / (barrelY + liningHeight - floorY));
  }
  panel.rotateY(-Math.PI / 2);
  add(panel, 'liner', '#c2b299', [aftEdge - .005, 0, 0]);

  // A bolt-on rear CRT console leaves the pressure bulkhead sealed.
  rounded([2.277, 3.72, .04], [.365, .59, .925], .056, 'bare', '#806e58');
  rounded([2.101, 3.725, .04], [.109, .553, .883], .035, 'metal', '#342e29');
  rounded([2.045, 3.77, .04], [.029, .404, .722], .021, 'metal', '#8d7963');
  rounded([2.028, 3.77, .04], [.023, .373, .683], .013, 'metal', '#242323');
  for (const dy of [-.215, .215]) for (const dz of [-.407, .407]) {
    pipe([2.031, 3.725 + dy, .04 + dz], [2.047, 3.725 + dy, .04 + dz], .016, iron, 6);
  }
  for (let index = 0; index < 7; index++) {
    box([2.039, 3.505, -.27 + index * .026], [.012, .026, .012], 'metal', '#211e1a');
  }
  pipe([2.006, 3.501, .232], [2.05, 3.501, .232], .042, black, 12);
  pipe([1.998, 3.501, .232], [2.02, 3.501, .232], .027, brass, 12);
  for (const [dz, color] of [[.323, '#607652'], [.386, '#b48546']] as const) {
    pipe([2.024, 3.504, dz], [2.044, 3.504, dz], .013, color, 9);
  }
  for (const z of [-.38, .415]) {
    box([2.347, 3.426, z], [.125, .09, .084], 'metal', trim);
    box([2.379, 3.327, z], [.055, .113, .054], 'metal', iron);
  }
  hose([[2.20, 3.444, -.24], [2.22, 3.252, -.25], [2.381, 3.203, -.36],
    [2.428, 3.14, -.45], [2.419, 2.827, -.49]], .017, black);
  // Bolted service panel sits below the display and follows the pressure wall.
  rounded([2.409, 3.012, .052], [.037, .356, .653], .019, 'service', '#98866d');
  for (const y of [2.875, 3.145]) for (const z of [-.216, .32]) {
    pipe([2.377, y, z], [2.397, y, z], .014, trim, 6);
  }

  // Regulator and a copper return line tucked out of the path.
  const z = -.66;
  pipe([2.357, 3.10, z], [2.357, 3.42, z], .055, brass, 10);
  rounded([2.361, 3.445, z], [.081, .085, .123], .013, 'metal', iron);
  pipe([2.302, 3.448, z], [2.338, 3.448, z], .038, trim, 12);
  pipe([2.294, 3.448, z], [2.305, 3.448, z], .031, '#cfb595', 12);
  hose([[2.359, 3.45, z], [2.369, 3.66, z], [2.389, 3.95, z + .012],
    [2.372, 4.015, z + .084], [2.31, 4.018, z + .142]], .020, '#916343');
  hose([[2.36, 3.126, z], [2.36, 3.041, z], [2.37, 2.923, z + .058],
    [2.37, 2.785, z + .21], [2.397, floorY, z + .218]], .025, black);
  box([2.414, 3.318, .617], [.103, .267, .244], 'enamel', '#b2a28a');
  box([2.355, 3.375, .616], [.022, .063, .165], 'metal', brass);
  for (const z of [.579, .619, .658]) {
    pipe([2.331, 3.371, z], [2.346, 3.371, z], .011, '#b99a6f', 8);
  }
}

function addRearSpeaker({ box, rounded, pipe, hose }: Batch) {
  const [x, y, z] = rearSpeaker;
  rounded([x + .097, y, z], [.183, .278, .252], .023, 'bare', '#6e634d');
  rounded([x + .010, y, z], [.025, .239, .216], .009, 'metal', '#231f1a');
  for (let row = -3; row <= 3; row++) {
    box([x - .006, y + row * .025, z], [.012, .009, .165], 'metal', row === 3 ? iron : '#504b43');
  }
  for (const direction of [-1, 1]) {
    const bracketY = y + direction * .146;
    box([x + .131, bracketY, z], [.129, .029, .195], 'metal', trim);
    box([x + .182, bracketY + direction * .018, z], [.029, .057, .195], 'bare', iron);
    for (const dz of [-.086, .086]) {
      pipe([x + .164, bracketY + direction * .031, z + dz],
        [x + .178, bracketY + direction * .031, z + dz], .012, brass, 6);
    }
    for (const dz of [-.091, .091]) {
      pipe([x - .004, y + direction * .099, z + dz], [x + .006, y + direction * .099, z + dz],
        .009, iron, 6);
    }
  }
  hose([[x + .126, y - .137, z + .026], [x + .134, y - .196, z + .022],
    [x + .156, 3.531, .662], [x + .152, 3.449, .655]], .009, black, 9);
}

function practicals({ box, rounded, pipe }: Batch) {
  for (const x of [-1.83, -.36, 1.08, 2.19]) {
    const z = .275;
    rounded([x, 4.58, z], [.466, .079, .158], .019, 'bare', '#a88765');
    rounded([x, 4.534, z], [.398, .043, .107], .018, 'metal', trim);
    pipe([x - .165, 4.508, z], [x + .165, 4.508, z], .024, '#ffe0b2', 12, 'light');
    for (const sign of [-1, 1]) {
      box([x + sign * .182, 4.507, z], [.048, .064, .103], 'metal', iron);
      pipe([x + sign * .223, 4.538, z], [x + sign * .223, 4.558, z], .013, brass);
    }
  }
  for (const z of [-.34, .34]) {
    box([2.36, 4.166, z], [.07, .091, .14], 'metal', trim);
    pipe([2.314, 4.176, z - .035], [2.314, 4.176, z + .035], .015, '#ffd49b', 10, 'light');
  }
}

export function deckFloorHeight(x: number) {
  if (x < -2.35) return 2.96;
  if (x < -2.125) return 2.81;
  return floorY;
}

export function addInterior(model: THREE.Object3D, interactive = false) {
  const cabinSkin = model.getObjectByName('Salt-scoured finish atlas');
  const material = cabinSkin instanceof THREE.Mesh ? cabinSkin.material : null;
  const texture = material instanceof THREE.MeshStandardMaterial ? material.map : null;
  const pieces = makeBatch(texture);
  lining(pieces);
  deck(pieces, interactive);
  stowage(pieces, interactive);
  aftBulkhead(pieces);
  if (interactive) addRearSpeaker(pieces);
  practicals(pieces);
  const cabin = pieces.finish();
  model.add(cabin);

  const lights = [
    new THREE.PointLight('#ffd1a0', 3.12, 4.4, 2),
    new THREE.PointLight('#f4bd8f', 3.3, 4.1, 2),
  ];
  lights[0].name = 'Walkway lamp fill';
  lights[0].position.set(-1.39, 4.31, .21);
  lights[1].name = 'Aft compartment lamp fill';
  lights[1].position.set(1.29, 4.30, .19);
  model.add(...lights);

  const obstacles: Obstacle[] = [
    { minX: -2.906, maxX: -2.49, minZ: .245, maxZ: .581 },
    { minX: -3.05, maxX: -2.71, minZ: -.195, maxZ: .085 },
    { minX: .455, maxX: 1.908, minZ: .377, maxZ: .895 },
    { minX: -1.21, maxX: -.75, minZ: .423, maxZ: .86 },
    { minX: .70, maxX: 1.78, minZ: -.865, maxZ: -.434 },
    { minX: 1.733, maxX: 2.03, minZ: -.72, maxZ: -.405 },
  ];
  if (__GAME__) obstacles.push({ minX: -.61, maxX: .21, minZ: .53, maxZ: 1.00 });
  return { floorHeight: deckFloorHeight, obstacles, lights };
}
