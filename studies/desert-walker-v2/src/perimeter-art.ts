import * as THREE from 'three';

export type PerimeterId = 'greenhouse' | 'relay' | 'watchtower';

type Batch = {
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, yaw?: number): void;
  tube(a: THREE.Vector3, b: THREE.Vector3, r: number, color: string, top?: number, steps?: number): void;
  shape(geometry: THREE.BufferGeometry, color: string): void;
  finish(): void;
};

type SitePoint = { x: number; z: number };

type SiteTools = {
  batch(parent: THREE.Object3D, name: string): Batch;
  plate(parent: THREE.Object3D, name: string, lines: [string, string], x: number, y: number, z: number, w: number, h?: number, yaw?: number): void;
  openWorkbench(parent: THREE.Object3D, origin: SitePoint, x: number, z: number, width: number): number;
  clipboard(parent: THREE.Object3D, id: PerimeterId, x: number, y: number, z: number): THREE.Object3D;
  atGround(origin: SitePoint, x: number, z: number): number;
};

const iron = '#3e3b30';
const dark = '#262d28';
const oxide = '#895946';
const zinc = '#817b65';
const stone = '#a69778';
const copper = '#be9360';
const ivory = '#d2b78a';
const tau = 2 * Math.PI;
const xyz = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const radial = (r: number, y: number, angle: number) => xyz(r * Math.sin(angle), y, r * Math.cos(angle));

function germinate(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

function triangleGeometry(positions: number[]) {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.computeVertexNormals();
  return shape;
}

function ring(batch: Batch, r: number, y: number, size: number, paint: string, divisions = 24, omitDoor = false) {
  for (let i = 0; i < divisions; i++) {
    const a = tau * i / divisions;
    const b = tau * (i + 1) / divisions;
    if (omitDoor && (i === 0 || i === divisions - 1)) continue;
    batch.tube(radial(r, y, a), radial(r, y, b), size, paint, size, 4);
  }
}

function domePoint(angle: number, pitch: number, edge = 0) {
  return radial((6.5 + edge) * Math.cos(pitch), 1.68 + (5.12 + edge) * Math.sin(pitch), angle);
}

function domeFrame(parent: THREE.Object3D, batch: SiteTools['batch'], distant = false) {
  const frame = batch(parent, 'Greenhouse ribs and oxidized foundation');
  const divisions = 24;
  for (let i = 1; i < divisions - 1; i++) {
    const a = tau * (i + .5) / divisions;
    const post = radial(6.48, 0, a);
    frame.box(post.x, .36, post.z, 1.70, .78, .36, i % 5 === 0 ? '#918065' : stone, a);
    const sill = radial(6.50, 0, a);
    frame.box(sill.x, .784, sill.z, 1.70, .105, .25, i % 4 ? oxide : zinc, a);
  }
  const steps = distant ? 4 : 6;
  for (let i = 0; i < divisions; i += distant ? 3 : 1) {
    const angle = tau * i / divisions;
    if (i !== 0) {
      const base = radial(6.51, 0, angle);
      frame.box(base.x, 1.19, base.z, .082, .93, .14, iron, angle);
    }
    for (let row = 0; row < steps; row++) {
      if ((i === 0 || i === 1) && row < steps / 3) continue;
      const start = Math.PI * row / (2 * steps);
      const end = Math.PI * (row + 1) / (2 * steps);
      if ([3, 8, 22].includes(i) && row === steps - 2) continue;
      const gauge = distant ? .094 : .047;
      frame.tube(domePoint(angle, start), domePoint(angle, end), gauge, i % 3 ? '#4d5549' : iron, gauge, 5);
    }
  }
  ring(frame, 6.5, 1.68, .087, iron, 24, true);
  for (const pitch of [Math.PI / 6, Math.PI / 3]) {
    ring(frame, 6.5 * Math.cos(pitch), 1.68 + 5.12 * Math.sin(pitch), distant ? .081 : .04, zinc);
  }
  for (const x of [-1.62, 1.62]) {
    frame.box(x, 1.22, 6.29, .23, 2.46, .24, iron);
    frame.box(x + Math.sign(x) * .16, 1.23, 6.32, .064, 2.47, .19, oxide);
  }
  frame.box(0, 2.46, 6.31, 3.4, .19, .31, iron);
  frame.finish();
}

function greenhouseGlass(parent: THREE.Object3D) {
  const positions: number[] = [];
  const colors: number[] = [];
  const seed = germinate(41);
  const pane = new THREE.Color();
  function face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, shade: number) {
    pane.set(shade > .71 ? '#b6c6a7' : shade > .38 ? '#6e9b8a' : '#afbc8f');
    for (const p of [a, b, c]) {
      positions.push(p.x, p.y, p.z);
      colors.push(pane.r, pane.g, pane.b);
    }
  }
  for (let i = 2; i < 23; i++) {
    const a = tau * i / 24 + .005, b = tau * (i + 1) / 24 - .005;
    for (let row = 0; row < 5; row++) {
      const keep = seed();
      if (keep < .22 || (i > 3 && i < 8 && row > 1 && keep < .73)) continue;
      const p = Math.PI * row / 12 + .008, q = Math.PI * (row + 1) / 12 - .008;
      const lowLeft = domePoint(a, p, .053), lowRight = domePoint(b, p, .053);
      const highLeft = domePoint(a, q, .053), highRight = domePoint(b, q, .053);
      if (keep < .57) {
        const notch = domePoint(a + (b - a) * .57, p + (q - p) * (.2 + .52 * seed()), .053);
        face(lowLeft, lowRight, notch, keep);
        face(lowLeft, notch, highLeft, keep + .02);
      } else {
        face(lowLeft, lowRight, highLeft, keep);
        face(highLeft, lowRight, highRight, keep - .07);
      }
    }
  }
  const glassGeometry = triangleGeometry(positions);
  glassGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const glass = new THREE.Mesh(glassGeometry, new THREE.MeshStandardMaterial({
    vertexColors: true, transparent: true, roughness: .33, metalness: .12,
    opacity: .49, side: THREE.DoubleSide, depthWrite: false,
  }));
  glass.name = 'Fractured bottle-green thermal panes';
  parent.add(glass);
}

