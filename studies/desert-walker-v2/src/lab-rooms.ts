import * as THREE from 'three';
import teamImage from './lab-team.webp';
import { labUpper } from './lab-layout';
import { type Coordinates, label, plane, seeded, type SolidBatch, solidBatch } from './lab-materials';
import { bones } from './lab-remains';
export { bones } from './lab-remains';

const deck = labUpper.y;
const timber = '#645044';
const stone = '#a29279';
const iron = '#3e4540';
const edge = '#797162';
const copper = '#ab8164';
const pale = '#cec1a0';
const patina = '#729086';
const fiber = '#938875';
const skin = '#9d8475';
const stain = '#574d37';
const tau = Math.PI * 2;
const marker = '#7d5b42';

function glassTube(group: THREE.Group, [x, y, z]: Coordinates, radius: number, index: number) {
  const positions: number[] = [], normals: number[] = [], colors: number[] = [];
  const flooded = index < 2;
  const count = 22;
  const meniscus = 1.26 - index * .21;
  const tint = new THREE.Color();
  const water = new THREE.Color('#739d81');
  const algae = new THREE.Color('#c5a983');
  const glass = new THREE.Color('#acd0c6');
  const dry = new THREE.Color('#697e71');
  function vertex(step: number, height: number, paint: THREE.Color, lift = 0) {
    const angle = step * tau / count;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    positions.push(x + (radius + lift) * dx, y + height, z + (radius + lift) * dz);
    normals.push(dx, 0, dz);
    tint.copy(paint).multiplyScalar(.78 + .21 * Math.sin(step * 3.72 + index));
    colors.push(tint.r, tint.g, tint.b);
  }
  for (let step = 0; step < count; step++) {
    const a = step + .002, b = step + .998;
    if (!flooded && (step <= 3 || step >= 19)) {
      const height = (step % 3 + 1) * .208 + .14;
      vertex(a, 0, dry); vertex(b, 0, dry); vertex(a, height, algae);
      if (step % 2) {
        vertex(b, 2.03, dry); vertex(a, 2.03, dry); vertex(b, 1.52, glass);
      }
      continue;
    }
    const heights = [0, meniscus - .043, meniscus - .015, meniscus + .031, meniscus + .14, 2.03];
    const stains = [dry, water, algae, algae, glass, dry];
    for (let row = 1; row < heights.length; row++) {
      const lo = heights[row - 1], hi = heights[row];
      const bottom = stains[row - 1], top = stains[row];
      vertex(a, lo, bottom); vertex(b, lo, bottom); vertex(a, hi, top);
      vertex(a, hi, top); vertex(b, lo, bottom); vertex(b, hi, top);
    }
  }
  // Add the shine and fractures to the cylinder's mesh. This keeps the
  // highlights in the same transparency pass as the rest of the glass.
  function etch(a: [number, number], b: [number, number], width: number, color: THREE.Color) {
    vertex(a[0] - width, a[1], color, .004);
    vertex(a[0] + width, a[1], color, .004);
    vertex(b[0], b[1], color, .004);
  }
  const glint = new THREE.Color('#d2dcd1');
  const crack = new THREE.Color('#b8c7b0');
  for (const side of [6, 16, 20]) {
    if (!flooded && side === 20) continue;
    etch([side + .3, 2.01], [side + .38, .38], .27, glint);
    etch([side + .91, .03], [side + .72, .67], .12, algae);
  }
  const impact = flooded ? 8.2 + index : 4.38;
  for (let ray = 0; ray < 7; ray++) {
    const turn = (ray - 3) * .81;
    const joint: [number, number] = [impact + .61 * Math.cos(turn), 1.48 + .14 * Math.sin(turn)];
    etch([impact, 1.48], joint, .037, crack);
    etch(joint, [joint[0] + .31, joint[1] + Math.sin(turn + .41) * .22], .026, crack);
    etch(joint, [joint[0] + .24, joint[1] - Math.sin(turn + .19) * .15], .018, dry);
  }
  const surface = new THREE.BufferGeometry();
  surface.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  surface.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  surface.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(surface, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .29, opacity: flooded ? .34 : .26, transparent: true,
    side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false,
  }));
  mesh.name = 'Containment cylinder glass ' + (index + 1);
  group.add(mesh);
}

