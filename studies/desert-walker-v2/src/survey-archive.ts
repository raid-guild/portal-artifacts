import * as THREE from 'three';
import { sites } from './chapter';
import { colonyPrint } from './colony-print';
import type { LandmarkKit } from './landmarks';

const fadedTeal = '#739c91';
const darkTeal = '#526c62';
const chippedTeal = '#839989';
const burntOrange = '#9c6146';

export function archive(parent: THREE.Object3D, kit: LandmarkKit) {
  const { batch, xyz, atGround, place, plate, clipboard, openWorkbench, serviceYard, steel, iron, oxide, cream, bronze } = kit;
  const shell = batch(parent, 'Riveted cartography office, open doorway and broken blinds');
  shell.box(0, -.055, -1.21, 7.23, .26, 4.83, '#ae9278');
  shell.box(0, 2.61, -1.29, 7.16, .17, 4.83, darkTeal);
  shell.box(0, 2.75, -1.35, 7.0, .105, 4.63, '#b09874');
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 9; col++) {
      const tile = ['#ab927a', '#b09c81', '#b29a82', '#9b8974'][(col * 13 + row * 7 + row * col) % 4];
      shell.box(-3.024 + col * .754, .073, -3.143 + row * .735, .748, .008, .727, tile);
    }
  }
  const panels = [fadedTeal, chippedTeal, '#7d9a96', '#8c9c87'];
  for (let i = 0; i < 16; i++) {
    const x = -3.263 + i * .435;
    shell.box(x, 1.298, -3.541, .432, 2.45, .18, panels[i % panels.length]);
    shell.box(x - .204, 1.3, -3.437, .029, 2.44, .029, darkTeal);
    for (const y of [.27, 1.2, 2.34]) shell.box(x - .204, y, -3.406, .031, .033, .019, burntOrange);
    shell.box(x, 2.805, -1.35, .088, .033, 4.8, darkTeal);
  }
  shell.box(3.44, 1.30, -1.22, .18, 2.46, 4.65, fadedTeal);
  for (let i = 0; i < 10; i++) {
    const z = -3.49 + i * .50;
    shell.box(3.543, 1.286, z, .053, 2.36, .079, i % 2 ? chippedTeal : darkTeal);
    for (const y of [.214, 1.29, 2.36]) shell.box(3.581, y, z, .029, .045, .047, oxide);
  }
  for (const y of [.31, 2.28]) shell.box(3.546, y, -1.226, .062, .076, 4.51, burntOrange);
  shell.box(-3.44, .54, -1.22, .18, .94, 4.65, fadedTeal);
  shell.box(-3.44, 2.413, -1.22, .18, .255, 4.65, chippedTeal);
  for (const [z, span] of [[-3.148, .78], [.005, 2.2]]) {
    shell.box(-3.44, 1.64, z, .18, 1.3, span, fadedTeal);
  }
  for (const [x, w] of [[-2.65, 1.74], [1.995, 3.07]]) {
    shell.box(x, 1.292, 1.04, w, 2.445, .19, fadedTeal);
    shell.box(x, .191, 1.153, w, .212, .036, darkTeal);
  }
  for (const [x, h] of [[-3.49, 2.46], [-1.81, 2.31], [.49, 2.31], [3.49, 2.46]]) {
    shell.box(x, h / 2 + .075, 1.09, .074, h, .226, oxide);
    for (const y of [.24, .845, 1.445, 2.082]) shell.box(x, y, 1.216, .044, .047, .038, iron);
  }
  shell.box(-.66, 2.431, 1.04, 2.27, .166, .188, fadedTeal);
  shell.box(-.66, 2.329, 1.046, 2.276, .047, .22, oxide);
  shell.box(-.66, .067, 1.13, 2.24, .09, .31, bronze);
  shell.box(.74, 1.171, 1.21, .39, 2.16, .106, darkTeal, -.085);
  for (let i = 0; i < 5; i++) {
    const x = -2.28 + .218 * i;
    const z = .86 + .113 * Math.sin(i * 2.4);
    shell.box(x, atGround(sites.archive, x, z) + .03, z, .193, .054, .512, oxide, i * .092);
  }
  for (const y of [1.006, 2.288]) shell.box(-3.435, y, -1.936, .306, .047, 1.685, oxide);
  for (const z of [-2.76, -1.096]) shell.box(-3.435, 1.622, z, .253, 1.29, .087, darkTeal);
  for (const z of [-2.64, -1.923, -1.231]) {
    shell.tube(xyz(-3.305, .876, z), xyz(-3.305, 2.28, z + .022), .008, '#4b3828', .008, 5);
  }
  for (let i = 0; i < 10; i++) {
    const y = 2.22 - .117 * i;
    const length = i === 7 ? 1.01 : i === 8 ? .79 : 1.635;
    shell.shape(new THREE.BoxGeometry(.115, .026, length)
      .rotateX(i === 8 ? -.18 : i === 5 ? .086 : 0).rotateZ(.29 + i % 3 * .1)
      .translate(-3.335, y, -2.761 + length / 2), i % 3 ? '#a58361' : '#b79b71');
  }
  for (let i = 0; i < 13; i++) {
    const z = -3.42 + i * .353;
    shell.box(0, 2.49, z, 6.813, .09, .061, i % 4 === 0 ? bronze : steel);
  }
  for (const x of [-3.36, 0, 3.36]) shell.box(x, 2.455, -1.226, .085, .164, 4.47, oxide);
  const mast = (base: number, y: number) => base * (10.9 - y) / 8.03;
  for (const x of [-2.70, 2.70]) {
    for (const z of [-2.65, -.75]) {
      shell.box(x, 2.91, z, .73, .18, .69, oxide);
      shell.tube(xyz(x, 2.94, z), xyz(x * .115, 10.9, -1.7 + (z + 1.7) * .21), .09, steel, .055, 6);
    }
  }
  for (const y of [3.25, 5.45, 7.62, 9.35]) {
    const r = mast(2.76, y) + .22;
    const half = .32 + r * .23;
    for (const z of [-1.7 + half, -1.7 - half]) shell.box(0, y, z, r * 2, .071, .065, iron);
    for (const x of [-r, r]) shell.box(x, y, -1.7, .065, .07, half * 2, iron);
    if (y < 8) {
      const high = y + 1.95;
      for (const sign of [-1, 1]) shell.tube(
        xyz(-sign * r, y, -1.7 + half), xyz(sign * (mast(2.7, high) + .21), high, -1.7 + half * .76),
        .038, bronze, .036, 5,
      );
    }
  }
  shell.box(0, 10.9, -1.7, .84, .18, .67, iron);
  shell.finish();

  plate(parent, 'Archive stencil', ['ARCHIVE', 'SURFACE SURVEY'], 1.99, 2.102, 1.152, 1.98, .45);
  serviceYard(parent, 'archive');
  dressOffice(parent, kit);
  const setSunlight = archiveSunlight(parent);

  const lens = place(parent, 'Archive slow survey reflector', new THREE.BoxGeometry(.53, 2.15, .139), '#a9a185', 0, 10.06, -1.69);
  lens.material.metalness = .72;
  lens.material.roughness = .16;
  lens.rotation.x = -.1;
  lens.userData.setSunlight = setSunlight;
  const reflector = batch(lens, 'Segmented reflector backing and hinge');
  for (const y of [-1.04, -.52, 0, .52, 1.04]) reflector.box(0, y, -.073, .565, .061, .044, oxide);
  for (const x of [-.282, .282]) reflector.box(x, 0, -.056, .052, 2.17, .038, iron);
  reflector.finish();
  place(parent, 'Archive snapped marker', new THREE.BoxGeometry(.08, .56, .082), oxide, -3, .32, 2.05).rotation.z = .37;
  const level = openWorkbench(parent, sites.archive, .82, 2.18, 2.1);
  clipboard(parent, 'archive', .56, level, 2.14);
  const foil = place(parent, 'Field sample archive', new THREE.IcosahedronGeometry(.105, 1), '#d5ccc1', 1.40, level + .07, 2.21);
  foil.scale.set(1.5, .46, 1);
  foil.rotation.set(.32, -.2, -.4);
  foil.material.metalness = .61;
  return lens;
}

