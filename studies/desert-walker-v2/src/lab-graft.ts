import * as THREE from 'three';
import { type Coordinates, label, seeded, solidBatch, type SolidBatch } from './lab-materials';
import { bones } from './lab-remains';
import { midRib } from './lab-shell';
import { signalLights } from './world-quiet';

const oxide = '#a76743';
const rust = '#875439';
const iron = '#3e4139';
const steel = '#756656';
const copper = '#a58465';
const bone = '#c0aa87';
const pale = '#ccb9a3';
const dark = '#504b3d';
const fiber = '#8e8567';
const wornGrowth = '#776651';
const tau = Math.PI * 2;

function gusset(batch: SolidBatch, x: number, y: number, z: number, width: number, height: number, depth: number) {
  batch.box([x, y, z], [width, height, depth], iron);
  for (const sign of [-1, 1]) batch.triangle([x, y, z + sign * depth * .5], [x - width * .34, y + height*.8, z + sign*depth*.5],
    [x + width * .37, y, z + sign * depth * .5], rust);
}

function walkLeg(ironwork: SolidBatch, graft: SolidBatch, x: number, z: number, sign: number, fore: number, grown: boolean) {
  const attach: Coordinates = [x, 2.16, z];
  const elbow: Coordinates = [x + fore * .47, 1.27, z + sign * .65];
  const ankle: Coordinates = [x + fore * .89, .34, z + sign * .92];
  const [fx, , fz] = ankle;
  ironwork.box([fx, .205, fz], [1.08, .16, .92], iron, .19 * fore);
  ironwork.box([fx, .305, fz], [.90, .075, .71], '#8c6953', .19 * fore);
  for (let i = 0; i < 5; i++) ironwork.box([fx - .45 + .224 * i, .14, fz], [.097, .07, .91], steel, .19 * fore);
  for (const dx of [-.31, .31]) for (const dz of [-.3, .3]) {
    ironwork.tube([fx + dx, .34, fz + dz], [fx + dx, .385, fz + dz], .062, '#b49972', .05, 6);
  }
  ironwork.ring(attach, .43, .12, '#5f503f', false);
  ironwork.ring([attach[0], attach[1], attach[2] + sign * .074], .365, .061, copper, false);
  for (let i = 0; i < 8; i++) {
    const angle = tau * i / 8;
    ironwork.oval([attach[0] + Math.sin(angle) * .4, attach[1] + Math.cos(angle) * .4,
      attach[2] + sign * .103], [.048, .049, .039], '#a68d6a', [0, 0, 0], true);
  }
  ironwork.tube(attach, elbow, .284, rust, .23, 8);
  ironwork.ring(elbow, .258, .079, iron);
  ironwork.ring([elbow[0], elbow[1], elbow[2] + sign * .082], .204, .061, copper);
  ironwork.oval(elbow, [.18, .17, .20], '#544a3f');
  ironwork.tube(elbow, ankle, .137, iron, .102, 7);
  const rod: Coordinates = [elbow[0] + .218 * fore, elbow[1] + .01, elbow[2] - sign * .09];
  const rodEnd: Coordinates = [ankle[0] + .126 * fore, ankle[1] - .015, ankle[2] - sign * .035];
  const seal: Coordinates = [rod[0] * .55 + rodEnd[0] * .45, rod[1] * .55 + rodEnd[1] * .45, rod[2] * .55 + rodEnd[2] * .45];
  ironwork.tube(rod, seal, .103, '#474a40', .099, 10);
  ironwork.tube(seal, rodEnd, .056, '#a49a84', .053, 10);
  ironwork.tube([seal[0], seal[1] + .059, seal[2]], seal, .107, '#7c6b53', .109, 10);
  const hose: Coordinates[] = [[x + .11, attach[1] + .20, z + .23 * sign],
    [x + .26, attach[1] + .03, z + .42 * sign], [x + .12, 1.48, z + .46 * sign],
    [elbow[0] + .15 * fore, 1.41, elbow[2] + .10 * sign], [rod[0], rod[1] + .041, rod[2]]];
  ironwork.thread(hose, .033, '#282925');
  for (const end of [hose[0], hose[hose.length - 1]]) {
    ironwork.tube([end[0], end[1] - .058, end[2]], end, .055, '#aa8965', .049, 6);
  }
  for (const offset of [-.105, .093]) {
    ironwork.box([elbow[0] - .23 * fore, elbow[1] + .28 + offset, elbow[2] + sign * .21],
      [.132, .086, .047], offset > 0 ? '#594538' : '#ad7952', .22 * fore);
  }
  ironwork.ring(ankle, .158, .057, copper);
  if (grown) {
    const stain = seeded(Math.round((fx + 10) * (fz + 25) * 19));
    let edge: Coordinates[] = [];
    for (const multiplier of [.62, 1]) {
      const border: Coordinates[] = Array.from({ length: 20 }, (_, i) => {
        const angle = i * tau / 20;
        const radius = multiplier * (.87 + .47 * stain());
        return [fx + radius * Math.cos(angle), .122, fz + radius * .77 * Math.sin(angle)];
      });
      for (let i = 0; i < border.length; i++) {
        const next = (i + 1) % border.length;
        const start: Coordinates = edge[i] ?? [fx, .122, fz];
        graft.triangle(start, border[next], border[i], multiplier < 1 ? '#51473d' : '#736652');
        if (edge.length) graft.triangle(start, edge[next], border[next], '#716451');
      }
      edge = border;
    }
    const ridge: Coordinates[] = [[x - .07, 2.21, z + .25 * sign],
      [x + .18 * fore, 1.78, z + .47 * sign], [elbow[0] - .12, elbow[1] - .05, elbow[2] + .20 * sign],
      [fx - .09, .77, fz + .18 * sign], [fx + .13, .27, fz + .16 * sign]];
    for (let i = 1; i < ridge.length; i++) {
      graft.tube(ridge[i - 1], ridge[i], .130 - .019 * i, i > 1 ? fiber : bone, .111 - .019 * i, 6);
      graft.oval(ridge[i], [.13, .17 - i * .018, .12], i % 2 ? '#a19877' : '#7f6357', [0, i, -.23]);
      graft.tube(ridge[i], [ridge[i][0] + .25, ridge[i][1] + .16, ridge[i][2] + .13 * sign], .056, wornGrowth, .015);
    }
    graft.oval([elbow[0] + .12 * fore, elbow[1] - .15, elbow[2] + .19 * sign], [.235, .165, .160], '#9b7b67');
    for (let i = 0; i < 10; i++) {
      const angle = tau * i / 10;
      const sx = Math.cos(angle), sz = Math.sin(angle);
      const start: Coordinates = [fx + .12 * sx, .31, fz + .12 * sz];
      const split: Coordinates = [fx + .49 * sx, .185, fz + .42 * sz];
      const outer: Coordinates = [fx + sx * (1.08 + .16 * (i % 3)), .131, fz + sz * (1.06 + .12 * (i % 4))];
      graft.tube(start, split, .079 - .005 * (i % 4), i % 2 ? bone : fiber, .045);
      graft.tube(split, outer, .047, i % 3 ? fiber : dark, .013);
      graft.tube(outer, [outer[0] + sx * .22 - sz * .23, .124, outer[2] + sz * .29 + sx * .14], .021, '#665b49', .008);
    }
  } else {
    ironwork.thread(midRib([attach[0] + .15, attach[1] - .17, attach[2]], [ankle[0] - .11, ankle[1] - .05, ankle[2] - sign * .11]),
      .037, '#754b32', 5);
  }
}