function garden(parent: THREE.Object3D, batch: SiteTools['batch'], distant = false) {
  const earth = batch(parent, 'Circular bed of dark soil');
  earth.shape(new THREE.CylinderGeometry(4.8, 4.82, .036, 40).translate(0, -.006, 0), '#393a23');
  ring(earth, 4.86, .034, .061, '#63704b', 32);
  earth.finish();

  const shrubs = batch(parent, 'Living canopy and fern understory');
  const leaves = ['#667b27', '#55782d', '#76a43b', '#3a673d', '#94b047', '#316146', '#4c8645'];
  const seed = germinate(6719);
  // Leave the front aisle and the approach to the paper and tray clear.
  for (let i = 0; i < (distant ? 72 : 440); i++) {
    const azimuth = seed() * tau;
    const radius = Math.sqrt(seed()) * 4.76;
    const x = Math.sin(azimuth) * radius;
    const z = Math.cos(azimuth) * radius;
    if (z > 0 && Math.abs(x) < 1.26 || z > 2.85 && x > 0 && x < 2.45) continue;
    const height = seed() * .35 + (distant ? .25 : .10);
    const width = seed() * .17 + (distant ? .36 : .11);
    shrubs.shape(new THREE.IcosahedronGeometry(1, 0).scale(width, height, width * .82).rotateY(azimuth)
      .translate(x, height * .70, z), leaves[i % leaves.length]);
  }

  for (const [x, z, height] of [[-2.9, -.35, 2.68], [-1.2, -2.55, 3.4], [1, -3.13, 2.9], [2.75, -1.09, 2.63],
    [3.7, .8, 1.9], [-2.4, 1.58, 1.64], [.49, -1.55, 2.77]]) {
    const top = xyz(x + (seed() - .5) * .65, height, z + (seed() - .5) * .62);
    const elbow = xyz(x - .15, height * .58, z + .1);
    shrubs.tube(xyz(x, 0, z), elbow, .13, '#4d4833', .076, 6);
    shrubs.tube(elbow, top, .076, '#605938', .033, 6);
    for (let i = 0; i < (distant ? 4 : 11); i++) {
      const angle = seed() * tau;
      const r = seed() * .58 + .17;
      const y = top.y + seed() * .20 - .16;
      const cx = top.x + Math.sin(angle) * r, cz = top.z + Math.cos(angle) * r;
      shrubs.tube(elbow, xyz(cx, y, cz), .049, '#4a5237', .018, 4);
      shrubs.shape(new THREE.IcosahedronGeometry(1, !distant && i % 3 === 0 ? 1 : 0)
        .scale((.38 + seed() * .27) * (distant ? 1.25 : 1), .24 + seed() * .2, .47 + seed() * .21)
        .rotateZ(seed() * .47).rotateY(angle).translate(cx, y + .08, cz), leaves[(i + x + z < 0 ? i + 3 : i) % leaves.length]);
    }
  }

  if (!distant) {
    // Angular fronds with a raised keel catch light above the low ground cover.
    for (let i = 0; i < 144; i++) {
      const angle = seed() * tau, radius = 2.2 + seed() * 2.5;
      const x = Math.sin(angle) * radius, z = Math.cos(angle) * radius;
      if (z > 0 && Math.abs(x) < 1.3 || z > 2.85 && x > 0 && x < 2.45) continue;
      const start = xyz(x, .04, z);
      for (let n = 0; n < 5; n++) {
        const turn = angle + n * 2.4;
        const leaf = .35 + seed() * .64;
        const tip = start.clone().add(radial(leaf * .66, leaf * (.42 + seed() * .36), turn));
        const spine = start.clone().lerp(tip, .50);
        const left = spine.clone().add(radial(leaf * .16, -.071, turn + Math.PI / 2));
        const right = spine.clone().add(radial(leaf * .16, -.071, turn - Math.PI / 2));
        shrubs.shape(triangleGeometry([...start, ...left, ...spine, ...spine, ...left, ...tip,
          ...start, ...spine, ...right, ...right, ...spine, ...tip]), leaves[(i + n) % leaves.length]);
      }
    }
  }
  shrubs.finish();
}

