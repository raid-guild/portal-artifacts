import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { floorGrates, grateDeck } from './interior';
import type { Voyage } from './voyage';

type Point = readonly [number, number, number];
export const caseStations = [[-.98, .64], [.94, -.651], [1.55, -.646]] as const;
const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .83, metalness: .19 });

function fittings() {
  const parts: THREE.BufferGeometry[] = [];

  function add(shape: THREE.BufferGeometry, center: Point, color: string) {
    shape.translate(...center);
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    if (geometry !== shape) shape.dispose();
    const pos = geometry.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const paint = new THREE.Color(color);
    for (let i = 0; i < pos.count; i++) {
      const wear = .79 + .21 * Math.sin(pos.getX(i) * 377 + pos.getY(i) * 179 + pos.getZ(i) * 87) ** 2;
      colors.set([paint.r * wear, paint.g * wear, paint.b * wear], i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geometry);
  }

  function box(center: Point, size: Point, color: string, angle = 0, radius = 0) {
    const geometry = radius ? new RoundedBoxGeometry(...size, 1, radius) : new THREE.BoxGeometry(...size);
    add(geometry.rotateY(angle), center, color);
  }

  function rod(a: Point, b: Point, radius: number, color: string, sides = 8) {
    const start = new THREE.Vector3(...a);
    const end = new THREE.Vector3(...b);
    const offset = end.clone().sub(start);
    const geometry = new THREE.CylinderGeometry(radius, radius, offset.length(), sides, 1);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), offset.normalize(),
    ));
    add(geometry, start.lerp(end, .5).toArray(), color);
  }

  function finish(name: string, parent: THREE.Object3D) {
    const merged = mergeGeometries(parts)!;
    parts.forEach(part => part.dispose());
    const mesh = new THREE.Mesh(merged, steel);
    mesh.name = name;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  return { add, box, rod, finish };
}

export function makeSurveyGoggles(crate: THREE.Object3D) {
  const frames = fittings();
  for (const x of [-.062, .062]) {
    frames.box([x, .211, -.014], [.109, .064, .083], '#655247', -.08, .015);
    frames.box([x, .244, -.018], [.079, .011, .049], '#7caea6', -.08, .008);
    frames.rod([x - .033, .252, -.037], [x + .022, .252, -.010], .003, '#d2daba', 5);
  }
  frames.box([0, .216, -.020], [.036, .032, .027], '#967b56', 0, .004);
  frames.rod([-.103, .198, .013], [-.099, .179, .090], .009, '#413b32');
  frames.rod([.103, .198, .013], [.099, .179, .090], .009, '#413b32');
  frames.rod([-.099, .179, .090], [.099, .179, .090], .010, '#413b32');
  const goggles = frames.finish('Survey goggles', crate);
  goggles.visible = false;
  return goggles;
}

function makeCase(model: THREE.Object3D, x: number, z: number, index: number) {
  const caseName = ['Forward red crate', 'Aft red crate', 'Tool locker'][index];
  const group = new THREE.Group();
  group.name = caseName;
  group.position.set(x, 2.66, z);
  model.add(group);
  const side = Math.sign(z);
  const body = fittings();
  body.box([0, .051, 0], [.411, .095, .398], '#863c2c', 0, .010);
  for (const sign of [-1, 1]) {
    body.box([sign * .189, .172, 0], [.034, .248, .397], '#a0412b', 0, .005);
    body.box([0, .172, sign * .178], [.372, .248, .041], '#943c29', 0, .006);
  }
  body.box([0, .126, 0], [.366, .016, .327], '#342b25');
  for (const dz of [-.139, .139]) {
    body.box([0, .140, dz], [.363, .017, .026], '#776052');
  }
  for (const dx of [-.145, .145]) {
    body.box([dx, .216, -side * .209], [.043, .099, .025], '#524137', 0, .004);
    body.box([dx, .251, -side * .224], [.028, .049, .010], '#b58f66', 0, .003);
    body.rod([dx, .288, side * .197], [dx + .061, .288, side * .197], .012, '#b09872');
  }
  body.rod([-.06, .177, -side * .227], [.06, .177, -side * .227], .012, '#302724');
  for (const dx of [-.06, .06]) {
    body.rod([dx, .177, -side * .196], [dx, .177, -side * .227], .010, '#47362e');
  }
  body.finish(caseName + ' · chipped red enamel', group);

  const tools = fittings();
  tools.box([0, .155, .061], [.23, .017, .024], '#a09987', .24, .005);
  tools.add(new THREE.TorusGeometry(.031, .008, 5, 10).rotateX(Math.PI / 2), [.129, .157, .026], '#a29b90');
  tools.add(new THREE.TorusGeometry(.029, .008, 5, 10, 4.2).rotateX(Math.PI / 2).rotateY(.4),
    [-.132, .157, .091], '#a29b90');
  tools.rod([-.058, .162, -.033], [.13, .162, -.070], .0095, '#8b8172');
  tools.rod([-.145, .162, -.016], [-.051, .162, -.034], .018, '#764331', 9);
  tools.box([.057, .183, -.117], [.145, .043, .054], '#a89a79', -.25, .012);
  const loose = tools.finish(caseName + ' · spanner, screwdriver and cloth', group);
  loose.visible = false;

  const hinge = new THREE.Group();
  hinge.position.set(0, .291, side * .197);
  group.add(hinge);
  const lid = fittings();
  lid.box([0, .021, -side * .197], [.432, .051, .410], '#a74c36', 0, .010);
  lid.box([0, -.009, -side * .196], [.382, .016, .355], '#724936', 0, .005);
  for (const dx of [-.155, .155]) {
    lid.box([dx, .048, -side * .197], [.036, .007, .373], '#93503c');
  }
  lid.box([.035, .050, -side * .197], [.115, .007, .050], '#d1aa75', 0, .002);
  lid.finish(caseName + ' · hinged lid', hinge);
  return { group, hinge, loose, side, open: false, angle: 0 };
}

