import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { labFrontStair, labHangar, labRearStair, labUpper } from './lab-layout';
import { type Coordinates, label, plane, seeded, type SolidBatch, solidBatch } from './lab-materials';

const enamel = '#c3b69c';
const apron = '#9f8f76';
const frame = '#55554b';
const edge = '#6f6858';
const rust = '#8d5d47';
const dark = '#353a35';
const tau = Math.PI * 2;

function glassMaterial(opacity: number, color: string) {
  return new THREE.MeshStandardMaterial({
    color, roughness: .42, metalness: .05, transparent: true, opacity,
    depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  });
}

function rails(batch: SolidBatch, x: number, zs: number[], ys: number[], paint = frame) {
  for (let i = 0; i < zs.length; i++) {
    batch.tube([x, ys[i], zs[i]], [x, ys[i] + .88, zs[i]], .061, paint);
    batch.box([x, ys[i] + .02, zs[i]], [.22, .08, .22], dark);
    if (i === 0) continue;
    batch.tube([x, ys[i - 1] + .9, zs[i - 1]], [x, ys[i] + .9, zs[i]], .073, edge);
    batch.tube([x, ys[i - 1] + .5, zs[i - 1]], [x, ys[i] + .5, zs[i]], .042, paint);
  }
}

function stair(batch: SolidBatch, low: number, high: number, center: number, width: number, lowY: number, highY: number) {
  const count = 14;
  const size = (high - low) / count;
  const rise = (highY - lowY) / count;
  for (let i = 0; i < count; i++) {
    const top = lowY + rise * (i + .5);
    const z = low + size * (i + .5);
    batch.box([center, top - .085, z], [width, .17, Math.abs(size) + .014], i % 3 === 1 ? '#665e50' : '#776b54');
    batch.box([center, top + .004, z - Math.sign(size) * (Math.abs(size) * .5 - .033)], [width - .095, .018, .058], '#a38a60');
    for (const x of [center - width * .29, center + width * .29]) {
      batch.box([x, top + .012, z], [.21, .012, Math.abs(size) * .65], '#514a3c');
    }
  }
  for (const x of [center - width * .456, center + width * .456]) {
    batch.tube([x, lowY - .14, low], [x, highY - .14, high], .16, '#4d4a40', .16, 4);
    const stations = [0, .25, .5, .75, 1];
    rails(batch, x, stations.map(u => low + (high - low) * u), stations.map(u => lowY + (highY - lowY) * u));
  }
}

