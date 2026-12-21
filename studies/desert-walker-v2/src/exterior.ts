import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createGait, type GaitState } from './gait';
import { heightAt } from './terrain';

type Point = readonly [number, number, number];

const metal = {
  edge: 0x403831,
  steel: 0x918375,
  steelShade: 0x665849,
  bare: 0xb7a797,
  bolt: 0xa8977a,
  dark: 0x281e1a,
  rubber: 0x302c2a,
  rust: 0x824627,
  orange: 0xb4612e,
  fade: 0xc98343,
  cream: 0xbba681,
};

const localUp = new THREE.Vector3(0, 1, 0);
const cylinderAxis = new THREE.Vector3(0, 1, 0);
const sideAxis = new THREE.Vector3(0, 0, 1);
const toVector = (point: Point) => new THREE.Vector3(...point);

export class DetailBatch {
  private parts: THREE.BufferGeometry[] = [];

  constructor(private material: THREE.MeshStandardMaterial) {}

  add(
    geometry: THREE.BufferGeometry,
    tint: number,
    position: THREE.Vector3,
    rotation = new THREE.Quaternion(),
  ) {
    geometry.applyMatrix4(new THREE.Matrix4().compose(position, rotation, new THREE.Vector3(1, 1, 1)));
    geometry.deleteAttribute('uv');
    const color = new THREE.Color(tint);
    const colors = new Float32Array(geometry.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(geometry);
  }

  box(position: Point, size: Point, tint: number, quaternion?: THREE.Quaternion) {
    this.add(new THREE.BoxGeometry(...size), tint, toVector(position), quaternion);
  }

  cylinder(position: THREE.Vector3, axis: THREE.Vector3, radius: number, height: number, tint: number, segments = 10) {
    const rotation = new THREE.Quaternion().setFromUnitVectors(cylinderAxis, axis);
    this.add(new THREE.CylinderGeometry(radius, radius, height, segments), tint, position, rotation);
  }

  rod(from: Point, to: Point, radius: number, tint: number, sides = 8) {
    const start = toVector(from);
    const end = toVector(to);
    const chord = end.clone().sub(start);
    this.cylinder(start.lerp(end, 0.5), chord.clone().normalize(), radius, chord.length(), tint, sides);
  }

  tube(points: Point[], radius: number, tint: number, segments = 18) {
    const path = new THREE.CatmullRomCurve3(points.map(toVector), false, 'centripetal');
    this.add(new THREE.TubeGeometry(path, segments, radius, 6), tint, new THREE.Vector3());
  }

  mount(parent: THREE.Object3D, name: string) {
    const geometry = mergeGeometries(this.parts);
    this.parts.forEach((part) => part.dispose());
    this.parts = [];
    if (!geometry) throw new Error(`Could not batch Walker details: ${name}`);
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.name = name;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
}

type Surface = { point: THREE.Vector3; normal: THREE.Vector3 };

function hullSurface(model: THREE.Object3D) {
  const skins = [
    model.getObjectByName('hull_and_armor__weathered_ochre_enamel'),
    model.getObjectByName('hull_and_armor__pale_service_panels'),
  ].filter((mesh) => mesh !== undefined);
  if (skins.length !== 2) throw new Error('Walker exterior requires the original hull mesh.');
  model.updateWorldMatrix(true, true);
  const ray = new THREE.Raycaster();

  return (x: number, angle: number, depth: number): Surface => {
    const normal = new THREE.Vector3(0, Math.sin(angle), Math.cos(angle));
    const origin = model.localToWorld(new THREE.Vector3(x, 3.5, 0).addScaledVector(normal, 1.7));
    ray.set(origin, normal.clone().transformDirection(model.matrixWorld).negate());
    const hit = ray.intersectObjects(skins, false)[0];
    if (!hit) throw new Error(`Walker hull surface missing near ${x.toFixed(2)}`);
    const point = model.worldToLocal(hit.point);
    return { point: point.addScaledVector(normal, depth), normal };
  };
}

function plateRotation(normal: THREE.Vector3) {
  return new THREE.Quaternion().setFromUnitVectors(sideAxis, normal);
}

function addHullDetails(model: THREE.Object3D, material: THREE.MeshStandardMaterial) {
  const shell = new DetailBatch(material);
  const surface = hullSurface(model);
  const v = (vector: THREE.Vector3): Point => [vector.x, vector.y, vector.z];

  for (const side of [1, -1]) {
    const angle = (height: number) => side > 0 ? height : Math.PI - height;
    // These join lines run between the original, heavier rolled shell ribs.
    for (const x of [-2.42, -1.38, -0.42, 0.55, 1.53, 2.56]) {
      for (let i = 0; i <= 13; i++) {
        const { point, normal } = surface(x, angle(-1 + i * 0.169), 0.011);
        shell.cylinder(point, normal, i % 3 === 0 ? 0.026 : 0.019, 0.024, i % 3 === 0 ? metal.bolt : metal.rust, 6);
      }
    }
    for (const height of [-0.42, 0.63]) {
      for (let x = -2.29, i = 0; x < 2.67; i++, x += 0.17) {
        const { point, normal } = surface(x, angle(height), 0.012);
        shell.cylinder(point, normal, 0.017, 0.018, i % 5 ? metal.rust : metal.cream, 6);
      }
    }

    const ladderX = 2.38;
    const ladder = [-0.77, -0.55, -0.33, -0.11, 0.11, 0.33, 0.55, 0.77, 0.99];
    for (const x of [ladderX - 0.16, ladderX + 0.16]) {
      shell.tube(ladder.map((height) => v(surface(x, angle(height), 0.11).point)), 0.025, metal.steelShade);
      for (const height of [-0.62, 0.1, 0.82]) {
        shell.rod(v(surface(x, angle(height), 0.01).point), v(surface(x, angle(height), 0.11).point), 0.025, metal.edge);
      }
    }
    for (const height of ladder) {
      shell.rod(v(surface(ladderX - 0.16, angle(height), 0.116).point), v(surface(ladderX + 0.16, angle(height), 0.116).point), 0.022, metal.bolt);
    }

    // A mismatched repair plate sits below the observation windows.
    const patchX = 0.24;
    const { point, normal } = surface(patchX, angle(-0.48), 0.005);
    const rotation = plateRotation(normal);
    shell.box(v(point), [0.48, 0.22, 0.042], metal.edge, rotation);
    shell.box(v(point.clone().addScaledVector(normal, 0.026)), [0.452, 0.19, 0.038], side > 0 ? metal.fade : metal.orange, rotation);
    for (const dx of [-0.177, -0.061, 0.064, 0.181]) {
      for (const dy of [-0.068, 0.068]) {
        const offset = new THREE.Vector3(dx, dy, 0.051).applyQuaternion(rotation);
        shell.cylinder(point.clone().add(offset), normal, 0.014, 0.018, metal.steelShade, 6);
      }
    }

    // Cold-start radiator, perforated by inset slats rather than texture cutouts.
    shell.box([-0.71, 2.18, side * 0.68], [1.04, 0.34, 0.28], metal.edge);
    shell.box([-0.71, 2.18, side * 0.835], [1, 0.31, 0.055], metal.steelShade);
    shell.box([-0.76, 2.18, side * 0.872], [0.76, 0.245, 0.025], metal.dark);
    for (let i = 0; i < 7; i++) {
      const x = -1.07 + 0.102 * i;
      shell.box([x, 2.18, side * 0.897], [0.042, 0.227, 0.037], metal.bolt);
    }
    for (const x of [-1.185, -0.233]) {
      for (const y of [2.085, 2.275]) {
        shell.cylinder(new THREE.Vector3(x, y, side * 0.884), sideAxis, 0.027, 0.022, metal.bare, 6);
      }
    }
    for (const x of [0.39, 1.03, 1.61]) {
      shell.tube([
        [x - 0.18, 2.57, side * 0.92],
        [x - 0.17, 2.04, side * 0.99],
        [x + 0.06, 1.87, side * 0.98],
        [x + 0.22, 2.24, side * 0.93],
      ], 0.038, metal.rubber, 14);
      for (const [dx, y] of [[-0.18, 2.48], [0.218, 2.2]]) {
        shell.cylinder(new THREE.Vector3(x + dx, y, side * 0.93), localUp, 0.053, 0.074, metal.steel, 8);
      }
    }

    // Guard rails and roof cable loom follow the existing roof deck.
    shell.rod([-1.96, 4.88, side * 0.6], [1.99, 4.88, side * 0.6], 0.028, metal.steelShade);
    for (const x of [-1.85, -0.57, 0.79, 1.92]) {
      shell.rod([x, 4.76, side * 0.55], [x, 4.88, side * 0.6], 0.023, metal.bolt, 6);
    }
    shell.tube([
      [-1.36, 5.08, side * 0.30],
      [-1.04, 4.965, side * 0.487],
      [0.02, 4.964, side * 0.505],
      [1.02, 4.96, side * 0.51],
      [1.55, 5.10, side * 0.33],
    ], 0.035, metal.rubber);
  }

  // The crooked diesel outlet reuses the rear deck and leaves the original dish clear.
  const outletX = 2.11;
  const outletZ = -0.47;
  // The roof falls away at the shoulder under the stack. A saddle spans
  // the slope and the insulated neck joins the saddle to the pipe flange.
  const saddleTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.41);
  shell.box([outletX, 4.680, outletZ], [0.37, 0.107, 0.35], metal.edge, saddleTilt);
  shell.box([outletX, 4.732, outletZ], [0.331, 0.04, 0.304], metal.steelShade, saddleTilt);
  shell.cylinder(new THREE.Vector3(outletX, 4.81, outletZ), localUp, 0.128, 0.175, metal.rust, 12);
  shell.cylinder(new THREE.Vector3(outletX, 4.914, outletZ), localUp, 0.108, 0.095, metal.steelShade, 12);
  shell.cylinder(new THREE.Vector3(outletX, 4.98, outletZ), localUp, 0.151, 0.098, metal.edge, 12);
  for (const dx of [-0.124, 0.124]) {
    for (const dz of [-0.113, 0.113]) {
      const bolt = new THREE.Vector3(dx, 0.029, dz).applyQuaternion(saddleTilt);
      bolt.add(new THREE.Vector3(outletX, 4.732, outletZ));
      shell.cylinder(bolt, localUp.clone().applyQuaternion(saddleTilt), 0.024, 0.025, metal.bolt, 6);
    }
  }
  shell.cylinder(new THREE.Vector3(outletX, 5.26, outletZ), localUp, 0.106, 0.53, metal.steelShade);
  for (const y of [5.07, 5.45]) {
    shell.cylinder(new THREE.Vector3(outletX, y, outletZ), localUp, 0.125, 0.041, metal.steel);
  }
  shell.tube([[outletX, 5.46, outletZ], [outletX, 5.72, outletZ], [2.26, 5.84, outletZ]], 0.077, metal.bare, 12);
  const pipeEnd = new THREE.Vector3(2.28, 5.853, outletZ);
  const pipeAxis = new THREE.Vector3(0.8, 0.6, 0);
  shell.cylinder(pipeEnd, pipeAxis, 0.093, 0.06, metal.steel, 12);
  shell.cylinder(pipeEnd.clone().addScaledVector(pipeAxis, 0.032), pipeAxis, 0.063, 0.008, metal.dark, 12);
  // The headlamp housing and shell are stationary and share the same finish.
  addHeadlamps(model, shell);
  shell.mount(model, 'Walker exterior · service details');
}

function addHeadlamps(model: THREE.Object3D, housing: DetailBatch) {
  const lenses = new DetailBatch(new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: 0xffffff,
    emissive: 0xffbd75,
    emissiveIntensity: 0.18,
    roughness: 0.48,
  }));
  const forward = new THREE.Vector3(-1, 0, 0);
  for (const z of [-0.885, 0.885]) {
    housing.rod([-3.75, 3.025, z * 0.93], [-3.99, 3.015, z], 0.048, metal.edge);
    housing.cylinder(new THREE.Vector3(-3.985, 3.06, z), forward, 0.141, 0.213, metal.steelShade, 16);
    housing.cylinder(new THREE.Vector3(-4.062, 3.06, z), forward, 0.154, 0.054, metal.bolt, 18);
    housing.cylinder(new THREE.Vector3(-4.087, 3.06, z), forward, 0.131, 0.021, metal.edge, 20);
    lenses.cylinder(new THREE.Vector3(-4.102, 3.06, z), forward, 0.116, 0.022, 0xffe0aa, 20);
    for (const offset of [-0.071, -0.036, 0, 0.036, 0.071]) {
      const grooveLength = Math.sqrt(0.106 ** 2 - offset ** 2);
      lenses.box([-4.116, 3.06, z + offset], [0.007, grooveLength * 2, 0.008], 0xceac7f);
    }
  }
  lenses.mount(model, 'Walker nose · fluted headlamp lenses');
}