function sampleCase(parent: THREE.Object3D, id: PerimeterId, x: number, y: number, z: number) {
  const result = new THREE.Group();
  result.name = 'Field sample ' + id;
  result.position.set(x, y, z);
  parent.add(result);
  return result;
}

function greenhouse(detail: THREE.Group, far: THREE.Group, origin: SitePoint, tools: SiteTools) {
  domeFrame(detail, tools.batch);
  greenhouseGlass(detail);
  garden(detail, tools.batch);
  domeFrame(far, tools.batch, true);
  garden(far, tools.batch, true);

  const plumbing = tools.batch(detail, 'Conduit, doorway hardware and pane debris');
  ring(plumbing, 5.99, .171, .052, zinc, 24, true);
  for (const angle of [1.2, 2.8, 4.0, 5.0]) {
    plumbing.tube(radial(5.99, .17, angle), radial(5.0, .28, angle), .05, '#667b6c', .045, 6);
    plumbing.tube(radial(5.0, .27, angle), radial(4.75, -.1, angle), .051, oxide);
    plumbing.tube(radial(5.01, .255, angle), radial(5.18, .24, angle), .081, iron);
  }
  // Insulated water tank is outside the rear wall. It can be read from the air.
  for (const x of [-2.18, 2.18]) {
    const z = -6.86;
    plumbing.tube(xyz(x, .10, z), xyz(x, 1.26, z), .51, '#8b8568', .48, 12);
    plumbing.tube(xyz(x, 1.24, z), xyz(x, 1.46, z), .49, '#6d735c', .21, 12);
    for (const y of [.24, 1.08]) plumbing.tube(xyz(x, y, z), xyz(x, y + .11, z), .53, iron, .53, 12);
    plumbing.tube(xyz(x, .37, z), xyz(x, .31, z + .9), .072, oxide);
  }
  const seed = germinate(81);
  for (let i = 0; i < 66; i++) {
    const a = seed() * tau, r = 5.25 + seed() * 2.8, p = radial(r, .014, a);
    if (p.z > 0 && Math.abs(p.x) < 1.45) continue;
    const w = .04 + seed() * .22, d = .09 + seed() * .20;
    plumbing.shape(new THREE.IcosahedronGeometry(1, 0).scale(w, w * .23, d).rotateY(a)
      .translate(p.x, p.y + tools.atGround(origin, p.x, p.z), p.z),
      i % 5 === 0 ? '#a6b2a1' : i % 3 ? zinc : oxide);
  }
  plumbing.box(-2.15, .39, 2.8, .80, .78, .5, '#7b8466');
  plumbing.box(-2.15, .8, 2.8, .83, .08, .54, iron);
  for (const y of [.23, .44, .65]) {
    plumbing.box(-2.15, y, 3.061, .73, .185, .027, y < .3 ? zinc : stone);
    plumbing.box(-2.15, y, 3.09, .21, .037, .064, iron);
  }
  plumbing.finish();

  tools.plate(detail, 'Greenhouse enamel identification', ['C6-41', 'AGRICULTURE'], 0, 2.484, 6.489, 1.46, .205);
  const y = tools.openWorkbench(detail, origin, 1.35, 3.5, 1.6);
  tools.clipboard(detail, 'greenhouse', 1.02, y, 3.55);
  const sample = sampleCase(detail, 'greenhouse', 1.69, y + .025, 3.45);
  const tray = tools.batch(sample, 'Sealed cutting and root strands');
  tray.tube(xyz(0, 0, 0), xyz(0, .052, 0), .142, zinc, .144, 12);
  tray.tube(xyz(0, .21, 0), xyz(0, .248, 0), .143, '#6a8371', .145, 12);
  tray.tube(xyz(0, .053, 0), xyz(0, .074, 0), .122, '#694c33', .122, 12);
  tray.tube(xyz(0, .057, 0), xyz(.008, .191, -.01), .016, '#446c36', .008, 6);
  tray.shape(new THREE.DodecahedronGeometry(1, 0).scale(.078, .023, .036).rotateZ(.25)
    .translate(.044, .15, -.005), '#779839');
  tray.shape(new THREE.DodecahedronGeometry(1, 0).scale(.057, .022, .033).rotateZ(-.39)
    .translate(-.038, .174, .002), '#91ae4e');
  for (let i = 0; i < 7; i++) tray.tube(xyz(0, .076, 0), radial(.11, .082 + i % 2 * .008, i * .9), .004, '#cfbf93', .002, 3);
  tray.finish();
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(.132, .132, .17, 16, 1, true),
    new THREE.MeshStandardMaterial({ color: '#a9cfc2', transparent: true, opacity: .27, depthWrite: false }));
  lid.position.y = .134;
  sample.add(lid);
}

