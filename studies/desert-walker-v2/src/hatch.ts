import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const hatchBounds = {
  minX: -.59,
  maxX: -.01,
  minY: 2.66,
  maxY: 4.01,
  maxZ: -.65,
};

export const hatchPushbutton = [-.853, 3.36, -1.058] as const;
// Match the hatch button's height, with both bezels below the porthole sill.
export const hatchStabilizer = [-1.065, hatchPushbutton[1], hatchPushbutton[2]] as const;

const x = (hatchBounds.minX + hatchBounds.maxX) / 2;
const hingeY = hatchBounds.minY;
const hingeZ = -1.06;
const lengths = [1.35, .94, .94];
const hingeOffsets = [-.143, .143];
const footRadius = .027;
const footRail = .265 - 2 * .024;
const slope = Math.acos((hingeY - footRadius) / lengths.reduce((sum, length) => sum + length, 0));
const dark = 0x423830;
const steel = 0x746458;
const bare = 0xa79276;
const ochre = 0xae6039;
const orange = 0xc7834b;
const rubber = 0x302723;
const width = hatchBounds.maxX - hatchBounds.minX;
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .87, metalness: .14 });

function hullDepth(y: number) {
  return 1.308 * Math.sqrt(1 - ((y - 3.5) / 1.32) ** 2);
}

function createBatch() {
  const parts: THREE.BufferGeometry[] = [];
  function add(geometry: THREE.BufferGeometry, tint: number, grain = .09) {
    const color = new THREE.Color(tint);
    const position = geometry.getAttribute('position');
    const tones = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const px = position.getX(i);
      const py = position.getY(i);
      const pz = position.getZ(i);
      const shade = 1 + grain * (Math.sin(93 * px + 37 * py + 21 * pz) * .65 + Math.cos(21 * px - 53 * py) * .35);
      tones.set([color.r * shade, color.g * shade, color.b * shade], i * 3);
    }
    geometry.deleteAttribute('uv');
    geometry.setAttribute('color', new THREE.BufferAttribute(tones, 3));
    parts.push(geometry);
  }

  function box(cx: number, cy: number, cz: number, w: number, h: number, d: number, tint: number, rotation = 0) {
    const part = new THREE.BoxGeometry(w, h, d);
    if (rotation) part.rotateX(rotation);
    add(part.translate(cx, cy, cz), tint);
  }

  function pin(cx: number, cy: number, cz: number, r: number, span: number, tint: number, axis: 'x' | 'y' | 'z' = 'x') {
    const part = new THREE.CylinderGeometry(r, r, span, 8);
    if (axis === 'x') part.rotateZ(Math.PI / 2);
    if (axis === 'z') part.rotateX(Math.PI / 2);
    add(part.translate(cx, cy, cz), tint);
  }

  function attach(parent: THREE.Object3D, name: string) {
    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    if (!geometry) throw new Error('Could not batch the starboard access assembly.');
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    parent.add(mesh);
  }

  return { add, box, pin, attach };
}

function addFrame(parent: THREE.Object3D) {
  const frame = createBatch();
  // Deep jambs join the curved pressure lining with the outer hull cut.
  const height = hatchBounds.maxY - hatchBounds.minY;
  for (const jambX of [hatchBounds.minX - .013, hatchBounds.maxX + .013]) {
    for (const [span, tint, shift] of [[.225, dark, .092], [.07, ochre, -.007], [.028, rubber, .19]]) {
      const part = new THREE.BoxGeometry(.056, height + .048, span, 1, 20, 1);
      const positions = part.getAttribute('position');
      for (let i = 0; i < positions.count; i++) {
        const y = hingeY + height / 2 + positions.getY(i);
        positions.setXYZ(i, jambX + positions.getX(i), y, -hullDepth(y) + shift + positions.getZ(i));
      }
      part.computeVertexNormals();
      frame.add(part, tint);
    }
    for (const y of [2.78, 3.09, 3.36, 3.68, 3.94]) {
      frame.pin(jambX, y, -hullDepth(y) - .042, .013, .014, bare, 'z');
    }
  }

  frame.box(x, hingeY - .018, -.968, width + .069, .049, .373, dark);
  frame.box(x, hingeY + .012, -.953, width + .029, .022, .34, steel);
  frame.box(x, hatchBounds.maxY + .011, -1.119, width + .089, .049, .25, dark);
  frame.box(x, hatchBounds.maxY + .029, -1.256, width + .099, .039, .087, orange);
  for (let i = 0; i < 10; i++) {
    frame.box(x - .24 + i * .053, hingeY + .026, -.945, .018, .006, .21, i % 2 ? dark : bare);
  }
  for (const edge of [-1, 1]) {
    frame.pin(x + edge * .285, hingeY, hingeZ, .048, .112, steel);
    frame.pin(x + edge * .338, hingeY, hingeZ, .029, .021, bare);
    frame.box(x + edge * .359, 3.48, -1.135, .057, .188, .073, dark);
    frame.box(x + edge * .359, 3.48, -1.184, .055, .09, .032, steel);
  }
  frame.attach(parent, 'Starboard hatch frame, gasket and treadplate');
}

