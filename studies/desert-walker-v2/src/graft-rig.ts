import * as THREE from 'three';
import { DetailBatch } from './exterior';

type Point = readonly [number, number, number];
const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const vec = (p: Point) => new THREE.Vector3(...p);
const origin = new THREE.Vector3();
const axisY = new THREE.Vector3(0, 1, 0);
const tissue = 0x573944;
const darkTissue = 0x352832;
const vein = 0x846050;
const bone = 0xc2a886;
const fiber = 0x8f7860;
const soot = 0x231d24;

function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
}

function podSkin(low: boolean) {
  const size = low ? 256 : 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d')!;
  const random = randomSource(90439);
  const surface = context.createImageData(size, size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = px / size * TAU;
      const y = py / size * Math.PI;
      const fold = Math.sin(x * 8 + .7 * Math.sin(y * 6));
      const broad = Math.sin(x * 3 + Math.cos(y * 5) * .8) * Math.sin(y * 4)
        + .39 * Math.cos(x * 11 + y * 10);
      const wrinkle = Math.sin(y * 21 + Math.sin(x * 9) + 1.4 * Math.sin(y * 5 + x * 2));
      const stain = 15 * broad + 4.9 * wrinkle + 5.8 * fold + (random() - .5) * 29;
      const inset = Math.pow(Math.abs(Math.cos(y)), 5) * 26
        + Math.pow((1 + fold) / 2, 7) * Math.sin(y) * 9;
      const i = (py * size + px) * 4;
      surface.data[i] = 194 + stain - inset;
      surface.data[i + 1] = 145 + stain * .79 - inset;
      surface.data[i + 2] = 146 + stain * .75 - inset * .85;
      surface.data[i + 3] = 255;
    }
  }
  context.putImageData(surface, 0, 0);
  context.scale(size, size);
  context.lineCap = 'round';

  // Branching veins darken the valleys between folds. Their highlights are
  // painted into the diffuse map to survive at the longer tracking distance.
  function ink(points: readonly (readonly [number, number])[], width: number, tone: string, offset = 0) {
    context.beginPath();
    for (let i = 0; i < points.length; i++) {
      const [x, y] = points[i];
      if (i === 0) context.moveTo(x + offset, y);
      else context.lineTo(x + offset, y);
    }
    context.lineWidth = width;
    context.strokeStyle = tone;
    context.stroke();
  }
  function seam(points: readonly (readonly [number, number])[], width: number) {
    for (const wrap of [-1, 0, 1]) {
      ink(points, width * 3.6, '#38203225', wrap);
      ink(points, width, '#43262eae', wrap);
      ink(points, width * .53, '#e4bda154', wrap + width);
    }
  }
  for (let stripe = 0; stripe < 19; stripe++) {
    const phase = random() * TAU;
    const offset = (stripe + .36 + random() * .3) / 19;
    const trace = (y: number) => offset + .014 * Math.sin(y * 16 + phase) + .008 * Math.cos(y * 34 - phase);
    seam(Array.from({ length: 24 }, (_, j) => {
      const y = .035 + .93 * j / 23;
      return [trace(y) + (random() - .5) * .006, y] as const;
    }), .0014 + .0021 * random());
    for (let j = 0; j < 8; j++) {
      const y = .09 + j * .103 + random() * .045;
      const x = trace(y);
      const side = j % 2 ? 1 : -1;
      const reach = (.022 + random() * .042) * side;
      const dy = (random() - .42) * .14;
      seam([[x, y], [x + reach * .37, y + dy * .28], [x + reach * .62, y + dy * .72],
        [x + reach, y + dy]], .0011 + random() * .0012);
      seam([[x + reach * .58, y + dy * .62], [x + reach * .77, y + dy * .23],
        [x + reach * 1.1, y + dy * .04]], .00085);
    }
  }
  for (let mark = 0; mark < 1800; mark++) {
    const x = random();
    const y = random();
    const fade = .04 + random() * .15;
    context.fillStyle = random() > .45 ? `rgba(46,20,27,${fade})` : `rgba(255,220,186,${fade})`;
    context.fillRect(x, y, .0009 + random() * .002, .002 + random() * .007);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = low ? 2 : 8;
  return map;
}

