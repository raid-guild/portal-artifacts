import { gustAt } from './quiet-between';
import { duskWeight, signalLights } from './world-quiet';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WRECK } from './discovery';
import { heightAt } from './terrain';
import { surveyGogglesMesh } from './survey-gear';

type Point = [number, number, number];

function generator(initial: number) {
  let seed = initial;
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 0x100000000;
}

function batch(parent: THREE.Object3D, weathered = false) {
  const pieces: THREE.BufferGeometry[] = [];
  function shape(source: THREE.BufferGeometry, at: Point, shade: string, rotation?: THREE.Euler) {
    if (rotation) source.applyQuaternion(new THREE.Quaternion().setFromEuler(rotation));
    source.translate(...at);
    const geometry = source.index ? source.toNonIndexed() : source;
    if (source !== geometry) source.dispose();
    geometry.deleteAttribute('uv');
    const positions = geometry.getAttribute('position');
    const values = new Float32Array(positions.count * 3);
    const color = new THREE.Color(shade);
    for (let i = 0; i < positions.count; i += 3) {
      const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
      const grain = weathered
        ? .78 + .16 * Math.sin(x * 31 + y * 52) * Math.cos(z * 79 - y * 37) + .09 * Math.sin(z * 55 + y * 124)
        : .86 + .14 * Math.sin(x * 55 + y * 32);
      for (let v = i; v < i + 3; v++) {
        values.set([color.r * grain, color.g * grain, color.b * grain], v * 3);
      }
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
    pieces.push(geometry);
  }
  function box(at: Point, dimensions: Point, color: string, rotation?: Point) {
    shape(new THREE.BoxGeometry(...dimensions), at, color, rotation && new THREE.Euler(...rotation));
  }
  function oval(at: Point, dimensions: Point, color: string, rotation?: Point) {
    shape(new THREE.SphereGeometry(1, 12, 8).scale(...dimensions), at, color,
      rotation && new THREE.Euler(...rotation));
  }
  function rod(a: Point, b: Point, radius: number, color: string, tip = radius) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const direction = end.clone().sub(start);
    const axis = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
    shape(new THREE.CylinderGeometry(tip, radius, direction.length(), 7).applyQuaternion(axis),
      start.lerp(end, .5).toArray(), color);
  }
  function tube(points: Point[], radius: number, color: string) {
    const path = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
    shape(new THREE.TubeGeometry(path, Math.max(8, points.length * 3), radius, 6), [0, 0, 0], color);
  }
  function rag(a: Point, b: Point, c: Point, d: Point, color: string, split: Point) {
    const geometry = new THREE.BufferGeometry();
    const front = [a, b, split, b, c, split, c, d, split, d, a, split];
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([
      ...front.flat(), ...front.slice().reverse().flat(),
    ], 3));
    geometry.computeVertexNormals();
    shape(geometry, [0, 0, 0], color);
  }
  function finish(name: string) {
    const geometry = mergeGeometries(pieces);
    pieces.forEach(piece => piece.dispose());
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: .87, metalness: .08,
    }));
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  return { shape, box, oval, rod, tube, rag, finish };
}

function erodedShell(source: THREE.Mesh, keep: (x: number, y: number, z: number) => boolean) {
  const input = source.geometry.index;
  if (!input) return source.geometry;
  const positions = source.geometry.getAttribute('position');
  const offset = source.position;
  const visible: number[] = [];
  for (let i = 0; i < input.count; i += 3) {
    const a = input.getX(i), b = input.getX(i + 1), c = input.getX(i + 2);
    const x = offset.x + (positions.getX(a) + positions.getX(b) + positions.getX(c)) / 3;
    const y = offset.y + (positions.getY(a) + positions.getY(b) + positions.getY(c)) / 3;
    const z = offset.z + (positions.getZ(a) + positions.getZ(b) + positions.getZ(c)) / 3;
    if (keep(x, y, z)) visible.push(a, b, c);
  }
  const stripped = source.geometry.clone();
  stripped.setIndex(visible);
  return stripped;
}

