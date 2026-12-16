import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cabRandom, makeCabAtlases, markings, surfaces, type Region } from './cab-textures';

type Point = readonly [number, number, number];
type Sheet = 'skin' | 'labels' | 'metal' | 'glass' | 'wheel' | 'throttle';
// Share the pilot clock mount with its working dial and pointer target.
export const clockMount = { y: 3.435, z: -.414, radius: .073 };
export const oilGauge = { y: 3.562, z: .306, r: .082 };
// Angle the receiver toward the seat, following the return of the dashboard.
export const radioMount = new THREE.Matrix4().makeRotationY(-.47).setPosition(-3.225, 3.466, -.721);
export const radioKnobs = [
  { name: 'Radio volume knob', z: .019, radius: .023 },
  { name: 'Radio station selector', z: -.043, radius: .023 },
  { name: 'Radio tuning knob', z: -.121, radius: .037 },
] as const;
export const radioKnobY = -.012;
export const radioKnobX = .033;
// One model unit is 1.5 metres. Share the seat height with its interaction targets.
export const seatLift = typeof __GAME__ !== 'undefined' && __GAME__ ? .10 : 0;
const wheelPivot: Point = [-3.02, 3.535, .407];
const wheelRadius = .133;
const throttlePivot: Point = [-2.87, 3.26, -.066];
const throttleHandle: Point = [-2.94, 3.515, -.119];
type Finish = readonly [Sheet, string | Region];

const up = new THREE.Vector3(0, 1, 0);
const enamel: Finish = ['skin', surfaces.enamel];
const bare: Finish = ['skin', surfaces.bare];
const leather: Finish = ['skin', surfaces.leather];
const cloth: Finish = ['skin', surfaces.canvas];
const iron: Finish = ['metal', '#383433'];
const black: Finish = ['metal', '#242120'];
const steel: Finish = ['metal', '#918476'];
const edge: Finish = ['metal', '#b29a78'];
const copper: Finish = ['metal', '#74462c'];
const amber: Finish = ['metal', '#aa6934'];
const oxide: Finish = ['metal', '#9e492c'];
const dust: Finish = ['metal', '#b59b77'];