function makeCamBay(model: THREE.Object3D) {
  const recess = new THREE.Group();
  recess.name = 'Aft engine inspection bay';
  recess.position.set(2.311, 3.012, .052);
  model.add(recess);

  const casing = fittings();
  casing.box([.136, 0, 0], [.026, .348, .647], '#322823');
  for (const y of [-.164, .164]) casing.box([.057, y, 0], [.159, .031, .644], '#766052');
  for (const z of [-.308, .308]) casing.box([.057, 0, z], [.159, .333, .045], '#726054');
  for (const z of [-.26, 0, .26]) {
    casing.rod([.083, -.12, z], [.083, .124, z], .021, '#9b7151');
    casing.box([.060, -.137, z], [.138, .037, .12], '#715442');
  }
  casing.rod([-.01, .116, -.277], [-.01, .116, .277], .018, '#80553a');
  casing.finish('Inspection bay · gasket, pipes and bearing seats', recess);

  const rotor = new THREE.Group();
  rotor.name = 'Working camshaft';
  rotor.position.set(-.012, -.005, 0);
  recess.add(rotor);
  const cam = fittings();
  cam.rod([0, 0, -.288], [0, 0, .288], .022, '#8c8072', 12);
  for (const z of [-.251, .251]) {
    cam.add(new THREE.CylinderGeometry(.050, .050, .044, 12).rotateX(Math.PI / 2), [0, 0, z], '#b39a7c');
  }
  for (const [i, z] of [-.196, -.091, .015, .126, .202].entries()) {
    const lobe = new THREE.CylinderGeometry(.040, .040, .028, 12).rotateX(Math.PI / 2);
    lobe.scale(1.52, 1, 1);
    const angle = i * 1.69;
    lobe.rotateZ(angle);
    cam.add(lobe, [.022 * Math.cos(angle), .022 * Math.sin(angle), z], i % 2 ? '#ad9578' : '#746b65');
    cam.rod([0, 0, z - .023], [0, 0, z + .024], .029, '#5b5954', 10);
  }
  const sprocket = new THREE.CylinderGeometry(.082, .082, .021, 16).rotateX(Math.PI / 2);
  cam.add(sprocket, [0, 0, -.279], '#574e47');
  for (let j = 0; j < 12; j++) {
    const angle = j * Math.PI / 6;
    cam.add(new THREE.BoxGeometry(.023, .018, .026).rotateZ(angle),
      [.076 * Math.cos(angle), .076 * Math.sin(angle), -.279], '#a18365');
  }
  cam.finish('Five cam lobes and toothed timing sprocket', rotor);
  recess.visible = false;
  return { recess, rotor };
}