function serviceFittings(batch: SolidBatch) {
  const rng = seeded(38421);
  const floor = labUpper.y;
  // The isolation breaker is inset into the solid pier beside the hangar stair.
  batch.box([4.10, 3.92, -7.79], [1.25, 1.22, .10], '#5d6053');
  batch.box([4.10, 3.92, -7.73], [1.11, 1.08, .036], '#2d3028');
  batch.box([4.82, 3.90, -7.58], [.56, 1.12, .053], '#687060', -.54);
  for (const y of [3.48, 4.34]) {
    batch.tube([4.62, y - .088, -7.70], [4.62, y + .088, -7.70], .035, '#9b8970');
  }
  for (let i = 0; i < 5; i++) {
    const x = 3.72 + i * .166;
    batch.box([x, 4.16, -7.692], [.134, .24, .08], i === 2 ? '#9c7053' : '#8a8d78');
    batch.box([x, 4.16 + .024 * (i % 2), -7.632], [.074, .10, .046], '#d9c3a0', -.11);
    batch.thread([[x, 4.29, -7.67], [x, 4.42, -7.63], [4.10, 4.50, -7.66], [4.10, 4.74, -7.68]],
      .017, i % 2 ? rust : '#435046', 4);
    batch.thread([[x, 4.03, -7.66], [x + .12, 3.96, -7.54], [x - .05, 3.72, -7.57],
      [x + (i % 2 ? -.07 : .06), i % 2 ? 3.62 : 3.51, -7.66]], .020, i % 3 ? '#726548' : '#925547', 4);
  }
  for (let i = 0; i < 5; i++) {
    const y = 3.63 + i * .081;
    batch.box([4.80, y, -7.523], [.32, .023, .012], '#33392f', -.54);
    batch.box([4.80, y - .017, -7.518], [.32, .013, .012], '#979582', -.54);
  }
  batch.box([4.07, 3.58, -7.68], [.83, .052, .092], edge);
  for (const x of [3.58, 4.61]) for (const y of [3.42, 4.42]) {
    batch.tube([x, y, -7.75], [x, y, -7.69], .028, '#bbb192', .026, 6);
  }
  // Run the heavy feed along the ceiling, with a dropped span near the failed panel.
  for (const x of [-4.6, 4.65]) {
    for (let i = 0; i < 3; i++) {
      const offset = x + .127 * i;
      const color = ['#35382f', '#696952', '#855c44'][i];
      const path: Coordinates[] = [[offset, 5.56, 9.96]];
      for (let j = 1; j <= 21; j++) {
        const z = 10.4 - j * .829;
        const slack = .14 + (j >= 16 ? .13 : 0);
        const sag = slack * Math.sin(j * Math.PI / 3.5) ** 2;
        path.push([offset + .07 * Math.sin(j * .94 + i), 5.56 - sag - .034 * i, z]);
      }
      batch.thread(path, .031 + (2 - i) * .006, color, 5);
      if (x > 0) batch.thread([[offset, 5.56, -7], [offset, 5.35, -7.51], [offset, 4.88, -7.65],
        [4.1 + .041 * i, 4.74, -7.68]], .036, color, 5);
    }
    for (const z of [-7, -4.1, -1.2, 1.7, 4.6, 7.5]) {
      batch.box([x + .13, 5.56, z], [.47, .055, .095], '#8c8470');
      for (const dx of [-.083, .34]) {
        batch.box([x + dx, 5.64, z], [.041, .222, .080], '#6e6f61');
      }
    }
  }
  // Missing kick plates reveal old mounting holes. Occupied panels collect runoff at their seams.
  for (const side of [-1, 1]) for (let i = 0; i < 10; i++) {
    const z = -7.10 + i * 1.9;
    const wall = 7.775 * side;
    if ((i + side) % 4) {
      batch.box([wall, floor + .144, z], [.116, .29, 1.83], i % 2 ? '#686b58' : '#74735f');
      batch.box([wall - side * .056, floor + .273, z], [.020, .021, 1.74], '#ad9b7a');
    }
    for (const d of [-.76, .76]) batch.box([wall - side * .073, floor + .22, z + d],
      [.035, .039, .037], '#9f8e70');
    // Place the stains on window jambs as well as on the unbroken concrete.
    const face = wall - side * .034;
    for (let j = 0; j < 7; j++) {
      const lean = (rng() - .5) * .14;
      const offset = z + (j % 2 ? .86 : -.86) + .05 * (rng() - .5);
      const y = 5.21 - rng() * .4;
      const a: Coordinates = [face, y, offset - .014 - .034 * rng()];
      const b: Coordinates = [face, y + .04, offset + .023 + .061 * rng()];
      const c: Coordinates = [face - .002 * side, y - .17 - rng() ** 2 * 1.33, offset + lean];
      batch.triangle(a, side > 0 ? c : b, side > 0 ? b : c, j % 3 ? '#a09173' : '#837b62');
    }
  }
}

