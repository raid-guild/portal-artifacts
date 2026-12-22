import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cabRandom } from './cab-textures';
import type { Culture } from './culture';

export type BenchPart = 'flower' | 'worm' | 'water' | 'calibrate' | 'gardener' | 'graft' | 'inspect' | 'trial';
export type BenchObservation = { kind: 'flower' | 'worm'; progress: number };
type Point = readonly [number, number, number];

const tableY = .029;
const sandY = tableY + .026;
const dishCenters = [-.199, .084] as const;
const dishZ = -.045;
const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;

function batch(parent: THREE.Object3D, name: string) {
  const pieces: THREE.BufferGeometry[] = [];
  function add(geometry: THREE.BufferGeometry, [x, y, z]: Point, finish: string) {
    geometry.translate(x, y, z);
    const shape = geometry.index ? geometry.toNonIndexed() : geometry;
    if (shape !== geometry) geometry.dispose();
    const position = shape.getAttribute('position');
    const tint = new THREE.Color(finish);
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const wear = .74 + .26 * Math.sin(position.getX(i) * 331 + position.getY(i) * 503 + position.getZ(i) * 193) ** 2;
      colors.set([tint.r * wear, tint.g * wear, tint.b * wear], i * 3);
    }
    shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    pieces.push(shape);
  }
  function box(point: Point, [w, h, d]: Point, finish: string, radius = .003) {
    add(new RoundedBoxGeometry(w, h, d, 1, radius), point, finish);
  }
  function pipe(points: Point[], radius: number, finish: string) {
    const path = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
    add(new THREE.TubeGeometry(path, 20, radius, 6, false), [0, 0, 0], finish);
  }
  function finish() {
    const mesh = new THREE.Mesh(mergeGeometries(pieces)!, new THREE.MeshStandardMaterial({
      vertexColors: true, metalness: .33, roughness: .78,
    }));
    for (const geometry of pieces) geometry.dispose();
    mesh.name = name;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
  return { add, box, pipe, finish };
}

function canvasTexture(width: number, height: number, paint: (pen: CanvasRenderingContext2D) => void) {
  const surface = document.createElement('canvas');
  surface.width = width;
  surface.height = height;
  paint(surface.getContext('2d')!);
  const texture = new THREE.CanvasTexture(surface);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function surfaceMaps() {
  const grain = canvasTexture(256, 256, pen => {
    const random = cabRandom(1875);
    pen.fillStyle = '#a8764c';
    pen.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 8200; i++) {
      pen.fillStyle = random() > .5 ? '#62432e66' : '#ddbc9475';
      pen.fillRect(random() * 256, random() * 256, .6 + random() * 1.3, .6 + random() * 1.2);
    }
    pen.lineWidth = 1;
    for (let i = 0; i < 22; i++) {
      pen.strokeStyle = i % 3 === 0 ? '#79533463' : '#e7c59c54';
      pen.beginPath();
      pen.ellipse(125 + random() * 8, 133, 38 + i * 4, 25 + i * 4, -.33, .3 + random() * .7, 2.6 + random() * .9);
      pen.stroke();
    }
  });
  const plate = canvasTexture(512, 256, pen => {
    const random = cabRandom(643);
    pen.fillStyle = '#242722';
    pen.fillRect(0, 0, 512, 256);
    const wash = pen.createLinearGradient(0, 0, 500, 256);
    wash.addColorStop(0, '#665442');
    wash.addColorStop(.45, '#3c463a');
    wash.addColorStop(1, '#252c24');
    pen.fillStyle = wash;
    pen.fillRect(5, 3, 502, 248);
    for (let i = 0; i < 580; i++) {
      pen.fillStyle = i % 2 === 0 ? '#a5917148' : '#171b184a';
      pen.fillRect(random() * 512, random() * 256, random() * 10, .8 + random() * 1.4);
    }
    pen.strokeStyle = '#927a59';
    pen.lineWidth = 2.5;
    pen.strokeRect(12, 11, 488, 232);
    pen.fillStyle = '#262b24';
    pen.fillRect(38, 27, 221, 42);
    pen.strokeRect(38, 27, 221, 42);
    pen.textAlign = 'center';
    pen.fillStyle = '#c6b28b';
    pen.font = 'bold 20px monospace';
    pen.fillText('FIELD CULTURE', 148, 54);
  });
  const rail = canvasTexture(512, 40, pen => {
    pen.fillStyle = '#36392f';
    pen.fillRect(0, 0, 512, 40);
    pen.strokeStyle = '#a28863';
    pen.strokeRect(4, 3, 504, 34);
    pen.textAlign = 'center';
    pen.fillStyle = '#cdb48d';
    pen.font = 'bold 21px monospace';
    pen.fillText('A · BLOSSOM', 390, 27);
    pen.fillText('B · WORM', 198, 27);
    pen.font = 'bold 16px monospace';
    pen.fillText('CALIBRATE', 59, 25);
  });
  const stain = canvasTexture(128, 128, pen => {
    const random = cabRandom(9423);
    const pixels = pen.createImageData(128, 128);
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        const u = (x - 64) / 54;
        const v = (y - 64) / 42;
        const angle = Math.atan2(v, u);
        const edge = Math.hypot(u, v) + .12 * Math.cos(angle * 9 + u * 11) + .05 * Math.sin(v * 34) + random() * .19;
        const alpha = 1 - smooth(edge, .55, 1.04);
        const grain = random();
        pixels.data.set([99 + 63 * grain, 21 + 26 * grain, 16 + 19 * grain, Math.round(alpha * (190 + 54 * grain))], (y * 128 + x) * 4);
      }
    }
    pen.putImageData(pixels, 0, 0);
  });
  return { grain, plate, rail, stain };
}

