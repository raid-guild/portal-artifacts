import * as THREE from 'three';
import { workshop } from './camps';
import { shoreProps } from './shore';

type Point = [number, number, number];

const steel = 0x5e5850;
const iron = 0x302e2e;
const copper = 0x9b583c;
const brass = 0xba9861;
const enamel = 0x957950;
const glass = 0x4b6b70;

export function addRetrievalAirship(parent: THREE.Object3D, coast: THREE.Group) {
  const frame = workshop();
  const glows = workshop();
  const ship = new THREE.Group();
  ship.name = 'Sirocco retrieval gondola';
  ship.position.set(-7.7, 34.46, -4.6);
  ship.visible = false;
  parent.add(ship);

  // Keep the basket inside a longer, paneled gondola with a recessed bridge.
  frame.paint(new THREE.CylinderGeometry(1.28, .96, .93, 12)
    .scale(2.11, 1, 1.54).translate(0, -.36, 0), copper, .28);
  frame.paint(new THREE.CylinderGeometry(1.31, 1.32, .115, 12)
    .scale(2.11, 1, 1.54).translate(0, .09, 0), iron);
  frame.paint(new THREE.CylinderGeometry(1.23, 1.32, .14, 12)
    .scale(2.11, 1, 1.54).translate(0, .22, 0), steel);
  frame.box([0, .064, 0], [3.8, .22, 3.96], enamel);
  for (const side of [-1, 1]) {
    const z = 2.08 * side;
    frame.box([.86, .60, side * .70], [2.79, .68, 1.38], iron);
    frame.box([.88, 1.05, side * .70], [2.89, .23, 1.46], copper, .016 * side);
    frame.box([.87, .45, side * 1.41], [2.64, .24, .08], copper);
    frame.box([.9, .81, side * .67], [2.65, .52, 1.49], glass);
    for (let i = 0; i < 5; i++) {
      const x = -.38 + i * .63;
      frame.box([x, .82, side * 1.436], [.06, .55, .065], steel);
      frame.tube([x, .114, side * 1.995], [x - .08, -.59, side * 1.56], .025, brass);
      if (i < 4) {
        glows.box([x + .31, .56, side * 1.420], [.49, .10, .056], 0xffb96d);
        frame.box([x + .31, -.30, side * 1.782], [.45, .30, .04], i % 2 ? copper : enamel, -.008);
      }
    }
    frame.box([2.24, .69, side * .68], [.06, .55, 1.36], glass);
    for (const railX of [-2.25, -1.52, 1.55, 2.28]) {
      frame.tube([railX, .20, side * 1.55], [railX, .65, side * 1.69], .025, steel);
    }
    frame.line([[-2.26, .61, side * 1.55], [-1.53, .65, side * 1.70], [1.5, .65, side * 1.70],
      [2.32, .61, side * 1.58]], .025, steel);
    frame.tube([-1.68, -1, side * 1.22], [1.75, -1, side * 1.22], .057, iron);
    frame.tube([-1.55, -1, side * 1.22], [-1.43, -.47, side * 1.22], .048, iron);
    frame.tube([1.51, -1, side * 1.22], [1.34, -.54, side * 1.22], .048, iron);

    // Folded boarding ladder, motor pods and guarded propellers.
    frame.tube([-1.10, -.09, side * 1.72], [-1.10, -.09, side * 2.8], .095, steel);
    frame.tube([-1.62, -.14, side * 2.71], [-.63, -.14, side * 2.71], .31, copper, .23, 12);
    frame.torus([-1.56, -.14, side * 2.71], .60, .034, steel, Math.PI / 2);
    frame.torus([-1.73, -.14, side * 2.71], .60, .025, iron, Math.PI / 2);
    for (const spread of [-.50, .50]) {
      frame.tube([-1.73, -.14, side * 2.71], [-1.73, -.14 + spread, side * 2.71 + spread * .48], .044, iron);
      frame.tube([-1.56, -.14 + spread, side * 2.71 + spread * .48],
        [-1.73, -.14 + spread, side * 2.71 + spread * .48], .024, brass);
    }
    for (const x of [-.26, .37]) {
      frame.tube([x, .23, side * 1.84], [x, -.79, side * 1.95], .024, iron);
    }
    for (let i = 0; i < 6; i++) {
      frame.tube([-.26, .12 - .16 * i, side * (1.86 + .018 * i)],
        [.37, .12 - .16 * i, side * (1.86 + .018 * i)], .017, brass);
    }
    glows.tube([1.57, -.65, z - side * .60], [1.57, -.70, z - side * .60], .101,
      side < 0 ? 0x6bc099 : 0xff7c5e);
    frame.line([[1.38, .3, side * 1.42], [1.20, 2.1, side * 1.80], [.83, 4.8, side * 3.43]], .046, iron);
    frame.line([[-1.54, .32, side * 1.46], [-1.34, 2.4, side * 1.80], [-.72, 4.85, side * 3.44]], .046, iron);
  }
  frame.box([-.81, -.69, 0], [1.74, .32, 1.40], iron);
  for (let i = 0; i < 7; i++) frame.box([-1.46 + i * .215, -.85, 0], [.04, .060, 1.31], steel);
  frame.tube([2.08, .24, 0], [2.90, .05, 0], .086, copper);
  frame.tube([-2.11, .29, 0], [-2.11, 1.72, 0], .032, brass);
  frame.tube([-2.65, 1.44, .09], [-1.58, 1.44, .09], .021, steel);

  const mooring = workshop();
  const beacon = shoreProps.find(prop => prop.kind === 'beacon')!;
  const deckHeight = (2.64 * beacon.r) / 1.42;
  const hook: Point = [beacon.x, deckHeight, beacon.z];
  mooring.line([[-6.3, 33.85, -3.0], [-9.0, 23.7, 3.7], [-12.2, 13.7, 14.1], hook], .032, iron);
  mooring.line([[-7.07, 33.88, -3.2], [-9.53, 23.9, 3.47], [-12.61, 13.94, 13.93], hook], .022, brass);

  const wornMetal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, metalness: .14 });
  const navigationLamps = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const hull = new THREE.Mesh(frame.finish(), wornMetal);
  hull.name = 'Retrieval ship · bridge, motor pods and boarding ladder';
  ship.add(hull, new THREE.Mesh(glows.finish(), navigationLamps));
  const rigging = new THREE.Mesh(mooring.finish(), wornMetal);
  rigging.name = 'Taut mooring lines';
  rigging.visible = false;
  coast.add(rigging);

  return {
    update(distance: number) {
      ship.visible = rigging.visible = distance < 108;
    },
    setLight(darkness: number) {
      navigationLamps.color.setScalar(.32 + darkness * .78);
    },
  };
}