function dressOffice(parent: THREE.Object3D, kit: LandmarkKit) {
  const { batch, xyz, iron, oxide, cream, bronze, paper, steel } = kit;
  const fittings = batch(parent, 'Filing cabinet, dust-covered drafting desk and survey instruments');
  const oak = '#6c4a37';
  const seat = '#8d493b';
  const deskX = -1.685;
  const deskZ = -2.59;
  fittings.box(deskX, .845, deskZ, 2.99, .117, 1.2, oak);
  fittings.box(deskX, .859, deskZ + .596, 3.01, .103, .031, '#a47a55');
  for (const x of [-2.89, -.449]) {
    fittings.box(x, .445, deskZ, .44, .74, 1.023, darkTeal);
    for (const y of [.303, .502, .674]) {
      fittings.box(x, y, deskZ + .528, .41, .153, .045, chippedTeal);
      fittings.box(x, y, deskZ + .575, .121, .042, .065, oxide);
    }
  }
  const cabinetX = 2.18;
  const cabinetZ = -3.079;
  fittings.box(cabinetX, .459, cabinetZ, 2.14, .767, .667, darkTeal);
  fittings.box(cabinetX, .861, cabinetZ, 2.18, .067, .69, chippedTeal);
  for (const x of [1.194, 3.166]) fittings.box(x, .071, cabinetZ, .13, .121, .468, oxide);
  for (let i = 0; i < 5; i++) {
    const y = .212 + i * .137;
    const travel = i === 2 ? .19 : i === 3 ? .105 : 0;
    const z = cabinetZ + .342 + travel;
    fittings.box(cabinetX, y, z, 2.09, .122, .045, i % 2 ? fadedTeal : chippedTeal);
    for (const x of [cabinetX - .67, cabinetX + .67]) {
      fittings.box(x, y + .008, z + .028, .117, .06, .021, oxide);
      fittings.box(x, y + .008, z + .041, .084, .038, .009, cream);
    }
    fittings.box(cabinetX, y - .008, z + .053, .264, .035, .062, bronze);
    if (!travel) continue;
    for (const x of [1.165, 3.196]) fittings.box(x, y, z - travel / 2, .032, .119, travel, darkTeal);
    fittings.box(cabinetX, y - .042, z - travel / 2, 2.06, .026, travel, darkTeal);
    fittings.box(cabinetX - .303 * i, y + .038, z - .034, .54, .023, .213, paper, i * .054);
    fittings.shape(new THREE.BoxGeometry(.29, .011, .275).rotateX(-.23).rotateY(i * .082)
      .translate(cabinetX + .43 * (i - 2), y + .042, z + .043), '#dac19a');
  }

  const chairX = -1.636;
  const chairZ = -1.23;
  const chairYaw = -.19;
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * .4;
    const x = chairX + Math.sin(angle) * .397;
    const z = chairZ + Math.cos(angle) * .397;
    fittings.tube(xyz(chairX, .227, chairZ), xyz(x, .159, z), .052, steel, .038, 6);
    fittings.shape(new THREE.CylinderGeometry(.049, .049, .043, 7).rotateX(Math.PI * .5).rotateY(angle)
      .translate(x, .134, z), iron);
  }
  fittings.tube(xyz(chairX, .189, chairZ), xyz(chairX, .519, chairZ), .063, bronze, .055, 9);
  fittings.shape(new THREE.SphereGeometry(1, 14, 9).scale(.436, .089, .371)
    .rotateY(chairYaw).translate(chairX, .575, chairZ), seat);
  fittings.shape(new THREE.SphereGeometry(1, 14, 10).scale(.361, .353, .069)
    .rotateX(.19).rotateY(chairYaw).translate(chairX - .067, .987, chairZ + .325), seat);
  fittings.tube(xyz(chairX, .412, chairZ), xyz(chairX - .063, .963, chairZ + .39), .046, bronze, .035, 6);
  for (const x of [chairX - .353, chairX + .353]) {
    fittings.tube(xyz(x, .52, chairZ + .084), xyz(x, .759, chairZ + .095), .031, steel, .03, 6);
    fittings.box(x, .776, chairZ + .036, .125, .065, .335, oak, chairYaw);
  }
  for (let i = 0; i < 10; i++) {
    const x = chairX - .24 + .048 * i;
    fittings.box(x, .618, chairZ + .302 - .065 * (i - 5) ** 2 / 25, .025, .015, .009, '#c09a70', chairYaw);
  }

  const crtX = -2.72;
  const crtZ = -2.868;
  fittings.shape(new THREE.BoxGeometry(.577, .541, .485).rotateX(-.095).translate(crtX, 1.175, crtZ), '#53453a');
  fittings.shape(new THREE.BoxGeometry(.451, .356, .047).rotateX(-.095).translate(crtX, 1.209, crtZ + .252), iron);
  fittings.shape(new THREE.SphereGeometry(1, 12, 8).scale(.197, .152, .033).rotateX(-.095)
    .translate(crtX, 1.215, crtZ + .274), '#3d524c');
  for (let i = 0; i < 8; i++) fittings.box(crtX - .29, 1.29 - i * .026, crtZ - .076, .012, .009, .167, iron);
  fittings.shape(new THREE.BoxGeometry(.523, .067, .205).rotateX(.15).translate(crtX, .939, crtZ + .34), darkTeal);
  for (let col = 0; col < 11; col++) {
    for (let row = 0; row < 3; row++) fittings.box(crtX - .199 + col * .04, .974 + row * .006,
      crtZ + .396 - row * .047, .028, .013, .029, col % 7 ? '#aa9272' : oxide);
  }

  const fanX = -1.895;
  const fanZ = -2.916;
  const fanY = 1.288;
  fittings.tube(xyz(fanX, .905, fanZ), xyz(fanX, .953, fanZ), .164, fadedTeal, .137, 12);
  fittings.tube(xyz(fanX, .953, fanZ), xyz(fanX, fanY, fanZ + .056), .044, chippedTeal, .029, 8);
  for (const r of [.092, .157, .226, .274]) {
    fittings.shape(new THREE.TorusGeometry(r, .0062, 5, 26).translate(fanX, fanY, fanZ + .101), '#a07f58');
  }
  fittings.shape(new THREE.TorusGeometry(.274, .01, 5, 26).translate(fanX, fanY, fanZ + .058), bronze);
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    fittings.tube(xyz(fanX + Math.sin(angle) * .055, fanY + Math.cos(angle) * .055, fanZ + .12),
      xyz(fanX + Math.sin(angle + .1) * .274, fanY + Math.cos(angle + .1) * .274, fanZ + .097), .005, bronze, .004, 5);
  }
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3;
    fittings.shape(new THREE.SphereGeometry(1, 8, 6).scale(.065, .093, .024)
      .rotateY(.36).translate(.017, .132, .006).rotateZ(angle)
      .translate(fanX, fanY, fanZ + .05), '#594b3d');
  }
  fittings.tube(xyz(fanX, fanY, fanZ + .025), xyz(fanX, fanY, fanZ + .137), .063, fadedTeal, .058, 10);

  const mugX = -.53;
  const mugZ = -2.46;
  fittings.tube(xyz(mugX, .91, mugZ), xyz(mugX, 1.031, mugZ), .052, cream, .061, 11);
  fittings.tube(xyz(mugX, 1.032, mugZ), xyz(mugX, 1.036, mugZ), .054, '#372a1e', .055, 11);
  fittings.shape(new THREE.TorusGeometry(.041, .0077, 6, 12).translate(mugX + .069, .979, mugZ), cream);
  for (let i = 0; i < 6; i++) fittings.box(mugX + .044 * Math.sin(i * 4), .93 + i * .013,
    mugZ + .057, .013 + i * .001, .009, .004, oxide, i * .81);

  for (const [x, z, count] of [[-2.62, -2.187, 4], [1.5, -3.03, 3], [2.84, -3.05, 5]]) {
    for (let i = 0; i < count; i++) {
      fittings.box(x, .908 + i * .028, z, .38 - i * .013, .025, .237, i % 2 ? paper : '#715342', i * .074);
    }
  }
  for (const z of [-3.184, -3.011, -2.929]) {
    fittings.tube(xyz(2.67, .996, z), xyz(3.15, 1.002, z - .016), .033, paper, .036, 9);
    fittings.tube(xyz(2.7, .996, z), xyz(2.713, .997, z), .037, oxide, .038, 8);
  }
  fittings.box(2.287, .978, -3.036, .572, .145, .342, fadedTeal, -.064);
  fittings.box(2.287, 1.046, -3.036, .571, .029, .346, steel, -.064);
  fittings.box(2.287, .971, -2.859, .127, .092, .044, bronze, -.064);

  fittings.shape(new THREE.BoxGeometry(1.013, .056, .791).rotateX(.15).rotateY(-.13)
    .translate(-1.235, .949, -2.43), '#9d7854');
  fittings.tube(xyz(-1.14, .984, -2.31), xyz(-1.299, .967, -2.096), .012, bronze, .009, 6);
  fittings.tube(xyz(-1.14, .984, -2.31), xyz(-.972, .967, -2.104), .012, bronze, .009, 6);
  fittings.shape(new THREE.TorusGeometry(.031, .011, 5, 10).rotateX(-Math.PI / 2).translate(-1.14, .992, -2.31), bronze);

  fittings.tube(xyz(-1.713, 2.341, -3.344), xyz(-.42, 2.341, -3.344), .042, '#b38a55', .042, 10);
  for (const x of [-1.71, -.43]) {
    fittings.shape(new THREE.TorusGeometry(.071, .011, 6, 11).rotateY(Math.PI / 2).translate(x, 2.343, -3.344), iron);
    fittings.box(x, 2.363, -3.379, .124, .097, .092, oxide);
  }
  for (let i = 0; i < 27; i++) {
    const x = 1.78 + Math.sin(i * 1.618) * (1.25 - .021 * i);
    const z = -.19 + Math.cos(i * 1.415) * 1.54;
    fittings.shape(new THREE.SphereGeometry(1, 8, 5).scale(.41 + i % 4 * .13, .045 + i % 3 * .02, .3 + i % 5 * .072)
      .rotateY(.39 * i).translate(x, .067, z), i % 4 ? '#c2a181' : '#b39071');
  }
  for (const [kind, x, width, h] of [
    ['marked', -2.405, 1.292, 1.471], ['clean', -.983, 1.292, 1.471], ['harvest', 1.795, .967, 1.402],
  ] as const) {
    const print = colonyPrint(kind, width, h);
    print.position.set(x, 1.548, -3.388);
    parent.add(print);
    for (const dx of [-1, 1]) {
      for (const dy of [-1, 1]) fittings.box(x + dx * (width * .5 - .031), 1.548 + dy * (h * .5 - .038),
        -3.38, .022, .023, .021, bronze);
    }
  }
  const draftingMap = colonyPrint('clean', .934, .749);
  draftingMap.rotation.set(-Math.PI / 2 + .151, 0, -.13, 'YXZ');
  draftingMap.position.set(-1.235, .981, -2.43);
  parent.add(draftingMap);
  fittings.finish();
}

