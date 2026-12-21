import {
  BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Float32BufferAttribute,
  Quaternion, Vector3,
} from 'three';

export function randomSequence(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), seed | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const tau = Math.PI * 2;
export type Point = [number, number, number];

export class PlantGeometry {
  private points: number[] = [];
  private colors: number[] = [];
  private flex: number[] = [];
  constructor(private random: () => number) {}

  triangle(a: Point, b: Point, c: Point, shade: Color, flex: [number, number, number] = [0, 0, 0]) {
    this.points.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.colors.push(shade.r, shade.g, shade.b);
    this.flex.push(...flex);
  }

  bark(a: Point, b: Point, radius: number, tip: number, tone: Color) {
    const start = new Vector3(...a);
    const end = new Vector3(...b);
    const axis = end.clone().sub(start);
    const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis.clone().normalize());
    const center = start.add(end).multiplyScalar(.5);
    const indexed = new CylinderGeometry(tip, radius, axis.length(), 5, 1, true);
    const geometry = indexed.toNonIndexed();
    const position = geometry.getAttribute('position');
    const point = (i: number): Point => new Vector3().fromBufferAttribute(position, i)
      .applyQuaternion(rotation).add(center).toArray();
    // Each side of the trunk picks up its own color, with smaller grain across branches.
    let shade = tone;
    for (let i = 0; i < position.count; i += 3) {
      if (i % 6 === 0) shade = tone.clone().multiplyScalar(.6 + .57 * this.random());
      this.triangle(point(i), point(i + 1), point(i + 2), shade);
    }
    geometry.dispose();
    indexed.dispose();
  }

  leaf(origin: Point, tip: Point, width: number, tone: Color, flexible = .12) {
    const deltaX = tip[0] - origin[0];
    const deltaZ = tip[2] - origin[2];
    const length = Math.hypot(deltaX, deltaZ) || 1;
    const leftX = -deltaZ / length * width;
    const leftZ = deltaX / length * width;
    const mid: Point = [
      origin[0] + deltaX * .48, origin[1] * .52 + tip[1] * .48 + width * .24,
      origin[2] + deltaZ * .48,
    ];
    const left: Point = [mid[0] + leftX, mid[1] - width * .25, mid[2] + leftZ];
    const right: Point = [mid[0] - leftX, mid[1] - width * .45, mid[2] - leftZ];
    this.triangle(origin, mid, left, tone, [0, flexible, flexible]);
    this.triangle(mid, tip, left, tone.clone().multiplyScalar(1.07), [flexible, flexible, flexible]);
    const shadow = tone.clone().multiplyScalar(.66);
    this.triangle(origin, right, mid, shadow, [0, flexible, flexible]);
    this.triangle(mid, right, tip, shadow, [flexible, flexible, flexible]);
  }

  finish() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.points, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('windFlex', new Float32BufferAttribute(this.flex, 1));
    geometry.computeVertexNormals();
    return geometry;
  }
}

const broadleaf = [0x2d7735, 0x427b39, 0x568a35, 0x7b9f3c, 0xa0b948, 0xb6c950].map(value => new Color(value));
const glaucous = [0x173b34, 0x215645, 0x397558, 0x50866a, 0x74a478, 0xa4bb76].map(value => new Color(value));
const riverTree = [0x2d683a, 0x27733a, 0x5d9c44, 0x72a548, 0x9dc24b, 0xcdcf5e].map(value => new Color(value));
const wood = new Color(0x685541);