function salvage(model: THREE.Object3D, shell: THREE.Group) {
  const finishes = new Map<THREE.Material, THREE.Material>();
  function oxidize(pristine: THREE.Material) {
    const cached = finishes.get(pristine);
    if (cached) return cached;
    const finish = pristine.clone();
    if (finish instanceof THREE.MeshStandardMaterial) {
      finish.roughness = .93;
      finish.metalness *= .28;
      finish.color.multiply(new THREE.Color(finish.map ? '#a89571' : '#948378'));
      finish.emissive.set(0);
      finish.emissiveIntensity = 0;
    }
    finishes.set(pristine, finish);
    return finish;
  }
  model.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const name = object.name;
    if (!/^(hull_and_armor|hull_service_fittings|open_cockpit_shell|rear_power_module|cockpit_and_glazing|roof_machinery_and_communications)/.test(name)) return;
    if (name.includes('Glass_') || name.includes('warm_signal_lights')) return;
    // Include heavy seams and hatches. The torn canopy retains its perimeter and far ribs.
    const copy = object.clone(false);
    if (name.startsWith('open_cockpit_shell')) {
      copy.geometry = erodedShell(object, (x, y, z) =>
        y < 3.33 + .10 * Math.sin((x + 3.7) * 13) || z > -.23 || x > -2.59);
    } else if (name.startsWith('cockpit_and_glazing') && name.includes('aged_brass')) {
      copy.geometry = erodedShell(object, (x, y, z) =>
        y < 3.30 || z > -.24 || y > 4.58 || (x < -4.03 && y < 3.66));
    }
    copy.material = Array.isArray(object.material) ? object.material.map(oxidize) : oxidize(object.material);
    copy.castShadow = true;
    copy.receiveShadow = true;
    shell.add(copy);
  });
}