function makeBenchHardware(root: THREE.Group, plate: THREE.Texture, rail: THREE.Texture) {
  const frame = batch(root, 'Chipped steel worktop, dish clamps and lamp fittings');
  frame.box([0, 0, 0], [.80, .044, .399], '#626454', .009);
  frame.box([0, -.024, -.199], [.793, .038, .025], '#47483d');
  frame.box([0, .038, .179], [.790, .026, .026], '#897f5f');
  frame.box([0, -.076, -.164], [.785, .069, .071], '#464a3c', .006);
  frame.box([0, .161, .153], [.786, .231, .043], '#363d32', .010);
  for (const x of [-.305, .294]) {
    frame.box([x, -.128, .164], [.051, .285, .032], '#735c45');
    frame.add(new RoundedBoxGeometry(.039, .270, .030, 1, .004).rotateX(.87), [x, -.118, .079], '#737364');
    for (const y of [-.23, -.061, .066, .253]) {
      frame.add(new THREE.CylinderGeometry(.013, .013, .011, 6).rotateX(Math.PI / 2), [x, y, .127], '#c0a77f');
    }
  }
  for (const x of dishCenters) {
    frame.add(new THREE.CylinderGeometry(.118, .122, .006, 36), [x, tableY - .004, dishZ], '#4c493d');
    for (const direction of [-1, 1]) {
      frame.box([x + direction * .111, tableY + .016, dishZ + .043], [.031, .038, .019], '#877558');
      frame.add(new THREE.CylinderGeometry(.009, .009, .006, 7),
        [x + direction * .111, tableY + .036, dishZ + .043], '#b8a984');
    }
  }
  frame.box([.312, tableY + .018, -.063], [.083, .039, .110], '#282c23', .008);
  frame.add(new THREE.CylinderGeometry(.026, .031, .012, 12), [.312, tableY + .044, -.063], '#9f805a');
  frame.box([-.224, .355, .073], [.271, .057, .113], '#6e6349', .009);
  frame.box([-.224, .331, .017], [.267, .038, .014], '#39342a');
  frame.box([-.308, .309, .146], [.062, .139, .035], '#795e49', .005);
  frame.add(new THREE.CylinderGeometry(.011, .011, .009, 7).rotateX(Math.PI / 2), [-.308, .300, .125], '#b9a282');
  frame.pipe([[-.308, .315, .138], [-.322, .369, .157], [-.305, .372, .115], [-.246, .356, .104]], .015, '#55483b');
  frame.pipe([[-.302, .306, .139], [-.355, .352, .153], [-.379, .368, .174], [-.386, .394, .197]], .0062, '#362b22');
  frame.pipe([[.333, .143, .151], [.384, .099, .134], [.387, -.007, .151], [.364, -.088, .143]], .0055, '#972e24');
  frame.pipe([[.346, .151, .155], [.394, .101, .148], [.400, -.031, .162], [.392, -.125, .167]], .006, '#302a24');
  const random = cabRandom(6147);
  for (let i = 0; i < 52; i++) {
    const x = random() * .718 - .359;
    const z = random() * .34 - .17;
    frame.add(new THREE.PlaneGeometry(.002 + random() * .014, .00025 + random() * .00065).rotateX(-Math.PI / 2).rotateY(random() * 2.9),
      [x, .0224, z], i % 3 === 0 ? '#a9a18a' : '#4d5543');
  }
  frame.finish();
  const legend = new THREE.Mesh(new THREE.PlaneGeometry(.735, .193), new THREE.MeshStandardMaterial({
    map: plate, roughness: .91, metalness: .11,
  }));
  legend.position.set(0, .163, .129);
  legend.rotation.y = Math.PI;
  root.add(legend);
  const dishLabels = new THREE.Mesh(new THREE.PlaneGeometry(.746, .029),
    new THREE.MeshStandardMaterial({ map: rail, roughness: .91 }));
  dishLabels.position.set(0, -.024, -.212);
  dishLabels.rotation.y = Math.PI;
  root.add(dishLabels);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(.010, .010, .224, 12).rotateZ(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffe1a2', toneMapped: false }));
  tube.position.set(-.224, .328, .067);
  root.add(tube);
  const lamp = new THREE.PointLight('#ffdda8', .58, .56, 2);
  lamp.name = 'Culture inspection lamp';
  lamp.position.set(-.224, .313, .052);
  root.add(lamp);
  const switchMaterial = new THREE.MeshStandardMaterial({
    color: '#815a2e', emissive: '#b1662b', emissiveIntensity: .19, roughness: .56,
  });
  const key = new THREE.Mesh(new THREE.CylinderGeometry(.022, .025, .014, 16),
    switchMaterial);
  key.name = 'Culture calibration switch';
  key.position.set(.312, tableY + .054, -.063);
  root.add(key);
  return switchMaterial;
}

function intakeVial(root: THREE.Group) {
  const vial = new THREE.Group();
  vial.name = 'Culture intake vial';
  vial.position.set(.292, .083, .060);
  root.add(vial);
  const hardware = batch(vial, 'Intake vial brass clamp and cap');
  hardware.add(new THREE.CylinderGeometry(.032, .036, .017, 10), [0, -.052, 0], '#5d583d');
  hardware.add(new THREE.CylinderGeometry(.024, .023, .013, 12), [0, .052, 0], '#a79767');
  hardware.finish();
  const liquid = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .066, 12),
    new THREE.MeshStandardMaterial({ color: '#548481', metalness: .23, roughness: .28 }));
  liquid.position.y = -.007;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(.021, .021, .096, 12),
    new THREE.MeshPhysicalMaterial({ color: '#a0c5b9', opacity: .26, transparent: true, depthWrite: false, roughness: .12 }));
  const label = new THREE.Mesh(new THREE.PlaneGeometry(.036, .013),
    new THREE.MeshStandardMaterial({ color: '#d2bd8f', roughness: .9 }));
  label.position.set(0, .023, -.021);
  label.rotation.y = Math.PI;
  vial.add(liquid, glass, label);
  return vial;
}

