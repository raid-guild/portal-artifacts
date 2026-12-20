import { Color } from 'three';
import { PlantGeometry, randomSequence, type Point } from './gardener-flora';

const turn = Math.PI * 2;
const green = (colors: number[]) => colors.map(value => new Color(value));
const grassTones = [
  green([0x286752, 0x437645, 0x68863c, 0xa4a84c]),
  green([0x476d32, 0x70983b, 0xa4b04f, 0xd7c66a]),
];
const fernTones = [
  green([0x187166, 0x327e65, 0x559779, 0x80b899, 0xb4c877]),
  green([0x477841, 0x62964b, 0x88a857, 0xb2bf62, 0xd0d07a]),
];
const fernRib = green([0x7dba8d, 0xbdc977]);

function at(origin: Point, theta: number, reach: number, rise = 0, across = 0): Point {
  const dx = Math.cos(theta), dz = Math.sin(theta);
  return [origin[0] + dx * reach - dz * across, origin[1] + rise, origin[2] + dz * reach + dx * across];
}

/** A thin folded ribbon follows the blade or rachis without a tube per segment. */
function ribbon(plant: PlantGeometry, spine: Point[], widths: number[], theta: number, shade: Color, wind: number) {
  const last = spine.length - 1;
  const point = (i: number, side: number) => at(spine[i], theta, 0, -widths[i] * .28, side * widths[i]);
  for (let i = 0; i < last; i++) {
    const from = point(i, -1);
    const to = point(i, 1);
    const lead = point(i + 1, -1);
    const trail = point(i + 1, 1);
    const f0 = i / last * wind, f1 = (i + 1) / last * wind;
    plant.triangle(from, to, lead, shade.clone().multiplyScalar(.65 + .43 * i / last), [f0, f0, f1]);
    if (widths[i + 1] > 0) plant.triangle(to, trail, lead, shade, [f0, f1, f1]);
  }
}

export function grass(kind: number, low: boolean) {
  const random = randomSequence(385 + kind * 119);
  const plant = new PlantGeometry(random);
  for (let i = 0; i < (low ? 5 : 8); i++) {
    const angle = random() * turn;
    const tall = .24 + random() * .57;
    const lean = .16 + random() * .45;
    const root = at([0, -.013, 0], angle, random() * .34);
    const width = .018 + random() * .027;
    const shade = grassTones[kind][Math.floor(random() * grassTones[kind].length)];
    const spine = low
      ? [root, at(root, angle, lean * .32, tall * .56), at(root, angle, lean, tall * .86)]
      : [root, at(root, angle, lean * .10, tall * .38), at(root, angle, lean * .49, tall * .79),
        at(root, angle, lean, tall * (.73 + random() * .2))];
    ribbon(plant, spine, low ? [width, width * .74, 0] : [width, width * .88, width * .46, 0], angle, shade, .16);
  }
  return plant.finish();
}

function crozier(plant: PlantGeometry, root: Point, angle: number, size: number, pale: Color, shade: Color) {
  const center = at(root, angle, .41 * size, 1.07 * size);
  let previous = root;
  const coil: Point[] = [
    at(root, angle, .038 * size, .44 * size),
    at(root, angle, .11 * size, .83 * size),
  ];
  const turns = 14;
  for (let i = 0; i <= turns; i++) {
    const t = i / turns;
    const radius = (.29 - t * .265) * size;
    const phase = Math.PI * (1 - t * 2.13);
    coil.push(at(center, angle, Math.cos(phase) * radius, Math.sin(phase) * radius));
  }
  for (let i = 0; i < coil.length; i++) {
    const radius = size * .044 * (1 - i / coil.length * .79);
    plant.bark(previous, coil[i], radius, radius * .89, i % 3 ? shade : pale);
    // A second thin gold rib catches the backlight along the outside of the coil.
    plant.bark(at(previous, angle, -.009 * size, .019 * size, .024 * size),
      at(coil[i], angle, -.009 * size, .019 * size, .024 * size),
      radius * .34, radius * .28, pale);
    if (i > 2 && i < 12) {
      const base = coil[i];
      for (const side of [-1, 1]) plant.leaf(base,
        at(base, angle, -.025 * size, .045 * size, .067 * size * side),
        .025 * size, pale, .02);
    }
    previous = coil[i];
  }
}

export function fiddleheads(low: boolean) {
  const random = randomSequence(7381);
  const plant = new PlantGeometry(random);
  const backlight = new Color(0xf0da85);
  const livingStem = new Color(0x91ab47);
  crozier(plant, [0, .011, 0], 1.12, 1.12, backlight, livingStem);
  if (!low) {
    crozier(plant, [-.28, .017, -.27], .44, .81, backlight, livingStem);
    crozier(plant, [.27, .016, -.14], 2.91, .65, backlight, livingStem);
  }
  return plant.finish();
}