function pilot(shell: THREE.Group) {
  const bone = '#c7b48c';
  const agedBone = '#a48d67';
  const dark = '#302721';
  const details = batch(shell, true);
  // The seat has slumped into the starboard sill. Its harness keeps the body in place.
  details.box([-2.94, 3.21, -.58], [.46, .12, .48], '#443027', [0, .05, -.14]);
  details.box([-2.73, 3.63, -.57], [.12, .79, .44], '#55433a', [-.08, .10, -.25]);
  details.box([-2.79, 3.59, -.58], [.05, .68, .05], '#856855', [0, 0, -.28]);
  details.box([-3.31, 3.31, -.58], [.10, .47, .60], '#302c28', [0, 0, -.24]);

  const pelvis: Point = [-2.94, 3.40, -.62];
  details.oval(pelvis, [.084, .082, .15], agedBone);
  details.tube([pelvis, [-2.90, 3.62, -.63], [-2.89, 3.85, -.68], [-2.98, 3.97, -.72]], .043, agedBone);
  for (let rib = 0; rib < 6; rib++) {
    const y = 3.57 + rib * .051;
    const width = .10 + .047 * Math.sin((rib + .8) / 7 * Math.PI);
    details.tube([
      [-2.87, y + .02, -.66],
      [-2.91, y, -.66 + width],
      [-3.01, y - .036, -.66 + width * .73],
      [-3.06, y - .007, -.66],
      [-3.01, y - .030, -.66 - width * .88],
      [-2.89, y, -.66 - width],
      [-2.87, y + .02, -.66],
    ], .013, rib % 2 ? bone : agedBone);
  }
  details.rod([-3.057, 3.57, -.66], [-3.044, 3.86, -.66], .022, bone);
  const shoulderNear: Point = [-2.94, 3.86, -.83];
  const shoulderFar: Point = [-2.91, 3.87, -.48];
  const elbows: Point[] = [[-3.02, 3.58, -.95], [-3.10, 3.60, -.40]];
  const hands: Point[] = [[-3.26, 3.50, -.96], [-3.27, 3.69, -.43]];
  for (let side = 0; side < 2; side++) {
    const shoulder = side ? shoulderFar : shoulderNear;
    const elbow = elbows[side], hand = hands[side];
    details.oval(shoulder, [.055, .055, .057], agedBone);
    details.rod(shoulder, elbow, .032, bone, .025);
    details.oval(elbow, [.029, .038, .032], agedBone);
    details.rod(elbow, hand, .018, bone, .013);
    details.rod([elbow[0], elbow[1] - .026, elbow[2]], [hand[0], hand[1] - .019, hand[2]], .015, agedBone, .009);
    details.oval(hand, [.044, .022, .038], agedBone);
    for (let finger = 0; finger < 4; finger++) {
      const z = hand[2] - .029 + .017 * finger;
      details.tube([[hand[0] - .027, hand[1], z], [hand[0] - .062, hand[1] - .012, z],
        [hand[0] - .073, hand[1] - .033, z]], .007, bone);
    }
    const z = pelvis[2] + (side ? .11 : -.11);
    const knee: Point = [-3.19, 3.35, z], ankle: Point = [-3.38, 3.095, z - .012];
    details.rod([pelvis[0], pelvis[1], z], knee, .034, bone, .029);
    details.oval(knee, [.044, .039, .041], agedBone);
    details.rod(knee, ankle, .029, bone, .025);
    details.oval([-3.42, 3.10, z], [.108, .064, .065], dark, [0, 0, -.10]);
    details.box([-3.43, 3.063, z], [.19, .027, .118], '#706052');
    details.box([-3.41, 3.143, z], [.046, .015, .112], '#9b8766', [0, 0, -.22]);
  }
  // Remnants of a canvas work coat cling to the shoulder and sit in the seat crease.
  details.rag([-2.79, 3.89, -.75], [-2.95, 3.9, -.84], [-3.06, 3.67, -.89],
    [-2.92, 3.63, -.83], '#73664c', [-3.009, 3.805, -.908]);
  details.rag([-2.97, 3.87, -.84], [-3.042, 3.84, -.77], [-3.04, 3.64, -.80],
    [-3.085, 3.68, -.90], '#776950', [-3.083, 3.757, -.867]);
  details.rag([-2.899, 3.67, -.81], [-2.94, 3.57, -.86], [-3.136, 3.44, -.81],
    [-2.91, 3.39, -.82], '#5d4d3b', [-2.992, 3.505, -.876]);
  details.rag([-3.13, 3.45, -.819], [-3.20, 3.38, -.817], [-3.10, 3.35, -.72],
    [-2.91, 3.4, -.80], '#756044', [-3.049, 3.391, -.831]);
  details.rag([-2.80, 3.94, -.847], [-2.81, 3.94, -.789], [-3.09, 3.73, -.676],
    [-3.09, 3.70, -.751], '#695940', [-2.986, 3.832, -.811]);
  details.rag([-3.09, 3.70, -.751], [-3.09, 3.73, -.676], [-2.91, 3.38, -.454],
    [-2.91, 3.36, -.514], '#66533b', [-3.086, 3.556, -.592]);
  details.tube([[-2.81, 3.937, -.845], [-2.99, 3.83, -.82], [-3.095, 3.703, -.747],
    [-3.087, 3.552, -.614], [-2.91, 3.366, -.515]], .004, '#af9165');
  details.box([-3.097, 3.695, -.70], [.028, .058, .055], '#c29865', [-.61, 0, .1]);
  details.box([-3.116, 3.695, -.70], [.011, .035, .031], '#53453c', [-.61, 0, .1]);
  details.finish('Slumped pilot, harness and worn leather');

  const head = new THREE.Group();
  head.position.set(-3.023, 3.999, -.760);
  head.rotation.set(.20, -.37, .52);
  shell.add(head);
  const skull = batch(head, true);
  const cranium = new THREE.SphereGeometry(1, 18, 13);
  const surface = cranium.getAttribute('position');
  for (let i = 0; i < surface.count; i++) {
    const x = surface.getX(i), y = surface.getY(i), z = surface.getZ(i);
    const damage = 1 + .035 * Math.sin(x * 18 + y * 14 - z * 16);
    surface.setXYZ(i, x * damage, y * damage, z * damage * (.90 + .08 * y));
  }
  cranium.computeVertexNormals();
  skull.shape(cranium.scale(.100, .115, .097), [.017, .020, 0], bone);
  skull.oval([-.057, -.018, 0], [.065, .060, .080], agedBone);
  for (const sign of [-1, 1]) {
    const z = sign * .042;
    skull.oval([-.108, -.009 + sign * .004, z], [.012, .024, .027], '#51412e', [sign * .23, sign * .36, -.08]);
    skull.oval([-.107, .016, z], [.014, .011, .031], bone, [sign * .17, sign * .32, .21]);
    skull.oval([-.089, -.038, z * 1.41], [.035, .017, .019], agedBone, [.23, sign * .61, -.30]);
  }
  skull.oval([-.114, -.038, .001], [.010, .016, .012], '#55432e', [.15, 0, .25]);
  skull.tube([[.009, -.051, -.073], [-.04, -.101, -.059], [-.109, -.088, 0],
    [-.04, -.101, .059], [.009, -.051, .073]], .015, agedBone);
  skull.oval([-.106, -.072, 0], [.010, .009, .046], '#665039');
  for (let i = 0; i < 7; i++) {
    const z = (i - 3) * .012;
    if (i === 5) continue;
    skull.box([-.110 + Math.abs(z) * .18, -.065 + .002 * Math.sin(i * 6), z],
      [.009, .011, .009], agedBone, [i * .09 - .19, i * .04, -.32]);
  }
  skull.finish('Dust-bleached skull');

  const goggles = new THREE.Group();
  goggles.name = 'Pilot survey goggles';
  goggles.position.set(-.143, -.003, 0);
  goggles.rotation.y = -Math.PI / 2;
  goggles.add(surveyGogglesMesh('Wreck goggles target'));
  // A soft glint on both lenses leaves the cracked glass and thin rims readable.
  const glint = new THREE.Mesh(new THREE.PlaneGeometry(.175, .063), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { intensity: { value: .32 } },
    vertexShader: `
      varying vec2 lens;
      void main() {
        lens = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float intensity;
      varying vec2 lens;
      void main() {
        vec2 point = abs(lens - 0.5);
        vec2 oval = (point - vec2(0.291, 0.0)) * vec2(5.05, 2.22);
        float glint = 1.0 - smoothstep(0.35, 1.0, length(oval));
        gl_FragColor = vec4(0.38, 0.84, 0.84, glint * intensity);
      }
    `,
  }));
  glint.name = 'Pilot goggles glint';
  glint.position.z = .006;
  goggles.add(glint);
  head.add(goggles);
}