function dish(parent: THREE.Group, x: number, label: string, grain: THREE.Texture) {
  const root = new THREE.Group();
  root.name = label;
  root.position.set(x, sandY, dishZ);
  parent.add(root);

  const sand = new THREE.Mesh(new THREE.CircleGeometry(.113, 48),
    new THREE.MeshStandardMaterial({ map: grain, roughness: 1 }));
  sand.rotateX(-Math.PI / 2);
  sand.receiveShadow = true;
  root.add(sand);

  const profile = [[.113, -.026], [.117, -.022], [.121, -.013], [.123, .007], [.123, .018],
    [.121, .020], [.119, .018], [.119, .006], [.117, -.012], [.114, -.022], [.113, -.026]];
  const rim = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([radius, y]) => new THREE.Vector2(radius, y)), 54),
    new THREE.MeshStandardMaterial({
      color: '#b5d2c5', metalness: .10, roughness: .23,
      transparent: true, opacity: .16, depthWrite: false,
    }));
  root.add(rim);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(.121, .00112, 6, 54),
    new THREE.MeshStandardMaterial({ color: '#d0c6a9', metalness: .29, roughness: .27 }));
  edge.rotateX(Math.PI / 2);
  edge.position.y = .018;
  root.add(edge);

  const scratches = new THREE.BufferGeometry();
  const lines: number[] = [];
  const random = cabRandom(9130);
  for (let i = 0; i < 26; i++) {
    const azimuth = random() * Math.PI * 2;
    const radius = .121;
    const high = -.009 + random() * .023;
    for (const [angle, y] of [[azimuth, high], [azimuth + .022 + random() * .029, high + random() * .004]]) {
      lines.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    }
  }
  scratches.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  root.add(new THREE.LineSegments(scratches, new THREE.LineBasicMaterial({
    color: '#ebe2c8', transparent: true, opacity: .49,
  })));
  return root;
}