function buildCabParts(voyage: boolean) {
  const atlases = makeCabAtlases(voyage);
  const hardware = new THREE.MeshStandardMaterial({
    name: 'Cab hardware, oxidized steel and rubber', vertexColors: true, roughness: .82, metalness: .12,
  });
  const canopyPaint = new THREE.MeshStandardMaterial({
    name: 'Sand-beaten canopy ribs', map: atlases.skin, color: '#f4d2ac',
    roughness: .84, metalness: .09, side: THREE.DoubleSide,
  });
  const materials: Record<Sheet, THREE.Material> = {
    skin: new THREE.MeshStandardMaterial({ name: 'Salt-scoured finish atlas', map: atlases.skin, roughness: .91, metalness: .06 }),
    labels: new THREE.MeshStandardMaterial({
      name: 'Salvaged instrument and survey plate atlas', map: atlases.labels, roughness: .83,
    }),
    metal: hardware,
    wheel: hardware,
    throttle: hardware,
    glass: new THREE.MeshBasicMaterial({
      name: 'Fine scratches and salt flecks', vertexColors: true, opacity: .27,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    }),
  };
  const geometries: Record<Sheet, THREE.BufferGeometry[]> = { skin: [], labels: [], metal: [], glass: [], wheel: [], throttle: [] };
  const rotors: THREE.Mesh[] = [];

  // Bake the wheel wrap from the same canvas atlas so the moving wheel can
  // use one draw call for fabric, painted spokes, and the steel trim.
  const fabric = (atlases.skin.image as HTMLCanvasElement).getContext('2d')!
    .getImageData(...surfaces.canvas);
  const sampled = new THREE.Color();
  let mount: THREE.Matrix4 | undefined;
  function mounted(transform: THREE.Matrix4 | undefined, build: () => void) {
    const previous = mount;
    mount = transform;
    try { build(); } finally { mount = previous; }
  }
  function part(geometry: THREE.BufferGeometry, finish: Finish, center: Point = [0, 0, 0]) {
    const [sheet, detail] = finish;
    geometry.translate(...center);
    if (mount) geometry.applyMatrix4(mount);
    if (typeof detail === 'string') {
      const count = geometry.getAttribute('position').count;
      const colors = new Float32Array(count * 3);
      const color = new THREE.Color(detail);
      for (let index = 0; index < count; index++) color.toArray(colors, index * 3);
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    } else if (sheet === 'wheel') {
      const uv = geometry.getAttribute('uv');
      const colors = new Float32Array(uv.count * 3);
      for (let i = 0; i < uv.count; i++) {
        const x = Math.round(1 + uv.getX(i) * (fabric.width - 2));
        const y = Math.round(1 + (1 - uv.getY(i)) * (fabric.height - 2));
        const pixel = (y * fabric.width + x) * 4;
        sampled.setRGB(fabric.data[pixel] / 255, fabric.data[pixel + 1] / 255,
          fabric.data[pixel + 2] / 255, THREE.SRGBColorSpace).toArray(colors, i * 3);
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    } else {
      const [x, y, w, h] = detail;
      const atlasHeight = sheet === 'skin' ? 512 : 256;
      const uv = geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(
          i,
          (x + 1 + uv.getX(i) * (w - 2)) / 512,
          1 - (y + 1 + (1 - uv.getY(i)) * (h - 2)) / atlasHeight,
        );
      }
    }
    if (geometry.index) {
      const expanded = geometry.toNonIndexed();
      geometry.dispose();
      geometries[sheet].push(expanded);
    } else {
      geometries[sheet].push(geometry);
    }
  }

  function box(p: Point, dimensions: Point, finish: Finish, rotations: Point = [0, 0, 0]) {
    const shape = new THREE.BoxGeometry(...dimensions);
    const rotation = new THREE.Euler(...rotations);
    shape.applyQuaternion(new THREE.Quaternion().setFromEuler(rotation));
    part(shape, finish, p);
  }

  function rounded(p: Point, dimensions: Point, radius: number, finish: Finish) {
    part(new RoundedBoxGeometry(...dimensions, 1, radius), finish, p);
  }

  function tube(a: Point, b: Point, radius: number, finish: Finish, segments = 8, tip = radius) {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const direction = to.clone().sub(from);
    const shape = new THREE.CylinderGeometry(tip, radius, direction.length(), segments);
    shape.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, direction.normalize()));
    part(shape, finish, from.lerp(to, .5).toArray());
  }

  function wire(points: Point[], radius: number, finish: Finish, segments = 18, sides = 6) {
    const path = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
    part(new THREE.TubeGeometry(path, segments, radius, sides, false), finish);
  }

  function hoop(p: Point, radius: number, thickness: number, finish: Finish, arc = Math.PI * 2, turn = 0) {
    const shape = new THREE.TorusGeometry(radius, thickness, 7, arc >= Math.PI * 1.8 ? 40 : 14, arc);
    shape.rotateZ(turn).rotateY(Math.PI / 2);
    part(shape, finish, p);
  }

  function disk(p: Point, radius: number, finish: Finish) {
    part(new THREE.CircleGeometry(radius, 40).rotateY(Math.PI / 2), finish, p);
  }

  function label(p: Point, width: number, height: number, region: Region, flat = false) {
    const shape = new THREE.PlaneGeometry(width, height);
    if (flat) shape.rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
    else shape.rotateY(Math.PI / 2);
    part(shape, ['labels', region], p);
  }

  function rivet(p: Point, radius = .012) {
    const [x, y, z] = p;
    tube([x, y, z], [x + .008, y, z], radius * 1.2, black, 8);
    tube([x + .008, y, z], [x + .016, y, z], radius, steel, 6);
  }

  function radioKnob({name, z, radius}: typeof radioKnobs[number]) {
    const start = geometries.metal.length;
    mounted(undefined, () => {
      tube([-.024,0,0], [-.002,0,0], radius, black, 24, radius * .95);
      hoop([-.002,0,0], radius * .89, .0027, steel);
      tube([0,0,0], [0,radius * .72,0], .0023, edge);
    });
    const pieces = geometries.metal.splice(start);
    const knob = new THREE.Mesh(mergeGeometries(pieces), hardware);
    knob.name = name;
    knob.position.set(radioKnobX, radioKnobY, z);
    rotors.push(knob);
    pieces.forEach((geometry) => geometry.dispose());
  }

  function finish() {
    const group = new THREE.Group();
    const wheel = new THREE.Group();
    group.name = 'Weathered pilot cab';
    wheel.name = 'Steering wheel';
    wheel.position.set(...wheelPivot);
    const throttle = new THREE.Group();
    throttle.name = 'Throttle lever';
    throttle.position.set(...throttlePivot);
    group.add(wheel, throttle);
    if (rotors.length) {
      const receiver = new THREE.Group();
      receiver.applyMatrix4(radioMount);
      receiver.add(...rotors);
      group.add(receiver);
    }
    for (const sheet of Object.keys(geometries) as Sheet[]) {
      const pieces = geometries[sheet];
      if (pieces.length === 0) continue;
      const mesh = new THREE.Mesh(mergeGeometries(pieces), materials[sheet]);
      mesh.name = materials[sheet].name;
      mesh.renderOrder = sheet === 'glass' ? 4 : 0;
      if (sheet === 'wheel') {
        mesh.geometry.translate(-wheelPivot[0], -wheelPivot[1], -wheelPivot[2]);
        wheel.add(mesh);
      } else if (sheet === 'throttle') {
        mesh.geometry.translate(-throttlePivot[0], -throttlePivot[1], -throttlePivot[2]);
        throttle.add(mesh);
      } else {
        group.add(mesh);
      }
      pieces.forEach((geometry) => geometry.dispose());
    }
    return { group, wheel, throttle };
  }

  function dashboardCowl() {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const sections = 18;
    for (let i = 0; i <= sections; i++) {
      const t = i / sections;
      const z = (t - .5) * 2.22;
      const bowX = -2.64 - 1.465 * Math.sqrt(1 - (z / 1.257) ** 2);
      const backX = -3.42 + Math.max(0, (Math.abs(z) - .57) * .52);
      positions.push(bowX, 3.635, z, backX, 3.692 - .026 * Math.abs(z), z);
      uvs.push(t, 0, t, 1);
      if (i < sections) {
        const j = i * 2;
        indices.push(j, j + 2, j + 1, j + 1, j + 2, j + 3);
      }
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    shape.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    shape.setIndex(indices);
    shape.computeVertexNormals();
    part(shape, bare);
  }

  function paintCanopy(mesh: THREE.Mesh) {
    const geometry = mesh.geometry.clone();
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      const u = THREE.MathUtils.clamp((position.getZ(i) + 1.4) / 2.8, 0, 1);
      const v = THREE.MathUtils.clamp((position.getY(i) - 3) / 2, 0, 1);
      uv.setXY(i, (1 + u * 254) / 512, 1 - (1 + v * 254) / 512);
    }
    mesh.geometry = geometry;
    mesh.material = canopyPaint;
  }

  return { mounted, box, rounded, tube, wire, hoop, disk, label, rivet, radioKnob, dashboardCowl, paintCanopy, finish };
}
type CabParts = ReturnType<typeof buildCabParts>;