// An irregular set of tapered rings makes the large boughs continuous around each turn.
function bough(plant: PlantGeometry, random: () => number, path: Point[], radii: number[], sides: number,
  color: Color, grain = 0) {
  const nodes = path.map(point => new Vector3(...point));
  const samples = grain >= 4 ? (nodes.length - 1) * 3 : nodes.length - 1;
  const curve = new CatmullRomCurve3(nodes);
  const spine = samples === nodes.length - 1 ? nodes : curve.getPoints(samples);
  const twist = random() * tau;
  const ribs = Array.from({ length: sides }, (_, k) => {
    const band = .77 + .3 * random();
    return { radius: .79 + random() * .34, color: color.clone().multiplyScalar(band + (k % 3 === 0 ? .19 : 0)) };
  });
  const rings = spine.map((point, i) => {
    const axis = spine[Math.min(spine.length - 1, i + 1)].clone()
      .sub(spine[Math.max(0, i - 1)]).normalize();
    // Transport the frame using a common guide to avoid sharp twists in the taper.
    const guide = Math.abs(axis.z) > .93 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
    const across = guide.cross(axis).normalize();
    const normal = axis.clone().cross(across).normalize();
    return ribs.map((rib, k) => {
      const progression = i * (radii.length - 1) / samples;
      const section = Math.min(radii.length - 2, Math.floor(progression));
      const radius = (radii[section] + (radii[section + 1] - radii[section]) * (progression - section)) * rib.radius;
      const angle = twist + k * tau / sides + progression * .105;
      return point.clone().addScaledVector(across, Math.cos(angle) * radius)
        .addScaledVector(normal, Math.sin(angle) * radius).toArray();
    });
  });
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides;
      const a = rings[i][k], b = rings[i][next], c = rings[i + 1][next], d = rings[i + 1][k];
      const tone = ribs[k].color.clone().multiplyScalar(.92 + random() * .19);
      plant.triangle(a, b, d, tone);
      plant.triangle(b, c, d, tone.clone().multiplyScalar(.88 + random() * .2));
      if (grain) {
        // Narrow, jagged seams sit on the face of the bark and taper out.
        const p = new Vector3(...a), q = new Vector3(...b), r = new Vector3(...c), t = new Vector3(...d);
        const lift = q.clone().sub(p).cross(t.clone().sub(p)).normalize().multiplyScalar(.0018);
        for (let mark = 0; mark < grain; mark++) {
          const side = .14 + (mark + random() * .75) * .68 / grain;
          const h = .11 + random() * .35;
          const reach = .15 + random() * .37;
          const line = (v: number, u: number): Point =>
            p.clone().lerp(t, v).lerp(q.clone().lerp(r, v), u).add(lift).toArray();
          const left = line(h, side);
          const right = line(h + reach * .55, side + .07 + random() * .06);
          const point = line(h + reach, side + (random() - .4) * .09);
          plant.triangle(left, right, point, tone.clone().multiplyScalar(mark % 3 === 1 ? 1.24 : .61));
        }
      }
    }
  }
}