function relay(detail: THREE.Group, far: THREE.Group, origin: SitePoint, tools: SiteTools) {
  // The old approach line runs past the gantry and dissolves into the sand.
  const yard = tools.batch(detail, 'Buried approach markers and abandoned service gear');
  for (const [x, z, height] of [[-5, 6, .45], [-6, 2.4, .25], [-6.6, -2, .62]]) {
    const y = tools.atGround(origin, x, z);
    yard.tube(xyz(x, y - .04, z), xyz(x - .16, y + height, z + .12), .061, oxide, .043, 5);
    yard.tube(xyz(x - .12, y + height - .11, z + .10), xyz(x - .15, y + height - .026, z + .12),
      .055, ivory, .05, 5);
  }
  const ground = (x: number, z: number, above: number) => xyz(x, tools.atGround(origin, x, z) + above, z);
  const cable = [ground(4.89, -7.86, .32), ground(4.88, -7.49, .038),
    ground(5.08, -7.20, .024), ground(5.58, -7.14, .022), ground(5.82, -6.89, .029)];
  for (let i = 1; i < cable.length; i++) yard.tube(cable[i - 1], cable[i], .028, dark, .028, 6);
  yard.tube(cable[4], ground(5.91, -6.82, .046), .064, copper, .055, 8);
  yard.finish();

  for (const [group, distant] of [[detail, false], [far, true]] as const) {
    const gantry = tools.batch(group, 'Bent overhead signal and service shed');
    for (const x of [-7.5, -4.1]) {
      gantry.box(x, 2.15, -6.65, .19, 4.3, .21, iron);
      gantry.box(x, .16, -6.65, .56, .32, .47, stone);
    }
    gantry.tube(xyz(-7.72, 4.37, -6.65), xyz(-3.17, 4.04, -6.59), .15, oxide, .11, 4);
    gantry.tube(xyz(-7.46, 3.41, -6.65), xyz(-6.78, 4.33, -6.63), .069, zinc, .069, 4);
    gantry.tube(xyz(-4.58, 4.17, -6.64), xyz(-4.11, 3.46, -6.66), .069, zinc, .069, 4);
    gantry.box(-5.9, 3.66, -6.56, 1.92, .37, .18, dark);
    const x = 4.14, z = -8.83, floor = tools.atGround(origin, x, z);
    gantry.box(x, floor + .93, z, 2.1, 1.88, 1.87, oxide);
    gantry.box(x, floor + 1.93, z, 2.22, .13, 2.0, iron);
    gantry.box(x + .58, floor + 2.04, z + .44, .53, .12, .54, zinc);
    gantry.box(x + .58, floor + 3.03, z + .44, .08, 1.97, .08, iron);
    gantry.tube(xyz(x + .58, floor + 3.87, z + .44), xyz(x - .65, floor + 4.19, z + .2), .042, copper, .04, 4);
    if (!distant) {
      const doorZ = z + .947;
      gantry.box(x - .31, floor + .92, doorZ, .92, 1.66, .044, iron);
      gantry.box(x - .31, floor + .92, doorZ + .027, .81, 1.56, .036, '#6a6857');
      gantry.box(x - .59, floor + .91, doorZ + .064, .047, .19, .063, copper);
      for (let i = 0; i < 8; i++) gantry.box(x + .54, floor + .34 + i * .18, doorZ, .83, .023, .058, zinc);
    }
    gantry.finish();
  }

  tools.plate(detail, 'Service relay gantry plate', ['RELAY 03', 'COURSE SERVICE'], -5.9, 3.66, -6.455, 1.87, .31);
  const y = tools.openWorkbench(detail, origin, 0, 10.7, 1.6);
  tools.clipboard(detail, 'relay', -.40, y, 10.7);
  const axle = sampleCase(detail, 'relay', .40, y + .17, 10.7);
  axle.rotation.set(-.21, .18, .07);
  const timing = tools.batch(axle, 'Old brass timing wheel');
  timing.shape(new THREE.TorusGeometry(.13, .025, 6, 18), copper);
  timing.tube(xyz(0, 0, -.039), xyz(0, 0, .039), .049, '#785638', .053, 8);
  for (let i = 0; i < 18; i++) {
    const a = i * tau / 18;
    const tooth = xyz(.154 * Math.cos(a), .154 * Math.sin(a), 0);
    timing.tube(tooth, tooth.clone().multiplyScalar(1.18), .017, i % 3 === 0 ? ivory : copper, .012, 4);
    if (i % 3 === 0) timing.tube(tooth.clone().multiplyScalar(.27), tooth.clone().multiplyScalar(.87), .013, zinc, .017, 4);
  }
  timing.finish();
}