function drape(batch: SolidBatch, a: Coordinates, b: Coordinates, sag: number, radius: number, paint: string) {
  const p: Coordinates = [a[0] * .67 + b[0] * .33, a[1] * .67 + b[1] * .33 - sag, a[2] * .67 + b[2] * .33];
  const q: Coordinates = [a[0] * .29 + b[0] * .71, a[1] * .29 + b[1] * .71 - sag, a[2] * .29 + b[2] * .71];
  batch.thread([a, p, q, b], radius, paint, 4);
}

// The septa fold around an uneven spine. Ragged gaps show the body and
// keep the tanks readable from both the aisle and the broken wall.
function tissueVeil(batch: SolidBatch, anchor: Coordinates, knots: Coordinates[], color: string) {
  let edge = anchor;
  for (let i = 0; i < knots.length - 1; i++) {
    const a = knots[i], b = knots[i + 1];
    const fold: Coordinates = [(edge[0] + a[0] + b[0]) / 3, (edge[1] + a[1] + b[1]) / 3 - .09,
      (edge[2] + a[2] + b[2]) / 3 - .021];
    for (const [from, to] of [[a, b], [b, edge], [edge, a]]) {
      if (i % 3 === 1 && to === edge) continue;
      batch.triangle(from, to, fold, color);
      batch.triangle(to, from, fold, color);
    }
    batch.tube(a, b, .011, '#ada183', .008, 4);
    edge = fold;
  }
}

function chair(batch: SolidBatch, [x, y, z]: Coordinates, yaw = 0) {
  batch.box([x, y + .43, z], [.48, .12, .48], '#51483e', yaw);
  batch.box([x - .21 * Math.cos(yaw), y + .76, z + .21 * Math.sin(yaw)], [.11, .64, .48], '#665c4d', yaw);
  for (const dx of [-.19, .19]) for (const dz of [-.19, .19]) {
    const lx = x + dx * Math.cos(yaw) + dz * Math.sin(yaw), lz = z - dx * Math.sin(yaw) + dz * Math.cos(yaw);
    batch.tube([lx, y, lz], [lx, y + .44, lz], .037, iron, .038, 4);
  }
}

function boxes(batch: SolidBatch, center: Coordinates, width: number, tiers: number) {
  for (let i = 0; i < tiers; i++) {
    const [x, y, z] = center;
    batch.box([x, y + .17 + i * .35, z], [.47, .34, width], i % 2 ? '#8c7865' : '#9a8c76');
    batch.box([x + .239, y + .2 + i * .35, z], [.025, .106, width * .84], edge);
    for (let dz = -.41 * width; dz < .4 * width; dz += width * .3) {
      batch.box([x + .26, y + .22 + i * .35, z + dz], [.034, .032, width * .14], copper);
    }
  }
}

function file(base: THREE.Group, name: string, content: [string, string], position: Coordinates, yaw: number) {
  const object = new THREE.Group();
  object.name = name;
  object.position.set(...position);
  object.rotation.y = yaw;
  base.add(object);
  const batch = solidBatch(object, name + ' hardware');
  batch.box([0, 0, 0], [.492, .058, .68], timber);
  batch.box([0, .036, 0], [.41, .015, .56], pale);
  batch.box([0, .048, -.245], [.28, .023, .064], iron);
  for (let i = 0; i < 12; i++) {
    const width = .23 + .088 * Math.sin(i * 13);
    batch.box([(width - .32) / 2, .044, -.18 + i * .030], [width, .003, .009], '#715e43');
  }
  batch.finish();
  label(object, name + ' seal', content, [0, .07, .209], [.35, .084], 0, '#634a30', '#c6b48d').rotation.x = -Math.PI / 2;
  return object;
}