function hullPoint(x: number, angle: number, scale = 1): Coordinates {
  return [x, 2.20 + Math.sin(angle) * 1.01 * scale, -16.38 + Math.cos(angle) * 1.09 * scale];
}

function sinew(batch: SolidBatch, path: Coordinates[], width: number, paint: string, taper = .22) {
  const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
  const knots = curve.getPoints(path.length * 2).map(p => p.toArray());
  for (let i = 1; i < knots.length; i++) {
    const girth = (n: number) => width * (1 - (1 - taper) * n / (knots.length - 1));
    batch.tube(knots[i - 1], knots[i], girth(i - 1), paint, girth(i), 5);
  }
}

function membrane(batch: SolidBatch, a: Coordinates, b: Coordinates, c: Coordinates, paint: string) {
  batch.triangle(a, b, c, paint);
  batch.triangle(c, b, a, paint);
}

function buildCabin(shell: SolidBatch, flesh: SolidBatch) {
  const leather = '#4c4136';
  const enamel = '#8c856e';
  const loom = '#252925';

  // The damaged side is open. Instruments sit toward the far side, leaving the pilot visible.
  shell.box([2.97, 2.27, -16.56], [.29, .40, .94], '#4d4940', -.13);
  shell.box([2.80, 2.32, -16.56], [.082, .39, .88], enamel, -.13);
  shell.box([2.77, 2.47, -16.56], [.096, .046, .88], '#443930', -.13);
  shell.tube([2.65, 2.39, -16.54], [2.91, 2.25, -16.56], .036, iron, .045, 7);
  const wheel: Coordinates = [2.61, 2.39, -16.54];
  shell.ring(wheel, .211, .027, '#352b25', false, Math.PI / 2);
  shell.ring([2.599, 2.39, -16.54], .188, .009, '#80654f', false, Math.PI / 2);
  for (const theta of [.49, 2.52, 4.71]) {
    const grip: Coordinates = [wheel[0], wheel[1] + .19 * Math.cos(theta), wheel[2] + .19 * Math.sin(theta)];
    shell.tube(wheel, grip, .017, steel, .022, 5);
    shell.ring(grip, .026, .009, '#7e6850', false, Math.PI / 2);
  }
  shell.tube([2.575, 2.39, -16.54], wheel, .059, '#83735c', .064, 8);

  const instruments = [[2.836, 2.361, -16.294, .081], [2.822, 2.351, -16.473, .062],
    [2.791, 2.359, -16.800, .068], [2.800, 2.232, -16.322, .042]];
  for (const [i, [x, y, z, size]] of instruments.entries()) {
    shell.tube([x + .01, y, z], [x - .024, y, z], size, i === 2 ? '#333a35' : '#c7b994', size * .91, 14);
    shell.ring([x - .025, y, z], size * .96, .011, iron, false, Math.PI / 2);
    for (let j = 0; j < 8; j++) {
      const angle = .30 + j * .63;
      const end: Coordinates = [x - .025, y + size * .74 * Math.sin(angle), z + size * .74 * Math.cos(angle)];
      shell.tube(end, [end[0], y + size * .86 * Math.sin(angle), z + size * .86 * Math.cos(angle)],
        .0027, i === 2 ? '#8b8c74' : '#5a4d3a', .0027, 3);
    }
    const needle: Coordinates = [x - .027, y - size * (.61 - .22 * i), z + size * .53];
    shell.tube([x - .027, y, z], needle, .005, '#723d31', .0018, 4);
    if (i === 0) {
      const vein: Coordinates = [x - .027, y + .028, z + .015];
      shell.thread([[x - .027, y + .065, z + .042], vein, [x - .027, y + .012, z - .020],
        [x - .027, y - .045, z - .028]], .0035, '#4e4e3f', 3);
      shell.tube(vein, [x - .027, y + .010, z + .069], .0018, '#635b48', .001, 3);
    }
  }

  // Broken panel exposes a recess and the cut ends of its wiring.
  shell.box([2.91, 2.239, -16.12], [.27, .25, .13], '#302c24');
  shell.box([2.91, 2.244, -16.047], [.27, .216, .016], '#70634e');
  shell.box([2.91, 2.237, -16.036], [.19, .142, .008], '#292b24');
  for (let i = 0; i < 8; i++) {
    const x = 2.827 + i * .022;
    shell.box([x, 2.263, -16.029], [.008, .079, .009], '#84735c', .03);
    if (i < 5) shell.thread([[x, 2.194, -16.02], [x - .063, 2.101, -16.042 + .009 * i],
      [x - .102 - .013 * i, 2.023 + .02 * (i % 3), -16.108]], .005,
    ['#a5915f', '#6a6c4b', '#906a50'][i % 3], 4);
  }

  // Stitched, compressed upholstery surrounds the open seat frame.
  shell.box([1.99, 1.809, -16.32], [.67, .14, .64], '#454038');
  shell.box([1.69, 2.096, -16.35], [.13, .61, .59], '#665740');
  for (const dz of [-.19, 0, .19]) {
    shell.oval([1.765, 2.086, -16.35 + dz], [.081, .287, .102], leather, [0, 0, .03]);
    shell.oval([1.988, 1.866, -16.32 + dz], [.289, .066, .101], leather);
    shell.thread([[1.802, 1.872, -16.24 + dz], [2.012, 1.93, -16.24 + dz],
      [2.199, 1.89, -16.24 + dz]], .006, '#89725c', 3);
  }
  for (const side of [-1, 1]) {
    const z = -16.34 + side * .28;
    shell.thread([[1.64, 2.32, z], [1.61, 1.83, z], [1.73, 1.55, z],
      [2.25, 1.55, z], [2.23, 1.76, z]], .027, '#674c39', 6);
    const start: Coordinates = [1.763, 2.297, z];
    const fold: Coordinates = [1.949, 2.051, z + side * .055];
    const end: Coordinates = [2.040, 1.925 - side * .028, z + side * .132];
    membrane(shell, [start[0], start[1], start[2] + .046], start, fold, '#a29165');
    membrane(shell, start, fold, [fold[0], fold[1] - .03, fold[2] + .074], '#8d805d');
    membrane(shell, fold, [fold[0], fold[1] - .03, fold[2] + .074], end, '#9d8a61');
    shell.tube(end, [end[0] + .055, end[1] - .055, end[2]], .010, '#c5af7f', .002, 4);
    shell.box([2.035, 1.934 - side * .028, end[2] + .018], [.070, .021, .069], copper, side * .24);
  }

  // Pedal linkages and a bent selector lead into the deck.
  for (const [i, z] of [-16.57, -16.33, -16.14].entries()) {
    shell.tube([2.85, 1.55, z], [2.719, 1.69, z], .016, rust);
    shell.box([2.674, 1.685, z], [.052, .121, .126], '#514d40');
    for (let j = 0; j < 3; j++) shell.box([2.644, 1.65 + j * .038, z], [.009, .010, .110], steel);
    shell.thread([[2.695, 1.599, z], [2.47, 1.528, z + .027], [1.82, 1.532, z + .035]], .009,
      i ? loom : '#8f6245', 4);
  }
  shell.box([2.24, 1.83, -15.994], [.43, .12, .144], '#5e5947');
  for (const x of [2.21, 2.36]) {
    shell.box([x, 1.897, -15.994], [.086, .009, .057], '#2a2721');
    shell.thread([[x, 1.90, -15.992], [x - .036, 2.014, -16.011], [x - .020, 2.102, -15.989]],
      .017, copper);
    shell.oval([x - .02, 2.102, -15.989], [.040, .031, .047], x < 2.3 ? '#9c5745' : '#35342c');
  }

  // Tissue has grown along metal and fabric into the ruined pilot's lower back and shoulder.
  // The near shoulder is visible through the missing pane. Carry the seat
  // growth over the clavicle, leaving the face and far ribs uncovered.
  const vein = seeded(1903);
  const shoulder: Coordinates = [1.90, 2.40, -15.87];
  const rib: Coordinates = [2.12, 2.24, -15.82];
  const hip: Coordinates = [1.93, 1.92, -15.92];
  const seatTop: Coordinates = [1.67, 2.34, -16.07];
  membrane(flesh, seatTop, shoulder, hip, '#786347');
  membrane(flesh, shoulder, rib, hip, '#a17862');
  for (let j = 0; j < 7; j++) {
    const t = j / 6;
    const anchor: Coordinates = [1.57, 1.91 + t * .44, -16.07];
    const knot: Coordinates = [1.85 + t * .065, 1.98 + .43 * t, -15.83 + .033 * Math.sin(j)];
    const end: Coordinates = [2.16, 2.03 + .32 * t, -15.88];
    sinew(flesh, [anchor, knot, end], j % 3 ? .019 : .041, j % 2 ? '#d3b88d' : '#958568');
    for (let k = 0; k < 4; k++) {
      const r = .017 + .039 * vein();
      flesh.oval([knot[0] + .09 * vein(), knot[1] + .05 * vein(), knot[2] - .028 * vein()],
        [r, r * 1.25, r], ['#8d6157', '#b7937c', '#847953'][k % 3], [.24, 0, -.42]);
    }
  }
  sinew(flesh, [[.52, 2.16, -15.62], [1.48, 1.97, -15.84], shoulder, [2.11, 2.43, -16]], .075, '#ad9871');
  const galls = [[1.70, 1.85, -15.99, .17], [1.81, 1.99, -16.08, .12],
    [1.75, 2.21, -16.19, .09], [1.86, 2.38, -16.21, .10]];
  for (const [i, [x, y, z, r]] of galls.entries()) {
    flesh.oval([x, y, z], [r, r * 1.32, r * .80], '#6d6250', [0, .26, -.47]);
    flesh.oval([x + .048, y + .033, z + .046], [r * .81, r * 1.07, r * .66],
      i % 2 ? '#9b7668' : '#b09a7a', [.29, .07, -.29]);
    const skin: Coordinates = [x + .081, y + r, z + .056];
    const seam: Coordinates = [x + .076, y - r * .65, z + .061];
    membrane(flesh, [x - .10, y - .085, z - .16], seam, skin, '#9a836c');
    membrane(flesh, seam, [x + .145, y - .041, z + .048], skin, '#886c59');
    sinew(flesh, [[x - .12, y - .12, z - .073], seam, skin, [x + .16, y + r * .55, z - .032]],
      .022, '#81765b', .38);
  }
}