function buildDashboard({ box, rounded, tube, wire, rivet, dashboardCowl }: CabParts) {
  dashboardCowl();
  rounded([-3.57, 3.42, 0], [.115, .51, 1.38], .027, enamel);
  // The back of the instrument cluster is a ventilated six-gauge enclosure.
  rounded([-3.637, 3.397, 0], [.126, .429, 1.405], .036, iron);
  for (const z of [-.39, .39]) {
    rounded([-3.707, 3.438, z], [.028, .206, .41], .012, bare);
    for (let i = 0; i < 7; i++) {
      const y = 3.364 + i * .024;
      box([-3.724, y, z], [.009, .012, .351], black);
      box([-3.727, y + .008, z], [.009, .005, .359], steel);
    }
    wire([[-3.638, 3.207, z], [-3.701, 3.151, z * 1.18], [-3.556, 3.104, z * 1.46],
      [-3.422, 3.126, z * 1.82]], .025, black, 12, 6);
  }
  for (const side of [-1, 1]) {
    box([-3.45, 3.42, side * .847], [.11, .47, .38], enamel, [0, side * .45, 0]);
    box([-3.502, 3.418, side * .88], [.02, .439, .361], iron, [0, side * .45, 0]);
    box([-3.40, 3.31, side * 1.023], [.105, .58, .235], bare, [0, side * .48, 0]);
    box([-3.175, 3.313, side * 1.103], [.51, .54, .105], enamel, [side * .12, side * .14, -.037]);
    box([-3.159, 3.58, side * 1.071], [.51, .046, .131], bare, [0, side * .148, -.04]);
    box([-3.47, 3.70, side * .80], [.175, .025, .37], bare, [0, side * .37, 0]);
    tube([-3.51, 3.675, side * .65], [-3.32, 3.675, side * 1.055], .020, edge);
    wire([[-3.45, 3.38, side * 1.047], [-3.29, 3.31, side * 1.13], [-3.08, 3.10, side * .99], [-2.76, 3.02, side * 1.00]], .027, black);
    wire([[-3.46, 3.52, side * 1.005], [-3.31, 3.43, side * 1.09], [-3.21, 3.31, side * 1.09], [-3.14, 3.02, side * 1.04]], .015, copper);
    wire([[-3.44, 3.48, side * 1.018], [-3.24, 3.46, side * 1.085], [-3.12, 3.28, side * 1.095], [-2.96, 3.02, side * 1.024]], .015, iron);
    box([-3.205, 3.376, side * 1.103], [.066, .125, .02], bare, [side * .12, 0, side * .48]);
    for (const height of [3.35, 3.405]) rivet([-3.168, height, side * 1.111], .009);
  }
  rounded([-3.49, 3.691, 0], [.18, .047, 1.365], .013, bare);
  tube([-3.386, 3.702, -.665], [-3.386, 3.702, .665], .012, edge);
  rounded([-3.499, 3.186, 0], [.15, .072, 1.38], .014, bare);
  for (let i = 0; i < 13; i++) {
    const z = -.92 + i * .145;
    const x = -3.43 + Math.max(0, (Math.abs(z) - .64) * .55);
    rivet([x, 3.66, z], i % 3 === 0 ? .013 : .008);
    rivet([x, 3.18, z], .009);
  }
  box([-3.268, 3.18, -.50], [.41, .072, .72], enamel, [0, 0, -.09]);
  box([-3.29, 3.222, -.50], [.366, .017, .665], bare);
  box([-3.16, 3.05, -.48], [.065, .235, .065], bare, [0, 0, -.3]);
  box([-3.0, 2.9225, 0], [.95, .075, 1.72], bare);
  for (let i = 0; i < 10; i++) {
    const z = -.76 + i * .168;
    tube([-3.33, 2.965, z], [-2.59, 2.965, z], .006, iron, 5);
  }
}