function addPushbutton(parent: THREE.Object3D, stabilizer = false) {
  const [cx, cy, cz] = stabilizer ? hatchStabilizer : hatchPushbutton;
  const housing = createBatch();
  // The rear of the case sits in the curved lining. The bezel faces the aisle.
  housing.box(cx, cy + .034, cz - .061, .174, .214, .084, dark);
  housing.box(cx, cy + .034, cz - .016, .16, .197, .016, steel);
  housing.pin(cx, cy, cz - .007, .052, .022, bare, 'z');
  for (const side of [-1, 1]) for (const height of [-.049, .118]) {
    housing.pin(cx + side * .064, cy + height, cz - .005, .008, .013, bare, 'z');
  }
  housing.attach(parent, stabilizer ? 'Hatch stabilizer housing' : 'Side hatch control housing');

  const card = document.createElement('canvas');
  card.width = 256;
  card.height = 112;
  const ink = card.getContext('2d')!;
  ink.fillStyle = '#332a22';
  ink.fillRect(0, 0, card.width, card.height);
  ink.strokeStyle = '#a68e6c';
  ink.lineWidth = 3;
  ink.strokeRect(3, 3, card.width - 6, card.height - 6);
  ink.textAlign = 'center';
  ink.fillStyle = '#ebd9ba';
  if (stabilizer) {
    ink.font = 'bold 35px sans-serif';
    ink.fillText('STABILIZE', 128, 67);
  } else {
    ink.font = 'bold 53px sans-serif';
    ink.fillText('OPEN', 128, 49);
    ink.font = 'bold 40px sans-serif';
    ink.fillText('CLOSE', 128, 96);
  }
  const texture = new THREE.CanvasTexture(card);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const legend = new THREE.Mesh(new THREE.PlaneGeometry(.137, .060), new THREE.MeshStandardMaterial({
    map: texture, emissiveMap: texture, emissive: '#d3ad7e', emissiveIntensity: .22, roughness: .8,
  }));
  legend.position.set(cx, cy + .083, cz - .005);
  parent.add(legend);

  const capMaterial = new THREE.MeshStandardMaterial({ roughness: .59, metalness: .12 });
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.035, .041, .028, 16).rotateX(Math.PI / 2), capMaterial);
  cap.name = stabilizer ? 'Hatch stabilizer pushbutton' : 'Side hatch pushbutton';
  cap.position.set(cx, cy, cz + .013);
  parent.add(cap);
  let previous = '';
  return (state: 'locked' | 'ready' | 'open' | 'moving') => {
    if (state === previous) return;
    previous = state;
    const lit = state === 'open' || state === 'moving';
    capMaterial.color.setHex(state === 'locked' ? 0x9a5129 : 0xdb9345);
    capMaterial.emissive.setHex(0xe28138);
    capMaterial.emissiveIntensity = lit ? .72 : .16;
    cap.position.z = cz + (state === 'moving' ? .002 : .013);
  };
}

function addDoor(parent: THREE.Object3D, length: number) {
  const door = createBatch();
  const plate = new THREE.BoxGeometry(width + .022, length + .013, .047, 12, 20, 1);
  const points = plate.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i) - length / 2;
    points.setY(i, y);
    points.setZ(i, points.getZ(i) + hullDepth(hingeY - y) + hingeZ + .033);
  }
  plate.computeVertexNormals();
  door.add(plate, ochre, .22);
  for (const p of [-.19, .19]) {
    for (const cy of [-.18, -.4, -.63, -.86, -1.07, -1.24]) {
      door.pin(p, cy, hullDepth(hingeY - cy) + hingeZ + .057, .014, .014, steel, 'z');
    }
  }
  const handleY = -1.09;
  const handleZ = hullDepth(hingeY - handleY) + hingeZ + .075;
  door.box(0, handleY, handleZ, .213, .091, .027, dark);
  door.box(0, handleY, handleZ + .047, .163, .027, .034, steel);
  for (const p of [-.066, .066]) {
    door.box(p, handleY, handleZ + .028, .025, .035, .064, bare);
  }
  door.attach(parent, 'Reinforced hatch leaf and exterior latch');
}