function floorWear(batch: SolidBatch) {
  const rng = seeded(8976);
  const floor = labUpper.y;
  const deposits = [
    [-5.3, -.9, 2.4, 4.9], [4.13, -5.73, 1.2, 1.52], [6.49, 2.12, .73, 1.62],
  ];
  for (const [x, z, width, length] of deposits) {
    const colors = ['#81765f', '#6d634e', '#625746', '#554c3e'];
    // Concentric patches read as old liquid and an evaporated mineral edge.
    const outline = Array.from({ length: 38 }, () => .70 + rng() * .28);
    for (let j = 0; j < colors.length; j++) {
      const y = floor + .006 + j * .0015;
      const fraction = 1 - .192 * j;
      const center: Coordinates = [x, y, z];
      const rim = (n: number): Coordinates => {
        const theta = tau * n / outline.length;
        const radius = outline[n % outline.length] * fraction;
        return [x + Math.cos(theta) * width * radius, y, z + Math.sin(theta) * length * radius];
      };
      for (let n = 0; n < outline.length; n++) batch.triangle(center, rim(n + 1), rim(n), colors[j]);
    }
  }
  for (let i = 0; i < 104; i++) {
    const x = (rng() < .65 ? -1 : 1) * (2.5 + rng() * 4.94);
    const z = -7.17 + rng() * 11.9;
    batch.box([x, floor + .014, z], [.018 + rng() * .047, .003, .063 + rng() ** 3 * .24],
      i % 3 ? '#847865' : '#b1a187', -1.2 + 2.4 * rng());
  }
  // Paper scraps are flat against the floor beside the desks and the broken panel.
  for (const [x, z, yaw] of [[3.96, -7.35, -.13], [4.64, -6.98, .89],
    [-7.16, 8.55, -.56], [-6.36, -6.48, .18], [6.93, 2.93, .44]]) {
    const transform = (u: number, v: number): Coordinates =>
      [x + u * Math.cos(yaw) + v * Math.sin(yaw), floor + .022, z - u * Math.sin(yaw) + v * Math.cos(yaw)];
    batch.box([x, floor + .016, z], [.17, .009, .263], '#9f9375', yaw);
    batch.triangle(transform(.085, -.13), transform(.036, -.13), transform(.085, -.085), '#64604c');
    for (let row = 0; row < 8; row++) {
      batch.box(transform(-.023, -.084 + .023 * row), [.077 + .038 * rng(), .0014, .0035],
        row < 2 ? '#71523d' : '#5f5949', yaw);
    }
  }
}