function buildInstruments({ box, rounded, tube, hoop, disk, rivet, label, wire }: CabParts, voyage: boolean) {
  const gauges = [
    { y: 3.48, z: -.024, r: .153, region: markings.tachometer, reading: .39 },
    { ...(voyage ? oilGauge : { y: 3.532, z: .343, r: .091 }), region: markings.oil, reading: .57 },
    { y: 3.548, z: -.256, r: .069, region: markings.fuel, reading: .28 },
    { y: 3.347, z: -.254, r: .057, region: markings.pressure, reading: .66 },
  ];
  for (const { y, z, r, region, reading } of gauges) {
    rounded([-3.485, y, z], [.094, r * 2.48, r * 2.48], .018, bare);
    for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      rivet([-3.435, y + r * 1.03 * sy, z + r * 1.03 * sz], Math.max(.008, r * .077));
    }
    tube([-3.448, y, z], [-3.406, y, z], r, iron, 36);
    hoop([-3.4, y, z], r * .91, r * .061, steel);
    hoop([-3.397, y, z], r * .84, r * .018, black);
    disk([-3.405, y, z], r * .85, ['labels', region]);
    const angle = Math.PI * (.76 + reading * 1.48);
    const needle = [-3.391, y - Math.sin(angle) * r * .72, z - Math.cos(angle) * r * .72] as const;
    if (!voyage) tube([-3.391, y, z], needle, r * .039, oxide, 6, r * .006);
    tube([-3.405, y, z], [-3.385, y, z], r * .08, iron, 12);
    wire([[-3.389, y + r * .51, z + r * .38], [-3.389, y + r * .56, z + r * .21], [-3.389, y + r * .52, z + r * .08]], r * .006, ['glass', '#ddcdb4'], 8);
  }
  const { y: cy, z: cz, radius: cr } = voyage ? clockMount : { y: 3.345, z: -.429, radius: .062 };
  const emptySocket: Point = [-3.438, cy, cz];
  disk(emptySocket, cr - .003, black);
  hoop(emptySocket, cr + .001, .009, steel);
  hoop(emptySocket, voyage ? cr - .004 : .052, .002, copper);
  for (const y of [cy + cr + .013, cy - cr - .011]) rivet([-3.439, y, cz - .003], .007);

  if (!voyage) label([-3.291, 3.233, -.495], .505, .317, markings.map, true);
  for (const z of [-.278, -.71]) {
    box([-3.419, 3.244, z], [.069, .016, .05], iron);
    tube([-3.446, 3.253, z], [-3.407, 3.253, z], .007, edge);
  }
  tube([-3.17, 3.247, -.751], [-3.31, 3.247, -.698], .008, oxide, 6);
}