function leaflet(plant: PlantGeometry, start: Point, direction: number, reach: number, width: number,
  shade: Color, wind: number, low: boolean) {
  const tip = at(start, direction, reach, -reach * .19);
  if (low) {
    plant.leaf(start, tip, width, shade, wind);
    return;
  }
  // Every leaflet has a raised vein, two asymmetric lobes, and toothed margins.
  const shoulder = at(start, direction, reach * .37, reach * .11);
  const knee = at(start, direction, reach * .65, reach * .03);
  const lit = shade.clone().multiplyScalar(1.11);
  const muted = shade.clone().multiplyScalar(.68);
  for (const side of [-1, 1]) {
    const color = side === 1 ? lit : muted;
    const near = at(shoulder, direction, -.055 * reach * side, -width * .47, width * side);
    const tooth = at(knee, direction, -.08 * reach, -width * .45, width * .76 * side);
    const inset = at(shoulder, direction, .13 * reach, -width * .39, width * .51 * side);
    plant.triangle(start, shoulder, near, color, [wind * .48, wind, wind]);
    plant.triangle(shoulder, near, inset, color, [wind, wind, wind]);
    plant.triangle(shoulder, knee, inset, color, [wind, wind, wind]);
    plant.triangle(knee, tooth, inset, color, [wind, wind, wind]);
    plant.triangle(knee, tooth, tip, color, [wind, wind, wind]);
  }
  const vein = shade.clone().lerp(fernRib[0], .47).multiplyScalar(1.13);
  plant.triangle(start, at(shoulder, direction, 0, .008, width * .07), at(tip, direction, -reach * .16, .008, width * -.06),
    vein, [wind * .48, wind, wind]);
}

export function fern(kind: number, low: boolean) {
  const random = randomSequence(4134 + kind * 523);
  const plant = new PlantGeometry(random);
  const palette = fernTones[kind];
  const fronds = low ? 4 : 7;
  const leafletPairs = low ? 7 : 11;
  for (let i = 0; i < fronds; i++) {
    const theta = i / fronds * turn + (random() - .5) * .55;
    const length = .97 + random() * (kind === 0 ? 1.24 : 1.08);
    const peak = .68 + random() * .55;
    const arch = (t: number) => at([0, 0, 0], theta, length * Math.pow(t, 1.28),
      peak * Math.sin(t * 2.66), Math.sin(2.5 * t) * .18 * Math.sin(i));
    const segments = low ? 3 : 7;
    const spine = Array.from({ length: segments + 1 }, (_, atIndex) => arch(atIndex / segments));
    const widths = spine.map((_, atIndex) => .026 * Math.pow(1 - atIndex / segments, .68));
    ribbon(plant, spine, widths, theta, fernRib[kind], .17);
    for (let j = 0; j < leafletPairs; j++) {
      const t = .21 + .72 * (j / leafletPairs);
      for (const side of [-1, 1]) {
        const pos = arch(t + .015 * side);
        const reach = length * (.21 + .07 * random()) * Math.sin(Math.PI * (t * .94 + .067));
        const swept = theta + side * (1.19 - t * .41);
        const color = palette[Math.floor(random() * palette.length)];
        leaflet(plant, pos, swept, reach, reach * (.19 + .047 * random()), color, .17 * t, low);
      }
    }
    plant.leaf(arch(.93), arch(1.09), .029, palette[4], .17);
  }
  if (!low) {
    crozier(plant, [0, .015, 0], kind * 2.46 + .51, .66, palette[4], palette[2]);
    if (kind === 1) crozier(plant, [.22, .01, .14], 2.24, .87, palette[4], palette[2]);
  }
  return plant.finish();
}

export function shrub(kind: number, low: boolean) {
  const random = randomSequence(8290 + kind * 621);
  const plant = new PlantGeometry(random);
  const root: Point = [0, 0, 0];
  const tones = fernTones[kind];
  const fronds = low ? 9 : 21;
  for (let i = 0; i < fronds; i++) {
    const theta = i * 2.399 + random() * .65;
    const inner = i < fronds * .36;
    const reach = (inner ? .35 : .61) + random() * (inner ? .40 : .59);
    const rise = (inner ? .74 : .34) + random() * (inner ? .57 : .35);
    const start = at(root, theta, reach * .3, rise * .59);
    const tip = at(root, theta, reach, rise * (.58 + random() * .44));
    const tone = tones[Math.floor(random() * tones.length)];
    const leafWidth = reach * (kind === 0 ? .22 : .138);
    const mid = at(start, theta, reach * .28, rise * .22);
    ribbon(plant, [root, start], [.022, 0], theta, tones[0], .045);
    plant.leaf(start, tip, leafWidth, tone, .065);
    if (!low) plant.triangle(at(start, theta, .015, .021), at(mid, theta, 0, .075, .012),
      at(tip, theta, -.042, .025, -.009), tone.clone().multiplyScalar(1.36), [.025, .045, .063]);
  }
  return plant.finish();
}