export function buildLabShell(root: THREE.Group, detail: THREE.Group) {
  const slab = solidBatch(root, 'Lab 7 · concrete structure and cladding', 'concrete');
  const trim = solidBatch(detail, 'Bolted lintels, conduits and siding joints', 'steel');
  const interior = solidBatch(detail, 'Floor plates, safety rails and grated stairs', 'concrete');
  const random = seeded(2019);
  const upper = labUpper.y;
  const roof = 5.9;
  const windows: THREE.BufferGeometry[] = [];
  slab.box([0, 1.24, 1.5], [16.05, 2.5, 19], apron);
  slab.box([0, upper - .075, 1.5], [16.15, .15, 19.1], '#9c927d');
  for (const x of [-7.94, 7.94]) {
    for (let i = 0; i < 10; i++) {
      const z = -7.15 + i * 1.9;
      const cracked = i === 2 && x < 0 || i === 4 && x > 0;
      const window = i === 1 || i === 5 || i === 7;
      if (window || cracked) {
        slab.box([x, 2.97, z], [.28, .74, 1.91], '#a59882');
        slab.box([x, 5.55, z], [.28, .7, 1.91], enamel);
        for (const dz of [-.88, .88]) slab.box([x, 4.29, z + dz], [.28, 2.17, .18], enamel);
        if (window) {
          windows.push(new THREE.PlaneGeometry(1.52, 1.84)
            .rotateY(Math.sign(x) * Math.PI * .5).translate(x, 4.21, z));
          for (const h of [3.3, 5.12]) trim.box([x, h, z], [.34, .075, 1.66], frame);
          trim.box([x, 4.21, z], [.34, 1.85, .064], frame);
        } else {
          slab.triangle([x, 3.28, z - .81], [x, 4.31, z - .81], [x, 3.26, z + .32], '#988872');
          slab.triangle([x, 5.23, z + .82], [x, 4.44, z + .82], [x, 5.24, z - .31], '#978671');
        }
      } else {
        slab.box([x, 4.27, z], [.29, 3.27, 1.91], i % 3 ? enamel : '#ada087');
      }
      trim.box([x, 3.05, z - .92], [.34, .12, .055], dark);
      trim.box([x, 5.37, z - .92], [.34, .12, .055], dark);
      trim.box([x, 1.66, z], [.13, .42, 1.48], ['#aa997c', '#ae9c80', '#a4947d'][i % 3]);
      for (const k of [-1, 1]) {
        trim.box([x - .04, 3.22, z + k * .78], [.38, .06, .065], frame);
      }
    }
  }
  const corridorGlass = new THREE.Mesh(mergeGeometries(windows)!, glassMaterial(.34, '#8dafa0'));
  corridorGlass.name = 'Dust clouded corridor windows';
  detail.add(corridorGlass);
  for (const window of windows) window.dispose();
  for (const x of [-4.8, 4.8]) {
    slab.box([x, 4.2, 10.96], [6.4, 3.21, .29], enamel);
    slab.box([x, 3.33, 11.12], [6.2, .28, .13], frame);
    for (const dx of [-2.4, -.8, .8, 2.4]) {
      trim.box([x + dx, 4.24, 11.12], [.032, 2.11, .025], edge);
      trim.box([x + dx + .13, 4.95, 11.13], [.055, .069, .07], dark);
    }
  }
  slab.box([0, 5.59, 10.96], [3.6, .62, .38], enamel);
  for (const x of [-1.51, 1.51]) {
    slab.box([x, 3.87, 10.94], [.25, 2.57, .46], frame);
    trim.box([x, 4, 11.19], [.095, 2.13, .10], rust);
  }
  trim.box([0, 5.24, 11.07], [3.75, .19, .54], frame);
  trim.box([0, 5.36, 11.18], [3.85, .09, .37], rust);
  trim.box([.53, 2.61, 10.9], [1.09, .032, .25], '#919482');
  slab.box([0, 1.05, 10.93], [16.2, .42, .36], apron);
  for (const x of [-6.35, -4.15, 4.15, 6.35]) {
    trim.box([x, 1.3, 11.17], [1.22, .89, .35], frame);
    trim.box([x, 1.3, 11.38], [1.06, .7, .06], '#969481');
    for (let i = 0; i < 7; i++) trim.box([x, 1.02 + .09 * i, 11.42], [.99, .034, .028], dark);
  }
  label(detail, 'Laboratory identification', ['LAB – 7', 'TYRELL  ·  AGRICULTURAL RESEARCH'], [-4.77, 4.64, 11.155], [5.15, 1.18], 0, '#4b493c', '#c2b293');
  label(detail, 'Personnel entry sign', ['FIELD ENTRY', 'CULTURE DIVISION  ·  07'], [0, 5.62, 11.17], [2.65, .44]);
  // The torn rear panel leaves a clear view into the hangar from the upstairs ledge.
  slab.box([-5.54, 4.22, -7.96], [4.9, 3.16, .28], enamel);
  slab.box([4.04, 4.23, -7.96], [2.36, 3.18, .28], apron);
  slab.box([0, 5.66, -7.98], [6.08, .45, .27], enamel);
  slab.triangle([-3.06, 3.45, -8.01], [-3.06, 5.42, -8.01], [1.8, 5.42, -8.01], '#b4a389');
  slab.triangle([2.88, 3.43, -8.01], [2.88, 5.43, -8.01], [.24, 3.51, -8.01], '#a18c75');
  slab.box([-.22, 2.87, -7.95], [5.7, .54, .24], '#a2957e');
  trim.tube([-2.83, 3.16, -8.03], [2.65, 3.16, -8.03], .075, frame);
  for (const x of [-2.5, -.9, .75, 2.4]) {
    trim.tube([x, 2.6, -7.92], [x, 3.19, -7.92], .052, dark);
  }
  slab.box([6.57, 5.54, -8], [2.63, .58, .44], enamel);
  for (const x of [5.25, 7.92]) trim.box([x, 3.92, -7.96], [.21, 2.63, .34], frame);
  label(detail, 'Containment hangar direction', ['HANGAR', 'SERVICE STAIR  ↓'], [6.54, 5.55, -7.71], [2.14, .4], 0, '#eecb92', '#5f5349');

  // Collar, roof deck and service equipment.
  for (const z of [-6.51, 9.42]) slab.box([0, roof - .09, z], [16.33, .19, 3.34], '#797569');
  for (const x of [-7.20, 7.20]) slab.box([x, roof - .09, 1.46], [1.93, .19, 12.75], '#797569');
  // A narrow service bridge bisects the light well.
  slab.box([0, roof - .09, -.10], [13.34, .19, .83], '#777064');
  for (const x of [-7.75, 7.75]) {
    slab.box([x, 6.08, 1.5], [.26, .27, 19.25], enamel);
    slab.box([x, 6.36, 1.5], [.14, .25, 19.29], frame);
  }
  for (const z of [-8.04, 11.04]) {
    slab.box([0, 6.08, z], [16.3, .27, .26], enamel);
    slab.box([0, 6.36, z], [16.3, .24, .14], frame);
  }
  // Open roof edges and exposed rafters reveal the structure from inside.
  for (const z of [-7, -4.1, -1.2, 1.7, 4.6, 7.5, 10.4]) {
    trim.box([0, roof - .18, z], [15.75, .17, .24], '#4f554c');
    for (const x of [-5.75, -.2, 5.35]) {
      trim.box([x, roof - .32, z], [.89, .075, .3], '#333b36');
      trim.box([x, roof - .363, z], [.65, .045, .21], '#666158');
    }
  }
  for (const [x, z, h] of [[-5.75, -4.5, 4.8], [6.8, 6.9, 5.35], [-4, 8, 2.64]]) {
    slab.box([x, roof + .41, z], [.88, .82, .83], frame);
    slab.tube([x, roof, z], [x, roof + h, z], .095, dark, .035);
    trim.tube([x - .57, roof + h - .67, z], [x + .57, roof + h - .67, z], .035, dark);
    trim.tube([x - .48, roof + .2, z + .42], [x, roof + h * .63, z], .035, frame);
    trim.tube([x + .44, roof + .2, z - .43], [x, roof + h * .63, z], .035, frame);
    slab.oval([x, roof + h, z], [.069, .1, .069], '#b29969');
  }
  for (const x of [-6.8, 6.8]) {
    slab.box([x, 6.54, -6.33], [1.57, 1.31, 1.82], frame);
    slab.box([x, 7.2, -6.33], [1.62, .12, 1.87], enamel);
    for (let k = 0; k < 7; k++) trim.box([x, 6.17 + k * .115, -5.41], [1.16, .046, .037], apron);
  }

  // Steel deck in the hangar, with a weathered saw-tooth roof and a split south wall.
  slab.box([0, .005, -14], [18.36, .23, 12.14], '#99917c');
  for (const x of [-9.1, 9.1]) {
    slab.box([x, 2.12, -14.02], [.3, 4.22, 12], '#a89a83');
    slab.box([x, 4.31, -14.02], [.44, .24, 12], frame);
    for (const z of [-18.66, -16.02, -13.36, -10.7, -8.25]) trim.box([x - Math.sign(x) * .18, 2.24, z], [.14, 4.03, .17], frame);
  }
  slab.box([0, 2.17, -20], [18.34, 4.33, .27], '#a6987e');
  slab.box([-7.3, 2.02, -8.18], [3.5, 4.05, .27], '#94836c');
  slab.box([8.35, 2.01, -8.18], [1.48, 4.05, .27], '#94836c');
  for (let i = 0; i < 11; i++) {
    const z = -19.61 + i * 1.04;
    if ([4, 5, 6, 7, 8].includes(i)) {
      const left = [-1.9, -2.9, -3.5, -2.8, -1.4][i - 4];
      const right = [3.45, 4.16, 4.8, 3.94, 3.36][i - 4];
      const surfaces = [[-9.1, left], [right, 9.1]];
      for (const [min, max] of surfaces) {
        slab.box([(min + max) * .5, 4.49, z], [max - min, .13, 1.04], i % 2 ? '#9d8d72' : '#97866f');
        trim.tube([min, 4.41, z], [max, 4.41, z], .087, frame);
      }
    } else {
      slab.box([0, 4.49, z], [18.28, .13, 1.04], i % 2 ? '#a0957f' : '#8d8371');
      trim.tube([-9.08, 4.39, z], [9.08, 4.39, z], .087, frame);
    }
  }
  // Broken rebar dips into the roof opening and leaves a sightline down to Graft.
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (2.6 + random() * 1.85), z = -16.18 + random() * 5.3;
    const dip = .14 + random() * .7;
    trim.thread([[x, 4.45, z], [x - side * .45, 4.44, z], [x - side * (.65 + random()), 4.4 - dip, z + .39]], .03, '#514938');
  }

  for (let z = -7.12; z < 11; z += 1.83) {
    interior.box([0, upper + .004, z], [15.45, .012, .017], '#918878');
  }
  for (const x of [-6.01, -3.01, 0, 3.01, 6.01]) {
    interior.box([x, upper + .008, 1.45], [.018, .012, 18.07], '#928b74');
  }
  for (const [x, z, length] of [[-1.63, 2, 12.0], [1.63, 2, 12.0], [7.72, -14.6, 10.4]]) {
    for (let i = 0; i < length; i += .49) {
      interior.box([x, (z < -10 ? labHangar.y : upper) + .013, z - length * .5 + i],
        [.075, .012, .3], '#a58a55');
    }
  }
  stair(interior, labFrontStair.maxZ, labFrontStair.minZ, 0, 5.1, 0, upper);
  stair(interior, labRearStair.minZ, labRearStair.maxZ, 6.575, 2.65, labHangar.y, upper);
  rails(interior, 4.74, [-8.15, -9.45, -10.75, labRearStair.minZ + .15], [2.51, 1.72, .94, .21]);
  for (const z of [-8.8, -9.8, -10.8, -11.8]) {
    trim.box([8.76, 1.62, z], [.06, .12, .42], '#3e3b34');
    trim.box([8.72, 1.64, z], [.032, .06, .27], '#c18f63');
  }
  serviceFittings(trim);
  floorWear(interior);
  slab.finish(true);
  trim.finish();
  interior.finish();
}