function laboratoryTree(group: THREE.Group) {
  const housing = solidBatch(group, 'Sand plot and broken irrigation curb');
  const branches = solidBatch(group, 'First outdoor culture · trunk, roots and desiccated canopy');
  const random = seeded(31944);
  const cx = 4.28, cz = 4.92;
  housing.box([cx, deck + .02, cz], [2.54, .032, 2.78], '#534c3a');
  housing.box([cx, deck + .043, cz], [2.42, .041, 2.66], '#7d6a51');
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const drop = random() < .26;
      housing.box([cx + sign * 1.3, deck + .08, cz - 1.17 + .57 * i], [.21, drop ? .13 : .18, .51], drop ? edge : stone, drop ? .11 : 0);
      housing.box([cx - 1.13 + .55 * i, deck + .08, cz + sign * 1.43], [.46, drop ? .13 : .18, .21], stone, drop ? -.13 : 0);
    }
  }
  const spine: Coordinates[] = [[cx, deck + .07, cz], [cx + .11, deck + .77, cz + .03], [cx - .05, deck + 1.52, cz + .11],
    [cx + .18, deck + 2.24, cz - .12], [cx + .31, deck + 3.08, cz - .42], [cx + .17, deck + 3.8, cz - .67]];
  for (let i = 1; i < spine.length; i++) branches.tube(spine[i - 1], spine[i], .32 - .047 * i, '#6a5540', .274 - .047 * i, 7);
  for (let k = 0; k < 16; k++) {
    const angle = k * tau / 16 + .12 * random();
    const length = .66 + random() * 1.37;
    const x = Math.cos(angle), z = Math.sin(angle);
    branches.tube(spine[0], [cx + x * .47, deck + .15, cz + z * .47], .115, timber, .069);
    branches.tube([cx + x * .47, deck + .15, cz + z * .47], [cx + x * length, deck + .018, cz + z * length], .069, '#745a44', .016);
    if (k < 8) {
      const split: Coordinates = [cx + x * length, deck + .008, cz + z * length];
      housing.tube(split, [split[0] + x * .85, deck + .014, split[2] + z * .83], .021, '#6e6556', .013, 3);
    }
  }
  for (let i = 0; i < 13; i++) {
    const start = spine[2 + i % 4];
    const angle = i * 2.396;
    const radius = .68 + .94 * random();
    const end: Coordinates = [cx + Math.sin(angle) * radius, start[1] + .42 + random() * .89, cz + Math.cos(angle) * radius];
    branches.tube(start, end, .12 - i % 4 * .018, '#726044', .025);
    for (let j = 0; j < 4; j++) {
      const a = angle + (random() - .48) * 2.86;
      const length = .4 + random() * .5;
      const tip: Coordinates = [end[0] + Math.sin(a) * length, end[1] + .18 + random() * .40, end[2] + Math.cos(a) * length];
      branches.tube(end, tip, .035, '#746b4d', .007, 5);
      if (j !== 3) branches.oval(tip, [.28 + random() * .18, .10, .235], ['#788050','#69764a','#91895b'][j], [random(), angle, 0], true);
    }
  }
  for (let i = 0; i < 37; i++) {
    const x = cx - 1.1 + 2.2 * random(), z = cz - 1.2 + 2.4 * random();
    const size = .048 + .08 * random();
    branches.oval([x, deck + .082, z], [size * 1.7, .022, size], '#9b8b52', [0, random() * tau, 0], true);
  }
  housing.finish();
  branches.finish(true);
}