function buildStudyRadio({ box, rounded, tube, wire, hoop, disk, label, rivet }: CabParts) {
  const z = -.735;
  rounded([-3.397, 3.462, z], [.183, .314, .495], .026, bare);
  rounded([-3.292, 3.46, z], [.049, .279, .466], .017, iron);
  const radioMin = z - .245;
  const radioMax = z + .245;
  for (const railY of [3.293, 3.633]) {
    wire([[-3.50, railY, radioMin - .016], [-3.356, railY, radioMin - .035], [-3.246, railY, radioMin - .018],
      [-3.226, railY, z], [-3.246, railY, radioMax + .018], [-3.356, railY, radioMax + .035], [-3.50, railY, radioMax + .016]], .016, steel);
  }
  for (const side of [-1, 1]) {
    const sideZ = z + side * .257;
    tube([-3.267, 3.292, sideZ], [-3.267, 3.635, sideZ], .015, iron);
    box([-3.267, 3.322, sideZ], [.044, .042, .05], bare);
    box([-3.267, 3.602, sideZ], [.044, .04, .05], bare);
  }
  box([-3.265, 3.536, z - .068], [.023, .069, .255], black);
  label([-3.251, 3.536, z - .068], .224, .044, markings.radio);
  label([-3.265, 3.383, z], .198, .038, markings.plate);
  rounded([-3.268, 3.459, z + .124], [.018, .162, .115], .012, bare);
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 5; col++) {
      disk([-3.257, 3.401 + row * .023, z + .085 + col * .019], .006, black);
    }
  }
  for (const [knobZ, knobY, radius] of [[z - .101, 3.429, .048], [z - .011, 3.469, .019], [z - .036, 3.422, .017]]) {
    tube([-3.266, knobY, knobZ], [-3.221, knobY, knobZ], radius, black, 16, radius * .94);
    hoop([-3.217, knobY, knobZ], radius * .86, .004, steel);
    tube([-3.215, knobY, knobZ], [-3.21, knobY + radius * .66, knobZ + radius * .22], .003, edge);
  }
  for (const py of [3.34, 3.581]) for (const pz of [z - .211, z + .211]) rivet([-3.267, py, pz], .009);

  const handsetZ = -.998;
  wire([[-3.245, 3.55, handsetZ], [-3.272, 3.49, handsetZ + .017], [-3.264, 3.39, handsetZ + .026],
    [-3.226, 3.328, handsetZ + .011]], .027, black, 13, 9);
  for (const [p, r] of [[[-3.24, 3.555, handsetZ], .044], [[-3.225, 3.322, handsetZ + .012], .043]] as const) {
    tube(p, [p[0] + .031, p[1], p[2]], r, iron, 16);
    hoop([p[0] + .032, p[1], p[2]], r * .87, .006, steel);
    for (let i = 0; i < 7; i++) {
      const angle = Math.PI * 2 * i / 7;
      disk([p[0] + .032, p[1] + Math.sin(angle) * .024, p[2] + Math.cos(angle) * .024], .004, black);
    }
  }
  const coil: Point[] = [[-3.224, 3.312, -.985]];
  for (let i = 0; i <= 50; i++) {
    const t = i / 50;
    const a = i / 50 * Math.PI * 2 * 9;
    coil.push([-3.218 + .012 * Math.cos(a) - .12 * t, 3.282 - .105 * Math.sin(t * Math.PI), -.995 + .013 * Math.sin(a) - .02 * t]);
  }
  coil.push([-3.42, 3.283, -.985]);
  wire(coil, .008, black, 76, 5);
}