function dome(angle: number, pitch: number, bias = 0): Coordinates {
  return [
    (7.31 + bias) * Math.sin(angle) * Math.cos(pitch),
    6.32 + (5.37 + bias) * Math.sin(pitch),
    1.64 + (7.27 + bias) * Math.cos(angle) * Math.cos(pitch),
  ];
}

export function glassDome(root: THREE.Group, detail: THREE.Group) {
  const frameBatch = solidBatch(root, 'Lab 7 · steel ribs of the glass dome');
  const cracks = solidBatch(detail, 'Fractured glass seams and oxidized pane brackets');
  const segments = 32;
  const courses = 6;
  const random = seeded(40064);
  const positions: number[] = [], colors: number[] = [];
  const glass = new THREE.Color();

  function face(a: Coordinates, b: Coordinates, c: Coordinates) {
    for (const v of [a, b, c]) {
      positions.push(...v);
      colors.push(glass.r, glass.g, glass.b);
    }
  }

  for (let i = 0; i < segments; i++) {
    const a = i * tau / segments, b = (i + 1) * tau / segments;
    for (let j = 0; j < courses; j++) {
      const y = Math.PI * .5 * j / courses, upper = Math.PI * .5 * (j + 1) / courses;
      const missing = i > 20 && i < 27 && j > 1 || i > 9 && i < 13 && j >= 4;
      if (!(missing && (j + i) % 3)) frameBatch.tube(dome(a, y), dome(a, upper), .048, i % 4 ? frame : rust);
      if (!missing && j !== 5) frameBatch.tube(dome(a, y), dome(b, y), j ? .041 : .094, j ? '#746b57' : frame);
      if (missing || random() < .19 || j === 5) continue;
      const p0 = dome(a + .004, y + .008, .035);
      const p1 = dome(b - .004, y + .008, .035);
      const p2 = dome(a + .004, upper - .008, .035);
      const p3 = dome(b - .004, upper - .008, .035);
      glass.set(['#8da7a1', '#c1ba94', '#77948c', '#9aa6a0'][Math.floor(random() * 4)]);
      face(p0, p1, p2);
      if (random() < .58) face(p1, p3, p2);
      else {
        const chip = dome(a + (b - a) * .57, y + (upper - y) * .63, .035);
        face(p1, chip, p2);
        cracks.tube(p1, chip, .012, '#b1aa8f', .008, 3);
      }
      if (j < 3 && (i + j) % 5 === 0) {
        const midpoint = dome(a + (b - a) * .43, y + (upper - y) * .39, .052);
        cracks.thread([p0, midpoint, p3], .014, '#bfb99d', 3);
      }
    }
  }
  const surface = new THREE.BufferGeometry();
  surface.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  surface.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  surface.computeVertexNormals();
  root.add(new THREE.Mesh(surface, new THREE.MeshStandardMaterial({
    color: '#c4cfab', opacity: .52, transparent: true, depthWrite: false, vertexColors: true, side: THREE.DoubleSide, forceSinglePass: true,
    roughness: .45, metalness: .15,
  })));
  frameBatch.finish(true);
  cracks.finish();
  return dome;
}

