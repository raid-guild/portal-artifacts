import * as THREE from 'three';
import { sites } from './chapter';
import { colonyPrint } from './colony-print';
import type { LandmarkKit } from './landmarks';
import { pumpNeedleTwitch } from './pump-layout';

const pipePaint = '#749d8e';
const darkRust = '#644233';
const brass = '#af9055';

export function pumpHouse(parent: THREE.Object3D, kit: LandmarkKit) {
  const { batch, xyz, atGround, place, plate, clipboard, openWorkbench, serviceYard,
    header, rust, oxide, steel, iron, cream, enamel, jade, bronze } = kit;
  const body = batch(parent, 'Pump house · real sheet-metal walls and open machinery bay');
  const eave = 4.04;
  const rise = 1.42;
  const halfWidth = 4.12;
  const front = 1.09;
  const back = -5.46;
  const centerZ = (front + back) / 2;
  const depth = front - back;
  const wall = (x: number, z: number, width: number, length: number) => {
    body.box(x, eave / 2, z, width, eave, length, rust);
    body.box(x, .02, z, width + .2, .32, length + .12, '#948375');
    body.box(x, .33, z, width + .08, .085, length + .05, darkRust);
  };
  wall(-4.03, centerZ, .23, depth);
  wall(4.03, centerZ, .23, depth);
  wall(0, back, 8.17, .26);
  wall(2.46, front, 3.26, .24);
  body.box(-3.9, eave / 2, front, .28, eave, .29, darkRust);
  body.box(0, eave - .125, front, 8.26, .24, .28, darkRust);
  body.box(0, -.071, centerZ, 8.06, .21, depth + .14, '#958270');

  const panels = ['#976447', '#b67850', '#a3634b', '#ad7858', '#8c5840', '#ae6e52'];
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 34; i++) {
      const z = back + .13 + .187 * i;
      const color = panels[(17 * i + side + 1) % panels.length];
      body.box(side * 4.154, 2.10, z, .046, 3.73, .065, color);
      if (i % 6 === 0) {
        for (const y of [.47, 1.90, 3.83]) {
          body.box(side * 4.182, y, z + .008, .022, .039, .046, steel);
        }
      }
    }
  }
  for (const face of [back - .139, front + .129]) {
    const backWall = face < 0;
    for (let x = -4; x <= 4.03; x += .16) {
      const triangleHeight = rise * (1 - Math.abs(x) / halfWidth);
      const paint = panels[Math.round((x + 4) / .16) % panels.length];
      body.box(x, eave - .025 + triangleHeight * .5, face, .165, Math.max(.07, triangleHeight + .06), .115, paint);
      if (backWall || x >= .87) {
        body.box(x, 2.13, face, .05, 3.75, .061, paint);
        if (Math.round((x + 4) / .16) % 4 === 0) {
          for (const y of [.49, 1.95, 3.74]) {
            body.box(x, y, face + (backWall ? -.042 : .042), .045, .043, .025, bronze);
          }
        }
      }
    }
  }
  for (const side of [-1, 1]) {
    const halfSlope = Math.hypot(halfWidth, rise);
    const slope = -side * Math.atan2(rise, halfWidth);
    const roof = new THREE.BoxGeometry(halfSlope + .22, .105, depth + .66)
      .rotateZ(slope).translate(side * halfWidth / 2, eave + rise / 2, centerZ);
    body.shape(roof, '#8c5d45');
    for (let i = 0; i <= 42; i++) {
      const z = back - .23 + (depth + .48) * i / 42;
      body.tube(xyz(0, eave + rise + .043, z), xyz(side * 4.27, eave + .034, z), .034, panels[i % panels.length], .034, 5);
    }
    for (const z of [back, -3.35, -1.18, front]) {
      body.tube(xyz(0, eave + rise - .14, z), xyz(side * 4.13, eave - .15, z), .088, iron, .07, 4);
    }
    body.box(side * 4.26, eave - .05, centerZ, .12, .16, depth + .68, oxide);
  }
  body.tube(xyz(0, eave + rise + .035, back - .38), xyz(0, eave + rise + .035, front + .36), .09, darkRust, .09, 7);

  // Both the sliding door and its overhead rail continue across the lintel.
  body.box(.84, 1.97, front + .055, .15, 3.86, .17, darkRust);
  body.box(.05, 3.78, front + .223, 8.02, .11, .14, steel);
  body.box(2.50, .30, front + .201, 3.18, .069, .096, darkRust);
  for (const x of [1.20, 3.55]) {
    body.box(x, 3.66, front + .228, .27, .29, .10, oxide);
    body.tube(xyz(x, 3.81, front + .22), xyz(x, 3.81, front + .30), .108, bronze, .108, 9);
  }
  body.box(1.08, 1.36, front + .21, .062, .28, .085, steel);
  for (const z of [-1.32, -3.64]) {
    body.box(-4.164, 2.43, z, .08, .86, 1.27, darkRust);
    for (let i = -1; i <= 1; i++) {
      body.box(-4.213, 2.44, z + i * .367, .025, .69, .34, '#67594b');
      body.box(-4.234, 2.43, z + i * .367, .019, .044, .37, bronze);
    }
    body.box(-4.21, 2.01, z, .18, .067, 1.38, oxide);
  }
  body.box(0, eave + 1.03, front + .202, .57, .36, .085, darkRust);
  for (let i = 0; i < 5; i++) body.box(0, eave + .91 + i * .06, front + .249, .48, .025, .042, bronze);
  body.finish();

  header(parent, -1.8, -2.8, 16.7);
  header(parent, 1.6, -2.45, 14.9);
  const deck = batch(parent, 'Stack access ladder and service catwalk');
  deck.box(-.18, 5.5, -2.7, 4.8, .14, 1.48, steel);
  for (let i = 0; i < 26; i++) deck.box(-2.52 + i * .184, 5.59, -2.7, .045, .044, 1.44, bronze);
  for (const z of [-3.43, -2.0]) {
    for (const y of [6.45, 6.03]) deck.tube(xyz(-2.53, y, z), xyz(2.19, y, z), .027, bronze, .027, 6);
    for (const x of [-2.53, -.97, .59, 2.19]) deck.tube(xyz(x, 5.54, z), xyz(x, 6.47, z), .039, steel, .039, 6);
  }
  for (const x of [-2.53, 2.19]) {
    for (const y of [6.45, 6.03]) deck.tube(xyz(x, y, -3.43), xyz(x, y, -2), .027, bronze, .027, 6);
    deck.tube(xyz(x, 4.08, -2.62), xyz(x, 5.53, -2.05), .09, iron, .074, 4);
  }
  for (const z of [-3.01, -2.41]) deck.tube(xyz(-4.29, .1, z), xyz(-2.57, 6.45, z), .036, steel, .033, 7);
  for (let i = 0; i <= 18; i++) {
    const fraction = i / 18;
    const x = THREE.MathUtils.lerp(-4.29, -2.57, fraction);
    const y = THREE.MathUtils.lerp(.27, 6.39, fraction);
    deck.tube(xyz(x, y, -3.01), xyz(x, y, -2.41), .026, bronze, .026, 6);
  }
  deck.finish();
  plate(parent, 'Pump house enamel building plate', ['PUMP HOUSE  6', 'BASIN RETURN'], 0, eave + .53, front + .215, 2.98, .57);
  serviceYard(parent, 'pump');

  const machine = batch(parent, 'Stationary spoked flywheel, brass ram and disconnected belt');
  const wheel = xyz(-2.21, 1.89, -1.45);
  const radius = 1.61;
  for (const z of [-.25, .25]) {
    machine.shape(new THREE.TorusGeometry(radius, .126, 7, 52).translate(wheel.x, wheel.y, wheel.z + z), darkRust);
    machine.shape(new THREE.TorusGeometry(radius - .117, .057, 6, 44).translate(wheel.x, wheel.y, wheel.z + z + .024), '#c98a58');
  }
  machine.tube(xyz(wheel.x, wheel.y, -1.84), xyz(wheel.x, wheel.y, -.90), .35, steel, .28, 16);
  machine.tube(xyz(wheel.x, wheel.y, -.99), xyz(wheel.x, wheel.y, -.61), .223, bronze, .223, 12);
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    for (const z of [-1.63, -1.26]) {
      machine.shape(new THREE.BoxGeometry(1.38, .173, .136).translate(.87, 0, 0)
        .rotateZ(angle).translate(wheel.x, wheel.y, z), i % 2 ? '#b7734c' : '#ac6744');
    }
    for (const offset of [-.11, .11]) {
      const theta = angle + offset;
      machine.shape(new THREE.CylinderGeometry(.055, .055, .047, 6).rotateX(Math.PI / 2)
        .translate(wheel.x + Math.cos(theta) * radius, wheel.y + Math.sin(theta) * radius, -1.036), bronze);
    }
  }
  for (const [x, y, z, w, h, d] of [
    [-2.2, .19, -2.2, 2.91, .31, 2.39],
    [-2.19, .52, -2.24, .88, .44, 1.85],
    [-1.15, .30, -1.04, .92, .54, .83],
    [1.44, .21, -2.70, 1.27, .36, 1.31],
    [1.48, .87, -2.70, .64, 1.0, .88],
  ]) machine.box(x, y, z, w, h, d, darkRust);
  machine.tube(xyz(-2.17, 1.22, -.83), xyz(-1.35, 1.22, -.83), .20, iron, .22, 14);
  machine.tube(xyz(-1.45, 1.22, -.83), xyz(.26, 1.22, -.83), .082, brass, .082, 14);
  machine.tube(xyz(-.22, 1.22, -.83), xyz(.45, 1.22, -.83), .15, oxide, .15, 12);
  for (const x of [-1.97, -1.49, -.18, .25, .43]) {
    machine.tube(xyz(x, 1.22, -.83), xyz(x + .081, 1.22, -.83), x < -1 ? .23 : .173, bronze, undefined, 12);
  }

  // The piston bears on a pair of saddles bolted to the plinth.
  for (const x of [-1.86, -1.39]) {
    machine.box(x, .68, -.83, .125, .96, .17, steel);
    machine.box(x, .185, -.83, .32, .28, .48, iron);
    machine.tube(xyz(x, 1.22, -.83), xyz(x + .085, 1.22, -.83), .242, bronze, .242, 12);
  }
  machine.tube(xyz(-1.89, 1.22, -.83), xyz(wheel.x, wheel.y, -.83), .088, brass, .11, 10);
  const pulley = xyz(1.27, 2.57, -2.07);
  for (const z of [-2.24, -2.05, -1.86]) {
    machine.shape(new THREE.TorusGeometry(.43, .052, 7, 30).translate(pulley.x, pulley.y, z), brass);
    for (let i = 0; i < 5; i++) {
      machine.shape(new THREE.BoxGeometry(.35, .055, .061).translate(.22, 0, 0)
        .rotateZ(i * Math.PI * 2 / 5).translate(pulley.x, pulley.y, z), bronze);
    }
  }
  machine.tube(xyz(pulley.x, pulley.y, -2.81), xyz(pulley.x, pulley.y, -1.80), .11, steel, .09, 9);
  machine.tube(xyz(1.27, .77, -2.42), xyz(1.27, pulley.y, -2.42), .11, iron, .11, 8);

  // The open end hangs over the top rail. The pulley and wheel remain exposed.
  const rails = [xyz(-3.86, .95, -.23), xyz(-.58, .95, -.23)];
  machine.tube(rails[0], rails[1], .039, brass, .039, 8);
  machine.tube(rails[0].clone().setY(.51), rails[1].clone().setY(.51), .025, brass, .025, 7);
  for (const x of [-3.84, -2.76, -1.67, -.61]) {
    machine.tube(xyz(x, .25, -.23), xyz(x, .95, -.23), .035, brass, .035, 8);
    machine.box(x, .247, -.23, .14, .014, .24, iron);
  }
  const belt = new THREE.CatmullRomCurve3([
    xyz(-1.47, .24, .01), xyz(-1.46, .61, .11), xyz(-1.46, .96, -.15),
    xyz(-1.44, .96, -.29), xyz(-1.41, .41, -.37), xyz(-1.18, .21, -.47),
    xyz(-.96, .42, -.52), xyz(-.88, .76, -.65),
  ]);
  const strips: number[] = [];
  for (let i = 0; i < 24; i++) {
    const a = belt.getPoint(i / 24), b = belt.getPoint((i + 1) / 24);
    strips.push(a.x - .072, a.y, a.z, a.x + .072, a.y, a.z, b.x - .072, b.y, b.z,
      a.x + .072, a.y, a.z, b.x + .072, b.y, b.z, b.x - .072, b.y, b.z);
  }
  const ribbon = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(strips, 3));
  ribbon.computeVertexNormals();
  machine.shape(ribbon, '#272421');
  const ribbonBack = strips.slice();
  for (let i = 0; i < ribbonBack.length; i += 9) {
    for (let j = 0; j < 3; j++) {
      [ribbonBack[i + j], ribbonBack[i + 3 + j]] = [ribbonBack[i + 3 + j], ribbonBack[i + j]];
    }
  }
  const backing = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ribbonBack, 3));
  backing.computeVertexNormals();
  machine.shape(backing, '#272421');
  machine.finish();

  const board = new THREE.Group();
  board.name = 'Water for all · faded colony billboard';
  board.position.set(-6.32, atGround(sites.pump, -6.32, 4.65), 4.65);
  board.rotation.set(0, -.15, .032);
  const boardParts = batch(board, 'Billboard iron frame and footings');
  boardParts.box(0, 1.74, 0, 2.23, 2.45, .093, darkRust);
  for (const x of [-.86, .86]) {
    boardParts.box(x, .86, -.07, .128, 1.98, .144, oxide);
    boardParts.box(x, .027, -.07, .32, .15, .24, '#9d8065');
    for (const y of [.62, 2.86]) {
      boardParts.tube(xyz(x, y, .049), xyz(x, y, .073), .046, bronze, .043, 6);
    }
  }
  for (const y of [.576, 2.90]) boardParts.box(0, y, .04, 2.23, .051, .051, oxide);
  boardParts.finish();
  const poster = colonyPrint('water', 2.15, 2.33);
  poster.position.set(0, 1.74, .051);
  board.add(poster);
  parent.add(board);

  // The long chipped return line bends into the sand just beyond the workbench.
  const fittings = batch(parent, 'Chipped enamel return, bolted flanges and salt bloom');
  const pipe = new THREE.CatmullRomCurve3([
    xyz(3.89, .81, -2.22), xyz(4.90, .81, -2.22), xyz(5.36, .74, -1.79),
    xyz(5.36, .63, 2.87), xyz(5.31, .64, 3.45), xyz(4.89, .66, 3.83),
    xyz(4.17, .65, 3.83), xyz(3.67, .48, 3.83), xyz(3.64, -.22, 3.83),
  ], false, 'centripetal');
  fittings.shape(new THREE.TubeGeometry(pipe, 48, .36, 13, false), pipePaint);
  for (const [x, y, z, alongX] of [
    [4.07, .81, -2.22, 1], [5.36, .67, .53, 0], [5.35, .63, 2.76, 0], [4.46, .67, 3.84, 1],
  ]) {
    const axis = xyz(alongX, 0, 1 - alongX);
    const center = xyz(x, y, z);
    fittings.tube(center.clone().addScaledVector(axis, -.082), center.clone().addScaledVector(axis, .082), .435, oxide, .435, 15);
    for (let i = 0; i < 9; i++) {
      const theta = i * 2 * Math.PI / 9;
      const bolt = center.clone().add(xyz((1 - alongX) * Math.cos(theta) * .397,
        Math.sin(theta) * .397, alongX * Math.cos(theta) * .397));
      fittings.tube(bolt.clone().addScaledVector(axis, -.12), bolt.clone().addScaledVector(axis, .12), .041, bronze, .044, 6);
    }
  }
  const centers = pipe.computeFrenetFrames(48, false);
  // Thin varied flakes follow the tube skin without adding a material switch.
  for (let i = 0; i < 136; i++) {
    const ring = 1 + (i * 29) % 46;
    const fraction = ring / 48;
    const theta = (i * 2.39996) % (Math.PI * 2);
    const radial = centers.normals[ring].clone().multiplyScalar(Math.cos(theta))
      .addScaledVector(centers.binormals[ring], Math.sin(theta));
    const tangent = centers.tangents[ring];
    const circumferential = tangent.clone().cross(radial);
    const chip = pipe.getPointAt(fraction).addScaledVector(radial, .364);
    const points = [
      chip.clone().addScaledVector(tangent, -.039 - i % 4 * .015).addScaledVector(circumferential, .026),
      chip.clone().addScaledVector(tangent, .038).addScaledVector(circumferential, -.023),
      chip.clone().addScaledVector(circumferential, .034 + i % 3 * .017),
    ];
    const geometry = new THREE.BufferGeometry()
      .setAttribute('position', new THREE.Float32BufferAttribute([points[0], points[2], points[1]].flatMap(p => [p.x, p.y, p.z]), 3));
    geometry.computeVertexNormals();
    fittings.shape(geometry, i % 3 ? rust : darkRust);
  }
  for (let i = 0; i < 48; i++) {
    const theta = -.2 - (i % 19) * .167;
    fittings.shape(new THREE.IcosahedronGeometry(.066, 0).scale(.45 + i % 3 * .18, .7, .66)
      .translate(4.46 - .078 + Math.sin(i * 2.4) * .08,
        .64 + Math.sin(theta) * .41 - Math.max(0, i - 17) * .006,
        3.84 + Math.cos(theta) * .38), i % 4 === 0 ? '#b8a28a' : '#c9bea1');
  }
  for (const z of [-1.17, .97, 2.68]) {
    fittings.box(5.34, .107, z, .67, .26, .27, '#8c7263');
    fittings.box(5.34, .245, z, .68, .08, .28, steel);
  }
  const gauge = xyz(4.92, 1.54, 4.05);
  fittings.tube(xyz(gauge.x, .85, 3.86), xyz(gauge.x, 1.27, 3.86), .065, brass, .083, 10);
  fittings.tube(xyz(gauge.x, .995, 3.86), xyz(gauge.x, 1.14, 3.86), .12, oxide, .12, 6);
  fittings.tube(xyz(gauge.x, gauge.y, 3.82), xyz(gauge.x, gauge.y, gauge.z), .327, darkRust, .315, 24);
  fittings.shape(new THREE.TorusGeometry(.285, .037, 6, 32).translate(gauge.x, gauge.y, gauge.z + .007), brass);

  // The left inspection elbow carries the same collectible mineral fragment.
  fittings.box(-2.34, .08, 2.6, 1.43, .18, .55, steel);
  const samplePipe = new THREE.CatmullRomCurve3([
    xyz(-3.02, -.15, 2.6), xyz(-2.75, .32, 2.6), xyz(-2.33, .38, 2.6), xyz(-1.91, .58, 2.6),
  ]);
  fittings.shape(new THREE.TubeGeometry(samplePipe, 18, .25, 10, false), pipePaint);
  fittings.tube(xyz(-2.23, .42, 2.6), xyz(-2.1, .49, 2.6), .315, oxide, .31, 12);
  fittings.tube(xyz(-2.02, .53, 2.6), xyz(-1.89, .60, 2.6), .281, bronze, .278, 11);
  for (let i = 0; i < 16; i++) {
    const theta = i * 2.4;
    fittings.shape(new THREE.IcosahedronGeometry(.052, 0).scale(.7, .8, 1.2)
      .translate(-1.89 + .07 * Math.sin(i * 12), .58 + Math.sin(theta) * .19,
        2.60 + Math.cos(theta) * .22), i % 3 ? '#a3a78c' : '#758b73');
  }
  // A shallow sampling cup catches the crust at the open inspection elbow.
  fittings.tube(xyz(-1.73, .52, 2.61), xyz(-1.73, .603, 2.61), .105, bronze, .169, 12);
  fittings.shape(new THREE.TorusGeometry(.156, .017, 5, 16).rotateX(Math.PI / 2).translate(-1.73, .604, 2.61), brass);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    fittings.shape(new THREE.IcosahedronGeometry(.035, 0).scale(.8, 1.25, 1)
      .translate(-1.73 + .114 * Math.cos(a), .62, 2.61 + .114 * Math.sin(a)), i % 2 ? '#cdc6a5' : '#94a790');
  }
  fittings.finish();
  place(parent, 'Field sample pump', new THREE.DodecahedronGeometry(.107, 0), jade, -1.72, .685, 2.61);

  const bloom = batch(parent, 'Blood blossoms and mineral-stained sand below leaking coupling');
  const bed = new THREE.IcosahedronGeometry(1, 1).scale(.66, .016, .37).translate(4.31, .013, 4.21);
  bloom.shape(bed, '#71514c');
  bloom.tube(xyz(4.455, .31, 3.87), xyz(4.482, .035, 3.92), .012, '#685c3d', .009, 7);
  for (let i = 0; i < 12; i++) {
    const x = 4.24 + Math.sin(i * 2.18) * .45;
    const z = 4.22 + Math.cos(i * 3.52) * .31;
    const y = .12 + i % 4 * .065;
    const head = xyz(x + .054 * Math.sin(i), y, z);
    bloom.tube(xyz(x, .014, z), head, .011, '#585a3b', .008, 5);
    for (const sign of [-1, 1]) {
      bloom.shape(new THREE.SphereGeometry(.08, 5, 3).scale(1, .13, .25)
        .rotateZ(sign * .57).translate(x + sign * .041, y * .44, z), '#68704a');
    }
    for (let j = 0; j < 5; j++) {
      const angle = j * 2 * Math.PI / 5 + i;
      const petal = new THREE.SphereGeometry(.066, 6, 4).scale(1, .2, .7)
        .rotateZ(.27).translate(.043, .017, 0).rotateY(angle).translate(head.x, head.y, head.z);
      bloom.shape(petal, j % 3 ? '#b93326' : '#c34835');
    }
    bloom.shape(new THREE.SphereGeometry(.027, 6, 4).scale(1, .6, 1).translate(head.x, head.y + .017, head.z), '#3c2621');
  }
  bloom.finish();

  const level = openWorkbench(parent, sites.pump, 1.5, 2.45, 2.55);
  clipboard(parent, 'pump', 1.05, level, 2.49);
  const harvester = place(parent, 'Field harvester', new THREE.BoxGeometry(.57, .27, .44),
    '#3a4a41', 2.06, level + .125, 2.42);
  const hardware = batch(harvester, 'Harvester clamps and nozzle');
  for (const x of [-.22, .22]) {
    hardware.box(x, .14, 0, .078, .028, .47, bronze);
    hardware.box(x, .053, .23, .076, .10, .044, enamel);
  }
  hardware.tube(xyz(.12, .195, .04), xyz(-.34, .195, .04), .063, iron, .043);
  hardware.tube(xyz(-.31, .195, .04), xyz(-.39, .195, .04), .073, cream, .097);
  hardware.finish();

  return pressureDial(parent, gauge);
}