function paintedCanvas(width: number, height: number, draw: (ink: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function fieldPage(shell: THREE.Group) {
  const book = new THREE.Group();
  book.position.set(-3.49, 3.57, -1.024);
  book.rotation.set(.64, Math.PI, -.11);
  shell.add(book);
  const leather = new THREE.MeshStandardMaterial({ color: '#4b392d', roughness: .97 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(.36, .27, .014), leather);
  board.position.z = -.006;
  book.add(board);
  const pageTexture = paintedCanvas(384, 288, ink => {
    const dice = generator(44);
    ink.fillStyle = '#bea16d';
    ink.fillRect(0, 0, 384, 288);
    ink.beginPath();
    ink.moveTo(5, 11);
    ink.lineTo(365, 2);
    ink.lineTo(383, 36);
    ink.lineTo(375, 281);
    ink.lineTo(31, 288);
    ink.lineTo(4, 260);
    ink.closePath();
    ink.fillStyle = '#ead6a1';
    ink.fill();
    for (let i = 0; i < 1300; i++) {
      ink.fillStyle = i % 2 ? '#593c2635' : '#fff1ce50';
      ink.fillRect(dice() * 384, dice() * 288, dice() * 12, .7 + dice());
    }
    ink.strokeStyle = '#987c56';
    ink.strokeRect(20, 20, 344, 248);
    ink.fillStyle = '#4d3b2c';
    ink.font = 'bold 30px Georgia';
    ink.fillText('SURVEY 17', 44, 63);
    ink.font = '19px Georgia';
    ink.fillText('Field record', 45, 91);
    for (let i = 0; i < 10; i++) {
      const y = 117 + i * 13;
      ink.fillRect(46, y, 230 * (.52 + dice() * .48), 2);
      if (i % 2 === 0) ink.fillRect(94 + 60 * dice(), y + 4, 80 * dice(), 1);
    }
    ink.strokeStyle = '#832e25';
    ink.lineWidth = 2;
    ink.beginPath();
    ink.arc(300, 214, 33, 0, Math.PI * 2);
    ink.stroke();
    ink.fillStyle = '#832e25';
    ink.fillText('17', 289, 221);
  });
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(.34, .254),
    new THREE.MeshStandardMaterial({ map: pageTexture, roughness: .92, side: THREE.DoubleSide }));
  paper.position.z = .004;
  paper.name = 'Survey Walker 17 field record';
  book.add(paper);
  const clip = new THREE.Mesh(new THREE.BoxGeometry(.085, .029, .024),
    new THREE.MeshStandardMaterial({ color: '#91704a', metalness: .42, roughness: .72 }));
  clip.position.set(.013, .125, .011);
  book.add(clip);

  const target = new THREE.Mesh(new THREE.PlaneGeometry(.74, .59), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  target.name = 'Wreck log target';
  target.visible = false;
  target.position.copy(book.position).add(new THREE.Vector3(0, .026, -.035));
  target.rotation.y = Math.PI;
  shell.add(target);
}

function brokenFittings(shell: THREE.Group) {
  const scrap = batch(shell);
  const bronze = '#7f644b', rust = '#8b4a35', steel = '#6e6760';
  // Torn ends stand proud of the original canopy outline and leave the pilot exposed.
  scrap.tube([[-4.16, 3.16, -.57], [-4.03, 3.40, -.81], [-3.95, 3.43, -.90],
    [-3.92, 3.49, -.92]], .031, bronze);
  scrap.tube([[-2.57, 3.35, -1.13], [-2.60, 3.62, -1.19], [-2.65, 3.89, -1.05],
    [-2.80, 4.08, -.91], [-2.84, 4.02, -.84]], .043, rust);
  scrap.tube([[-3.44, 4.58, -.17], [-3.51, 4.55, -.48], [-3.54, 4.43, -.67],
    [-3.64, 4.44, -.71]], .036, bronze);
  scrap.rod([-3.91, 3.32, -.88], [-2.75, 3.36, -1.14], .041, '#9b593c', .030);
  scrap.rod([-3.41, 3.40, -1.03], [-3.44, 3.52, -1.044], .018, bronze);
  scrap.rod([-3.63, 3.36, -.98], [-3.58, 3.54, -1.03], .018, bronze);
  scrap.tube([[-2.67, 4.47, -.44], [-2.98, 4.26, -.36], [-3.30, 4.37, -.37],
    [-3.52, 4.04, -.24], [-3.65, 3.77, -.36]], .016, '#383332');
  scrap.tube([[-2.66, 4.46, -.47], [-2.99, 4.22, -.39], [-3.32, 4.36, -.43],
    [-3.48, 4.06, -.30]], .010, '#a55a45');
  scrap.tube([[-2.81, 3.31, -1.08], [-2.66, 2.78, -1.38], [-2.31, 2.62, -1.80],
    [-2.37, 2.51, -2.20]], .037, darkMetal);
  const hoop = new THREE.TorusGeometry(.13, .016, 7, 26).rotateY(Math.PI / 2);
  scrap.shape(hoop, [-3.39, 3.62, -.45], '#413b32');
  scrap.rod([-3.41, 3.62, -.45], [-3.39, 3.72, -.45], .011, steel);
  scrap.rod([-3.41, 3.62, -.45], [-3.39, 3.56, -.56], .011, steel);
  scrap.rod([-3.41, 3.62, -.45], [-3.39, 3.56, -.34], .011, steel);
  scrap.oval([-3.41, 3.62, -.45], [.035, .038, .038], bronze);
  // A snapped roof antenna and several ragged panels trace the silhouette.
  scrap.rod([.36, 4.84, -.48], [.07, 5.54, -.77], .032, steel, .018);
  scrap.rod([.07, 5.54, -.77], [.31, 5.75, -1.58], .018, steel, .009);
  scrap.box([.13, 5.28, -.72], [.20, .13, .064], rust, [.14, -.22, -.26]);
  scrap.rod([1.93, 3.20, -1.30], [2.20, 3.50, -1.78], .047, '#8f7456', .038);
  scrap.box([2.18, 3.53, -1.84], [.34, .14, .11], '#c19049', [.16, -.21, .36]);
  scrap.finish('Fractured canopy ribs and exposed wiring');

  const edges = new Float32Array([
    -3.85, 3.38, -.99, -3.62, 3.42, -1.115, -3.65, 3.71, -1.04,
    -3.85, 3.38, -.99, -3.65, 3.71, -1.04, -3.78, 3.61, -1,
    -2.63, 3.48, -1.16, -2.95, 3.39, -1.146, -2.73, 3.86, -.99,
    -2.79, 4.11, -.92, -2.83, 4.42, -.82, -3.00, 4.33, -.782,
  ]);
  const fragments = new THREE.BufferGeometry();
  fragments.setAttribute('position', new THREE.BufferAttribute(edges, 3));
  fragments.computeVertexNormals();
  const glass = new THREE.Mesh(fragments, new THREE.MeshStandardMaterial({
    color: '#84928d', roughness: .51, metalness: .17, transparent: true, opacity: .58,
    depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  }));
  glass.name = 'Salt-clouded canopy fragments';
  shell.add(glass);
}

const darkMetal = '#4c4540';

function serialPlate(shell: THREE.Group) {
  const width = .73, height = .40;
  const grain = generator(71);
  const texture = paintedCanvas(320, 182, ctx => {
    ctx.fillStyle = '#663e2e';
    ctx.fillRect(0, 0, 320, 182);
    ctx.strokeStyle = '#ccae77';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 9, 300, 164);
    ctx.font = 'bold 29px monospace';
    ctx.fillStyle = '#d4b884';
    ctx.fillText('SURVEY', 91, 47);
    ctx.font = 'bold 91px Georgia';
    ctx.fillText('17', 108, 137);
    for (let i = 0; i < 760; i++) {
      ctx.fillStyle = i % 3 ? '#382c2272' : '#e1c39364';
      ctx.fillRect(grain() * 320, grain() * 182, 1 + grain() * 8, grain() * 3);
    }
  });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({ map: texture, roughness: .92 }));
  plate.position.set(-1.54, 3.61, -1.325);
  plate.rotation.set(-.04, Math.PI, .02);
  plate.name = 'Survey Walker 17 weathered serial';
  shell.add(plate);
}

function collapsedGround(root: THREE.Group) {
  const roll = generator(1973);
  function ground(x: number, z: number) {
    return heightAt(WRECK.x + x, WRECK.z + z) - root.position.y;
  }
  const left = batch(root);
  const x = .9, z = 1.7, y = ground(x, z);
  left.rod([2.3, ground(2.3, 1.4) + .29, 1.4], [x, y + .22, z], .17, '#654735', .21);
  left.rod([2.24, ground(2.24, 1.4) + .26, 1.4], [x, y + .25, z + .16], .05, '#8f7967');
  left.rod([x, y + .23, z], [-.53, ground(-.53, 2.32) + .12, 2.32], .135, '#453b34', .088);
  left.oval([x, y + .21, z], [.28, .27, .24], '#7b513d');
  left.oval([x, y + .23, z + .21], [.21, .22, .065], '#443a32');
  left.oval([x, y + .23, z + .27], [.12, .12, .038], '#8c7053');
  left.box([-.67, ground(-.67, 2.46) + .12, 2.46], [.64, .21, .68], '#413934', [0, .48, -.15]);
  for (let i = 0; i < 5; i++) {
    const px = -.86 + i * .10;
    left.box([px, ground(px, 2.46) + .225, 2.46], [.04, .064, .55], '#aa8061', [0, .50, -.19]);
  }
  left.tube([[1.73, ground(1.73, 1.31) + .17, 1.31], [1.18, ground(1.18, 2.11) + .15, 2.11],
    [0, ground(0, 2.45) + .036, 2.45], [-.63, ground(-.63, 2.36) + .28, 2.36]], .023, '#493e32');

  for (let i = 0; i < 40; i++) {
    const along = 1 - roll() ** 1.6;
    const px = 3.8 - 9.3 * along;
    const pz = 1.2 + roll() * 1.9 + along * .9;
    const size = .04 + roll() ** 2 * .22;
    const color = ['#b77852', '#755645', '#9a8063', '#644a40'][i % 4];
    left.box([px, ground(px, pz) + .012 + size * .13, pz],
      [size * (1 + roll()), .010 + size * .16, size * .6], color,
      [roll() * .3, roll() * 5, roll() * .22]);
  }
  left.finish('Collapsed actuator and debris partly covered by sand');

  // Follow the real dune mesh with a faded contact shadow. This stays legible
  // outside the player-centered directional light's short shadow frustum.
  const tex = paintedCanvas(128, 128, ctx => {
    const fade = ctx.createRadialGradient(62, 65, 8, 64, 64, 64);
    fade.addColorStop(0, '#40302cbd');
    fade.addColorStop(.61, '#6d47365e');
    fade.addColorStop(1, '#88604800');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 128, 128);
  });
  const surface = new THREE.PlaneGeometry(12.5, 8.5, 20, 14).rotateX(-Math.PI / 2);
  const p = surface.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)) + .026);
  surface.computeVertexNormals();
  const stain = new THREE.Mesh(surface, new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  }));
  stain.name = 'Wind-darkened sand beneath wreck';
  root.add(stain);
}