function foliage(plant: PlantGeometry, random: () => number, center: Point, radius: Point,
  palette: Color[], low: boolean, accents: number) {
  const count = low ? 7 : 12;
  const yaw = random() * tau;
  const shade = palette[0].clone().lerp(palette[1], .43 + random() * .4);
  const green = palette[2].clone().lerp(palette[3], random());
  const light = palette[4].clone().lerp(palette[5], random());
  const sunlit = light.clone().lerp(new Color(0xd7c56a), .27);
  const ruffle: Point[] = [];
  const bottom: Point = [center[0] + radius[0] * .09, center[1] - radius[1] * .64, center[2]];
  const top: Point = [center[0] - radius[0] * .28, center[1] + radius[1], center[2] + radius[2] * .09];
  const edge: Point[] = [], upperRing: Point[] = [];
  for (let i = 0; i < count; i++) {
    const angle = yaw + i * tau / count;
    const lobe = (i % 2 === 0 ? 1.07 : .86) * (.89 + .22 * random());
    const x = Math.cos(angle) * radius[0] * lobe;
    const z = Math.sin(angle) * radius[2] * lobe;
    edge.push([center[0] + x, center[1] + (random() - .53) * radius[1] * .76, center[2] + z]);
    const inset = .54 + random() * .22;
    upperRing.push([center[0] + x * inset, center[1] + radius[1] * (.48 + random() * .44), center[2] + z * inset]);
    ruffle.push([center[0] + x * .58, center[1] - radius[1] * (.40 + random() * .30), center[2] + z * .59]);
  }
  const sway: Point = [.031, .031, .031];
  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count;
    const side = Math.cos(yaw + i * tau / count + 1.75) * .24 + .5;
    const tint = green.clone().lerp(light, side).multiplyScalar(.87 + random() * .23);
    const under = shade.clone().lerp(green, (side - .26) * .5).multiplyScalar(.84 + random() * .3);
    if (low) {
      plant.triangle(bottom, edge[i], edge[next], under, sway);
      plant.triangle(edge[i], top, edge[next], tint, sway);
      continue;
    }
    plant.triangle(bottom, ruffle[i], ruffle[next], under, sway);
    plant.triangle(ruffle[i], edge[i], edge[next], under.clone().lerp(green, .28), sway);
    plant.triangle(ruffle[i], edge[next], ruffle[next], under, sway);
    plant.triangle(edge[i], upperRing[i], upperRing[next], tint, sway);
    plant.triangle(edge[i], upperRing[next], edge[next], tint.clone().multiplyScalar(.77 + random() * .25), sway);
    plant.triangle(upperRing[i], top, upperRing[next], green.clone().lerp(light, .53 + random() * .31), sway);
  }
  if (low) return;
  // Compound sprays run over the crown rim with smaller leaves over its lit surface.
  const sprayCount = count + accents;
  for (let i = 0; i < sprayCount; i++) {
    const node = i % count, next = (node + 1) % count;
    const perch = new Vector3(...edge[node]).lerp(new Vector3(...edge[next]), random() * .84);
    const skirt = i < count;
    if (skirt) {
      perch.lerp(new Vector3(...ruffle[node]), .02 + random() * .31);
      perch.y -= .047;
    } else {
      perch.lerp(new Vector3(...upperRing[node]), .26 + random() * .64);
      perch.y += radius[1] * .11;
    }
    const angle = yaw + node * tau / count + (random() - .5) * 1.36;
    const length = Math.min(radius[0], radius[2]) * (.24 + random() * .21);
    const lean = skirt ? -.39 + random() * .68 : .18 + random() * .72;
    const twigPoint = (t: number): Point => [perch.x + Math.cos(angle) * length * t,
      perch.y + radius[1] * lean * t, perch.z + Math.sin(angle) * length * t];
    const leafCount = skirt ? 4 : 3;
    for (let j = 0; j < leafCount; j++) {
      const t = .35 + j * .18;
      const origin = twigPoint(t);
      const turn = angle + (j % 2 === 0 ? 1 : -1) * (.81 + random() * .47);
      const size = length * (.36 + random() * .31) * (1.17 - t * .22);
      const tip: Point = [origin[0] + Math.cos(turn) * size,
        origin[1] + (random() - .5) * size * .99, origin[2] + Math.sin(turn) * size];
      const leafTone = (skirt ? shade : green).clone().lerp(sunlit, .40 + random() * .60)
        .multiplyScalar(.83 + .29 * random());
      const flex = .041 + t * .029;
      const width = size * (.26 + random() * .18);
      const rib: Point = [origin[0] + (tip[0] - origin[0]) * .59, (origin[1] + tip[1]) * .5 + width * .31,
        origin[2] + (tip[2] - origin[2]) * .59];
      const left: Point = [rib[0] - Math.sin(turn) * width, rib[1] - width * .51, rib[2] + Math.cos(turn) * width];
      const right: Point = [rib[0] + Math.sin(turn) * width * .89, rib[1] - width * .37, rib[2] - Math.cos(turn) * width * .89];
      plant.triangle(origin, left, rib, leafTone, [0, flex, flex]);
      plant.triangle(origin, rib, right, leafTone.clone().multiplyScalar(.77), [0, flex, flex]);
      plant.triangle(left, tip, rib, leafTone.clone().multiplyScalar(1.08), [flex, flex, flex]);
      plant.triangle(rib, tip, right, leafTone.clone().multiplyScalar(.93), [flex, flex, flex]);
    }
  }
}

function drape(plant: PlantGeometry, random: () => number, start: Point, length: number, palette: Color[]) {
  const angle = random() * tau;
  const phase = random() * tau;
  const sway = .09 + .13 * random();
  const path = (t: number): Point => [
    start[0] + Math.cos(angle) * t * .17 + Math.sin(t * 5 + phase) * sway * t,
    start[1] - t * length,
    start[2] + Math.sin(angle) * t * .17 + Math.cos(t * 4 + phase) * sway * t,
  ];
  const steps = Math.ceil(length * 4.5);
  for (let j = 0; j < steps; j++) {
    const t = j / steps, u = (j + 1) / steps, a = path(t), b = path(u);
    const width = .058 * (1.1 - t);
    for (let i = 0; i < 2; i++) {
      const side = i * Math.PI / 2 + angle;
      const offset = (p: Point, k: number): Point =>
        [p[0] + Math.cos(side) * k, p[1], p[2] + Math.sin(side) * k];
      const color = palette[i + 1].clone().lerp(palette[4], .23 + j / steps * .54);
      plant.triangle(offset(a, width), offset(a, -width), offset(b, width * .73), color, [t * .13, t * .13, u * .13]);
      plant.triangle(offset(a, -width), offset(b, -width * .73), offset(b, width * .73), color, [t * .13, u * .13, u * .13]);
    }
    if (j % 2 === 0) {
      const turn = angle + j * 1.61;
      const spread = (.13 + .23 * random()) * (1.12 - u * .52);
      plant.leaf(a, [a[0] + Math.cos(turn) * spread, b[1] - .055, a[2] + Math.sin(turn) * spread],
        spread * .37, palette[2 + j % 3], .061 + u * .096);
    }
  }
}