function addStairLink(parent: THREE.Object3D, length: number, index: number, adjustable: boolean) {
  const stairs = createBatch();
  const rail = .265 - index * .024;
  for (const edge of [-1, 1]) {
    stairs.box(edge * rail, -length / 2, -.024, .044, length, .063, steel);
    stairs.box(edge * rail, -length / 2, -.057, .027, length * .96, .018, bare);
    stairs.pin(edge * rail, 0, 0, .041, .064, dark);
    stairs.pin(edge * rail, 0, 0, .024, .08, bare);
    // Carry the offset pivot on the parent rail so the next flight can
    // rotate freely about the pin without separating from the strap.
    if (index < hingeOffsets.length) {
      const pivotZ = hingeOffsets[index];
      const rise = .078;
      const run = pivotZ + .024;
      const angle = Math.atan2(rise, run);
      const strapX = edge * (rail + .006);
      stairs.box(strapX, -length + rise / 2, (pivotZ - .024) / 2,
        .038, .052, Math.hypot(rise, run) + .032, ochre, angle);
      stairs.pin(strapX, -length, pivotZ, .033, .042, steel);
      stairs.pin(strapX, -length, pivotZ, .018, .055, bare);
      stairs.pin(strapX, -length + rise, -.024, .023, .060, dark);
      stairs.pin(strapX, -length + rise, -.024, .013, .072, bare);
      stairs.box(edge * rail, -length + .062, -.069, .048, .119, .012, ochre);
      for (const offset of [.026, .097]) {
        stairs.pin(edge * rail, -length + offset, -.078, .009, .011, bare, 'z');
      }
    }
    if (index === lengths.length - 1 && !adjustable) {
      const foot = new THREE.SphereGeometry(footRadius, 10, 6);
      foot.scale(1.36, 1, 1);
      stairs.add(foot.translate(edge * rail, -length, 0), dark);
    }
  }

  const treadCount = index === 0 ? 7 : 5;
  for (let i = 0; i < treadCount; i++) {
    const treadY = -(i + .45) * length / treadCount;
    const lip = new THREE.Vector3(0, .015, -.066).applyAxisAngle(new THREE.Vector3(1, 0, 0), -slope);
    stairs.box(0, treadY, -.081, rail * 1.94, .027, .166, dark, -slope);
    stairs.box(0, treadY + lip.y, -.081 + lip.z, rail * 1.94, .012, .025, bare, -slope);
    for (const dx of [-rail * .6, 0, rail * .6]) {
      stairs.box(dx, treadY + .018, -.083, .036, .006, .091, steel, -slope);
    }
  }
  stairs.attach(parent, ['Upper hatch steps', 'Middle folding steps', 'Lower folding steps and ground pads'][index]);
}

function stage(progress: number, from: number, to: number) {
  return THREE.MathUtils.smoothstep(progress, from, to);
}