// Face coordinates: +X toward the pilot, +Z toward the speaker.
function buildReceiver({ rounded, box, tube, wire, hoop, disk, label, rivet, radioKnob }: CabParts) {
  rounded([-.077, 0, 0], [.124, .292, .392], .018, bare);
  rounded([-.014, 0, 0], [.028, .267, .379], .012, iron);
  for (const side of [-1, 1]) {
    // The cage returns to the case instead of continuing through the hull trim.
    const y = side * .157;
    wire([[-.117,y,.194],[-.006,y,.198],[.019,y,.178],[.019,y,-.177],[-.006,y,-.198],[-.117,y,-.194]], .009, steel);
    const z = side * .198;
    tube([-.005,-.157,z], [-.005,.157,z], .01, black);
    for (const sy of [-1, 1]) {
      box([-.006,sy*.132,z],[.033,.027,.023],bare);
      rivet([0,sy*.116,side*.171],.005);
    }
    // Mount to the angled dashboard, leaving the paper chart free to lift.
    box([-.192,side*.092,0],[.119,.038,.261],iron);
    box([-.247,side*.092,0],[.018,.064,.287],bare);
  }

  // Inset perforated speaker, recessed amber scale and a separate nameplate.
  rounded([.003,.022,.117],[.011,.157,.105],.005,bare);
  for(let row=0;row<8;row++) for(let col=0;col<5;col++)
    disk([.009,.022+(row-3.5)*.017,.117+(col-2)*.017],.0058,black);
  box([.004,.073,-.06],[.012,.062,.211],black);
  label([.011,.073,-.06],.198,.043,markings.radio);
  box([.003,-.094,0],[.009,.052,.269],black);
  label([.008,-.094,0],.251,.046,markings.plate);
  for (const side of [-1,1]) rivet([0,-.094,side*.148],.0045);

  // A large tuning wheel and two aligned, smaller gain and band selectors.
  for (const knob of radioKnobs) {
    const { z, radius } = knob;
    tube([0,radioKnobY,z],[.009,radioKnobY,z],radius+.004,copper,24);
    radioKnob(knob);
  }
  // Cradle and coiled lead stay on the receiver side of the wall.
  const hz = -.236;
  for(const y of [-.09,.09]) {
    box([-.012,y,-.213],[.044,.032,.059],bare);
    tube([-.015,y,hz],[.035,y,hz],.035,iron,20);
    hoop([.036,y,hz],.03,.004,steel);
    for(let i=0;i<7;i++) disk([.036,y+.018*Math.sin(i*2*Math.PI/7),hz+.018*Math.cos(i*2*Math.PI/7)],.003,black);
  }
  wire([[.01,.09,hz],[.023,.052,hz],[.023,-.052,hz],[.01,-.09,hz]],.019,black);
  const coil: Point[] = [[.009,-.12,hz]];
  for(let i=0;i<=72;i++) {
    const t=i/72, a=t*16*Math.PI;
    coil.push([.009-t*.096,-.14-.053*Math.sin(t*Math.PI)+.01*Math.cos(a),hz+.016*t+.01*Math.sin(a)]);
  }
  coil.push([-.089,-.122,-.187]);
  wire(coil,.0045,black,96,5);
}