const petalColors = [
  green([0xff4825, 0xd92825, 0xff7b38, 0x7b1a26]),
  green([0xf1ac31, 0xe1a614, 0xffdc69, 0x85572a]),
  green([0xe898cd, 0x934398, 0xedb2cb, 0x493777]),
  green([0xffedce, 0xe5d7b3, 0xfff6de, 0xdeb64a]),
];
const leaves = green([0x4a854f, 0x8ba34b, 0x526b67, 0x775941]);

function cup(plant: PlantGeometry, root: Point, radius: number, phase: number, kind: number, low: boolean) {
  const count = kind === 0 ? 5 : kind === 3 ? 9 : 7;
  const tones = petalColors[kind];
  const petalTilt = kind === 0 ? radius * .31 : radius * .11;
  for (let j = 0; j < count; j++) {
    const theta = j / count * turn + phase;
    const middle = at(root, theta, radius * .46, petalTilt * .24);
    const tip = at(root, theta, radius, petalTilt * (1.06 + Math.sin(j * 3.1) * .35));
    if (low) {
      plant.leaf(root, tip, radius * (kind === 0 ? .47 : .24), tones[0], .07);
      continue;
    }
    const broad = radius * (kind === 0 ? .52 : .26);
    const left = at(tip, theta, -radius * .19, -petalTilt * .19, -broad);
    const right = at(tip, theta, -radius * .16, petalTilt * .05, broad);
    const throat = at(middle, theta, -radius * .22, -petalTilt * .05, broad * .42);
    plant.triangle(root, left, middle, tones[1], [.045, .07, .065]);
    plant.triangle(left, middle, tip, tones[0], [.07, .065, .07]);
    plant.triangle(root, middle, throat, tones[3], [.045, .065, .065]);
    plant.triangle(middle, throat, right, tones[0], [.065, .065, .07]);
    plant.triangle(middle, right, tip, tones[2], [.065, .07, .07]);
    if (kind === 0 || kind === 3) {
      const vein = at(middle, theta, radius * .028, .001, -radius * .052);
      plant.triangle(at(root, theta, radius * .09, .006), at(middle, theta, .018, .005, -.019),
        at(vein, theta, .071, .012, -.005), tones[1], [.045, .065, .068]);
    }
  }
  const heart = kind === 0 ? new Color(0x53252f) : tones[3];
  const inset = at(root, 0, 0, radius * .18 + .016);
  for (let j = 0; j < 7; j++) {
    const theta = j / 7 * turn;
    const rim = at(root, theta, radius * .28, radius * .08 + .012);
    const next = at(root, theta + turn / 7, radius * .28, radius * .08 + .012);
    plant.triangle(inset, rim, next, heart.clone().multiplyScalar(1 + .25 * Math.sin(j * 2.2)), [.054, .054, .054]);
    if (kind === 0 && !low) {
      plant.triangle(rim, at(rim, theta, radius * .07, radius * .17, -.013),
        at(rim, theta, radius * .1, .005, .011), new Color(0xd88b48), [.054, .054, .054]);
    }
  }
}

export function flowers(kind: number, low: boolean) {
  const random = randomSequence(32443 + kind * 1747);
  const plant = new PlantGeometry(random);
  const stem = leaves[kind % leaves.length];
  const stems = low ? 2 : 4;
  for (let i = 0; i < stems; i++) {
    const theta = random() * turn;
    const root = at([0, 0, 0], theta, .08 + random() * .42);
    const height = .34 + random() * (kind === 0 ? .56 : .45);
    const bend = (random() + .16) * .23;
    const middle = at(root, theta, bend * .38, height * .55);
    const head = at(root, theta, bend, height);
    ribbon(plant, [root, middle, head], [.013, .01, .005], theta, stem, .04);
    for (const side of [-1, 1]) plant.leaf(middle,
      at(middle, theta, .075, .095, .16 * side), .034, stem, .044);
    const radius = (kind === 0 ? .17 : .098) + random() * .08;
    if (kind === 2) {
      const rings = low ? 4 : 6;
      for (let tier = 0; tier < rings; tier++) {
        const mitre = theta + tier * 2.4;
        const root = at(head, theta, bend * tier * .05, tier * .054);
        const reach = radius * (1 - tier / rings * .61);
        for (let petal = 0; petal < (low ? 2 : 3); petal++) plant.leaf(root,
          at(root, mitre + petal * 2.094, reach, reach * .46),
          reach * .44, petalColors[2][(tier + petal) % 3], .065);
      }
    } else cup(plant, head, radius, theta, kind, low);
  }
  return plant.finish();
}