function populateCircuit(bay: ReturnType<typeof fittings>) {
  const boardY = -.108;
  const copper = '#cba26c';
  bay.box([0, boardY - .006, 0], [.397, .012, .384], '#33716b', 0, .008);
  // Split the traces into short runs so they stay legible at standing height.
  for (let i = 0; i < 7; i++) {
    const x = -.151 + i * .044;
    const bend = .088 + i * .009;
    for (const side of [-1, 1]) {
      bay.box([x, boardY + .001, side * (.039 + bend) / 2], [.004, .002, bend - .039], copper);
      bay.box([x + .014, boardY + .001, side * bend], [.031, .002, .004], copper);
      bay.box([x + .027, boardY + .003, side * bend], [.011, .006, .014], '#d6b17b');
    }
  }
  bay.box([-.021, boardY + .012, 0], [.145, .024, .093], '#282d2b', 0, .005);
  bay.box([-.021, boardY + .025, -.011], [.072, .002, .009], '#7b8781');
  for (let i = 0; i < 9; i++) {
    const x = -.08 + i * .015;
    for (const side of [-1, 1]) bay.box([x, boardY + .006, side * .051], [.006, .007, .026], copper);
  }
  for (const x of [-.161, .151]) {
    for (const z of [-.153, .153]) {
      bay.rod([x, boardY - .022, z], [x, boardY + .006, z], .011, '#c8a987');
      bay.box([x, boardY + .006, z], [.014, .002, .003], '#423730', .62);
    }
  }
  for (const [x, z, height] of [[-.115, .117, .041], [-.088, .135, .027], [.089, -.118, .035]]) {
    bay.rod([x, boardY, z], [x, boardY + height, z], .012, '#566e78');
    bay.rod([x, boardY + height, z], [x, boardY + height + .003, z], .011, '#b3bdb0');
  }
  bay.box([.142, boardY + .016, .018], [.046, .032, .062], '#c3b09a', 0, .003);
  bay.box([.117, boardY + .017, .018], [.004, .019, .049], '#291f19');
  for (let i = 0; i < 5; i++) bay.box([.114, boardY + .013, i * .009], [.014, .004, .004], copper);
  bay.box([-.13, boardY + .006, -.045], [.022, .011, .048], '#b67449');
  bay.box([.096, boardY + .006, .078], [.047, .011, .024], '#98664d');
}

function populateWiring(bay: ReturnType<typeof fittings>) {
  const jackets = ['#a64f36', '#c79a53', '#3f7786', '#756952', '#3f4544',
    '#a9845c', '#647353', '#4f5150', '#a85d53', '#a4aba1'];
  for (let i = 0; i < jackets.length; i++) {
    const entry = (i - 4.5) * .027;
    const exit = ((i * 7) % 10 - 4.5) * .029;
    const rise = -.098 + (i % 4) * .014;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-.252, -.096, entry),
      new THREE.Vector3(-.157, rise, entry * 1.28 + .062),
      new THREE.Vector3(-.052 + (i % 3) * .031, rise + .01, Math.sin(i * 2.11) * .156),
      new THREE.Vector3(.071 + (i % 4) * .027, rise, Math.cos(i * 1.67) * .139),
      new THREE.Vector3(.192, -.088 + (i % 2) * .021, exit - .031),
      new THREE.Vector3(.249, -.103, exit),
    ]);
    bay.add(new THREE.TubeGeometry(curve, 18, i % 3 === 0 ? .012 : .007, 6), [0, 0, 0], jackets[i]);
  }
  for (const x of [-.252, .252]) {
    bay.box([x, -.109, 0], [.058, .048, .303], '#575047', 0, .006);
    for (let i = 0; i < 10; i++) {
      const z = (i - 4.5) * .027;
      bay.box([x, -.083, z], [.026, .006, .016], '#a58e6f');
      bay.box([x, -.079, z], [.014, .002, .003], '#453b31', .5);
    }
  }
  bay.box([-.11, -.116, -.173], [.131, .034, .047], '#55423a', -.29);
  bay.box([.135, -.115, .171], [.074, .038, .067], '#6c4a38', .18);
}

function makeGrate(model: THREE.Object3D, { x, length, travel }: typeof floorGrates[number]) {
  const { y, z, width, rim } = grateDeck;
  const forward = x < 0;
  const cover = new THREE.Group();
  const recess = new THREE.Group();
  cover.name = forward ? 'Forward floor grate' : 'Aft floor grate';
  recess.name = forward ? 'Circuit board bay' : 'Wiring bay';
  cover.position.set(x, y, z);
  recess.position.copy(cover.position);
  model.add(cover, recess);
  const grille = fittings();
  grille.box([0, .014, 0], [length, .013, width], '#342e2b');
  for (let i = 0; i < 8; i++) {
    const rib = ((i + .5) / 8 - .5) * length;
    grille.box([rib, .021, 0], [.023, .013, .516], '#74675d');
  }
  grille.box([0, .025, .28], [length - .015, .006, .026], '#ab8360');
  grille.finish('Ribbed grate and brass grip', cover);

  const tray = fittings();
  const wall = '#5d5142';
  tray.box([0, -.153, 0], [length, .020, width], '#443831');
  for (const side of [-1, 1]) {
    const railX = side * (length / 2 - rim);
    const railZ = side * (width / 2 - rim);
    tray.box([railX, -.079, 0], [.021, .144, width], wall);
    tray.box([0, -.079, railZ], [length - rim * 2, .144, .021], wall);
    tray.box([railX + side * .006, .003, 0], [.025, .011, width], '#786451');
    tray.box([0, .003, railZ + side * .006], [length - rim * 2, .011, .025], '#786451');
    for (const end of [-1, 1]) {
      tray.rod([railX + side * .006, .008, end * .221],
        [railX + side * .006, .012, end * .221], .007, '#ac9478', 6);
    }
  }
  if (forward) populateCircuit(tray);
  else populateWiring(tray);
  tray.finish(forward ? 'Control circuit, solder traces and sockets' : 'Crossed harness and terminal blocks', recess);
  return { x, length, travel, cover, open: false, slide: 0 };
}