function condensation(dish: THREE.Group, seed: number) {
  const random = cabRandom(seed);
  const beads: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 38; i++) {
    const angle = random() * Math.PI * 2;
    const height = -.010 + random() * .029;
    const size = .0006 + random() * .0013;
    const radius = .1185;
    beads.push(new THREE.SphereGeometry(size, 5, 3).scale(1, 1.4, 1)
      .translate(Math.cos(angle) * radius, height, Math.sin(angle) * radius));
  }
  const merged = mergeGeometries(beads)!;
  beads.forEach(bead => bead.dispose());
  const drops = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({
    color: '#b9c9bc', roughness: .24, metalness: .12, transparent: true, opacity: .67, depthWrite: false,
  }));
  drops.name = 'Condensation inside glass';
  drops.renderOrder = 2;
  drops.visible = false;
  dish.add(drops);
  return drops;
}

function filament(root: THREE.Group) {
  const curve = new THREE.CatmullRomCurve3([
    [-.059, .002, .014], [-.046, .006, -.010], [-.028, .002, -.015],
    [-.015, .003, .009], [-.004, .006, .019], [.014, .004, .008],
    [.024, .004, -.010], [.040, .008, -.011], [.052, .005, .017], [.064, .002, .024],
  ].map(values => new THREE.Vector3(...values)));
  const track = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, .0032, 6, false),
    new THREE.MeshStandardMaterial({ color: '#2e2527', metalness: .14, roughness: .35 }));
  track.name = 'Dark filament in sand';
  root.add(track);
  return track;
}

function leaf(length: number, width: number, twoTone: boolean) {
  const group = new THREE.Group();
  const positions: number[] = [], colors: number[] = [], indices: number[] = [], veins: number[] = [];
  const mid = new THREE.Color(twoTone ? '#70a63b' : '#91b846');
  const edge = new THREE.Color(twoTone ? '#183a21' : '#275226');
  const color = new THREE.Color();
  const rows = 16, cols = 10;
  function point(u: number, v: number, vein = 0) {
    const spread = Math.sin(Math.PI * u) ** .83 * (1.08 - .36 * u);
    const w = width * spread * v * (1 + .06 * Math.sin(u * 41 + v * 8));
    return [
      length * u,
      length * (.40 * u - .51 * u ** 3) + .008 * Math.sin(Math.PI * u) * Math.abs(v) + vein,
      w + length * .10 * Math.sin(u * Math.PI),
    ];
  }
  for (let i = 0; i <= rows; i++) {
    const u = i / rows;
    for (let j = 0; j <= cols; j++) {
      const v = j / cols * 2 - 1;
      positions.push(...point(u, v));
      color.copy(mid).lerp(edge, Math.min(.9, Math.abs(v) * .67 + u * .16 + .09 * Math.sin(u * 33 + v * 12) ** 2));
      colors.push(color.r, color.g, color.b);
      if (i < rows && j < cols) {
        const index = i * (cols + 1) + j;
        indices.push(index, index + 1, index + cols + 1, index + 1, index + cols + 2, index + cols + 1);
      }
    }
  }
  for (let i = 0; i < rows; i++) veins.push(...point(i / rows, 0, .00035), ...point((i + 1) / rows, 0, .00035));
  for (let i = 1; i <= 7; i++) {
    const base = i * .10;
    for (const sign of [-1, 1]) {
      veins.push(...point(base, 0, .00040), ...point(base + .045, sign * .46, .00040));
      veins.push(...point(base + .045, sign * .46, .00040), ...point(base + .106, sign * .86, .00040));
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  group.add(new THREE.Mesh(shape, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .48, side: THREE.DoubleSide,
  })));
  const lace = new THREE.BufferGeometry();
  lace.setAttribute('position', new THREE.Float32BufferAttribute(veins, 3));
  group.add(new THREE.LineSegments(lace, new THREE.LineBasicMaterial({
    color: '#9cc15c', transparent: true, opacity: .65,
  })));
  return group;
}