export function buildGraftHangar(detail: THREE.Group) {
  const hull = new THREE.Group();
  hull.name = 'Graft remains';
  detail.add(hull);
  const shell = solidBatch(hull, 'Calcified X19 plates, window cage and articulated walking gear');
  const flesh = solidBatch(hull, 'Graft · ribbed organ, calcified bones and roots');
  const bits = solidBatch(detail, 'Hangar rails, service benches and abandoned load fixtures');
  const random = seeded(71372);
  const wear = seeded(23194);

  const sections = [-3.85, -3.36, -2.71, -2.06, -1.41, -.76, -.10, .56, 1.21, 1.88, 2.47];
  for (let i = 1; i < sections.length; i++) {
    const left = sections[i - 1], right = sections[i];
    for (let j = 0; j < 16; j++) {
      const angle = tau * j / 16, next = tau * (j + 1) / 16;
      // Leave a ragged inspection opening all the way up to the driver's side.
      if ((i >= 4 && (j < (i < 9 ? 5 : 3) || j > 13)) || (i === 8 && j === 5)) continue;
      const r0 = i === 1 ? .73 : i === 2 ? .91 : 1;
      const r1 = i === 1 ? .91 : i === sections.length - 1 ? .95 : 1;
      const a = hullPoint(left + .021, angle + .009, r0);
      const b = hullPoint(right - .021, angle + .009, r1);
      const c = hullPoint(left + .021, next - .009, r0);
      const d = hullPoint(right - .021, next - .009, r1);
      const paint = [oxide, '#997255', '#986a4b', rust, '#b08262'][Math.floor(random() * 5)];
      shell.triangle(a, b, c, paint);
      shell.triangle(c, b, d, paint);
      shell.tube(c, d, .032, '#5c4c3d', .031, 5);
      // The last coat is cracking along the edges down to primer and bare steel.
      if (j < 8 && i < 6) {
        for (let k = 0; k < 8; k++) {
          const x = left + .045 + wear() * (right - left - .145);
          const u = angle + .037 + wear() * (next - angle - .122);
          const length = .032 + wear() * .093;
          const depth = .015 + wear() * .027;
          const onPlate = (x: number, bend: number): Coordinates => {
            const along = THREE.MathUtils.clamp((x - a[0]) / (b[0] - a[0]), 0, 1);
            const across = THREE.MathUtils.clamp((bend - angle) / (next - angle), 0, 1);
            const face = (axis: 1 | 2) => THREE.MathUtils.lerp(
              THREE.MathUtils.lerp(a[axis], c[axis], across), THREE.MathUtils.lerp(b[axis], d[axis], across), along);
            return [x, face(1) + .003 * Math.sin(bend), face(2) + .003 * Math.cos(bend)];
          };
          const point = onPlate(x, u);
          const chip = onPlate(x + length, u + depth * .42);
          const seam = onPlate(x + length * .31, u + depth);
          shell.triangle(point, chip, seam, k % 3 ? '#77533c' : '#bea078');
          if (k % 2) shell.tube(point, seam, .0035, '#c0a180', .001, 3);
        }
      }
      if (j % 2 === 1) {
        for (const x of [left + .083, right - .083]) shell.oval(hullPoint(x, angle + .046, 1.025), [.034, .038, .040],
          '#b08d6e', [0, angle, 0], true);
      }
    }
    if (i % 2 === 1 && (i <= 3 || i >= 8)) {
      shell.ring([right, 2.2, -16.38], 1.01, .067, iron, false, Math.PI * .5);
    }
  }
  // Surviving riveted panels and cable loops still match the survey Walker.
  const stencil = ['101101010101101', '010110010010111', '111101111001111'];
  for (const [i, pixels] of stencil.entries()) for (let k = 0; k < pixels.length; k++) {
    if (pixels[k] === '0') continue;
    const px = -3.254 + (i * 4 + (k % 3)) * .048;
    const angle = .23 - Math.floor(k / 3) * .052;
    const width = k % 7 ? .045 : .035;
    const a = hullPoint(px, angle, 1.013), b = hullPoint(px + width, angle, 1.013);
    const c = hullPoint(px, angle - .049, 1.013), d = hullPoint(px + width, angle - .049, 1.013);
    shell.triangle(a, c, b, '#dcc2a1');
    shell.triangle(c, d, b, '#dcc2a1');
  }
  for (const [x, y, z] of [[-2.95, 2.73, -15.46], [-2.61, 2.37, -15.34], [-2.25, 2.73, -17.28]]) {
    const sign = z > -16.38 ? 1 : -1;
    shell.box([x, y, z], [.37, .21, .037], iron, sign * -.039);
    shell.box([x, y, z + .024 * sign], [.298, .153, .019], '#755c41', sign * -.039);
    for (const dx of [-.125, .125]) for (const dy of [-.058, .058]) {
      shell.tube([x + dx, y + dy, z], [x + dx, y + dy, z + .041 * sign], .021, '#c09d75', .021, 6);
    }
    for (let slot = 0; slot < 5; slot++) shell.box([x, y -.051 + .026 * slot, z + .038 * sign], [.224, .009, .012], '#3f3830');
  }
  for (let i = 0; i < 7; i++) {
    const x = -2.9 + i * .65;
    const droop = .24 + (i % 3) * .14;
    shell.thread([[x, 1.33, -16.77], [x + .044, 1.22 - droop, -16.05],
      [x + .23, .99 - droop, -15.65], [x + .37, 1.19 - droop, -15.41], [x + .43, 1.51, -15.53]],
      i % 3 ? .030 : .048, i % 2 ? '#242724' : '#4a3d31', 6);
    for (const end of [0, .42]) shell.box([x + end, 1.32, end ? -15.54 : -16.76], [.077, .088, .10], steel);
  }
  // Rear exhaust and radiator louvers.
  shell.box([-3.66, 3.02, -16.47], [.59, .17, .71], iron);
  shell.tube([-3.7, 3.02, -16.47], [-3.70, 3.88, -16.47], .092, '#62584b', .078, 11);
  shell.tube([-3.70, 3.88, -16.47], [-3.95, 3.93, -16.46], .078, '#8c7056', .077, 11);
  shell.ring([-3.94, 3.927, -16.46], .074, .022, '#ae8860', false, Math.PI / 2);
  shell.tube([-3.91, 3.925, -16.46], [-3.945, 3.926, -16.46], .063, '#211d19', .062, 11);
  for (const radius of [.182, .258, .342]) {
    shell.ring([-4.796, 2.2, -16.38], radius, .017, '#8f745b', false, Math.PI / 2);
  }
  for (let i = 0; i < 13; i++) {
    const u = i * tau / 13;
    const core = -16.38;
    shell.tube([-4.81, 2.20 + .102 * Math.sin(u), core + .102 * Math.cos(u)],
      [-4.81, 2.20 + .304 * Math.sin(u), core + .304 * Math.cos(u)], .018, '#443d34', .026, 5);
  }
  // Reactor shroud and fractured nose hoops.
  shell.tube([-4.51, 2.2, -16.38], [-3.27, 2.2, -16.38], .61, iron, .74, 18);
  for (const x of [-4.5, -4.22, -3.84, -3.58]) shell.ring([x, 2.2, -16.38], x < -4 ? .64 : .75,
    .065, copper, false, Math.PI * .5);
  shell.tube([-4.79, 2.2, -16.38], [-4.47, 2.2, -16.38], .34, '#635141', .44, 12);
  shell.ring([-4.78, 2.2, -16.38], .34, .095, rust, false, Math.PI * .5);
  for (const [i, x] of [2.43, 2.87, 3.21, 3.45].entries()) {
    const scale = [1, .88, .69, .41][i];
    for (let j = 0; j < 20; j++) {
      const a = j * tau / 20, b = (j + 1) * tau / 20;
      if ((i === 0 || i === 2) && j < 3 || i === 3 && j < 6) continue;
      shell.tube(hullPoint(x, a, scale), hullPoint(x, b, scale), .055, i % 2 ? rust : '#906647');
      if (i < 3 && j % 3 === 0 && (i !== 1 || j !== 0)) {
        shell.tube(hullPoint(x, a, scale), hullPoint(x + [0.44, .34, .24][i], a, [1, .88, .69, .41][i + 1]), .05, iron);
      }
    }
  }
  shell.tube([3.44, 2.18, -16.38], [3.61, 2.18, -16.38], .38, rust, .29, 12);
  shell.box([2.77, 1.51, -16.38], [1.47, .16, 1.54], '#555445');
  for (const [i, z] of [-16.92, -15.86].entries()) {
    const x = i ? 3.48 : 3.39, y = i ? 1.91 : 1.96;
    shell.box([x -.122, y -.119, z], [.365, .099, .164], '#4a3d31', i * .29);
    shell.tube([x -.155, y, z], [x + .083, y, z], .163, steel, .135, 16);
    shell.ring([x + .089, y, z], .125, .024, '#bb9e6f', false, Math.PI / 2);
    shell.tube([x + .062, y, z], [x + .120, y, z], .115, i ? '#635b4f' : '#a6a48e', .106, 16);
    for (let f = -3; f <= 3; f++) {
      const dz = f * .023;
      const r = Math.sqrt(.102 ** 2 - dz * dz);
      shell.tube([x + .121, y - r, z + dz], [x + .121, y + r, z + dz], .0044,
        i ? '#3e403a' : '#ccc4a3', .0044, 4);
    }
  }
  // Splinters catch light in neighboring panes and leave the pilot’s side open.
  for (const [i, slices] of [[1, [6, 7, 9]], [2, [8, 10, 11]] ] as const) {
    const x = [2.43, 2.87, 3.21, 3.45][i], x2 = [2.43, 2.87, 3.21, 3.45][i + 1];
    const radius = [1, .88, .69, .41][i], radius2 = [1, .88, .69, .41][i + 1];
    for (const j of slices) {
      const a = tau * j / 20, b = a + tau / 20;
      const from = hullPoint(x + .015, a + .019, radius), to = hullPoint(x + .031, b - .021, radius);
      const point = hullPoint(x2 - .055, a + .12, radius2);
      shell.triangle(from, to, point, '#646e67');
      shell.tube(from, point, .009, '#969886', .006, 4);
    }
  }
  buildCabin(shell, flesh);

  const pilot = bones(hull, 'Pilot fused to the X19 seat', [1.91, 1.38, -16.1], -.91, 'graft');
  pilot.scale.setScalar(1.03);
  pilot.rotation.z = -.13;
  const pilotGlint = signalLights(pilot, 'Graft pilot glint', [[.042, 1.26, .079], [.08, 1.056, .25]], [.28, .91, .79], .4);
  for (const x of [-2.72, .57]) for (const side of [-1, 1]) {
    walkLeg(shell, flesh, x, -16.38 + side * .89, side, Math.sign(x), side > 0 || x > 0);
  }

  // Split engine bay opens toward the stair. Calcified ribs wrap the organ and join the hull.
  const organY = 2.22, organZ = -15.92;
  flesh.oval([-.66, organY, organZ], [1.21, .49, .61], '#6f7151', [.3, .12, .13]);
  flesh.oval([-.36, organY + .02, organZ + .206], [.86, .36, .48], '#947266', [.48, .04, .09]);
  for (let i = 0; i < 13; i++) {
    const x = -1.79 + .169 * i;
    const contour = .47 + .14 * Math.sin(Math.PI * i / 12);
    const rib: Coordinates[] = [];
    const gap = i % 4 === 1 ? 10 : 13;
    const angleShift = Math.sin(i * 2.1) * .25;
    for (let j = 0; j < gap; j++) {
      const angle = angleShift + (j + .48) * tau / 14;
      rib.push([x + .07 * Math.sin(angle * 1.85 + i),
        organY + contour * Math.sin(angle) + .06 * Math.sin(i * .49),
        organZ + contour * 1.08 * Math.cos(angle) + .07 * Math.cos(i * .75)]);
    }
    for (let j = 1; j < rib.length; j++) {
      const width = .043 + .013 * Math.sin(j * .43 + i) + .008 * random();
      flesh.tube(rib[j - 1], rib[j], width, j % 4 ? bone : pale, width, 6);
    }
    // Bent plate fragments share a seam, and every raised rib meets a fragment.
    const hinge = hullPoint(x, 2.07);
    const torn: Coordinates = [x + .074, 3.34 + .16 * random(), -16.1 + .25 * Math.sin(i * .63)];
    const fold: Coordinates = [x + .071, 3.17, -15.93];
    if (i % 2 === 0) {
      shell.triangle(hinge, torn, fold, i % 3 ? oxide : rust);
      shell.triangle(fold, torn, hinge, '#806244');
      shell.tube(hinge, torn, .034, steel, .016, 5);
      const crown = rib[Math.floor(rib.length / 4)];
      sinew(flesh, [crown, [x - .08, 3.02, -15.62], torn], .062, fiber, .48);
      flesh.tube(rib[rib.length - 2], [x - .14, 1.43, -15.73], .053, bone, .027);
    }
  }

  // Split casing reveals a bank of finned machinery slung behind the soft growth.
  const manifoldZ = -15.92;
  shell.box([-2.6, 2.362, manifoldZ], [.75, .43, .34], '#302e27', .08);
  shell.box([-2.69, 2.374, manifoldZ + .176], [.54, .32, .032], '#554e3d', .08);
  for (let i = 0; i < 11; i++) {
    const x = -2.939 + .049 * i;
    const y = 2.39 + .029 * Math.sin(i * 1.88);
    shell.box([x, y, manifoldZ + .206], [.021, .254 - i * .004, .079], i % 4 ? steel : copper, .1);
    if (i % 3 === 0) shell.tube([x, y - .081, manifoldZ + .244],
      [x, y + .093, manifoldZ + .251], .008, '#a99c83', .006, 4);
  }
  for (const [i, y] of [2.17, 2.56, 2.68].entries()) {
    const inlet: Coordinates = [-2.69 + i * .15, y, manifoldZ + .20];
    shell.tube([inlet[0], y, manifoldZ + .08], inlet, .059, steel, .049, 7);
    sinew(shell, [inlet, [-2.11, y + .051, manifoldZ + .25],
      [-1.91, y + .104, manifoldZ + .195], [-1.64, y - .095, manifoldZ + .11]],
    .044, i % 3 ? '#7f6550' : '#48483d', .80);
  }
  for (const dx of [-.30, .31]) {
    shell.box([-2.47 + dx, 2.13, -15.61], [.29, .104, .039], '#76604b', dx);
    shell.tube([-2.47 + dx, 2.13, -15.63], [-2.47 + dx, 2.13, -15.576],
      .025, '#b59367', .019, 6);
  }

  // Stretch unequal folds of tissue from rib to rib, exposing bone through tears.
  for (let i = 0; i < 11; i++) {
    const x = -1.70 + i * .163;
    const bulge = Math.sin((i + 1) * .21);
    const top: Coordinates = [x - .05, 2.66 + bulge * .12, -15.67 + .12 * wear()];
    const tornEdge: Coordinates = [x + .125, 2.47 + bulge * .07, -15.47 + .045 * wear()];
    const inner: Coordinates = [x + .02, 2.18 + .058 * wear(), -15.45 + bulge * .10];
    const bottom: Coordinates = [x + .083, 1.93 - .08 * wear(), -15.52 + .14 * wear()];
    const crease: Coordinates = [x + .15, 2.076, -15.38 + .069 * wear()];
    membrane(flesh, top, tornEdge, inner, '#978263');
    membrane(flesh, tornEdge, inner, crease, i % 3 ? '#817c58' : '#a7876a');
    if (i % 3 !== 1) {
      membrane(flesh, inner, crease, bottom, '#9a7563');
      sinew(flesh, [top, tornEdge, crease, bottom], .036, '#b2a17b', .50);
    }
    sinew(flesh, [inner, [inner[0] - .041, inner[1] - .079, inner[2] + .047], bottom],
      .020, '#76594c', .50);
    for (let j = 0; j < 3; j++) {
      const size = .032 + wear() * .055;
      const node: Coordinates = [x + (wear() - .5) * .17, inner[1] + wear() * .17, inner[2] + .038];
      flesh.oval(node, [size * .77, size * 1.23, size * .65], j % 2 ? '#8f7a66' : '#ab8a72',
        [.19, .41, .48]);
      flesh.tube(node, inner, size * .37, '#8b8261', .009, 5);
    }
  }

  // Growth follows the seat rail before it wraps around the pilot's hips and shoulder.
  for (let i = 0; i < 7; i++) {
    const z = -16.27 + .086 * i;
    const low: Coordinates = [.87, 1.49 + .06 * i, z];
    const seat: Coordinates = [1.6 + .054 * i, 1.87, z - .05 * i];
    const end: Coordinates = [1.92 - .029 * i, 1.95 + .079 * i, -16.13 - .025 * i];
    sinew(flesh, [[-.18, 2.13 + .042 * i, z + .38], low, seat, end], .084 - i * .008,
      ['#a48e79', '#756e50', '#9e886e'][i % 3]);
    if (i < 4) {
      sinew(flesh, [low, [1.34, .51, -15.53 + .14 * i], [1.66 + .16 * i, .135, -14.83]], .049,
        i % 2 ? fiber : wornGrowth);
    }
  }

  // Asymmetric nodules sit in bedded tissue at mechanical joints and plate breaks.
  for (const [x, y, z, radius] of [[-2.68, 2.14, -15.37, .25], [-1.95, 2.57, -15.51, .20],
    [-.66, 1.70, -15.49, .23], [.57, 2.15, -15.38, .27], [1.76, 1.84, -16.31, .13]]) {
    flesh.oval([x, y, z - .06], [radius * 1.34, radius * .96, radius * .74], '#65634d', [0, .12, -.24]);
    for (let i = 0; i < 5; i++) {
      const dx = (random() - .49) * radius * 1.55;
      const dy = (random() - .47) * radius * 1.04;
      const r = radius * (.16 + .43 * random());
      const contact: Coordinates = [x + dx, y + dy, z + .05];
      flesh.oval(contact, [r * .87, r * 1.2, r], ['#765f54', '#a48175', '#9e9780'][i % 3], [.22, .3, dx * 6]);
      sinew(flesh, [[x - radius, y - .18, z - .12], [x + dx - .07, y + dy - .08, z + .04], contact], .018, pale);
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = -2.6 + random() * 3.12;
    const r = .045 + random() * .09;
    const foot: Coordinates = [x + .75 * random(), .14, -14.97 + random() * .55];
    const support: Coordinates = [x + .28, .91 + .37 * random(), -15.14 - random() * .34];
    const root: Coordinates[] = [[x, 2.33, -15.51], [x + .21, 1.61 + .25 * random(), -15.22],
      support, [x + .48, .48, -15.21], foot];
    sinew(flesh, root, r * .87, i % 3 ? fiber : bone, .4);
    for (let j = 0; j < 4; j++) {
      const growth: Coordinates = [foot[0] + (random() - .46) * 1.95, .126, foot[2] + random() * 1.15];
      flesh.tube(foot, growth, r * .37, j % 3 ? wornGrowth : fiber, .008, 5);
    }
    flesh.oval(support, [r, r * 1.3, r * .89], i % 3 ? '#8b7a60' : '#84675c', [0, 0, .2]);
  }
  for (let i = 0; i < 16; i++) {
    const x = -1.74 + random() * 2.14;
    const y = organY + (random() - .5) * .49;
    const z = organZ + .39 + random() * .09;
    const reach: Coordinates = [x + .22 * (random() - .4), y + .185 * Math.sin(i * 3), z + .07];
    flesh.tube([x, y, z], reach, .017, i % 3 ? '#745a50' : '#5f4c46', .008, 5);
    flesh.tube(reach, [reach[0] + .25, reach[1] + .085, reach[2] - .07], .008, '#674f46', .003, 5);
  }
  // Inspection point is beside the front foot. Visitors can see the seat and organ from here.
  const inspectionPoint = new THREE.Group();
  inspectionPoint.name = 'Graft inspection point';
  inspectionPoint.position.set(4.88, .98, -14.98);
  detail.add(inspectionPoint);

  const shutDesk = .12 + .64;
  bits.box([7.99, shutDesk - .044, -17.79], [1.41, .088, 1.91], '#907b62');
  for (const z of [-18.64, -16.96]) for (const x of [7.39, 8.56]) {
    bits.box([x, .40, z], [.13, .55, .12], iron);
  }
  bits.box([8.33, shutDesk + .12, -17.91], [.59, .24, 1.31], iron);
  bits.box([7.86, shutDesk + .039, -17.90], [.45, .078, .62], '#6e6052');
  bits.tube([7.8, shutDesk + .02, -17.26], [7.56, shutDesk + .019, -17.36], .018, steel, .012, 6);
  bits.ring([7.8, shutDesk + .02, -17.26], .044, .012, copper, true);
  const record = new THREE.Group();
  record.name = 'Lab shutdown record';
  record.position.set(7.45, shutDesk + .018, -17.79);
  detail.add(record);
  const board = solidBatch(record, 'Shutdown clipboard and typed record');
  board.box([0, .005, 0], [.56, .04, .39], '#705944', -.11);
  board.box([0, .025, 0], [.50, .015, .34], '#cdb897', -.11);
  board.box([.20, .04, 0], [.038, .04, .159], '#4a463a', -.11);
  for (let i = 0; i < 7; i++) board.box([.137 - .044 * i, .037, -.042], [.012, .005, .156 + .09 * random()], '#7a664e', -.11);
  board.finish();
  const paperGlow = new THREE.Mesh(new THREE.PlaneGeometry(.49, .34),
    new THREE.MeshBasicMaterial({ color: '#ffc173', transparent: true, depthWrite: false }));
  paperGlow.rotation.set(-Math.PI / 2, 0, -.11);
  paperGlow.position.y = .033;
  paperGlow.visible = false;
  record.add(paperGlow);
  label(detail, 'Hangar control switch', ['SHUTDOWN', 'C6–41  /  X19'], [8.018, shutDesk + .182, -17.91], [1.07, .25],
    -Math.PI / 2, '#e1c691', '#3f483f');
  for (const z of [-18.43, -17.90, -17.34]) {
    bits.box([8.026, shutDesk + .071, z], [.065, .11, .15], dark);
    bits.oval([7.991, shutDesk + .071, z], [.027, .052, .05], z < -18 ? '#84694f' : rust);
  }
  for (const [x, z] of [[-7.1, -17.8], [-6.9, -12.9], [6.6, -19.06]]) {
    gusset(bits, x, .24, z, 1.12, .27, .54);
    bits.tube([x, .36, z], [x + .09, .74, z], .11, steel);
    bits.ring([x + .09, .76, z], .145, .04, copper, true);
  }
  for (const z of [-18.42, -14.16]) {
    bits.box([0, .128, z], [16.62, .024, .055], '#6c6656');
    for (let x = -6.83; x < 7.3; x += .43) bits.box([x, .138, z], [.23, .017, .077], '#8d774f');
  }
  // The load rail still has its carriage, but the snapped cable hangs slack.
  const railZ = -17.32;
  for (const y of [4.12, 4.31]) bits.box([-.72, y, railZ], [9.26, .058, .34], steel);
  bits.box([-.72, 4.215, railZ], [9.26, .16, .07], iron);
  bits.box([-1.72, 4.005, railZ], [.68, .28, .41], '#786346', -.11);
  for (const x of [-2.01, -1.43]) bits.ring([x, 4.14, railZ + .20], .105, .028, dark);
  sinew(bits, [[-1.62, 3.89, railZ], [-1.62, 3.58, railZ+.085], [-1.49, 3.29, railZ+.18],
    [-1.56, 3.17, railZ+.20]], .022, '#33302b', .64);
  for (const side of [-1, 1]) bits.tube([-1.56, 3.17, railZ+.20], [-1.56 + side*.10, 3.06, railZ+.25], .008, steel);
  const rear = -19.75;
  for (const height of [2.93, 3.48]) {
    bits.thread([[-8.65, height - 1.27, rear], [-8.65, height - .11, rear], [-8.52, height, rear],
      [7.41, height, rear], [7.53, height - .16, rear], [7.53, height - 1.68, rear]], .057, rust, 7);
    for (const x of [-7.2, -5.1, -2.9, 1.2, 3.4, 5.6]) {
      bits.box([x, height, rear], [.13, .18, .16], iron);
      bits.box([x, height + .117, rear-.015], [.065, .054, .13], steel);
    }
  }
  bits.box([7.53, 1.42, rear-.035], [.55, .52, .15], iron);
  bits.box([7.53, 1.42, rear+.065], [.46, .40, .054], steel, -.12);
  shell.finish(true);
  flesh.finish();
  bits.finish();
  const glint = signalLights(detail, 'Shutdown record glint', [[7.26, shutDesk + .105, -17.88], [7.62, shutDesk + .105, -17.73]],
    [.28, .91, .79], .33);
  return (strength: number, pilotStrength: number) => {
    glint(strength);
    pilotGlint(pilotStrength);
    paperGlow.visible = strength > 0;
    paperGlow.material.opacity = strength * .62;
  };
}