function pressureDial(parent: THREE.Object3D, gauge: THREE.Vector3) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ink = canvas.getContext('2d')!;
  const dial = ink.createRadialGradient(60, 55, 12, 62, 62, 72);
  dial.addColorStop(0, '#e2d1a4');
  dial.addColorStop(1, '#9e7e52');
  ink.fillStyle = dial;
  ink.fillRect(0, 0, 128, 128);
  ink.strokeStyle = '#483d31';
  ink.fillStyle = '#483d31';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.font = '10px monospace';
  for (let i = 0; i <= 40; i++) {
    const angle = (i / 40 * 1.5 + .75) * Math.PI;
    const major = i % 8 === 0;
    ink.beginPath();
    ink.moveTo(64 + 58 * Math.cos(angle), 64 + 58 * Math.sin(angle));
    ink.lineTo(64 + (major ? 49 : 53) * Math.cos(angle), 64 + (major ? 49 : 53) * Math.sin(angle));
    ink.stroke();
    if (major) ink.fillText(String(i / 4), 64 + 41 * Math.cos(angle), 64 + 41 * Math.sin(angle));
  }
  ink.font = '7px monospace';
  ink.fillText('RETURN', 64, 78);
  ink.fillStyle = '#544b3d';
  ink.fillRect(44, 91, 40, 15);
  ink.fillStyle = '#f2dbac';
  ink.font = '11px monospace';
  ink.fillText('2.41', 64, 99);
  const faceMap = new THREE.CanvasTexture(canvas);
  faceMap.colorSpace = THREE.SRGBColorSpace;
  faceMap.anisotropy = 4;
  const face = new THREE.Mesh(new THREE.CircleGeometry(.281, 36), new THREE.MeshStandardMaterial({
    map: faceMap, roughness: .89, emissive: '#554436', emissiveIntensity: .23,
  }));
  face.name = 'Return gauge · 2.41';
  face.position.copy(gauge);
  face.position.z += .013;
  parent.add(face);

  const needle = new THREE.Mesh(new THREE.BoxGeometry(.013, .239, .009).translate(0, .076, 0),
    new THREE.MeshStandardMaterial({ color: '#a44234', roughness: .68 }));
  needle.position.copy(gauge);
  needle.position.z += .024;
  parent.add(needle);
  const reading = (135 - 2.41 * 27) * Math.PI / 180;
  needle.rotation.z = reading;
  return (time: number) => {
    needle.rotation.z = reading + pumpNeedleTwitch(time);
  };
}