function addLug(batch: DetailBatch, point: THREE.Vector3, sign: number, radius: number) {
  const axis = new THREE.Vector3(0, 0, sign);
  batch.cylinder(point, axis, radius, 0.073, metal.steelShade, 12);
  batch.cylinder(point.clone().addScaledVector(axis, 0.045), axis, radius * 0.75, 0.04, metal.bare, 12);
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    const bolt = point.clone().add(new THREE.Vector3(
      Math.cos(angle) * radius * 0.69,
      Math.sin(angle) * radius * 0.69,
      0.068 * sign,
    ));
    batch.cylinder(bolt, axis, radius * 0.16, 0.023, metal.edge, 6);
  }
}

function addPlate(
  batch: DetailBatch,
  segment: THREE.Vector3,
  offset: THREE.Vector3,
  length: number,
  width: number,
  tint: number,
) {
  const rotation = new THREE.Quaternion().setFromUnitVectors(localUp, segment.clone().normalize());
  const center = segment.clone().multiplyScalar(0.5).add(offset);
  batch.add(new THREE.BoxGeometry(width, length, 0.06), metal.edge, center, rotation);
  batch.add(new THREE.BoxGeometry(width * 0.85, length * 0.93, 0.039), tint,
    center.clone().add(new THREE.Vector3(0, 0, Math.sign(offset.z) * 0.041)), rotation);
  for (const y of [-0.38, 0, 0.38]) {
    for (const x of [-0.32, 0.32]) {
      const location = new THREE.Vector3(x * width, y * length, Math.sign(offset.z) * 0.069)
        .applyQuaternion(rotation).add(center);
      batch.cylinder(location, sideAxis.clone().applyQuaternion(rotation), 0.021, 0.022, metal.bolt, 6);
    }
  }
}