// Draw the broad window spill in two batches so it stays visible at low
// shadow settings. The archive's day/night cycle controls both opacities.
function archiveSunlight(parent: THREE.Object3D) {
  const surfaces: number[] = [];
  const shafts: number[] = [];
  const shaftTint: number[] = [];
  const windowX = -3.331;
  const wallZ = -3.376;
  const floorY = .081;
  const direction = new THREE.Vector3(1, -.39, -.52);
  const toSurface = (point: THREE.Vector3) => {
    const time = Math.min((point.y - floorY) / -direction.y, (point.z - wallZ) / -direction.z);
    return point.clone().addScaledVector(direction, time);
  };
  for (let i = 0; i < 10; i++) {
    const y = 2.196 - .117 * i;
    const span = i < 8 ? .069 : .093;
    const corners = [
      new THREE.Vector3(windowX, y, -2.74), new THREE.Vector3(windowX, y, -1.13),
      new THREE.Vector3(windowX, y - span, -2.74), new THREE.Vector3(windowX, y - span, -1.13),
    ];
    const wallDistance = .52 * (y - floorY) / .39 + wallZ;
    for (const [near, far, wall] of [[-2.74, Math.min(-1.13, wallDistance - .066), 1],
      [Math.max(-2.74, wallDistance), -1.13, 0]]) {
      if (far <= near) continue;
      const lit = [
        toSurface(new THREE.Vector3(windowX, y, near)), toSurface(new THREE.Vector3(windowX, y, far)),
        toSurface(new THREE.Vector3(windowX, y - span, near)), toSurface(new THREE.Vector3(windowX, y - span, far)),
      ];
      // Split at the floor/wall junction so no lit quad stretches across the room.
      for (const j of [0, 1, 2, 2, 1, 3]) {
        const point = lit[j];
        if (wall) point.z = wallZ;
        else point.y = floorY;
        surfaces.push(point.x, point.y, point.z);
      }
    }
    const lit = corners.map(toSurface);
    for (const j of [0, 1, 4, 4, 1, 5, 2, 3, 6, 6, 3, 7]) {
      const point = j < 4 ? corners[j] : lit[j - 4];
      shafts.push(point.x, point.y, point.z);
      shaftTint.push(1, .62, .29, j < 4 ? .24 : .01);
    }
  }
  const makeSpill = (name: string, points: number[], tint?: number[]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    if (tint) geometry.setAttribute('color', new THREE.Float32BufferAttribute(tint, 4));
    const material = new THREE.MeshBasicMaterial({
      vertexColors: !!tint, color: tint ? '#ffffff' : '#ffc78b', side: THREE.DoubleSide,
      transparent: true, depthWrite: false, opacity: tint ? .26 : .24, blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  };
  const splash = makeSpill('Warm light bands across the survey charts and floor', surfaces);
  const haze = makeSpill('Desert dust lit between the broken blinds', shafts, shaftTint);
  return (strength: number) => {
    splash.visible = haze.visible = strength > .015;
    splash.material.opacity = .24 * strength;
    haze.material.opacity = .26 * strength;
  };
}