function buildPilotControls({ mounted, box, rounded, tube, wire, hoop, rivet }: CabParts, dunes: boolean) {
  const [x, y, z] = wheelPivot;
  tube([-3.46, 3.23, z], [-3.38, 3.28, z], .083, iron, 12);
  tube([-3.39, 3.28, z], [x, y, z], .043, bare, 12);
  tube([-3.205, 3.41, z], [-3.132, 3.445, z], .066, iron, 12);
  tube([x - .048, y, z], [x + .026, y, z], .059, iron, 18);
  hoop([x + .030, y, z], .047, .007, steel);
  rivet([x + .03, y, z], .013);
  const spoke: Finish = ['wheel', iron[1]];
  const trim: Finish = ['wheel', steel[1]];
  const grip: Finish = ['wheel', black[1]];
  const wrapping: Finish = ['wheel', surfaces.canvas];
  const stitch: Finish = ['wheel', edge[1]];
  for (const angle of [Math.PI * .13, Math.PI * .77, Math.PI * 1.48]) {
    const by = y + Math.sin(angle) * wheelRadius;
    const bz = z + Math.cos(angle) * wheelRadius;
    tube([x - .012, y, z], [x - .002, by, bz], .014, spoke, 6, .011);
    tube([x + .013, y + Math.sin(angle) * .064, z + Math.cos(angle) * .064],
      [x + .010, by, bz], .005, trim, 5);
  }
  hoop(wheelPivot, wheelRadius, .016, grip);
  hoop([x + .006, y, z], wheelRadius + .010, .004, trim);
  for (const [start, end] of [[.20, .70], [2.13, 2.65], [3.55, 4.05]]) {
    hoop([x + .001, y, z], wheelRadius, .020, wrapping, end - start, start);
    for (let theta = start; theta <= end; theta += .055) {
      const cy = y + Math.sin(theta) * wheelRadius;
      const cz = z - Math.cos(theta) * wheelRadius;
      tube([x + .015, cy - .016, cz - .009], [x + .021, cy + .016, cz + .009], .0018, stitch, 5);
    }
  }

  rounded([-2.88, 3.08, -.055], [.34, .19, .28], .021, enamel);
  box([-2.88, 3.181, -.055], [.275, .015, .224], bare);
  for (const [y0, rad] of [[3.193, .081], [3.215, .067], [3.236, .052], [3.254, .033]]) {
    tube([-2.87, y0, -.066], [-2.87, y0 + .022, -.066], rad, black, 13, rad * .85);
  }
  const leverSteel: Finish = dunes ? ['throttle', steel[1]] : steel;
  const leverLeather: Finish = dunes ? ['throttle', '#493428'] : leather;
  wire([throttlePivot, [-2.88, 3.38, -.091], [-2.94, 3.51, -.119]], .017, leverSteel, 14, 9);
  rounded(throttleHandle, [.064, .068, .061], .028, leverLeather);
  tube([-2.927, 3.541, -.12], [-2.918, 3.543, -.12], .014, leverSteel, 10);

  // The pedestal stays anchored to the floor as the seat rises.
  rounded([-2.712, 3.024, .412], [.29, .118, .29], .023, iron);
  tube([-2.705, 3.05, .412], [-2.705, 3.187 + seatLift, .412], .075, bare, 12);
  tube([-2.705, 3.118, .412], [-2.705, 3.154, .412], .091, steel, 12);
  mounted(seatLift ? new THREE.Matrix4().makeTranslation(0, seatLift, 0) : undefined, () => {
    rounded([-2.73, 3.201, .412], [.342, .072, .31], .026, iron);
    rounded([-2.735, 3.224, .412], [.33, .074, .333], .026, leather);
    rounded([-2.556, 3.426, .413], [.084, .365, .337], .039, leather);
    rounded([-2.55, 3.613, .413], [.082, .082, .27], .03, leather);
    box([-2.512, 3.466, .423], [.010, .128, .125], cloth);
    for (const side of [-1, 1]) {
      const patchZ = .423 + side * .052;
      for (let i = 0; i < 7; i++) {
        const py = 3.411 + .016 * i;
        tube([-2.506, py, patchZ - .01], [-2.506, py + .01, patchZ + .01], .0016, edge, 5);
      }
      const frameZ = .413 + .126 * side;
      tube([-2.86, 3.194, frameZ], [-2.54, 3.194, frameZ], .018, iron);
      tube([-2.535, 3.194, frameZ], [-2.523, 3.601, frameZ], .017, bare);
    }
    box([-2.50, 3.314, .414], [.019, .061, .278], enamel);
    for (const sz of [.306, .522]) rivet([-2.49, 3.315, sz], .009);
  });
}

function buildWindowWeather(glazing: THREE.Mesh, ribs: THREE.Mesh[], { wire, tube, box }: CabParts) {
  // Intersect the real dome from its inner side to keep wiper arcs tight to the glazing.
  const raycaster = new THREE.Raycaster();
  glazing.updateWorldMatrix(true, false);
  const worldFromLocal = glazing.matrixWorld.clone();
  const localFromWorld = worldFromLocal.clone().invert();
  function onGlass(y: number, z: number) {
    const from = new THREE.Vector3(-2.47, y, z).applyMatrix4(worldFromLocal);
    const dir = new THREE.Vector3(-1, 0, 0).transformDirection(worldFromLocal);
    raycaster.set(from, dir);
    const hit = raycaster.intersectObject(glazing, false)[0];
    if (!hit) return null;
    const brace = raycaster.intersectObjects(ribs, false)[0];
    if (brace && brace.distance < hit.distance + .012) return null;
    const p = hit.point.applyMatrix4(localFromWorld);
    return [p.x + .015, p.y, p.z] as const;
  }

  const random = cabRandom(2314);
  for (const offset of [-.33, .39]) {
    for (let i = 0; i < 8; i++) {
      const radius = .44 + i * .009;
      const start = .54 + random() * .3;
      const end = 2.18 + random() * .46;
      const points: Point[] = [];
      for (let j = 0; j <= 17; j++) {
        const angle = start + (end - start) * j / 17;
        const p = onGlass(3.38 + Math.sin(angle) * radius, offset + Math.cos(angle) * radius);
        if (p) points.push(p);
        else if (points.length > 0) {
          if (points.length >= 3) wire(points, .0010, ['glass', '#dcccab'], points.length + 1, 3);
          points.length = 0;
        }
      }
      if (points.length >= 3) wire(points, .0010, ['glass', '#dcccab'], points.length + 1, 3);
    }
  }
  for (let i = 0; i < 120; i++) {
    const z = (random() - .5) * 2.36;
    const y = 3.32 + random() ** 1.7 * .79;
    const p = onGlass(y, z);
    const p2 = onGlass(y + .003 + random() * .018, z + random() * .026);
    if (p && p2) tube(p, p2, .00065, ['glass', i % 3 ? '#e6c7a3' : '#8b7668'], 3);
  }
  // Salt collects across the flat center section of the sill.
  for (let i = 0; i < 68; i++) {
    const z = (random() - .5) * 1.22;
    const x = -3.49 + (random() - .5) * .112;
    const size = .004 + random() ** 2 * .014;
    const height = size * .34;
    box([x, 3.7145 + height * .45, z], [size * .85, height, size], i % 4 ? dust : edge);
  }
}