function addLeg(
  root: THREE.Object3D,
  detailMaterial: THREE.MeshStandardMaterial,
  rodGeometry: THREE.CylinderGeometry,
  rodMaterial: THREE.MeshStandardMaterial,
) {
  const hip = new THREE.Vector3().fromArray(root.userData.restHip);
  const knee = new THREE.Vector3().fromArray(root.userData.restKnee);
  const ankle = new THREE.Vector3().fromArray(root.userData.restAnkle);
  const sign = Math.sign(hip.z);
  const upper = root.getObjectByName(`${root.name}_Upper`)!;
  const lower = root.getObjectByName(`${root.name}_Lower`)!;
  const foot = root.getObjectByName(`${root.name}_Foot`)!;
  if (!upper || !lower || !foot) throw new Error(`Walker leg nodes missing from ${root.name}`);
  const upperRest = knee.clone().sub(hip);
  const lowerRest = ankle.clone().sub(knee);

  const bend = Math.sign(knee.x - hip.x);
  const baseLocal = new THREE.Vector3(-bend * 0.105, 0.105, sign * 0.298);
  const endLocal = new THREE.Vector3(-bend * 0.08, -0.262, sign * 0.297);

  const hipPart = new DetailBatch(detailMaterial);
  addLug(hipPart, new THREE.Vector3(0, 0, sign * 0.405), sign, 0.244);
  addPlate(hipPart, upperRest, new THREE.Vector3(0, 0, sign * 0.215), 0.76, 0.288, metal.orange);
  addLug(hipPart, baseLocal, sign, 0.093);
  hipPart.mount(upper, `${root.name} · hip and upper guard`);

  const shin = new DetailBatch(detailMaterial);
  addLug(shin, new THREE.Vector3(0, 0, sign * 0.455), sign, 0.206);
  addPlate(shin, lowerRest, new THREE.Vector3(0, 0, sign * 0.189), 0.58, 0.248, metal.fade);
  shin.tube([
    [bend * 0.12, 0.04, sign * 0.34],
    [bend * 0.26, -0.12, sign * 0.44],
    [bend * 0.31, -0.48, sign * 0.46],
    [bend * 0.28, -0.77, sign * 0.45],
  ], 0.035, metal.rubber, 12);
  for (const y of [-0.16, -0.61]) {
    shin.cylinder(new THREE.Vector3(bend * 0.285, y, sign * 0.449), localUp, 0.048, 0.048, metal.steel, 8);
  }
  addLug(shin, endLocal, sign, 0.085);
  shin.mount(lower, `${root.name} · knee and shin guard`);

  const tread = new DetailBatch(detailMaterial);
  addLug(tread, new THREE.Vector3(0, 0, sign * 0.379), sign, 0.13);
  tread.box([0, -0.258, 0], [0.917, 0.064, 0.756], metal.rubber);
  tread.box([0, -0.205, 0], [0.858, 0.051, 0.789], metal.steelShade);
  for (const x of [-0.367, -0.169, 0.027, 0.221, 0.4]) {
    tread.box([x, -0.3, 0], [0.105, 0.04, 0.796], metal.dark);
  }
  for (const x of [-0.333, 0.333]) {
    for (const z of [-0.329, 0.329]) {
      tread.cylinder(new THREE.Vector3(x, -0.172, z), localUp, 0.034, 0.028, metal.bolt, 6);
    }
  }
  tread.mount(foot, `${root.name} · replaceable tread`);

  // The ram spans between lugs on separate moving assemblies. Its cylinder and
  // rod slide along the same axis so both ends stay seated through the pose.
  const ramAssembly = new THREE.Group();
  ramAssembly.name = `${root.name} · telescoping ram`;
  root.add(ramAssembly);
  const cylinderBatch = new DetailBatch(detailMaterial);
  cylinderBatch.cylinder(new THREE.Vector3(0, 0.41, 0), localUp, 0.092, 0.82, metal.steelShade, 12);
  cylinderBatch.cylinder(new THREE.Vector3(0, 0.755, 0), localUp, 0.108, 0.105, metal.steel, 12);
  cylinderBatch.cylinder(new THREE.Vector3(0, 0.14, 0), localUp, 0.106, 0.046, metal.bolt, 12);
  cylinderBatch.mount(ramAssembly, `${root.name} · hydraulic cylinder`);
  const rod = new THREE.Mesh(rodGeometry, rodMaterial);
  rod.name = `${root.name} · hydraulic rod`;
  ramAssembly.add(rod);

  const ramStart = new THREE.Vector3();
  const ramSpan = new THREE.Vector3();
  function updateRam() {
    ramStart.copy(baseLocal).applyQuaternion(upper.quaternion).add(upper.position);
    ramSpan.copy(endLocal).applyQuaternion(lower.quaternion).add(lower.position).sub(ramStart);
    const length = ramSpan.length();
    ramAssembly.position.copy(ramStart);
    ramAssembly.quaternion.setFromUnitVectors(cylinderAxis, ramSpan.multiplyScalar(1 / length));
    rod.scale.y = Math.max(0.03, length - 0.72);
    rod.position.y = length - rod.scale.y * 0.5;
  }
  updateRam();

  const contact = root.parent?.getObjectByName(`${root.name}_FootContact`);
  const restAxis = ankle.clone().sub(hip).normalize();
  const restPole = upperRest.clone().addScaledVector(restAxis, -upperRest.dot(restAxis));
  const upperLength = upperRest.length();
  const lowerLength = lowerRest.length();
  const upperAxis = upperRest.clone().normalize();
  const lowerAxis = lowerRest.clone().normalize();
  const footRest = foot.quaternion.clone();
  const footPosition = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const joint = new THREE.Vector3();
  const localAxis = new THREE.Vector3();

  function solve(target: THREE.Vector3, sole: THREE.Quaternion) {
    direction.copy(target).sub(hip);
    const targetDistance = direction.length();
    direction.multiplyScalar(1 / targetDistance);
    const distance = THREE.MathUtils.clamp(targetDistance,
      Math.abs(upperLength - lowerLength) + .000001, upperLength + lowerLength - .000001);
    pole.copy(restPole).addScaledVector(direction, -restPole.dot(direction)).normalize();
    const along = (upperLength ** 2 - lowerLength ** 2 + distance ** 2) / (2 * distance);
    joint.copy(hip).addScaledVector(direction, along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2)));
    upper.quaternion.setFromUnitVectors(upperAxis, localAxis.copy(joint).sub(hip).normalize());
    lower.position.copy(joint);
    foot.position.copy(hip).addScaledVector(direction, distance);
    lower.quaternion.setFromUnitVectors(lowerAxis, localAxis.copy(foot.position).sub(joint).normalize());
    foot.quaternion.copy(sole).multiply(footRest);
    if (contact) contact.position.set(foot.position.x, foot.position.y - ankle.y, foot.position.z);
    updateRam();
  }

  const upright = new THREE.Quaternion();
  return {
    name: root.name,
    ankle,
    solve,
    compressionNeeded(target: THREE.Vector3, up: THREE.Vector3) {
      direction.copy(target).sub(hip);
      const reach = upperLength + lowerLength - .018;
      const lengthSquared = direction.lengthSq();
      if (lengthSquared <= reach ** 2) return 0;
      const along = direction.dot(up);
      const perpendicularSquared = lengthSquared - along ** 2;
      return Math.max(0, -along - Math.sqrt(Math.max(0, reach ** 2 - perpendicularSquared)));
    },
    setPose(progress: number) {
      const rise = Math.sin(progress * Math.PI) ** 2;
      footPosition.set(ankle.x - .44 * rise, ankle.y + .5 * rise, ankle.z);
      solve(footPosition, upright);
    },
  };
}