export function tree(kind: number, low: boolean) {
  const random = randomSequence(451 + kind * 71);
  const plant = new PlantGeometry(random);
  const palette = kind === 0 ? broadleaf : kind === 1 || kind === 2 ? glaucous : riverTree;

  if (kind === 2) {
    const path: Point[] = [[0, -.05, 0], [.14, 2.3, -.04], [.12, 5, .17], [-.08, 7.4, .24], [.11, 9.4, .35]];
    bough(plant, random, path, [.32, .24, .18, .1, .025], low ? 5 : 7, wood, low ? 0 : 1);
    for (let i = 0; i < 7; i++) {
      const height = 3.1 + i * .91;
      const spread = (1 - i / 8) * 1.68;
      const angle = i * 2.4;
      foliage(plant, random, [Math.cos(angle) * spread * .24, height, Math.sin(angle) * spread * .26],
        [spread, .62 + i * .038, spread * .97], palette, low, 3);
    }
    return plant.finish();
  }

  const canopyHeight = kind === 1 ? 7.53 : 6.38;
  const thickness = kind === 1 ? .5 : kind === 0 ? .66 : .56;
  const trunk: Point[] = [
    [0, -.07, 0], [-.17, 1.04, .06], [-.28, 2.39, .19], [.16, 3.43, .56], [.69, 4.18, .5],
  ];
  bough(plant, random, trunk, [thickness, thickness * .75, thickness * .60, .29, .15], low ? 5 : 10,
    wood, low ? 0 : 4);
  for (let i = 0; i < (low ? 3 : 5); i++) {
    const trunkAngle = .23 + i * tau / (low ? 3 : 5) + (random() - .5) * .47;
    const reach = .77 + random() * .64;
    const at = (t: number, y: number): Point => [Math.cos(trunkAngle) * t * reach, y, Math.sin(trunkAngle) * t * reach];
    bough(plant, random, [at(.12, .85 + random() * .35), at(.55, .12), at(1, -.085)],
      [.22, .14, .025], low ? 4 : 5, wood, low ? 0 : 1);
  }

  const arms = kind === 3 ? 4 : 5;
  for (let i = 0; i < arms; i++) {
    const angle = i * tau / arms + random() * .56;
    const reach = (kind === 1 ? 2.74 : 3.00) * (.72 + random() * .55);
    const height = canopyHeight + (random() - .52) * 1.33;
    const at = (t: number, y: number, curve = .0): Point => [
      Math.cos(angle + curve) * reach * t, y, Math.sin(angle + curve) * reach * t,
    ];
    const start = trunk[i % 3 + 2];
    const bend = at(.44, height - 1.7, .37);
    const wrist = at(.82, height - .68, -.14);
    const tip = at(1.04, height - .12, .08);
    bough(plant, random, [start, bend, wrist, tip], [.205, .129, .066, .019], low ? 4 : 6,
      wood, low ? 0 : 2);

    const size = .93 + random() * .48;
    foliage(plant, random, tip, [size * 1.04, size * .5, size * 1.15], palette, low, 7);
    const split = at(.85, height + .54 + random() * .21, .49);
    bough(plant, random, [bend, at(.67, height - .39, .44), split], [.086, .052, .01], low ? 3 : 5,
      wood, low ? 0 : 1);
    foliage(plant, random, split, [size * 1.21, size * .55, size * 1.05], palette, low, 5);
    if (!low) {
      const lip = at(1.24, height - .41, -.12);
      foliage(plant, random, lip, [size * .78, size * .39, size * .74], palette, true, 0);
      for (let j = 0; j < (kind === 1 ? 3 : 4); j++) {
        const hook = at(.85 + j * .091, height - .34 - j * .081, .24 - j * .14);
        const length = (.67 + random() * 1.18) * (j === 2 ? 1.42 : .81);
        drape(plant, random, hook, length, palette);
        if (j === 2 && i % 2 === 0) {
          drape(plant, random, [hook[0] + .13, hook[1] + .07, hook[2] + .13], length * .77, palette);
        }
      }
    }
  }
  foliage(plant, random, [-.3, canopyHeight + 1.03, -.43], [1.50, .69, 1.24], palette, low, 8);
  return plant.finish();
}