function createWreckSmoke(wreck: THREE.Group) {
  const texture = paintedCanvas(96, 96, ink => {
    const dice = generator(281);
    const image = ink.createImageData(96, 96);
    for (let y = 0; y < 96; y++) {
      for (let x = 0; x < 96; x++) {
        const u = (x - 48) / 48, v = (y - 48) / 48;
        const g = Math.sin(u * 15 + Math.sin(v * 14)) * Math.cos(v * 13 - Math.cos(u * 5));
        const billows = THREE.MathUtils.smoothstep(1 - Math.hypot(u, v) + g * .14, .10, .98);
        image.data.set([255, 255, 255, Math.floor(billows * (184 + dice() * 32))], (y * 96 + x) * 4);
      }
    }
    ink.putImageData(image, 0, 0);
  });

  // All billows are one world-space point cloud. Their depth still clips at the dune and canopy.
  const count = 21;
  const geometry = new THREE.BufferGeometry();
  const progress = Float32Array.from({length: count}, (_, i) => i / count);
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('progress', new THREE.BufferAttribute(progress, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(-5, 9, -2), 27);
  const material = new THREE.ShaderMaterial({
    fog: true, transparent: true, depthWrite: false,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      plumeSeconds: { value: 0 }, plumeStorm: { value: 0 }, plumeMotion: { value: 1 },
      plumeViewport: { value: 700 }, billow: { value: texture },
      soot: { value: new THREE.Color('#3e3836') }, haze: { value: new THREE.Color('#756760') },
    }]),
    vertexShader: `
      #include <fog_pars_vertex>
      attribute float progress;
      uniform float plumeSeconds, plumeStorm, plumeMotion, plumeViewport;
      varying float life, opacity;
      void main() {
        life = fract(progress + plumeSeconds * 0.071 * plumeMotion);
        float age = life * (12.0 + 6.0 * life);
        float phase = 6.283185 * progress * 4.0;
        float drift = pow(life, 1.45) * (7.6 + plumeStorm * 9.0);
        vec3 p = vec3(-1.78 - drift + sin(2.8 * life + phase) * life * 0.85,
          1.35 + age * (1.0 - 0.33 * plumeStorm),
          0.37 - drift * 0.34 + cos(10.0 * life + phase) * life);
        vec4 mvPosition = modelViewMatrix * vec4(p + position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float distance = -mvPosition.z;
        float size = (0.32 + life * (1.78 + plumeStorm * 0.65) + 0.13 * sin(phase))
          * (1.0 + 0.5 * smoothstep(40.0, 150.0, distance));
        gl_PointSize = clamp(size * plumeViewport * projectionMatrix[1][1] / max(0.1, -mvPosition.z), 1.0, 144.0);
        float burst = 0.56 + 0.44 * pow(0.5 + 0.5 * sin(0.42 * plumeSeconds * plumeMotion - age * 0.45), 2.0);
        opacity = (0.53 - 0.25 * plumeStorm) * burst * smoothstep(0.0, 0.10, life)
          * (1.0 - smoothstep(0.54, 1.0, life))
          * (1.0 - smoothstep(42.0, 240.0, distance) * (0.60 + 0.38 * plumeStorm));
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying float life, opacity;
      uniform sampler2D billow;
      uniform vec3 soot, haze;
      uniform float plumeStorm;
      void main() {
        float alpha = texture2D(billow, gl_PointCoord).a * opacity;
        if (alpha < 0.014) discard;
        gl_FragColor = vec4(mix(soot, haze, life), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // Distant smoke stays readable when low terrain is fully lost to haze.
        #if defined(USE_FOG) && !defined(FOG_EXP2)
          float hazeMix = smoothstep(fogNear, mix(255.0, fogFar, plumeStorm), vFogDepth);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, hazeMix);
        #endif
      }
    `,
  });
  material.uniforms.billow.value = texture;
  const plume = new THREE.Points(geometry, material);
  plume.name = 'Walker 17 smoke plume';
  const viewport = new THREE.Vector4();
  plume.position.copy(wreck.position);
  plume.onBeforeRender = renderer => {
    material.uniforms.plumeViewport.value = renderer.getCurrentViewport(viewport).w;
  };
  return plume;
}