function towerSteel(parent: THREE.Group, batch: SiteTools['batch'], distant = false) {
  const truss = batch(parent, 'Watchtower truss and shuttered observation room');
  for (const x of [-1.57, 1.57]) for (const z of [-3.57, -.43]) {
    const foot = xyz(x, .12, z);
    const lean = xyz(x * .69, 7.31, -2 + (z + 2) * .69);
    truss.box(x, .16, z, .27, .32, .27, stone);
    truss.tube(foot, lean, .12, iron, .085, 4);
  }
  const tiers = distant ? [1.8, 4.08, 6.97] : [.83, 2.64, 4.46, 6.27, 7.12];
  for (const [i, y] of tiers.entries()) {
    const reach = 1.56 - y * .06;
    for (const d of [-1, 1]) {
      truss.box(0, y, -2 + d * reach, reach * 2, .079, .08, oxide);
      truss.box(d * reach, y, -2, .079, .08, reach * 2, oxide);
      if (i >= tiers.length - 1) continue;
      const rise = tiers[i + 1] - y;
      truss.tube(xyz(-reach, y, -2 + d * reach), xyz(reach - .08, y + rise, -2 + d * (reach - .08)),
        .045, zinc, .041, 4);
      truss.tube(xyz(d * reach, y, -2 + reach), xyz(d * (reach - .08), y + rise, -2 - reach + .08),
        .046, zinc, .041, 4);
    }
  }
  truss.box(0, 7.16, -2, 3.21, .235, 3.21, '#716a53');
  truss.box(0, 7.44, -2, 2.6, .39, 2.52, oxide);
  truss.box(0, 8.88, -2, 2.62, .43, 2.57, oxide);
  truss.box(0, 9.18, -2, 3.33, .24, 3.13, iron);
  truss.box(0, 9.31, -2, 3.21, .10, 2.98, stone);
  for (const d of [-1, 1]) {
    truss.box(0, 8.20, -2 + d * 1.16, 2.43, .99, .085, '#495143');
    truss.box(d * 1.19, 8.20, -2, .094, .99, 2.40, '#5b6455');
    for (const x of [-1.23, 0, 1.23]) truss.box(x, 8.19, -2 + d * 1.24, .075, 1.27, .078, iron);
    for (const z of [-3.22, -2, -.78]) truss.box(d * 1.22, 8.20, z, .075, 1.27, .078, iron);
    truss.box(0, 8.43, -2 + d * 1.26, 2.54, .058, .049, zinc);
    truss.box(d * 1.25, 8.45, -2, .058, .05, 2.49, zinc);
  }
  truss.tube(xyz(.97, 9.22, -2.72), xyz(1.1, 11.32, -2.83), .041, oxide, .02, 5);
  truss.tube(xyz(1.05, 10.33, -3.77), xyz(1.15, 10.43, -1.99), .025, iron, .03, 4);
  truss.tube(xyz(-1.24, 9.2, -.92), xyz(-1.26, 10.38, -.92), .06, copper, .04, 6);

  if (!distant) {
    for (let i = 0; i < 23; i++) {
      const y = .4 + .302 * i;
      truss.box(0, y, -3.10, .55, .04, .053, zinc);
    }
    for (const x of [-.27, .27]) truss.box(x, 3.86, -3.10, .053, 7.15, .071, oxide);
  }
  truss.finish();
}