// The surface colonies follow the dome ribs, then slump down two faces of the building.
export function exteriorGrowth(root: THREE.Group, detail: THREE.Group, atDome: typeof dome) {
  const bulk = solidBatch(root, 'Lab 7 · split organic lobes and collapsed membrane');
  const fibers = solidBatch(detail, 'Lab 7 · webbing, tears and stains');
  const random = seeded(44);
  const skins = ['#b5b28c', '#928d67', '#cbc3a2'];
  const lobes = ['#b88f83', '#c69e92', '#ae8479'];
  const shadow = '#514a3b';

  function taper(batch: SolidBatch, path: Coordinates[], width: number, color: string, tip = .19) {
    for (let i = 1; i < path.length; i++) {
      const radius = (step: number) => width * (1 - (1 - tip) * step / (path.length - 1));
      batch.tube(path[i - 1], path[i], radius(i - 1), color, radius(i), 5);
    }
  }

  function membrane(a: Coordinates, b: Coordinates, c: Coordinates, color: string) {
    const hem = midRib(b, c)[1];
    const fold: Coordinates = [(hem[0] + a[0]) * .5, (hem[1] + a[1]) * .5 - .15, (hem[2] + a[2]) * .5 + .08];
    for (const [u, v] of [[a, b], [b, hem], [hem, c], [c, a]]) {
      bulk.triangle(u, v, fold, color);
      bulk.triangle(v, u, fold, color);
    }
    for (const rim of [[a, b], [a, c], [b, hem, c]]) {
      taper(fibers, rim, .029, '#c3b99a', .56);
    }
    fibers.thread(midRib(a, hem), .016, '#766e53', 4);
  }

  const side: Coordinates[] = [
    [8.64,.12,9.44], [8.43,.89,8.78], [8.27,2.44,7.93], [8.22,4.03,7.21],
    [8.25,5.64,6.29], [7.86,6.47,5.43], atDome(1.02,.32,.24), atDome(.95,.51,.27),
    atDome(.90,.76,.33), atDome(.86,1.04,.23), atDome(.8,1.35,.12),
  ];
  const entry: Coordinates[] = [
    [3.86,.19,14.42], [3.95,.66,13.16], [4.48,1.87,11.68], [4.37,3.23,11.48],
    [3.79,4.64,11.41], [4.06,5.93,11.41], [3.16,6.45,9.53],
    atDome(.31,.20,.28), atDome(.39,.56,.36), atDome(.48,.93,.28),
  ];

  for (const [colony, path] of [entry, side].entries()) {
    taper(bulk, [...path].reverse(), .29, '#777359', .63);
    for (let i = 1; i < path.length; i++) {
      const anchor = path[i - 1];
      const knot = path[i];
      const grounded = (offset: number): Coordinates =>
        colony
          ? [8.12, Math.max(.05, knot[1] - .29), knot[2] + offset]
          : [Math.max(2.99, knot[0] + offset), Math.max(.05, knot[1] - .36), 11.21];
      const shift = (offset: number): Coordinates => i < 6 ? grounded(offset) : [
        knot[0] + (offset > 0 ? .6 : -.6), knot[1] - .24, knot[2] + offset * .55,
      ];
      for (const sign of [-1, 1]) {
        const branch = shift(sign * (.59 + random() * .83));
        const r = .22 + .48 * random();
        const center: Coordinates = [
          knot[0] + (colony ? .14 : sign * r * .53), knot[1] - .19 + random() * .26,
          knot[2] + (colony ? sign * r * .56 : .24),
        ];
        // Two overlapping scales around a shaded furrow read as one split lobe.
        bulk.oval(center, [r, r * 1.28, r * .8], shadow, [0, 0, sign * -.29]);
        for (let half = 0; half < 2; half++) {
          const p: Coordinates = [center[0] + (colony ? .12 : sign * half * r * .57),
            center[1] + (half ? -.34 : .37) * r, center[2] + (colony ? sign * half * r * .39 : r * .24)];
          bulk.oval(p, [r * .88, r * (.68 + .24 * random()), r * .79], lobes[(i + half) % lobes.length],
            [.42, sign * .45, sign * (.25 + random() * .4)]);
        }
        membrane(anchor, knot, branch, skins[(i + (sign > 0 ? 1 : 0)) % skins.length]);
        taper(fibers, [shift(sign * 1.37), center, ...midRib(center, anchor).slice(1)], .045, skins[i % 3]);
      }
    }
  }

  // A torn veil bridges the bulges and sags into the sand beside the steps.
  const lace = seeded(2026);
  const columns: Coordinates[][] = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 8 - 1;
    const path: Coordinates[] = [];
    const reach = u * (1.4 + lace() * .55);
    const slack = lace() * .24;
    for (let j = 0; j <= 26; j++) {
      const t = j / 26;
      const spread = .77 + .25 * Math.cos(t * 15 + u) + t ** 6;
      const y = 6.25 * (1 - t) - slack * Math.sin(t * 12);
      const x = 4.04 + Math.max(-1.26, reach * spread) + .23 * Math.sin(11*t + 2*u);
      const z = 11.19 + (1 - u*u) * (.69 + .19 * Math.sin(t * 27 + u)) + 3.25 * t ** 5;
      path.push([x, y, z]);
      if (i && j && lace() < .24) {
        const a = columns[i-1][j], b = path[j-1], c = path[j];
        fibers.triangle(a,b,c,skins[j%3]);
        fibers.triangle(c,b,a,skins[j%3]);
        taper(fibers, [a,c], .025, '#d4c5a3');
      }
    }
    taper(fibers, path, .037 + lace() * .041, i % 4 ? '#c5bd90' : '#787749', .42);
    columns.push(path);
  }

  for (let i = 0; i < 18; i++) {
    const origin = i < 11 ? entry[0] : side[0];
    const turn = tau * random(), reach = .52 + 2.45 * random();
    const x = Math.max(2.84, origin[0] + Math.cos(turn) * reach);
    const z = Math.max(i < 11 ? 11.25 : 5.1, origin[2] + Math.sin(turn) * reach);
    const end: Coordinates = [x, .008, z];
    const path = midRib(origin, end);
    path[1][1] = .13 + random() * .15;
    taper(fibers, path, .064 + .067 * random(), skins[i % 3]);
    const size = .15 + .47 * random();
    bulk.oval([x, .12 * size, z], [size, size * .23, size * .54], '#675c48',
      [0, turn, 0], true);
    if (i % 3 === 0 && x > 3.32) {
      bulk.oval([x, .19 * size, z], [size * .67, size * .67, size * .36], lobes[i % 3],
        [0, turn, .37]);
    }
  }

  // Hairline run-off fans out across the concrete below the front colony.
  for (let i = 0; i < 17; i++) {
    const x = 3.06 + 2.6 * random(), y = .44 + 3.72 * random();
    const p: Coordinates = [x, y, 11.125];
    const end: Coordinates = [x + .04 + random() * .14, Math.max(.07, y - .48 - random() * .76), 11.125];
    fibers.triangle([x - .02, y, p[2]], end, [x + .12, y + .09, p[2]], i % 3 ? '#8c7f65' : '#756b57');
  }
  bulk.finish(true);
  fibers.finish();
}

export function midRib(a: Coordinates, b: Coordinates): Coordinates[] {
  return [a, [(a[0] + b[0]) * .5 + .09, (a[1] + b[1]) * .5 - .24, (a[2] + b[2]) * .5 + .13], b];
}