function makeStrap(model: THREE.Object3D) {
  const pivot = new THREE.Group();
  pivot.name = 'Hanging leather hand strap';
  pivot.position.set(.71, 4.365, .35);
  model.add(pivot);
  const belt = fittings();
  belt.box([0, -.10, 0], [.061, .201, .017], '#594436', -.11, .004);
  belt.box([0, -.105, .013], [.044, .052, .012], '#9d8263', 0, .003);
  belt.add(new THREE.TorusGeometry(.081, .013, 6, 14).scale(.83, 1.06, 1),
    [0, -.250, 0], '#4b3c33');
  for (const dx of [-.020, .020]) belt.box([dx, -.188, .011], [.003, .037, .003], '#c9a178');
  belt.finish('Leather strap and iron loop', pivot);
  return pivot;
}

export function createDeckLife(model: THREE.Object3D, grateSound?: (open: boolean, aft: boolean) => void) {
  const cover = model.getObjectByName('Loose aft service cover')!;
  const cases = caseStations.map(([x, z], i) => makeCase(model, x, z, i));
  const grates = floorGrates.map(station => makeGrate(model, station));
  const { recess, rotor } = makeCamBay(model);
  const strap = makeStrap(model);
  let service = false;
  let lidAngle = 0;

  return {
    cases,
    grates,
    get gratesMoving() {
      return grates.some(grate => grate.slide !== (grate.open ? grate.travel : 0));
    },
    openService(open: boolean) {
      service = open;
      cover.userData.open = true;
      if (open) recess.visible = true;
    },
    update({ dt, time, drive, throttle, grade, phase, reduced }: Voyage) {
      const ease = reduced ? 1 : 1 - Math.exp(-Math.max(.016, Math.min(dt, .15)) * 14);
      for (const grate of grates) {
        const target = grate.open ? grate.travel : 0;
        if (grate.slide === target) continue;
        grate.slide = THREE.MathUtils.lerp(grate.slide, target, ease);
        if (Math.abs(grate.slide - target) < .001) grate.slide = target;
        grate.cover.position.x = grate.x + grate.slide;
        if (grate.slide === 0) grateSound?.(false, grate.x > 0);
      }
      for (const item of cases) {
        const target = item.open ? item.side * 1.79 : 0;
        item.angle = THREE.MathUtils.lerp(item.angle, target, ease);
        item.hinge.rotation.x = item.angle;
        item.loose.visible = Math.abs(item.angle) > .18;
        if (__GAME__) item.group.userData.lidOpen = item.loose.visible;
      }
      if (cover.userData.open) {
        lidAngle = THREE.MathUtils.lerp(lidAngle, service ? -1.83 : 0, ease);
        cover.rotation.y = lidAngle;
        recess.visible = Math.abs(lidAngle) > .36;
        if (!service && Math.abs(lidAngle) < .004) {
          lidAngle = cover.rotation.y = 0;
          cover.userData.open = false;
        }
      }
      if (recess.visible && drive !== 'parked' && !reduced) {
        rotor.rotation.z = (rotor.rotation.z + Math.min(dt, .16) * (11 + throttle * 28)) % (2 * Math.PI);
      }
      const excited = !reduced && drive !== 'parked';
      const swayX = excited ? Math.sin(phase * Math.PI * 4 + time * 1.75) * .12 : 0;
      const swayZ = excited ? Math.sin(phase * Math.PI * 2 + .8) * .25 - grade * .95 : 0;
      strap.rotation.x = THREE.MathUtils.lerp(strap.rotation.x, swayX, ease);
      strap.rotation.z = THREE.MathUtils.lerp(strap.rotation.z, swayZ, ease);
    },
  };
}