export function addHatch(model: THREE.Object3D, adjustable = false) {
  const root = new THREE.Group();
  root.name = 'Starboard access and folding stair';
  model.add(root);
  addFrame(root);
  const updatePushbutton = __GAME__ ? addPushbutton(root) : undefined;
  if (__GAME__) addPushbutton(root, true)('ready');
  const hinges = lengths.map((length, index) => {
    const hinge = new THREE.Group();
    hinge.name = ['Hatch sill hinge', 'Middle stair hinge', 'Bottom stair hinge'][index];
    if (index === 0) addDoor(hinge, length);
    addStairLink(hinge, length, index, adjustable);
    return hinge;
  });
  root.add(hinges[0]);
  hinges[0].position.set(x, hingeY, hingeZ);
  hinges[0].add(hinges[1]);
  hinges[1].position.set(0, -lengths[0], hingeOffsets[0]);
  hinges[1].add(hinges[2]);
  hinges[2].position.set(0, -lengths[1], hingeOffsets[1]);

  const bottom = hinges[2];
  const padHeight = -lengths[2];
  const feet = adjustable ? [-footRail, footRail].map((padX) => {
    const anchor = new THREE.Vector3(padX, padHeight, 0);
    const group = new THREE.Group();
    group.position.copy(anchor);
    group.name = padX < 0 ? 'Forward stair ground pad' : 'Aft stair ground pad';
    const batch = createBatch();
    batch.add(new THREE.SphereGeometry(footRadius, 10, 6).scale(1.36, 1, 1), dark);
    batch.attach(group, 'Adjustable stair foot');
    const stem = new THREE.Group();
    const rod = createBatch();
    rod.pin(0, 0, 0, .016, 1, steel, 'y');
    rod.attach(stem, 'Telescoping stair stem');
    const socket = anchor.clone().add(new THREE.Vector3(0, .09, -.024));
    bottom.add(group, stem);
    return { anchor, group, stem, socket, extension: new THREE.Vector3() };
  }) : [];
  const groundPoint = new THREE.Vector3();
  const stemAxis = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  let deployedAngle = slope;

  function fitToGround(heightAt: (x: number, z: number) => number) {
    if (!adjustable) return;
    const totalLength = lengths.reduce((sum, length) => sum + length, 0);
    function clearance(padX: number, angle: number) {
      // The opposing hinge offsets cancel once the flights are unfolded.
      model.localToWorld(groundPoint.set(x + padX, hingeY - totalLength * Math.cos(angle),
        hingeZ - totalLength * Math.sin(angle)));
      return groundPoint.y - heightAt(groundPoint.x, groundPoint.z) - footRadius;
    }
    function lowestPad(angle: number) {
      return Math.min(clearance(-footRail, angle), clearance(footRail, angle));
    }
    let low = .12;
    let high = 1.10;
    for (let i = 0; i < 18; i++) {
      const mid = (low + high) / 2;
      if (lowestPad(mid) < 0) low = mid;
      else high = mid;
    }
    deployedAngle = high;
    // Adjust each pad independently for the cross-slope under the stairs.
    // Save the extension in the unfolded lower flight's local coordinates.
    const first = hinges[0].rotation.x;
    const middle = hinges[1].rotation.x;
    const last = bottom.rotation.x;
    hinges[0].rotation.x = deployedAngle;
    hinges[1].rotation.x = bottom.rotation.x = 0;
    for (const { anchor, extension } of feet) {
      bottom.localToWorld(groundPoint.copy(anchor));
      groundPoint.y = heightAt(groundPoint.x, groundPoint.z) + footRadius;
      extension.copy(bottom.worldToLocal(groundPoint)).sub(anchor);
    }
    hinges[0].rotation.x = first;
    hinges[1].rotation.x = middle;
    bottom.rotation.x = last;
  }

  function setProgress(progress: number) {
    hinges[0].rotation.x = THREE.MathUtils.lerp(Math.PI, deployedAngle, stage(progress, 0, .55));
    hinges[1].rotation.x = THREE.MathUtils.lerp(Math.PI, 0, stage(progress, .43, .82));
    hinges[2].rotation.x = THREE.MathUtils.lerp(Math.PI, 0, stage(progress, .72, 1));
    const contact = stage(progress, .96, 1);
    for (const { anchor, group, stem, socket, extension } of feet) {
      group.position.copy(anchor).addScaledVector(extension, contact);
      stem.position.copy(socket).lerp(group.position, .5);
      stemAxis.subVectors(socket, group.position);
      stem.scale.y = stemAxis.length();
      stem.quaternion.setFromUnitVectors(up, stemAxis.normalize());
    }
  }

  const pickRay = new THREE.Ray();
  const inverse = new THREE.Matrix4();
  const pickBox = new THREE.Box3();
  const pickPoint = new THREE.Vector3();
  function hitStairs(ray: THREE.Ray, maxDistance: number) {
    root.updateWorldMatrix(true, true);
    return hinges.some((hinge, i) => {
      const halfWidth = .29 - i * .024;
      pickBox.min.set(-halfWidth, -lengths[i] - .045, -.20);
      pickBox.max.set(halfWidth, .04, .035);
      pickRay.copy(ray).applyMatrix4(inverse.copy(hinge.matrixWorld).invert());
      return !!pickRay.intersectBox(pickBox, pickPoint)
        && pickPoint.applyMatrix4(hinge.matrixWorld).distanceToSquared(ray.origin) <= maxDistance ** 2;
    });
  }

  function groundEnd(target: THREE.Vector3) {
    return bottom.localToWorld(target.set(0, padHeight, -.06));
  }

  setProgress(0);
  return { setProgress, fitToGround, hitStairs, groundEnd, ...(__GAME__ ? { updatePushbutton } : {}) };
}