export function addExterior(model: THREE.Object3D, dunes = false, movingObstacle?: Parameters<typeof createGait>[2]) {
  const detailMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.13,
  });
  const rodGeometry = new THREE.CylinderGeometry(0.054, 0.054, 1, 12);
  const rodMaterial = new THREE.MeshStandardMaterial({
    color: metal.bare,
    roughness: 0.42,
    metalness: 0.34,
  });
  addHullDetails(model, detailMaterial);
  const roots: THREE.Object3D[] = [];
  model.traverse((object) => {
    if (object.userData.role === 'leg-assembly') roots.push(object);
  });
  const legs = roots.map((root) => addLeg(root, detailMaterial, rodGeometry, rodMaterial));
  const frontPort = legs.find((leg) => leg.name === 'Leg_Front_Port');
  if (!frontPort || legs.length !== 4) throw new Error('Walker exterior needs four source leg assemblies.');
  const gait = createGait(legs.map(({ name, ankle }) => ({ name, x: ankle.x, z: ankle.z })), dunes, movingObstacle);
  const hullPivot = new THREE.Vector3(0, 2.66, 0);
  const hullRotation = new THREE.Quaternion();
  const inverseHull = new THREE.Quaternion();
  const footRotation = new THREE.Quaternion();
  const angles = new THREE.Euler();
  const shift = new THREE.Vector3();
  const pivotShift = new THREE.Vector3();
  const local = new THREE.Vector3();
  const yawAxis = new THREE.Vector3(0, 1, 0);
  const relativeYaw = new THREE.Quaternion();
  const pitchAxis = new THREE.Vector3(0, 0, 1);
  let basePosition: THREE.Vector3 | undefined;
  let baseRotation: THREE.Quaternion | undefined;

  const normal = new THREE.Vector3();
  const groundRotation = new THREE.Quaternion();
  const spanX = Math.max(...legs.map((leg) => leg.ankle.x)) - Math.min(...legs.map((leg) => leg.ankle.x));
  const spanZ = Math.max(...legs.map((leg) => leg.ankle.z)) - Math.min(...legs.map((leg) => leg.ankle.z));
  const armUp = new THREE.Vector3();
  const soleEdge = new THREE.Vector3();
  const legFrames = legs.map((leg) => ({
    leg, target: new THREE.Vector3(), rotation: new THREE.Quaternion(),
  }));
  const soleCorners = [[-.445, -.398], [.454, -.398], [.454, .398], [-.445, .398]];
  let hasDriven = false;

  function setGait(seconds: number, stopAt = Infinity, command = 0, throttle = .29): GaitState {
    // Capture after the showroom has centered the original asset in the scene.
    basePosition ??= model.position.clone();
    baseRotation ??= model.quaternion.clone();

    const { distance, pose, steer, phase, contacts, landings, swing, moving, parked, placements, body }
      = gait(seconds, stopAt, command);
    const c = Math.cos(pose.yaw);
    const s = Math.sin(pose.yaw);
    const elevation = dunes ? heightAt(pose.x, pose.z) : 0;
    let grade = 0;
    let crossSlope = 0;
    let suspension = 0;
    if (dunes) {
      // Fit the chassis to the ground sampled at its four nominal supports.
      // Keeping this plane independent of the swing phase avoids pitching when a leg lifts.
      for (const { ankle } of legs) {
        const h = heightAt(pose.x + ankle.x * c + ankle.z * s, pose.z - ankle.x * s + ankle.z * c);
        suspension += h * .25;
        grade -= Math.sign(ankle.x) * h / (2 * spanX);
        crossSlope += Math.sign(ankle.z) * h / (2 * spanZ);
      }
      suspension -= elevation;
    }
    hullRotation.setFromEuler(angles.set(body.roll - Math.atan(crossSlope), 0, body.pitch - Math.atan(grade)));
    inverseHull.copy(hullRotation).invert();
    shift.set(body.x, body.y + suspension, body.z)
      .add(hullPivot).sub(pivotShift.copy(hullPivot).applyQuaternion(hullRotation));
    let compression = 0;
    armUp.copy(yawAxis).applyQuaternion(inverseHull);
    for (const { leg, target, rotation } of legFrames) {
      const foot = placements.get(leg.name)!;
      const x = foot.x - pose.x;
      const z = foot.z - pose.z;
      const ground = dunes ? heightAt(foot.x, foot.z) - elevation : 0;
      groundRotation.identity();
      if (dunes) {
        const gx = (heightAt(foot.x + .12, foot.z) - heightAt(foot.x - .12, foot.z)) / .24;
        const gz = (heightAt(foot.x, foot.z + .12) - heightAt(foot.x, foot.z - .12)) / .24;
        normal.set(-gx * c + gz * s, 1, -gx * s - gz * c).normalize();
        groundRotation.setFromUnitVectors(yawAxis, normal);
      }
      footRotation.setFromAxisAngle(pitchAxis, foot.tilt)
        .premultiply(relativeYaw.setFromAxisAngle(yawAxis, foot.yaw - pose.yaw))
        .premultiply(groundRotation);
      let clearance = 0;
      if (dunes) {
        // Account for curvature across the solid tread and for toe rotation on lift.
        for (const [dx, dz] of soleCorners) {
          soleEdge.set(dx, 0, dz).applyQuaternion(footRotation);
          const edgeHeight = heightAt(foot.x + soleEdge.x * c + soleEdge.z * s,
            foot.z - soleEdge.x * s + soleEdge.z * c) - elevation;
          clearance = Math.max(clearance, edgeHeight - ground - foot.lift - soleEdge.y);
        }
      }
      target.set(x * c - z * s, ground + foot.lift + clearance, x * s + z * c);
      if (dunes) {
        // The sole stays on its anchor while the ankle banks with the ground.
        target.addScaledVector(normal.copy(yawAxis).applyQuaternion(footRotation), leg.ankle.y);
      } else {
        target.y += leg.ankle.y;
      }
      target.sub(shift).applyQuaternion(inverseHull);
      rotation.copy(footRotation).premultiply(inverseHull);
      if (dunes) compression = Math.max(compression, leg.compressionNeeded(target, armUp));
    }
    // Let the suspension settle where the longest support would run out of travel.
    shift.y -= compression;
    model.position.copy(basePosition).add(pivotShift.copy(shift).applyQuaternion(baseRotation));
    model.quaternion.copy(baseRotation).multiply(hullRotation);
    for (const { leg, target, rotation } of legFrames) {
      if (compression) target.addScaledVector(armUp, compression);
      leg.solve(target, rotation);
    }
    for (const event of contacts) {
      const x = event.x - pose.x;
      const z = event.z - pose.z;
      const terrainY = dunes ? heightAt(event.worldX, event.worldZ) - elevation : 0;
      local.set(x * c - z * s, terrainY, x * s + z * c).applyQuaternion(baseRotation).add(basePosition);
      event.x = local.x;
      event.y = local.y;
      event.z = local.z;
    }
    return { distance, pose, steer, phase, contacts, landings, swing, moving, parked, throttle, grade, elevation };
  }

  return {
    studyLegs: legs,
    setLegPose(progress: number) {
      if (!dunes || !hasDriven) frontPort.setPose(progress);
    },
    setGait,
    holdCourse: gait.holdCourse,
    beginDrive() {
      hasDriven = true;
      gait.begin();
    },
    resetDrive(pose?: GaitState['pose']) {
      hasDriven = false;
      gait.reset(__GAME__ ? pose : undefined);
    },
  };
}