export function buildLabRooms(detail: THREE.Group) {
  const admin = solidBatch(detail, 'Abandoned reception furniture and lockers');
  const counterY = deck + .66;
  admin.box([-7.09, deck + .29, 6.82], [.67, .58, 2.5], '#6c6255');
  admin.box([-7.05, counterY - .044, 6.82], [.86, .088, 2.71], '#a38a67');
  admin.box([-6.612, counterY - .067, 6.82], [.034, .054, 2.69], '#5c4f40');
  for (const z of [5.85, 6.48, 7.11, 7.74]) {
    admin.box([-6.744, deck + .337, z], [.041, .25, .53], timber);
    admin.tube([-6.69, deck + .375, z - .126], [-6.69, deck + .375, z + .126], .019, '#9f886a');
    for (const edge of [-.12, .12]) admin.box([-6.699, deck + .375, z + edge], [.047, .059, .049], '#4c4740');
  }
  admin.box([-6.89, counterY + .037, 6.3], [.29, .069, .43], '#484337', -.18);
  for (let i = 0; i < 5; i++) admin.box([-6.89 - .006 * i, counterY + .068 + .0035*i, 6.31 + .002*i],
    [.255, .006, .38], i % 2 ? '#baa985' : '#8b795d', -.18 - i * .038);
  admin.tube([-6.84, counterY + .078, 6.21], [-6.96, counterY + .078, 6.34], .008, '#4c4237', .006);
  admin.tube([-6.98, counterY + .009, 7.63], [-6.98, counterY + .115, 7.63], .059, '#9e927b', .072, 9);
  admin.ring([-6.98, counterY + .116, 7.63], .063, .006, '#443b32', true);
  admin.ring([-6.965, counterY + .065, 7.71], .037, .010, '#aca087', false, Math.PI / 2);
  admin.box([-7.52, 4.14, 7.08], [.13, 1.10, 1.68], '#645440');
  admin.box([-7.42, 4.14, 7.08], [.086, 1.01, 1.59], pale);
  admin.box([-7.40, 4.14, 7.08], [.05, .95, 1.49], '#4c453b');
  const frameImage = document.createElement('canvas');
  frameImage.width = 384;
  frameImage.height = 256;
  const ink = frameImage.getContext('2d')!;
  ink.fillStyle = '#a28b6d';
  ink.fillRect(0, 0, frameImage.width, frameImage.height);
  const photo = new THREE.CanvasTexture(frameImage);
  new THREE.ImageLoader().load(teamImage, image => {
    ink.drawImage(image, 0, 0, frameImage.width, frameImage.height);
    photo.needsUpdate = true;
  });
  photo.colorSpace = THREE.SRGBColorSpace;
  photo.anisotropy = 4;
  plane(detail, 'Lab team photograph', [-7.363, 4.14, 7.08], [1.396, .92],
    new THREE.MeshBasicMaterial({ map: photo, color: '#d6c4a6' }), Math.PI / 2);
  label(detail, 'Team photo album plate', ['FIELD CULTURE TEAM', 'C6–41  ·  FIRST ROOT'], [-7.346, 3.55, 7.08], [1.27, .135], Math.PI / 2, '#efd4a5', '#544637');
  boxes(admin, [-7.28, deck, 8.63], .64, 2);
  boxes(admin, [-7.26, deck, 5.1], .43, 1);
  chair(admin, [-6.15, deck, 8.54], -.42);
  label(detail, 'Administration threshold', ['ADMINISTRATION', 'LABORATORY 07'], [-4.64, 5.27, 9.91], [2.95, .46], 0, '#e6c99d', '#4c5549');
  admin.box([-4.65, 5.28, 9.85], [3.02, .49, .12], iron);
  admin.finish();

  const agriculture = solidBatch(detail, 'Agricultural workbench, copper circulation and glassware');
  const benchY = deck + .65;
  agriculture.box([6.97, benchY - .060, .91], [1.36, .120, 3.1], '#94826d');
  agriculture.box([6.279, benchY - .038, .91], [.025, .067, 3.07], '#585448');
  for (const z of [-.48, 2.31]) for (const x of [6.4, 7.51]) {
    agriculture.box([x, deck + .27, z], [.095, .55, .10], iron);
    agriculture.box([x, deck + .027, z], [.147, .053, .153], '#716355');
  }
  for (const z of [.25, 1.47, 2.9]) {
    const feedHeight = z > 2.8 ? 3.76 : 3.87;
    agriculture.tube([7.59, deck, z], [7.59, feedHeight, z], .076, copper);
    agriculture.tube([7.59, feedHeight, z], [7.59, feedHeight, z - 1.16], .077, copper);
    agriculture.ring([7.59, feedHeight - .10, z], .078, .021, iron, true);
    agriculture.ring([7.59, deck + .28, z], .076, .019, iron, true);
  }
  for (const [i, z] of [-.18, 1.15, 2.07].entries()) {
    agriculture.tube([6.94, benchY + .007, z], [6.94, benchY + .044, z], .229, '#6f6c5a', .21, 18);
    agriculture.tube([6.94, benchY + .042, z], [6.94, benchY + .050, z], .176, '#5e483a', .17, 16);
    agriculture.ring([6.94, benchY + .065, z], .208, .019, '#aaa78b', true);
    agriculture.box([6.646, benchY + .008, z], [.116, .014, .18], '#b8a488', -.1 * i);
  }
  const cultureSample = solidBatch(detail, 'Dried roots in the cultivation dish');
  for (let i = 0; i < 16; i++) {
    const theta = i * 2.39996;
    const start: Coordinates = [6.95, benchY + .051, 1.15];
    const root: Coordinates = [start[0] + .078 * Math.cos(theta), start[1] + .009, start[2] + .118 * Math.sin(theta)];
    cultureSample.thread([start, root, [root[0] + .052 * Math.cos(theta), root[1] - .002, root[2] + .031 * Math.sin(theta)]],
      .004, i % 3 ? '#866b53' : '#b6a584', 4);
    if (i < 6) cultureSample.tube(root, [root[0] + .039, root[1] + .035 + .014 * i, root[2] - .010], .005, '#786e45', .002, 4);
  }
  cultureSample.finish();
  for (const z of [1.65, 2.48]) {
    agriculture.tube([7.3, deck + .061, z], [7.3, deck + .46, z], .239, z < 2 ? '#744c47' : '#42443a', .25, 13);
    agriculture.ring([7.3, deck + .165, z], .241, .031, iron, true);
    agriculture.ring([7.3, deck + .411, z], .247, .026, iron, true);
  }
  agriculture.box([6.61, benchY + .028, 1.66], [.39, .053, .14], '#534634', -.28);
  for (let i = 0; i < 5; i++) {
    const x = 6.51 + i * .049;
    agriculture.tube([x, benchY + .062, 1.61], [x + .032, benchY + .063, 1.72], .009, '#b9ab8d', .006, 6);
  }
  label(detail, 'Agriculture wing plate', ['AGRICULTURE', 'VATTED CULTURE   C6–41'], [7.66, 4.56, 1.03], [2.26, .56], -Math.PI / 2);
  file(detail, 'Field paper lab', ['TYRELL', 'TRANSFER'], [6.61, benchY + .024, .54], -Math.PI / 2);
  agriculture.finish();
  laboratoryTree(detail);

  const containment = solidBatch(detail, 'Containment cylinders, valve blocks and instrument banks');
  const strands = solidBatch(detail, 'Calcified fibers and brittle thoracic growth');
  const random = seeded(77513);
  const cylinders = [[-6.68, 1], [-5.11, -.38], [-6.61, -2.11], [-5.14, -3.48]];
  for (const [i, [x, z]] of cylinders.entries()) {
    const radius = .57 + .13 * random();
    const collar: Coordinates = [x, 5.18, z];
    containment.tube([x, deck + .025, z], [x, deck + .27, z], radius + .105, '#343936', radius + .11, 14);
    containment.tube([x, deck + .28, z], [x, deck + .54, z], radius, '#736759', radius - .034, 14);
    containment.tube([x, 5.17, z], [x, 5.41, z], radius, iron, radius - .15, 14);
    containment.tube([x, 5.4, z], [x, 5.93, z], .12, iron);
    containment.ring([x, 3.12, z], radius - .034, .043, copper, true);
    containment.ring([x, 3.19, z], radius - .031, .013, '#857f60', true);
    containment.ring(collar, radius - .034, .041, copper, true);
    glassTube(detail, [x, 3.15, z], radius - .034, i);
    const base = deck + .74 + (i % 2) * .20;
    const inside = bones(detail, 'Containment subject ' + (i + 1), [x - .055, base, z], i * .37 - .32, 'suspended', i);
    inside.scale.setScalar(.78 + i * .033);
    inside.rotation.x = [-.19, .15, -.11, .23][i];
    inside.rotation.z = [.05, -.15, .19, -.11][i];
    // Bake static specimens into room space for the shared opaque batch.
    inside.updateMatrix();
    const specimen = inside.children[0] as THREE.Mesh;
    specimen.geometry.applyMatrix4(inside.matrix);
    detail.add(specimen);
    const radial = (angle: number, extent: number, height: number): Coordinates =>
      [x + Math.cos(angle) * radius * extent, height, z + Math.sin(angle) * radius * extent];
    const rootSide = [2.66, 3.67, 1.85, 4.28][i];
    const canopy = radial(rootSide + .2, .61, 5.17);
    const foot = radial(rootSide - .4, .83, 3.18);
    const crest = radial(rootSide, .40 + (i % 2) * .18, 4.18 + i * .12);
    const trail = [canopy, radial(rootSide + .54, .72, 4.83), crest,
      radial(rootSide - .28, .59, 3.72 - i * .08), foot];
    for (let row = 1; row < trail.length; row++) {
      const a = trail[row - 1], b = trail[row];
      strands.tube(a, b, .105 - row * .014, '#57493d', .052, 7);
      const sides = [rootSide - .58 - .08 * row, rootSide + .51];
      for (const angle of sides) {
        const edge = radial(angle, .92, b[1] + .061);
        const branch = radial(angle + .2, .57, (a[1] + b[1]) / 2);
        tissueVeil(strands, edge, [a, branch, b], row % 2 ? '#847e65' : '#655d49');
        drape(strands, edge, branch, .09, .012, fiber);
      }
      for (let j = 0; j < 11; j++) {
        const t = j / 11;
        const angle = 2.399 * j + row * .89;
        const size = (.034 + random() ** 1.5 * .061) * (i === 2 ? 1.25 : 1);
        const distance = size * (.19 + random() * .84);
        const sac: Coordinates = [a[0] * (1 - t) + b[0] * t + Math.sin(angle) * distance,
          a[1] * (1 - t) + b[1] * t, a[2] * (1 - t) + b[2] * t + Math.cos(angle) * distance];
        strands.oval(sac, [size, size * (1.19 + random() * .85), size * .86],
          ['#a49473', '#826957', '#675e49', '#a58470'][j % 4], [.28, angle, -.3]);
      }
    }
    const body = radial(rootSide + .28, .22, base + .64);
    drape(strands, crest, body, .09, .042, '#80725a');
    tissueVeil(strands, crest, [body, radial(rootSide + .48, .32, body[1] + .16), trail[3]], '#927f63');
    for (let n = 0; n < 11; n++) {
      const angle = n * tau / 11 + .12 * i;
      containment.oval(radial(angle, 1.145, deck + .23), [.04, .021, .042], edge, [0, angle, 0], true);
      containment.box(radial(angle, .98, 5.31), [.075, .091, .058], '#60615a', -angle);
      if (n % 5 !== 0) continue;
      const knot = radial(angle + .28, .53, 4.04 + .32 * Math.sin(i + n));
      drape(strands, radial(angle, .88, 5.15), knot, .095, .009, fiber);
      drape(strands, knot, trail[n % 3 + 1], .11, .007, '#b4a48e');
    }
    const latch = radial(0, 1.10, deck + .41);
    containment.box(latch, [.091, .16, .19], '#474943');
    containment.tube([latch[0] + .047, latch[1] + .049, z - .061],
      [latch[0] + .062, latch[1] - .059, z + .058], .014, patina);
  }
  // Growth on the broken west wall has pooled around the pipe clips.
  for (let n = 0; n < 13; n++) {
    const z = -4.06 + random() * 4.84;
    const knot: Coordinates = [-7.51 + random() * .15, 3.33 + random() * 1.01, z];
    const anchor: Coordinates = [-7.61, 4.82 + random() * .54, z + (random() - .5) * 1.28];
    const foot: Coordinates = [-7.14 + random() * .21, deck + .032, z + .33];
    drape(strands, anchor, knot, .12, .018, fiber);
    drape(strands, knot, foot, .12, .016, stain);
    tissueVeil(strands, knot, [anchor, [-7.43, knot[1] - .41, z + .45], foot], n % 2 ? '#65614a' : '#81765c');
    for (let j = 0; j < 5; j++) {
      const size = .032 + random() * .057;
      strands.oval([knot[0] + .035 * (j % 2), knot[1] + .053 * j, z + .053 * Math.sin(j * 2.8)],
        [size, size * 1.77, size * .92], j % 2 ? '#8c705e' : skin, [.14, .28, -.32]);
    }
  }
  label(detail, 'Containment threshold', ['CONTAINMENT', 'ANIMAL STUDIES  ·  ACCESS LOG'], [-3.03, 5.32, -.04], [2.57, .48], 0, '#dbc195', '#485352');
  containment.box([-3.03, 5.32, -.1], [2.62, .53, .11], iron);
  for (const x of [-4.25, -1.82]) containment.box([x, 4.19, -.1], [.13, 2.31, .17], iron);
  chair(containment, [-6.24, deck, -6.77], -.56);
  bones(detail, 'Operator beside the terminal', [-6.24, deck, -6.77], -.54, 'slumped');
  bones(detail, 'Collapsed guard with shutdown key', [3.15, deck + .055, -7.06], .42, 'prone');
  const breachRemains = bones(detail, 'Remains at the fractured containment wall',
    [-6.83, deck + .045, -4.83], -1.21, 'prone');
  breachRemains.rotation.z = 1.38;
  const terminalDesk = deck + .67;
  containment.box([-7.02, deck + .29, -5.83], [1.54, .58, 1.37], iron);
  containment.box([-6.91, terminalDesk - .045, -5.83], [1.43, .09, 1.54], '#887968');
  containment.box([-6.26, terminalDesk + .012, -5.12], [.28, .016, .18], '#746550', .19);
  containment.box([-6.24, terminalDesk + .024, -5.11], [.247, .009, .146], '#a99c81', .23);
  containment.tube([-6.26, terminalDesk + .035, -5.13], [-6.17, terminalDesk + .036, -5.08], .008, '#645044', .006);
  const terminal = new THREE.Group();
  terminal.name = 'Lab recording terminal';
  terminal.position.set(-6.89, terminalDesk + .236, -5.86);
  detail.add(terminal);
  const terminalShell = solidBatch(terminal, 'Recovered recording terminal · glass and case');
  terminalShell.box([0, .11, 0], [.8, .64, .92], '#706955');
  terminalShell.box([.412, .13, 0], [.05, .56, .79], '#383d35');
  terminalShell.box([.535, -.195, -.01], [.26, .066, .62], '#756d59');
  for (let i = 0; i < 18; i++) terminalShell.box([.425 + Math.floor(i / 6) * .058, -.153, -.26 + (i % 6) * .089],
    [.042, .021, .057], i % 5 ? '#302b22' : '#ac9377');
  // Inset trim and scarred cast-metal hardware are part of the case batch.
  for (const side of [-1, 1]) {
    terminalShell.box([.445, .14, side * .312], [.026, .392, .029], '#8d8270');
    terminalShell.box([.447, .376, side * .148], [.024, .022, .29], '#a09983');
    for (const height of [-.091, .384]) {
      terminalShell.tube([.439, height, side * .352], [.46, height, side * .352], .017, '#97907c', .014, 6);
      terminalShell.box([.46, height, side * .352], [.004, .003, .019], '#2b2b24', .49);
    }
  }
  for (let i = 0; i < 7; i++) {
    terminalShell.box([.265, .438, -.24 + .079 * i], [.168, .015, .026], '#39362c');
    terminalShell.box([.269, .447, -.234 + .079 * i], [.152, .008, .009], '#867e69');
  }
  for (let key = 0; key < 14; key++) {
    terminalShell.box([.425 + Math.floor(key / 6) * .058, -.141, -.264 + (key % 6) * .089],
      [.018, .004, key % 2 ? .018 : .025], '#8f8069');
  }
  terminalShell.thread([[-.29, -.21, -.26], [-.39, -.255, -.31], [-.31, -.297, -.48],
    [-.15, -.332, -.57]], .022, '#42463a');
  terminalShell.finish();
  label(terminal, 'CRT phosphor standby', ['LAST FILE', '▰  C6–41 / RECOVER'], [.444, .16, 0], [.591, .354], Math.PI / 2, '#9dd3a2', '#2f4437');
  label(detail, 'Recording terminal label', ['RECORDS', 'PLAYBACK TERMINAL'], [-6.438, terminalDesk + .884, -5.84], [.91, .18], Math.PI / 2);
  // Scoured drainage channel, stain and rootlets leading back to the ruptured glass.
  containment.box([-3.48, deck+.017,-1.45],[.45,.028,6.9],'#40382b');
  for(let i=0;i<65;i++) containment.box([-3.48,deck+.038,-4.8+i*.105],[.46,.023,.054],'#857862');
  for(let i=0;i<32;i++){
    const z=-4.24+random()*5.28, x=-4.93+random()*.79;
    const xEnd=x+.75+random()**2*2.08;
    const chain:Coordinates[]=[[x-.25,deck+.005,z],[x,deck+.062,z+.07]];
    for(let j=1;j<=6;j++) {
      const u=j/6;
      chain.push([x+(xEnd-x)*u,deck+.043+random()*.025,z+.26*Math.sin(5*u+i)+.14*random()]);
    }
    for(let j=1;j<chain.length;j++) strands.tube(chain[j-1],chain[j],.041*(1-j/9),
      i%4 ? '#524c34':'#27251c',.041*(1-(j+1)/9),4);
    if(i%3===0) strands.oval(chain[2],[.34,.12,.18],fiber,[.08,random(),0],true);
  }
  for(let i=0;i<74;i++) {
    const x=-4.18+random()**2*4.15,z=-4.7+random()*5.92;
    strands.oval([x,deck+.022,z],[.04+random()*.12,.028,.024+random()*.08],
      i%4?'#817661':'#504934',[0,random()*3,0],true);
  }
  for (let i=0;i<3;i++){
    const x=-5.65+i*.18, y=5.55+i*.084;
    containment.thread([[x,3.26,-7.63],[x,y,-7.63],[x,y,2.21],[x,3,2.21]],
      .055,i===1?copper:iron);
    for (let j=0;j<5;j++) containment.ring([x,y,-6+j*1.8],.064,.022,edge);
  }
  containment.finish();
  strands.finish();
}