function gate(parent: THREE.Group, tools: SiteTools, distant = false) {
  const body = tools.batch(parent, 'Broken gate, fence and outside locking hardware');
  for (const x of [-7, -4.2, -2, 2, 4.2, 7]) {
    const broken = x === -2;
    const y = broken ? .93 : 2.20;
    body.tube(xyz(x, .10, 6), xyz(x + (broken ? -.15 : 0), y, 6), .082, iron, .078, 4);
    body.box(x, .14, 6, .35, .28, .36, stone);
  }
  for (const side of [-1, 1]) {
    body.box(side * 4.54, .36, 6, 4.94, .53, .29, oxide);
    body.box(side * 4.54, .646, 6.01, 4.94, .09, .33, zinc);
    body.tube(xyz(side * 2.08, side < 0 ? 1.24 : 1.91, 6.005), xyz(side * 6.94, 2.09, 6), .04, iron, .04, 4);
    body.tube(xyz(side * 2.02, .81, 6), xyz(side * 6.99, 1.37, 6), .021, '#5b5546', .021, 4);
    if (!distant) {
      for (let i = 0; i < 12; i++) {
        const x = side * (2.13 + .41 * i);
        const height = side > 0 ? 1.91 : 1.16 + i * .076;
        body.tube(xyz(x, .62, 6.016), xyz(x + .12 * Math.sin(i), height, 6.016), .019, zinc, .015, 4);
      }
    }
  }
  // Broken leaf folded back into the yard, beside the opposite locked leaf.
  body.tube(xyz(-2.01, .39, 6), xyz(-2.63, .29, 4.67), .061, iron, .06, 4);
  body.tube(xyz(-1.99, .94, 6), xyz(-2.59, .73, 4.69), .058, oxide, .06, 4);
  body.tube(xyz(-2.60, .24, 4.65), xyz(-2.57, .78, 4.65), .043, zinc, .04, 4);
  if (!distant) {
    body.box(2.14, 1.25, 6.124, .28, .089, .092, zinc);
    body.shape(new THREE.TorusGeometry(.071, .017, 7, 11, Math.PI).translate(2.10, 1.17, 6.207), iron);
    body.box(2.10, 1.124, 6.206, .156, .136, .091, copper);
    body.box(2.101, 1.111, 6.256, .028, .044, .012, dark);
  }
  body.finish();
}