function podShape(low: boolean, phase: number) {
  const geometry = new THREE.SphereGeometry(1, low ? 18 : 26, low ? 12 : 18);
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    const z = positions.getZ(i);
    const azimuth = Math.atan2(z, x);
    const latitude = Math.asin(clamp(y, -1, 1));
    const lobe = Math.cos(azimuth * 7 + .65 * Math.sin(y * 6) + phase)
      * Math.pow(Math.cos(latitude), .64);
    const shoulder = Math.sin(azimuth * 3 + y * 8 + phase) * Math.cos(latitude);
    const wrinkle = Math.cos(y * 18 + azimuth * 2 - phase) * .011;
    const swell = 1 + .077 * lobe + .081 * shoulder + wrinkle + y * .082;
    positions.setXYZ(i, x * swell, y * swell, z * swell);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function cord(
  batch: DetailBatch, points: readonly Point[], widths: readonly [number, number],
  color: number, steps = 15, sides = 6, ribbed = false,
) {
  const spine = new THREE.CatmullRomCurve3(points.map(vec), false, 'centripetal');
  const geometry = new THREE.TubeGeometry(spine, steps, widths[0], sides);
  const positions = geometry.getAttribute('position');
  const center = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  for (let ring = 0; ring <= steps; ring++) {
    const fraction = ring / steps;
    spine.getPointAt(fraction, center);
    const taper = lerp(1, widths[1] / widths[0], fraction)
      * (ribbed ? 1 + .18 * Math.sin(ring * 2.56) : 1);
    for (let j = 0; j <= sides; j++) {
      const i = ring * (sides + 1) + j;
      vertex.fromBufferAttribute(positions, i).sub(center).multiplyScalar(taper).add(center);
      positions.setXYZ(i, vertex.x, vertex.y, vertex.z);
    }
  }
  geometry.computeVertexNormals();
  batch.add(geometry, color, origin);
}

function podCradle(batch: DetailBatch, center: Point, scale: Point, spin: number, random: () => number, low: boolean) {
  const strands = low ? 4 : 6;
  for (let rib = 0; rib < strands; rib++) {
    const angle = spin + rib * TAU / strands + random() * .37;
    const twist = (random() - .42) * .9;
    const distance = .28 + random() * .63;
    const points: Point[] = [];
    for (let j = 0; j < 6; j++) {
      const u = j / 5;
      const h = lerp(-.91, distance, u);
      const width = Math.sqrt(1 - h * h) * (1.015 + .079 * Math.sin(u * Math.PI));
      const a = angle + twist * u + .11 * Math.sin(u * 6 + rib);
      points.push([
        center[0] + scale[0] * Math.cos(a) * width,
        center[1] + scale[1] * h,
        center[2] + scale[2] * Math.sin(a) * width,
      ]);
    }
    cord(batch, points, [.049 * scale[0] + .021, .007], rib % 3 === 0 ? bone : fiber, 12, 6, true);
  }
}

function braidedLeg(
  node: THREE.Object3D, delta: THREE.Vector3, sign: number, rear: boolean, upper: boolean,
  material: THREE.MeshStandardMaterial, low: boolean, random: () => number,
) {
  const braid = new DetailBatch(material);
  const direction = delta.clone().normalize();
  const along = direction.clone().cross(new THREE.Vector3(0, 0, sign)).normalize();
  const outward = along.clone().cross(direction).normalize();
  const count = upper ? (low ? 6 : 10) : (low ? 5 : 8);
  const wide = (upper ? .36 : .255) + (rear ? .07 : 0);
  for (let strand = 0; strand < count; strand++) {
    const rot = -.83 + strand * Math.PI * 1.49 / (count - 1);
    const turn = (strand % 2 ? .85 : -.61) * (upper ? 1 : .55);
    const points: Point[] = [];
    for (let k = 0; k <= 8; k++) {
      const u = k / 8;
      const t = upper ? lerp(-.11, .94, u) : lerp(.045, .89, u);
      const swell = wide * (.68 + .38 * Math.sin(u * Math.PI)) + .031 * Math.sin(u * 24 + strand);
      const angle = rot + turn * u + .13 * Math.sin(u * 11 + strand);
      const point = delta.clone().multiplyScalar(t)
        .addScaledVector(outward, Math.cos(angle) * swell + sign * .03)
        .addScaledVector(along, Math.sin(angle) * swell);
      points.push(point.toArray());
    }
    const tint = [0x42343d, soot, 0x714c56, darkTissue, 0x886456][strand % 5];
    const width = (upper ? .073 : .049) * (.83 + random() * .64);
    cord(braid, points, [width, width * .57], tint, low ? 12 : 18, 6, true);
    if (!low && strand % 2 === 0) {
      const slit = points.slice(1, 8).map(([x,y,z]): Point => [x + .012, y - .018, z + sign * .04]);
      cord(braid, slit, [.021, .008], strand % 4 ? darkTissue : vein, 12, 5, true);
    }
  }
  for (let i = 0; i < (upper ? 4 : 2); i++) {
    const ring: Point[] = [];
    for (let k = 0; k <= 12; k++) {
      const u = k / 12;
      const angle = u * TAU * 1.05 + i * 1.2;
      const fraction = upper ? -.09 + .084 * i + u * .17 : .20 + .45 * i + u * .17;
      const radius = wide * (.92 + .14 * Math.sin(angle * 3.1 + i));
      const point = delta.clone().multiplyScalar(fraction)
        .addScaledVector(outward, Math.cos(angle) * radius)
        .addScaledVector(along, Math.sin(angle) * radius);
      ring.push(point.toArray());
    }
    cord(braid, ring, [upper ? .079 : .039, .018], i % 2 ? tissue : darkTissue, 19, 7, true);
  }
  const mesh = braid.mount(node, 'Woven Graft tendons');
  mesh.castShadow = !low;
}

function kneeThreads(root: THREE.Object3D, high: THREE.Object3D, low: THREE.Object3D, sign: number,
  leg: THREE.Vector3, material: THREE.MeshStandardMaterial) {
  const fibers = 4;
  const rings = 9;
  const sides = 6;
  const vertexCount = fibers * rings * sides;
  const points = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const tints = new Float32Array(vertexCount * 3);
  const indices: number[] = [];
  const color = new THREE.Color();
  for (let fiber = 0; fiber < fibers; fiber++) {
    color.setHex([soot, darkTissue, tissue, vein][fiber]);
    for (let ring = 0; ring < rings; ring++) {
      for (let side = 0; side < sides; side++) {
        const i = fiber * rings * sides + ring * sides + side;
        color.toArray(tints, i * 3);
        if (ring === rings - 1) continue;
        const next = i - side + (side + 1) % sides;
        indices.push(i, next, i + sides, next, next + sides, i + sides);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage);
  const normal = new THREE.BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('color', new THREE.BufferAttribute(tints, 3));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Stretching joint tendons';
  mesh.frustumCulled = false;
  root.add(mesh);

  const start = new THREE.Vector3();
  const end = new THREE.Vector3();
  const middle = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const basis = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const radial = new THREE.Vector3();
  const point = new THREE.Vector3();
  const outward = new THREE.Vector3(0, 0, sign);
  const lastHighPosition = new THREE.Vector3(Infinity, 0, 0);
  const lastLowPosition = new THREE.Vector3();
  const lastHighRotation = new THREE.Quaternion();
  const lastLowRotation = new THREE.Quaternion();
  return () => {
    if (lastHighPosition.equals(high.position) && lastLowPosition.equals(low.position) &&
      lastHighRotation.equals(high.quaternion) && lastLowRotation.equals(low.quaternion)) return;
    lastHighPosition.copy(high.position);
    lastLowPosition.copy(low.position);
    lastHighRotation.copy(high.quaternion);
    lastLowRotation.copy(low.quaternion);
    for (let fiber = 0; fiber < fibers; fiber++) {
      const lift = .105 + fiber * .079;
      start.copy(leg).multiplyScalar(.76 + fiber * .03);
      start.z += lift * sign;
      start.applyQuaternion(high.quaternion).add(high.position);
      end.set((fiber - 1.5) * .041, -.24 + fiber * .027, lift * sign)
        .applyQuaternion(low.quaternion).add(low.position);
      middle.copy(start).lerp(end, .48).addScaledVector(outward, .11 + fiber * .014);
      for (let r = 0; r < rings; r++) {
        const t = r / (rings - 1);
        const inv = 1 - t;
        point.copy(start).multiplyScalar(inv * inv)
          .addScaledVector(middle, 2 * t * inv).addScaledVector(end, t * t);
        tangent.copy(middle).sub(start).multiplyScalar(inv)
          .addScaledVector(basis.copy(end).sub(middle), t).normalize();
        basis.crossVectors(tangent, outward).normalize();
        axis.crossVectors(tangent, basis);
        const radius = (.044 - fiber * .0045) * (.82 + .25 * Math.sin(r * 2.4));
        for (let j = 0; j < sides; j++) {
          const angle = j / sides * TAU;
          radial.copy(basis).multiplyScalar(Math.cos(angle)).addScaledVector(axis, Math.sin(angle));
          const i = fiber * rings * sides + r * sides + j;
          normal.setXYZ(i, radial.x, radial.y, radial.z);
          position.setXYZ(i, point.x + radial.x * radius, point.y + radial.y * radius, point.z + radial.z * radius);
        }
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
  };
}

function sailSurface(
  start: Point, length: number, lift: number, drift: number, width: number, seed: number, low: boolean,
  membrane: DetailBatch, structure: DetailBatch,
) {
  const random = randomSource(seed);
  function outside(t: number, edge: number): Point {
    const curl = Math.sin(t * 3.32) * lift;
    const spread = width * Math.pow(Math.sin(t * Math.PI), .82);
    return [
      start[0] + t * length + .12 * Math.sin(t * 8 + edge),
      start[1] + curl + t * drift + spread * -.62 * edge + .10 * Math.sin(t * 17 + edge * 1.7),
      start[2] + .40 * Math.sin(t * 2.4) + spread * .79 * edge + t * .19 * Math.sin(seed),
    ];
  }
  const holes = Array.from({ length: low ? 12 : 19 }, () => ({
    t: .13 + random() * .77, v: .07 + random() * .86, a: .020 + random() * .111, b: .034 + random() * .27,
  }));
  const n = low ? 25 : 45;
  const h = low ? 7 : 12;
  const geometry = new THREE.BufferGeometry();
  const verts: number[] = [];
  const faces: number[] = [];
  const color: number[] = [];
  const tint = new THREE.Color();
  for (let row = 0; row <= n; row++) {
    const t = row / n;
    for (let column = 0; column <= h; column++) {
      const v = column / h;
      const [x,y,z] = outside(t, v * 2 - 1);
      verts.push(x, y + .02 * Math.sin(v * 49 + t * 24), z);
      const shade = .76 + .21 * Math.sin(t * 12 + v * 17 + seed) + .16 * random();
      tint.setHex(0xd2b395).multiplyScalar(shade).toArray(color, color.length);
      if (row >= n || column >= h) continue;
      const tt = t + .5 / n;
      const vv = v + .5 / h;
      const center = row * (h + 1) + column;
      const missing = holes.some(hole =>
        ((tt - hole.t) / hole.a) ** 2 + ((vv - hole.v) / hole.b) ** 2 < 1 + .17 * Math.sin(vv * 73 + tt * 45));
      if (!missing && !(t > .77 && random() < .26)) {
        faces.push(center, center + h + 1, center + 1, center + 1, center + h + 1, center + h + 2);
      }
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  membrane.add(geometry, 0xffffff, origin);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));

  const rib = Array.from({ length: 10 }, (_, i) => outside(i / 9, -.88));
  cord(structure, rib, [.123, .004], 0xcdb89b, 26, 7, true);
  const opposite = Array.from({ length: 9 }, (_, i) => outside(.072 + i / 9 * .89, .92));
  cord(structure, opposite, [.065, .004], 0xa89075, 20, 6);
  for (let branch = 0; branch < (low ? 7 : 11); branch++) {
    const t = .13 + branch * .74 / 11;
    const lower = Math.min(.975, t + .08 + random() * .19);
    cord(structure, [outside(t, -.86), outside(lerp(t, lower, .47), -.14), outside(lower, .88)],
      [.012 + random() * .015, .005], branch % 3 ? fiber : bone, 8, 5, true);
  }
  for (let rag = 0; rag < (low ? 4 : 7); rag++) {
    const t = .60 + random() * .34;
    const tip = outside(t, random() > .45 ? -1 : 1);
    cord(structure, [outside(t - .11, -.39), tip,
      [tip[0] + .25, tip[1] - .12, tip[2] + .08],
      [tip[0] + .38 + random() * .53, tip[1] - .13 - random() * .31, tip[2] + .11]],
      [.021, .0018], rag % 2 ? fiber : bone, 11, 5);
  }
}

function makeDish(walker: THREE.Object3D, batch: DetailBatch, low: boolean) {
  const position: Point = [-1.92, 5.43, .40];
  const center = vec(position);
  const facing = new THREE.Vector3(-.56, .52, .73).normalize();
  const rimRight = new THREE.Vector3().crossVectors(axisY, facing).normalize();
  const rimUp = new THREE.Vector3().crossVectors(facing, rimRight).normalize();
  // The original dish shares meshes with the rest of the roof. Keep those
  // meshes and pull the Graft over the upper rim and feed assembly.
  const edge = (a: number, radius = .64, depth = .17) => center.clone()
    .addScaledVector(rimRight, Math.cos(a) * radius)
    .addScaledVector(rimUp, Math.sin(a) * radius)
    .addScaledVector(facing, depth).toArray();
  cord(batch, [edge(.32), edge(.62), edge(1.04, .67), edge(1.49, .64), edge(1.80, .29, .27)],
    [.065, .037], 0x74584a, 17, 7, true);
  cord(batch, [edge(3.07), edge(3.76), edge(4.08), edge(4.43), edge(4.66, .35, .12)],
    [.052, .033], bone, 16, 7, true);
  for (let i = 0; i < (low ? 4 : 8); i++) {
    const anchor = edge(.51 + .29 * i);
    cord(batch, [
      [anchor[0] + .51 + i * .08, 4.90 + (i % 3) * .13, anchor[2] - .30 + (i % 2) * .18],
      [anchor[0] + .29, anchor[1] - .05, anchor[2] - .10],
      anchor, edge(.55 + i * .45, .18, .32),
    ], [.025 + (i % 3) * .009, .004], i % 3 === 1 ? bone : tissue, 12, 6);
  }
  const dish = walker.getObjectByName('roof_machinery_and_communications__exposed_piston_steel');
  if (!(dish instanceof THREE.Mesh)) return;
  // A sag across the dish cap opens the bent rim while neighboring vents
  // remain intact. This operates on a private copy of the asset geometry.
  const deformed = dish.geometry.clone();
  const buffer = deformed.getAttribute('position');
  for (let i = 0; i < buffer.count; i++) {
    const x = buffer.getX(i) + dish.position.x;
    const y = buffer.getY(i) + dish.position.y;
    const z = buffer.getZ(i) + dish.position.z;
    if (x < -1.52 && y > 5.41) {
      const bend = THREE.MathUtils.smoothstep(y, 5.41, 5.96) * THREE.MathUtils.smoothstep(z, -.48, .75);
      buffer.setY(i, buffer.getY(i) - bend * .36);
      buffer.setX(i, buffer.getX(i) - bend * .16);
    }
  }
  deformed.computeVertexNormals();
  dish.geometry = deformed;
}

function hullRoots(batch: DetailBatch, low: boolean, random: () => number) {
  for (const side of [-1, 1]) {
    for (let branch = 0; branch < (low ? 10 : 18); branch++) {
      const lower = branch % 4 === 0;
      const end = .17 - random() * 3.3;
      const phase = random() * TAU;
      const start = 2.37 + .67 * random();
      const points: Point[] = [];
      const tEnd = lower ? .51 + random() * .78 : .14 + random() * 1.20;
      for (let j = 0; j < 8; j++) {
        const fraction = j / 7;
        const x = lerp(start, end, fraction);
        const angle = lerp(.50 + random() * .7, tEnd, fraction)
          + Math.sin(fraction * 10 + phase) * .15;
        const radius = 1.291 + (lower ? .046 : .027) + .09 * (1 - fraction) + .018 * (branch % 3);
        const y = 3.50 + radius * (lower ? -Math.cos(angle) : Math.cos(angle));
        points.push([x, y, side * radius * Math.sin(angle)]);
      }
      cord(batch, points, [.034 + random() * .035, .003], branch % 3 === 0 ? bone : fiber, 21, 6, true);
      const attach = points[3 + branch % 2];
      const spur: Point[] = [attach, [attach[0] - .25, attach[1] - .1, attach[2] * 1.06],
        [attach[0] - .45 - random() * .26, attach[1] - .2 - random() * .43, attach[2] * .97]];
      cord(batch, spur, [.019, .002], branch % 4 === 0 ? tissue : bone, 9, 5);
    }

    // Rootlets under the glass crawl from the bulkhead toward the visible seat.
    for (let i = 0; i < (low ? 5 : 10); i++) {
      const angle = .19 + i * .155;
      const y = 3.53 + Math.cos(angle) * 1.08;
      const z = side * Math.sin(angle) * 1.08;
      const mid: Point = [-2.97 - (i % 3) * .086, y + .07 * Math.sin(i * 2), z * .96];
      cord(batch, [[-2.62, 4.46 - i * .032, side * .61], mid,
        [-3.34 - random() * .42, y + .10 - random() * .35, z * (.68 + .28 * random())]],
        [.019, .0023], i % 3 ? darkTissue : fiber, 12, 5);
    }
    // Black ropes tighten around the thrust housing and disappear under the aft plate.
    for (let i = 0; i < 8; i++) {
      const x = 2.48 + i * .16;
      const wanders = .11 * Math.sin(i * 2.52);
      const points: Point[] = [[x-.45,4.87,side*.58],[x-.22-wanders,4.65,side*1.07],
        [x-.10+wanders,4.22,side*1.18],[x+.18,3.75,side*(1.03+wanders)],
        [x+.09-wanders,3.37,side*1.08],[x+.36,3.03,side*.99],
        [x+.49+wanders,2.80,side*.71]];
      cord(batch, points, [.079 + wanders * .20, .027], i % 3 === 1 ? soot : tissue, 20, 6, true);
      const offset = points.slice(1, 6).map(([a,y,z]): Point => [a - .024, y + .021, z + side * .061]);
      cord(batch, offset, [.027, .007], i % 2 === 0 ? fiber : 0x9d7670, 14, 5, true);
    }

    // A few large roots break the parallel wrap and pull the mutation onto
    // the hull. The fine branching end of each root leaves the window clear.
    for (let strand = 0; strand < 4; strand++) {
      const scatter = strand * .11;
      const spine: Point[] = [[3.68+scatter,4.83,side*.58],
        [2.83+scatter,4.67,side*(.99+.13*Math.sin(strand))],
        [2.28+scatter*.18,4.40-scatter*.25,side*(1.13+scatter*.14)],
        [1.70+scatter*.89,4.19-scatter,side*(1.22+scatter*.11)],
        [1.12+scatter*.89,3.95-scatter*1.11,side*1.30],
        [.68+scatter,.27*Math.sin(strand)+3.45,side*1.315],
        [.13-scatter*.9,3.22-scatter*.26,side*1.22]];
      cord(batch, spine, [.082 - .007 * strand, .004], strand % 2 ? vein : bone, 22, 7, true);
      const attach = spine[3];
      cord(batch, [attach, [attach[0]+.13,attach[1]-.25,side*1.25],
        [attach[0]+.21,attach[1]-.58,side*1.34], [attach[0]+.06,attach[1]-.79,side*1.31]],
      [.027, .003], strand % 2 ? bone : fiber, 11, 5);
    }

    // The rear growth spans the split vat and ends inside the hip collar.
    // Broad roots share a centerline while thinner fibers separate at turns.
    const sweep: Point[] = [
      [3.42,4.92,side*.88], [3.32,4.51,side*1.12], [3.03,4.17,side*1.28],
      [2.68,3.97,side*1.41], [2.58,3.52,side*1.46], [2.30,3.22,side*1.49],
      [1.99,3.05,side*1.37], [1.85,2.64,side*1.29],
    ];
    cord(batch, sweep, [.238, .128], 0x60434e, 23, 8, true);
    for (let fiberIndex = 0; fiberIndex < (low ? 3 : 5); fiberIndex++) {
      const branch = sweep.map(([x,y,z], step): Point => {
        const angle = fiberIndex * 1.14 + step * .69;
        const swell = lerp(.20, .12, step / (sweep.length - 1));
        return [
          x + Math.sin(angle) * swell * .72,
          y + Math.sin(angle + .73) * swell * .68,
          z + side * Math.cos(angle) * swell,
        ];
      });
      const tint = [0x98716d, 0x826358, 0x3c3039, 0xa18873, 0x795057][fiberIndex];
      cord(batch, branch, [.071 - fiberIndex * .008, .022], tint, 22, 6, true);
    }
    const tributary: Point[] = [
      [4.04,4.48,side*.77], [3.83,4.24,side*1.01], [3.46,3.73,side*1.13],
      [3.17,3.35,side*1.13], [2.72,3.25,side*1.26], [2.22,3.12,side*1.36],
    ];
    cord(batch, tributary, [.136, .044], 0x503944, 19, 7, true);
    for (let n = 0; n < (low ? 2 : 3); n++) {
      const node = podShape(true, n * 2.43);
      node.scale(.19 - n * .031, .23 - n * .030, .14 - n * .013);
      const [x,y,z] = sweep[n + 2];
      batch.add(node, n % 2 ? 0x9b7472 : 0x8c686c, new THREE.Vector3(x + .139, y + .048, z + side*.13),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), .29 + n*.32));
    }
  }
}

function blossom(batch: DetailBatch) {
  const center: Point = [-2.38, 4.04, -1.48];
  cord(batch, [[-2.34,3.64,-1.275],[-2.32,3.84,-1.39],center], [.015,.009], 0x484a32, 10, 6);
  for (let petal = 0; petal < 8; petal++) {
    const theta = petal * TAU / 8;
    const x = Math.cos(theta);
    const y = Math.sin(theta);
    const shape = new THREE.SphereGeometry(1, 8, 5);
    shape.scale(.099,.047,.028);
    const location = new THREE.Vector3(center[0] + x * .076, center[1] + y * .071, center[2] - .035);
    const roll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1), theta);
    batch.add(shape, petal % 2 ? 0xc53a37 : 0xa92535, location, roll);
  }
  batch.add(new THREE.SphereGeometry(.037, 8, 6), 0x492721, vec(center).add(new THREE.Vector3(0,0,-.060)));
}

type Pod = { early: Point; late: Point; size: Point; rotation: number; salt: number };
const pods: Pod[] = [
  { early: [4.01,4.29,.61], late: [4.31,5.16,1.02], size: [1.06,.76,.72], rotation: -.58, salt: .6 },
  { early: [4.53,3.92,.36], late: [4.66,4.96,.31], size: [.68,.65,.61], rotation: .21, salt: .4 },
  { early: [3.43,4.26,-.62], late: [3.88,5.46,-1.04], size: [1.01,.72,.79], rotation: .32, salt: .2 },
  { early: [3.74,4.73,-.37], late: [2.47,6.25,-.73], size: [1.31,.95,.95], rotation: -.16, salt: 1 },
  { early: [3.28,4.71,.55], late: [.77,5.51,.64], size: [.91,.69,.77], rotation: -.47, salt: .46 },
  { early: [3.21,4.67,-.22], late: [1.07,6.30,-.54], size: [.74,.75,.71], rotation: -.24, salt: .63 },
  { early: [4.10,4.10,-.47], late: [3.33,6.53,-.12], size: [1.01,.72,.86], rotation: .43, salt: .89 },
  { early: [3.57,4.06,.74], late: [2.58,6.15,1.03], size: [.95,.90,.86], rotation: -.16, salt: .62 },
  { early: [3.50,3.55,.77], late: [3.57,4.08,.84], size: [.58,.52,.55], rotation: .48, salt: .27 },
  { early: [4.23,3.41,-.48], late: [4.21,3.97,-.67], size: [.51,.57,.49], rotation: -.62, salt: .45 },
  { early: [3.92,4.39,-.64], late: [4.53,5.46,-.65], size: [.73,.59,.63], rotation: -.43, salt: .65 },
  { early: [3.29,4.47,.28], late: [1.25,6.45,.26], size: [.54,.55,.54], rotation: -.84, salt: .32 },
  { early: [3.85,4.31,-.31], late: [4.02,6.11,-1.39], size: [.44,.51,.56], rotation: .2, salt: .63 },
  { early: [3.60,3.80,.42], late: [2.16,4.61,1.22], size: [.43,.51,.42], rotation: .13, salt: .31 },
  { early: [3.39,4.05,-.58], late: [2.33,4.75,-1.19], size: [.56,.45,.49], rotation: -.15, salt: .38 },
  { early: [4.01,4.41,.20], late: [4.04,6.06,.12], size: [.58,.61,.62], rotation: -.51, salt: .91 },
  { early: [4.25,4.02,-.67], late: [4.94,4.78,-.54], size: [.45,.35,.37], rotation: -.51, salt: .35 },
  { early: [3.45,3.87,-.71], late: [2.95,4.87,-1.30], size: [.49,.32,.24], rotation: .19, salt: .70 },
  { early: [3.51,4.20,-.69], late: [2.05,5.35,-1.44], size: [.39,.31,.29], rotation: -.27, salt: .44 },
  { early: [3.41,4.24,.63], late: [1.50,5.02,1.20], size: [.33,.31,.24], rotation: .34, salt: .73 },
];

export function addGraftRig(walker: THREE.Object3D, low: boolean) {
  const random = randomSource(5631);
  const group = new THREE.Group();
  group.name = 'Project Graft exterior';
  walker.add(group);

  const sinew = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .84, side: THREE.DoubleSide,
  });
  const tendons = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .47 });
  const skin = podSkin(low);
  const color = new THREE.Color();
  const lobes = (low ? pods.slice(0, 17) : pods).map((pod, i) => {
    const carrier = new THREE.Group();
    carrier.name = 'Breathing Graft pod';
    group.add(carrier);
    const paint = new THREE.MeshStandardMaterial({
      map: skin, color: color.setHSL(.023 + pod.salt * .025, .16, .67 + .19 * pod.salt).clone(),
      bumpMap: low ? null : skin,
      bumpScale: .027,
      roughness: .70,
    });
    const body = new THREE.Mesh(podShape(low, i * 3.147), paint);
    body.castShadow = !low;
    body.receiveShadow = true;
    carrier.add(body);
    const cradle = new DetailBatch(sinew);
    podCradle(cradle, [0,0,0], [1,1,1], i * 1.21, random, low);
    cradle.mount(carrier, 'Pod fibers');
    return { pod, carrier };
  });

  const hull = new DetailBatch(sinew);
  hullRoots(hull, low, random);
  makeDish(walker, hull, low);
  blossom(hull);
  const relic = new THREE.TorusGeometry(.66, .066, 7, 28, Math.PI * 1.62);
  relic.rotateY(Math.PI * .5);
  hull.add(relic, 0x97774c, new THREE.Vector3(4.29,3.89,.35));
  cord(hull, [[2.37,4.17,-.89],[2.27,3.83,-1.13],[2.97,3.57,-1.05],[3.74,3.35,-.73],[4.72,3.48,-.24]],
    [.057,.041], 0x765133, 18, 8);
  const hullSignals = hull.mount(group, 'Hull roots, dish and blood blossom');
  hullSignals.castShadow = !low;

  const fan = new THREE.Group();
  fan.name = 'Swept fibrous membrane';
  fan.position.set(.88, 5.22, .16);
  group.add(fan);
  // Each rib sprouts from a different depth so the web reads from both sides.
  const ribs = new DetailBatch(sinew);
  const fabric = new DetailBatch(new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, side: THREE.DoubleSide,
    transparent: true, opacity: .79, depthWrite: false, forceSinglePass: true,
  }));
  sailSurface([.01,.05,.32], 5.45, 1.95, .34, .95, 41, low, fabric, ribs);
  sailSurface([.40,-.10,-.86], 5.64, 2.16, .23, 1.03, 95, low, fabric, ribs);
  sailSurface([1.42,.24,.36], 4.55, 1.38, -.20, .75, 63, low, fabric, ribs);
  sailSurface([2.31,-.44,-.55], 4.02, 1.23, -.65, .66, 65, low, fabric, ribs);
  if (!low) sailSurface([2.73,-.69,.67], 3.44, .57, -.21, .43, 87, low, fabric, ribs);
  // Larger hooked sepals emerge alongside the pods and taper behind them.
  // Layer the vein tones and forks along each curved support.
  for (const side of [-1, 1]) {
    for (let rib = 0; rib < (low ? 3 : 4); rib++) {
      const step = rib * .54;
      const edge: Point[] = [
        [.23+step,-.49-step*.12,side*.95],
        [.48+step,.03-step*.13,side*(1.12+step*.09)],
        [.90+step,.79-step*.13,side*(1.57-step*.14)],
        [1.46+step,1.38-step*.22,side*(1.67-step*.18)],
        [2.24+step,1.63-step*.30,side*(1.41-step*.21)],
        [3.07+step,1.55-step*.36,side*(.98-step*.19)],
        [3.84+step,1.22-step*.43,side*(.73-step*.15)],
        [4.91+step,.71-step*.53,side*(.62-step*.12)],
      ];
      cord(ribs, edge, [.175 - .019 * rib, .004], rib % 2 ? 0xb3a282 : 0xd7bd98, 25, 8, true);
      const secondary = edge.slice(1,7).map(([x,y,z]): Point => [x-.026,y-.09,z+side*.074]);
      cord(ribs, secondary, [.059, .016], rib % 2 ? bone : fiber, 19, 6, true);
      for (let joint = 1; joint <= 5; joint++) {
        const [x,y,z] = edge[joint];
        cord(ribs, [[x,y,z],[x+.18,y-.19,z+side*.068],
          [x+.31,y-.34,z+side*.084],[x+.59,y-.54,z-side*.044]],
        [.043 - joint*.005,.003], joint % 2 ? bone : vein, 9, 5, true);
      }
    }
  }
  ribs.mount(fan, 'Torn web spines');
  fabric.mount(fan, 'Perforated membrane');

  const legs: THREE.Object3D[] = [];
  walker.traverse(object => { if (object.userData.role === 'leg-assembly') legs.push(object); });
  const threads: (() => void)[] = [];
  for (const root of legs) {
    const upper = root.getObjectByName(root.name + '_Upper');
    const lower = root.getObjectByName(root.name + '_Lower');
    if (!upper || !lower) continue;
    const hip = vec(root.userData.restHip);
    const knee = vec(root.userData.restKnee);
    const ankle = vec(root.userData.restAnkle);
    const upperDelta = knee.clone().sub(hip);
    const lowerDelta = ankle.clone().sub(knee);
    const side = Math.sign(hip.z);
    braidedLeg(upper, upperDelta, side, hip.x > 0, true, tendons, low, random);
    braidedLeg(lower, lowerDelta, side, hip.x > 0, false, tendons, low, random);
    threads.push(kneeThreads(root, upper, lower, side, upperDelta, tendons));
  }

  function update(seconds: number, phase: number, intensity: number) {
    intensity = clamp(intensity, 0, 1);
    const phaseTime = seconds * 1.95;
    const breath = Math.sin(phaseTime);
    const gait = Math.sin(TAU * phase);
    for (let i = 0; i < lobes.length; i++) {
      const { pod, carrier } = lobes[i];
      const breathing = 1 + (.025 + .021 * intensity) * Math.sin(phaseTime + i * .61) + .017 * gait;
      const size = lerp(i < 4 ? .57 : .27, 1, intensity);
      carrier.position.set(
        lerp(pod.early[0], pod.late[0], intensity),
        lerp(pod.early[1], pod.late[1], intensity) + .036 * intensity * gait,
        lerp(pod.early[2], pod.late[2], intensity),
      );
      carrier.rotation.set(.36 * Math.sin(i * 1.78) + .047 * breath, i * 2.21, pod.rotation + .051 * gait);
      carrier.scale.set(pod.size[0] * size * breathing, pod.size[1] * size / Math.sqrt(breathing),
        pod.size[2] * size * breathing);
    }
    fan.position.set(lerp(3.33, .88, intensity), lerp(4.31, 5.22, intensity), .16);
    fan.scale.set(lerp(.24, 1, intensity), lerp(.29, 1, intensity), lerp(.44, 1, intensity));
    fan.rotation.set(.052 * gait + .029 * breath, .035 * Math.sin(seconds * 3.1), .048 * gait + .037 * breath);
    for (const settle of threads) settle();
  }
  update(0, 0, 1);
  return { update };
}