export function createWreck(model: THREE.Object3D) {
  const wreck = new THREE.Group();
  wreck.name = 'Buried survey walker';
  wreck.position.set(WRECK.x, heightAt(WRECK.x, WRECK.z), WRECK.z);
  const facing = new THREE.Group();
  facing.rotation.y = Math.PI;
  wreck.add(facing);
  const shell = new THREE.Group();
  shell.name = 'Dune-buried pressure hull';
  shell.position.y = -2.55;
  shell.rotation.set(.07, .02, .13);
  facing.add(shell);
  salvage(model, shell);
  brokenFittings(shell);
  serialPlate(shell);
  pilot(shell);
  fieldPage(shell);
  collapsedGround(wreck);
  const plume = createWreckSmoke(wreck);
  const beacon = signalLights(shell, 'Walker 17 emergency beacon', [[.29, 5.68, -1.22]],
    [1, .155, .039], .82, 2.3);
  const plateHinge = new THREE.Group();
  plateHinge.name = 'Loose canopy panel';
  plateHinge.position.set(-2.82, 3.72, -1.13);
  shell.add(plateHinge);
  const panel = batch(plateHinge);
  panel.box([.16, -.18, 0], [.32, .36, .023], '#956349', [.03, -.15, .12]);
  panel.rod([-.02, .006, .022], [.33, .006, .022], .025, '#645544');
  panel.finish('Salt-dulled panel and hinge');
  const goggles = wreck.getObjectByName('Pilot survey goggles')!;
  const glint = (goggles.getObjectByName('Pilot goggles glint') as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>);
  return {
    wreck, plume,
    update(time: number, storm: number, reduced: boolean, hour = 15.5) {
      const uniforms = plume.material.uniforms;
      uniforms.plumeSeconds.value = time % 10_000;
      uniforms.plumeStorm.value = storm;
      uniforms.plumeMotion.value = reduced ? 0 : 1;
      if (!wreck.visible) return;
      if (goggles.visible) glint.material.uniforms.intensity.value =
        reduced ? .34 : .28 + .21 * Math.sin(time * 3.4);
      const phase = (time + .32) % 5.6;
      const flash = reduced ? .47 : phase < .48
        ? 1 - THREE.MathUtils.smoothstep(phase, .30, .48) : .045;
      beacon(flash * (.23 + .77 * duskWeight(hour)) * (1 - storm * .88));
      plateHinge.rotation.y = -.12 + (reduced ? 0 :
        Math.sin(time * 8.6) * (.028 + gustAt(time) * .15 + storm * .30));
    },
  };
}