function shoot(root: THREE.Group) {
  const shoot = new THREE.Group();
  shoot.name = 'First green shoot';
  shoot.position.set(.002, .0009, -.006);
  root.add(shoot);

  const slit = new THREE.Shape();
  slit.moveTo(-.030, -.016);
  slit.lineTo(-.015, -.006);
  slit.lineTo(-.008, -.009);
  slit.lineTo(.008, .006);
  slit.lineTo(.029, .009);
  slit.lineTo(.014, .008);
  slit.lineTo(.008, .011);
  slit.lineTo(-.008, .001);
  slit.lineTo(-.018, .001);
  slit.closePath();
  const crack = new THREE.Mesh(new THREE.ShapeGeometry(slit), new THREE.MeshStandardMaterial({
    color: '#503321', roughness: 1, side: THREE.DoubleSide,
  }));
  crack.rotation.x = -Math.PI / 2;
  shoot.add(crack);

  const grainCount = 19;
  const scatter = cabRandom(187594);
  const displacements = Array.from({ length: grainCount }, (_, index) => ({
    x: (scatter() - .5) * .047,
    z: (scatter() - .5) * .019,
    dx: (scatter() - .5) * .012,
    dz: (index % 2 ? 1 : -1) * (.003 + scatter() * .009),
    width: .55 + scatter() * .75,
  }));
  const crumbs = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.0024, 0),
    new THREE.MeshStandardMaterial({ color: '#c19666', roughness: .88 }), grainCount);
  crumbs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  crumbs.frustumCulled = false;
  const pebble = new THREE.Object3D();
  shoot.add(crumbs);

  const tube = new THREE.BufferGeometry();
  const rows = 14, sides = 8;
  const vertices = new THREE.BufferAttribute(new Float32Array((rows + 1) * sides * 3), 3);
  vertices.setUsage(THREE.DynamicDrawUsage);
  tube.setAttribute('position', vertices);
  const indices: number[] = [];
  for (let row = 0; row < rows; row++) {
    for (let side = 0; side < sides; side++) {
      const a = row * sides + side;
      const b = row * sides + (side + 1) % sides;
      indices.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  tube.setIndex(indices);
  const stemMaterial = new THREE.MeshStandardMaterial({ color: '#669135', roughness: .44 });
  const stem = new THREE.Mesh(tube, stemMaterial);
  stem.frustumCulled = false;
  shoot.add(stem);
  const broad = leaf(.078, .023, false);
  const young = leaf(.059, .017, true);
  const firstJoint = new THREE.Group();
  const secondJoint = new THREE.Group();
  firstJoint.add(broad);
  secondJoint.add(young);
  shoot.add(firstJoint, secondJoint);
  let last = -1;

  function xOnStem(u: number, height: number, bend: number) {
    return height * (.19 * u + .27 * Math.sin(u * Math.PI * .97) * bend);
  }

  function update(reveal: number) {
    if (reveal === last) return;
    last = reveal;
    const split = smooth(reveal, .115, .34);
    const growth = smooth(reveal, .24, .72);
    const opening = smooth(reveal, .48, .90);
    shoot.visible = split > 0;
    if (!shoot.visible) return;
    crack.scale.set(.26 + split * .74, .07 + split * .93, 1);
    for (const [i, grain] of displacements.entries()) {
      pebble.position.set(grain.x + grain.dx * split,
        .0005 + .011 * Math.sin(split * Math.PI) * grain.width,
        grain.z + grain.dz * split);
      pebble.rotation.set(i * 1.1 + split * 2.07, i * 2.4, split * 1.7);
      pebble.scale.set(grain.width, grain.width * .63, grain.width * .82);
      pebble.updateMatrix();
      crumbs.setMatrixAt(i, pebble.matrix);
    }
    crumbs.instanceMatrix.needsUpdate = true;
    stem.visible = growth > 0;
    const height = .104 * growth;
    const bend = 1 - opening * .72;
    for (let row = 0; row <= rows; row++) {
      const u = row / rows;
      const x = xOnStem(u, height, bend);
      const z = -.022 * growth * u ** 2;
      const tip = 1 - smooth(u, .87, 1);
      const radius = mix(.0035, .0017, u) * tip * (.53 + growth * .47);
      for (let side = 0; side < sides; side++) {
        const angle = side / sides * Math.PI * 2;
        vertices.setXYZ(row * sides + side, x + Math.cos(angle) * radius, height * u,
          z + Math.sin(angle) * radius);
      }
    }
    vertices.needsUpdate = true;
    tube.computeVertexNormals();

    const revealBroad = smooth(reveal, .45, .86);
    const revealYoung = smooth(reveal, .55, .94);
    firstJoint.visible = revealBroad > 0;
    secondJoint.visible = revealYoung > 0;
    firstJoint.position.set(xOnStem(.976, height, bend), .976 * height, -.022 * growth * .976 ** 2);
    secondJoint.position.set(xOnStem(.78, height, bend), .78 * height, -.022 * growth * .78 ** 2);
    firstJoint.rotation.set(.32 * revealBroad, -.30, mix(-1.10, .20, revealBroad));
    secondJoint.rotation.set(-.27 * revealYoung, 2.73, mix(-1.32, .37, revealYoung));
    broad.scale.set(revealBroad, .68 + .32 * revealBroad, revealBroad ** 1.45);
    young.scale.set(revealYoung, .71 + .29 * revealYoung, revealYoung ** 1.40);
  }
  update(0);
  return update;
}

export function createCultureBench(model: THREE.Object3D) {
  const root = new THREE.Group();
  root.name = 'Culture bench';
  root.position.set(-.20, 3.10, .79);
  model.add(root);

  const maps = surfaceMaps();
  const switchMaterial = makeBenchHardware(root, maps.plate, maps.rail);
  const retrofit = __GAME__ ? makeRetrofitSwitch(false) : undefined;
  const graft = __GAME__ ? makeRetrofitSwitch(true) : undefined;
  function makeRetrofitSwitch(restricted: boolean) {
    const retrofit = new THREE.Group();
    retrofit.name = restricted ? 'Graft activation switch' : 'Gardener retrofit switch';
    retrofit.position.set(restricted ? .073 : -.174, .224, .112);
    retrofit.visible = false;
    root.add(retrofit);
    const retrofitPlate = new THREE.Mesh(new RoundedBoxGeometry(.163, .047, .022, 1, .004),
      new THREE.MeshStandardMaterial({ color: '#464133', metalness: .4, roughness: .76 }));
    retrofit.add(retrofitPlate);
    const retrofitInk = () => canvasTexture(160, 45, pen => {
      pen.scale(.625, .625);
      pen.fillStyle = restricted ? '#382329' : '#242c24';
      pen.fillRect(0, 0, 256, 72);
      pen.strokeStyle = '#a88c62';
      pen.lineWidth = 3;
      pen.strokeRect(3, 3, 250, 66);
      pen.fillStyle = '#dfd4ac';
      pen.font = 'bold 27px monospace';
      pen.fillText(restricted ? 'GRAFT' : 'GARDENER', restricted ? 88 : 73, 46);
    });
    const retrofitLabel = new THREE.Mesh(new THREE.PlaneGeometry(.153, .040),
      new THREE.MeshStandardMaterial({ roughness: .85 }));
    retrofitLabel.rotation.y = Math.PI;
    retrofitLabel.position.z = -.0115;
    retrofit.add(retrofitLabel);
    const retrofitLamp = new THREE.Mesh(new THREE.CylinderGeometry(.012, .014, .009, 10).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: restricted ? '#ce6272' : '#d69f48', emissive: restricted ? '#a23a58' : '#b07625', emissiveIntensity: .75 }));
    retrofitLamp.position.set(.052, 0, -.017);
    retrofit.add(retrofitLamp);
    return { group: retrofit, lamp: retrofitLamp, label: retrofitLabel, ink: retrofitInk };
  }
  const pen = (maps.plate.image as HTMLCanvasElement).getContext('2d')!;
  const noteArea = { x: 37, y: 93, width: 438, height: 107 };
  const noteBackground = pen.getImageData(noteArea.x, noteArea.y, noteArea.width, noteArea.height);
  let currentNote = '';
  function setNote(message: string) {
    if (currentNote === message) return;
    currentNote = message;
    const { x, y, width, height } = noteArea;
    pen.putImageData(noteBackground, x, y);
    if (message) {
      pen.fillStyle = '#232820';
      pen.fillRect(x, y, width, height);
      pen.strokeStyle = '#807d5f';
      pen.strokeRect(x + 2, y + 2, width - 4, height - 4);
      pen.textAlign = 'left';
      pen.font = 'bold 26px monospace';
      pen.fillStyle = '#dfd4ac';
      const lines = [''];
      for (const word of message.trim().split(/\s+/)) {
        const last = lines.length - 1;
        const next = lines[last] ? lines[last] + ' ' + word : word;
        if (lines.length === 1 && lines[last] && pen.measureText(next).width > width - 32) lines.push(word);
        else lines[last] = next;
      }
      for (const [index, line] of lines.entries()) {
        pen.fillText(line, x + 16, y + (lines.length === 1 ? 61 : 43 + index * 32), width - 32);
      }
    }
    maps.plate.needsUpdate = true;
  }
  const flower = dish(root, dishCenters[0], 'Culture flower dish', maps.grain);
  const worm = dish(root, dishCenters[1], 'Culture worm dish', maps.grain);
  const flowerDew = __GAME__ ? condensation(flower, 3342) : undefined;
  const wormDew = __GAME__ ? condensation(worm, 8614) : undefined;
  const blossomStain = new THREE.Mesh(new THREE.PlaneGeometry(.171, .157), new THREE.MeshStandardMaterial({
    map: maps.stain, transparent: true, depthWrite: false, roughness: 1,
  }));
  blossomStain.name = 'Blossom trace in sand';
  blossomStain.position.set(-.010, .0005, .007);
  blossomStain.rotation.set(-Math.PI / 2, 0, .36);
  flower.add(blossomStain);
  const wormTrack = filament(worm);
  const growShoot = shoot(flower);
  const vial = intakeVial(root);
  const wetSand = new THREE.Mesh(new THREE.CircleGeometry(.069, 18),
    new THREE.MeshStandardMaterial({ color: '#3e3322', transparent: true, opacity: .42, depthWrite: false, roughness: .86 }));
  wetSand.name = 'Moist sand around the shoot';
  wetSand.position.set(.007, .0012, -.005);
  wetSand.rotation.x = -Math.PI / 2;
  wetSand.scale.set(1.18, .79, 1);
  flower.add(wetSand);
  const inspectionPoint = new THREE.Object3D();
  inspectionPoint.name = 'Culture worktop';
  inspectionPoint.position.set(0, .045, -.10);
  root.add(inspectionPoint);

  type Pickable = Exclude<BenchPart, 'trial'>;
  const targetBoxes: readonly [Pickable, THREE.Box3][] = [
    ['gardener', new THREE.Box3(new THREE.Vector3(-.26, .194, .087), new THREE.Vector3(-.088, .253, .13))],
    ['graft', new THREE.Box3(new THREE.Vector3(-.013, .194, .087), new THREE.Vector3(.159, .253, .13))],
    ['water', new THREE.Box3(new THREE.Vector3(.258, .027, .025), new THREE.Vector3(.326, .142, .095))],
    ['flower', new THREE.Box3(new THREE.Vector3(dishCenters[0] - .126, .027, dishZ - .123),
      new THREE.Vector3(dishCenters[0] + .126, .130, dishZ + .125))],
    ['worm', new THREE.Box3(new THREE.Vector3(dishCenters[1] - .128, .027, dishZ - .123),
      new THREE.Vector3(dishCenters[1] + .128, .100, dishZ + .125))],
    ['calibrate', new THREE.Box3(new THREE.Vector3(.263, .027, -.119), new THREE.Vector3(.364, .105, -.009))],
    ['inspect', new THREE.Box3(new THREE.Vector3(-.399, -.055, -.218), new THREE.Vector3(.399, .270, .178))],
  ];
  const inverse = new THREE.Matrix4();
  const localRay = new THREE.Ray();
  const hitPoint = new THREE.Vector3();
  const target = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const stemRange = wormTrack.geometry.index!.count;
  let canTrial = false;
  const previous: Culture = {};
  let observedKind: BenchObservation['kind'] | undefined;
  let observedProgress = -1;

  function setState(state: Readonly<Culture>, reveal?: number, observation?: BenchObservation, hasWater = false,
      retrofitReady = false, graftReady = false) {
    if (retrofit) {
      const fitted = state.gardenerFrom !== undefined;
      retrofit.group.visible = fitted || retrofitReady;
      if (retrofit.group.visible && !retrofit.label.material.map) {
        retrofit.label.material.map = retrofit.ink();
        retrofit.label.material.needsUpdate = true;
      }
      if (previous.gardenerFrom !== state.gardenerFrom) {
        previous.gardenerFrom = state.gardenerFrom;
        retrofit.lamp.material.color.set(fitted ? '#afd877' : '#d69f48');
        retrofit.lamp.material.emissive.set(fitted ? '#638e26' : '#b07625');
      }
    }
    if (graft) {
      graft.group.visible = graftReady;
      if (graftReady && !graft.label.material.map) {
        graft.label.material.map = graft.ink();
        graft.label.material.needsUpdate = true;
      }
    }
    canTrial = !!state.shoot;
    vial.visible = hasWater;
    wetSand.visible = !!state.intakeCompared;
    if (flowerDew) flowerDew.visible = !!state.flower;
    if (wormDew) wormDew.visible = !!state.worm;
    const progress = observation?.progress ?? 1;
    if (previous.flower !== state.flower || previous.worm !== state.worm || previous.shoot !== state.shoot ||
        observedKind !== observation?.kind || observedProgress !== progress) {
      previous.flower = state.flower;
      previous.worm = state.worm;
      previous.shoot = state.shoot;
      observedKind = observation?.kind;
      observedProgress = progress;
      const blossomAmount = observation?.kind === 'flower' ? smooth(progress, 0, 1) : 1;
      blossomStain.visible = !!state.flower && blossomAmount > 0;
      blossomStain.scale.setScalar(.10 + .90 * blossomAmount);
      blossomStain.material.opacity = blossomAmount;
      const wormAmount = observation?.kind === 'worm' ? smooth(progress, 0, 1) : 1;
      wormTrack.visible = !!state.worm && wormAmount > 0;
      wormTrack.geometry.setDrawRange(0, Math.floor(stemRange * wormAmount / 18) * 18);
      const ready = !!state.flower && !!state.worm;
      switchMaterial.color.set(state.shoot ? '#a6ad64' : ready ? '#b99858' : '#815a2e');
      switchMaterial.emissive.set(state.shoot ? '#949e46' : '#ad6e38');
      switchMaterial.emissiveIntensity = state.shoot || ready ? .49 : .19;
    }
    growShoot(state.shoot ? reveal ?? 1 : 0);
  }

  setState({});
  return {
    root, setState, setNote,
    pick(ray: THREE.Raycaster): BenchPart | undefined {
      root.updateWorldMatrix(true, false);
      inverse.copy(root.matrixWorld).invert();
      localRay.copy(ray.ray).applyMatrix4(inverse);
      let nearest = 1.25 ** 2;
      let selected: BenchPart | undefined;
      for (const [part, box] of targetBoxes) {
        if ((part === 'water' && !vial.visible) || (part === 'gardener' && !retrofit?.group.visible) ||
            (part === 'graft' && !graft?.group.visible)) continue;
        if (part === 'inspect' && selected) break;
        if (!localRay.intersectBox(box, hitPoint)) continue;
        hitPoint.applyMatrix4(root.matrixWorld);
        const distance = ray.ray.origin.distanceToSquared(hitPoint);
        if (distance >= nearest) continue;
        nearest = distance;
        selected = part === 'calibrate' && canTrial ? 'trial' : part;
      }
      return selected;
    },
    frame(camera: THREE.PerspectiveCamera, progress: number, aspect: number) {
      const drift = smooth(progress, 0, .9);
      const crown = smooth(progress, .32, .78);
      const portrait = 1 - THREE.MathUtils.clamp(aspect, .44, 1);
      root.localToWorld(camera.position.set(
        dishCenters[0] + mix(.125, .061, drift),
        sandY + mix(.224, .185, drift) + .078 * portrait,
        dishZ - mix(.344, .268, drift) - .093 * portrait,
      ));
      root.localToWorld(target.set(dishCenters[0] + mix(.023, .028, drift),
        sandY + mix(.025, .060, crown), dishZ - .003));
      root.getWorldQuaternion(rotation);
      camera.up.set(0, 1, 0).applyQuaternion(rotation);
      camera.aspect = aspect;
      camera.near = .006;
      // Retain the whole spread of both leaves on narrow phone displays.
      const minimumVertical = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(17)) / aspect));
      camera.fov = Math.max(mix(38, 33, drift), minimumVertical);
      camera.updateProjectionMatrix();
      camera.lookAt(target);
    },
  };
}