function batchCanopyRibs(model: THREE.Object3D, ribs: THREE.Mesh[]) {
  if (ribs.length < 2 || ribs.some((rib) => rib.parent !== model)) return;
  const pieces = ribs.map((rib) => rib.geometry.clone().applyMatrix4(rib.matrix));
  const geometry = mergeGeometries(pieces);
  pieces.forEach((piece) => piece.dispose());
  if (!geometry) return;
  const canopy = new THREE.Mesh(geometry, ribs[0].material);
  canopy.name = 'Sand-beaten canopy ribs';
  canopy.castShadow = ribs[0].castShadow;
  canopy.receiveShadow = ribs[0].receiveShadow;
  model.add(canopy);
  for (const rib of ribs) {
    rib.geometry.dispose();
    rib.removeFromParent();
  }
}

export function addCockpit(model: THREE.Object3D, dunes = false) {
  model.traverse((object) => {
    if (object.name.startsWith('Cockpit_Interior__')) object.visible = false;
  });
  const parts = buildCabParts(dunes);
  buildDashboard(parts);
  buildInstruments(parts, dunes);
  if (dunes) parts.mounted(radioMount, () => buildReceiver(parts));
  else buildStudyRadio(parts);
  buildPilotControls(parts, dunes);

  const canopyRibs = ['aged_brass_trim', 'exposed_piston_steel']
    .map((suffix) => model.getObjectByName('cockpit_and_glazing__' + suffix))
    .filter((rib): rib is THREE.Mesh => rib instanceof THREE.Mesh);
  for (const rib of canopyRibs) {
    parts.paintCanopy(rib);
    rib.updateWorldMatrix(true, false);
  }

  const glazing = model.getObjectByName('cockpit_and_glazing__Cockpit_Glass_SmokeBlue');
  if (glazing instanceof THREE.Mesh && !Array.isArray(glazing.material)) {
    const material = glazing.material.clone() as THREE.MeshStandardMaterial;
    material.color.set('#b8c4ba');
    // Thin tinted glazing already blends the scene. Skip the redundant full
    // refraction pass on the long route, including its entire distant scenery.
    if (dunes && material instanceof THREE.MeshPhysicalMaterial) material.transmission = 0;
    material.opacity = .13;
    material.transparent = true;
    material.side = THREE.DoubleSide;
    material.depthWrite = false;
    material.forceSinglePass = true;
    glazing.material = material;
    buildWindowWeather(glazing, canopyRibs, parts);
  }
  batchCanopyRibs(model, canopyRibs);
  const { group, wheel, throttle } = parts.finish();
  const handleOffset = new THREE.Vector3(...throttleHandle).sub(new THREE.Vector3(...throttlePivot));
  model.add(group);
  return {
    eye: new THREE.Vector3(-2.61, (dunes ? 3.853 : 3.818) + seatLift, .405),
    target: new THREE.Vector3(-3.64, 3.61 + seatLift * .4, dunes ? .15 : .11),
    fov: dunes ? 66 : 62,
    setThrottle(value: number) {
      throttle.rotation.z = (value - .29) * 1.05;
    },
    throttleCenter(target: THREE.Vector3) {
      return throttle.localToWorld(target.copy(handleOffset));
    },
    ...(__GAME__ ? {
      wheelRimPoint(angle: number, target: THREE.Vector3) {
        return group.localToWorld(target.set(wheelPivot[0],
          wheelPivot[1] + Math.cos(angle) * wheelRadius,
          wheelPivot[2] + Math.sin(angle) * wheelRadius));
      },
    } : {}),
    setSteering(steer: number) {
      wheel.rotation.x = steer * .65;
    },
  };
}