function tower(detail: THREE.Group, far: THREE.Group, origin: SitePoint, tools: SiteTools) {
  towerSteel(detail, tools.batch);
  towerSteel(far, tools.batch, true);
  gate(detail, tools);
  gate(far, tools, true);

  const lamps = tools.batch(detail, 'Inward floodlight housings and cable brackets');
  const lenses = tools.batch(detail, 'Pale floodlight reflectors');
  for (const x of [-1.29, 1.29]) {
    const bracket = xyz(x, 7.47, -3.38);
    const housing = xyz(x * 1.07, 7.22, -3.63);
    const face = xyz(x * 1.17, 7.02, -3.99);
    lamps.tube(bracket, housing, .078, oxide);
    lamps.tube(housing, face, .14, iron, .24, 10);
    lenses.tube(face, face.clone().add(xyz(x * .006, -.008, -.02)), .212, ivory, .212, 10);
    lamps.tube(xyz(x, 7.68, -3.19), xyz(x, 7.71, -3.44), .031, dark, .03, 5);
    lamps.tube(xyz(x, 7.71, -3.44), housing, .031, dark, .03, 5);
  }
  lamps.finish();
  lenses.finish();
  // A last pair of working lamps, visible even on the dark side of the tower.
  const faces = detail.getObjectByName('Pale floodlight reflectors') as THREE.Mesh;
  faces.material = new THREE.MeshBasicMaterial({color: '#ffe6a1'});

  tools.plate(detail, 'Perimeter watchtower plate', ['WATCH 02', 'PERIMETER CONTROL'], 0, 7.50, -.701, 1.48, .23);
  tools.plate(detail, 'Gate identification', ['GATE  2', 'AUTHORIZED ACCESS'], 4.4, 1.02, 6.055, 1.16, .37);
  const y = tools.openWorkbench(detail, origin, 1.2, 3.1, 1.6);
  tools.clipboard(detail, 'watchtower', 1.20, y, 3.12);
}

export function buildPerimeterSite(id: PerimeterId, parent: THREE.Group, origin: SitePoint, tools: SiteTools) {
  const detail = new THREE.Group(), far = new THREE.Group();
  detail.name = 'Perimeter site detail';
  far.name = 'Distant perimeter silhouette';
  parent.add(detail, far);
  if (id === 'greenhouse') greenhouse(detail, far, origin, tools);
  else if (id === 'relay') relay(detail, far, origin, tools);
  else tower(detail, far, origin, tools);

  // The horizon geometry remains visible through a clear scope at the next bearing.
  // Thin contrast and real occlusion keep it from covering the dunes or the foreground.
  const haze = new THREE.MeshBasicMaterial({
    vertexColors: true, fog: false, color: '#e5cfb9', transparent: true, opacity: 0, depthWrite: false,
  });
  for (const mesh of far.children as THREE.Mesh[]) {
    mesh.material = haze;
    mesh.castShadow = mesh.receiveShadow = false;
  }
  far.visible = false;
  return (distance: number, storm: number) => {
    detail.visible = distance < 75;
    haze.opacity = .73 * (1 - THREE.MathUtils.smoothstep(distance, 85, 325))
      * (1 - THREE.MathUtils.smoothstep(storm * distance, 11, 100));
    far.visible = !detail.visible && haze.opacity > .013;
  };
}
