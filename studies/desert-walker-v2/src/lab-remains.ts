import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Coordinates, type SolidBatch, solidBatch } from './lab-materials';

type Pose = 'slumped' | 'prone' | 'graft' | 'suspended';

const bone = '#bcaa90';
const wornBone = '#94816c';
const deep = '#33251f';
const tissue = '#66463a';
const fabric = '#5b5a50';
const seam = '#827868';

function skull(batch: SolidBatch, graft: boolean) {
  // Section contours through the maxilla, orbital ridge, temple and cranium.
  // Recesses displace the same surface as the cranium so the eye sockets have
  // real depth and the cheek and brow stay connected in profile.
  const contours = [
    [-.088, -.070, .088, .042], [-.080, -.092, .099, .051],
    [-.068, -.107, .102, .065], [-.056, -.116, .100, .073],
    [-.040, -.124, .097, .080], [-.029, -.132, .104, .080],
    [-.016, -.137, .113, .079], [-.006, -.138, .111, .080],
    [.006, -.139, .105, .083], [.018, -.138, .105, .083],
    [.031, -.137, .100, .084], [.047, -.134, .090, .084],
    [.072, -.129, .076, .075], [.095, -.115, .057, .062],
    [.114, -.093, .031, .042], [.124, -.063, -.021, .008],
  ];
  const segments = 40;
  const positions: number[] = [], shades: number[] = [], indices: number[] = [];
  for (const [y, back, front, radius] of contours) for (let i = 0; i < segments; i++) {
    const theta = i * Math.PI * 2 / segments;
    const c = Math.cos(theta), z = radius * Math.sin(theta);
    const socket = Math.exp(-(((y - .001) / .025) ** 2 + ((Math.abs(z) - .039) / .028) ** 2));
    const nasal = Math.exp(-(((y + .037) / .020) ** 2 + (z / .016) ** 2));
    const tissueMask = c < .76 && z < -.03 && Math.sin(y * 59 + z * 31) + .54 * Math.sin(y * 103) > .34;
    const dent = Math.max(0, Math.sin(theta * 7 + y * 87)) * .002;
    const depth = c > .38 ? Math.max(socket * .047, nasal * .045) : 0;
    positions.push((back + front) * .5 + (front - back) * .5 * c - depth - dent, y, z);
    shades.push(c > .45 && (socket > .67 || nasal > .66) ? 3 : tissueMask ? 2
      : c > .44 && Math.max(socket, nasal) > .42 ? 1 : 0);
  }
  for (let row = 0; row < contours.length - 1; row++) for (let i = 0; i < segments; i++) {
    const a = row * segments + i, b = row * segments + (i + 1) % segments;
    const c = a + segments, d = b + segments;
    indices.push(a, c, b, b, c, d);
  }
  const surface = new THREE.BufferGeometry();
  surface.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  surface.setIndex(indices);
  surface.computeVertexNormals();
  const normals = surface.getAttribute('normal');
  const parts = [
    { color: '#c2b094', points: [] as number[], normals: [] as number[] },
    { color: '#8d7963', points: [] as number[], normals: [] as number[] },
    { color: tissue, points: [] as number[], normals: [] as number[] },
    { color: '#362820', points: [] as number[], normals: [] as number[] },
  ];
  for (let i = 0; i < indices.length; i += 3) {
    const tri = indices.slice(i, i + 3);
    const paint = tri.map(index => shades[index]).sort()[1];
    const part = parts[paint];
    for (const index of tri) {
      part.points.push(positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]);
      part.normals.push(normals.getX(index), normals.getY(index), normals.getZ(index));
    }
  }
  for (const part of parts) {
    if (!part.points.length) continue;
    const mesh = new THREE.BufferGeometry();
    mesh.setAttribute('position', new THREE.Float32BufferAttribute(part.points, 3));
    mesh.setAttribute('normal', new THREE.Float32BufferAttribute(part.normals, 3));
    batch.shape(mesh, part.color);
  }
  surface.dispose();
  for (const side of [-1, 1]) {
    const z = side * .048;
    // The mandibular joint sits below the ear and the jaw tapers toward the chin.
    const joint: Coordinates = [.004, -.062, z * 1.37];
    const corner: Coordinates = [.005, -.111, z * 1.20];
    const chin: Coordinates = [.073, -.138 + side * .006, z * .66];
    batch.tube(joint, corner, .011, wornBone, .014);
    batch.tube(corner, chin, .014, bone, .011);
    batch.tube(chin, [.092, -.132, 0], .011, wornBone, .009);
  }
  batch.oval([.058, -.097, -.004], [.035, .013, .035], deep, [0, 0, -.18]);
  for (let i = 0; i < 7; i++) {
    const z = (i - 3) * .010;
    const x = .100 - 13 * z * z;
    if (i !== 5) batch.oval([x, -.089, z], [.007, .008, .0053], '#c6b99e');
    if (i > 0 && i !== 3) batch.oval([x - .008, -.124, z], [.007, .007, .0048], bone);
  }
  batch.thread([[-.100, .084, -.033], [-.081, .052, -.062], [-.058, .011, -.081],
    [-.034, -.019, -.080], [-.027, -.067, -.066]], .009, tissue);
  batch.thread([[-.073, .119, .014], [-.050, .122, .021], [-.037, .113, .042], [-.023, .098, .060]],
    .0020, '#7d6954', 4);
  if (graft) {
    batch.thread([[-.092, .081, .065], [-.061, .045, .083], [-.035, .020, .093], [.016, -.057, .066]], .010, '#725f4a');
    batch.tube([-.070, .074, .066], [-.134, .147, .132], .020, wornBone, .004, 6);
  }
}

function hand(batch: SolidBatch, wrist: Coordinates, side: number, reach: number) {
  const [x, y, z] = wrist;
  batch.oval([x + reach * .037, y - .006, z], [.040, .015, .032], tissue, [0, side * .19, reach * -.25]);
  for (let finger = 0; finger < 4; finger++) {
    const offset = (finger - 1.5) * .015;
    const length = [.033, .041, .035, .024][finger];
    const knuckle: Coordinates = [x + reach * .066, y - .007, z + offset];
    const mid: Coordinates = [knuckle[0] + reach * length, y - .022 - finger * .004, knuckle[2] + offset * .23];
    batch.tube(knuckle, mid, .007, finger === 2 ? wornBone : tissue, .0058, 5);
    batch.tube(mid, [mid[0] + reach * .016, mid[1] - .016, mid[2] - side * .004], .0058, bone, .0044, 5);
    batch.oval(knuckle, [.0073, .008, .008], wornBone, [0, 0, 0], true);
  }
  batch.thread([[x + reach * .025, y, z + side * .018], [x + reach * .041, y - .014, z + side * .046],
    [x + reach * .068, y - .025, z + side * .041]], .009, tissue);
}

function foot(batch: SolidBatch, ankle: Coordinates, side: number, bare: boolean) {
  const [x, y, z] = ankle;
  const fore = z + side * .020;
  if (bare) {
    batch.oval([x + .029, y - .017, z], [.064, .027, .042], tissue, [.11 * side, 0, -.12]);
    for (let toe = 0; toe < 5; toe++) {
      const edge = toe * .017 - .034;
      const length = .079 - toe * .009;
      const from: Coordinates = [x + .03, y -.016, z + side * edge * .56];
      const joint: Coordinates = [x + .043 + length, y - .031, fore + side * edge];
      batch.tube(from, joint, .010, toe <= 1 ? bone : tissue, .008, 5);
      batch.tube(joint, [joint[0] + .025, joint[1] - .003, joint[2]], .008, wornBone, .006, 5);
    }
    return;
  }
  const yaw = side * -.17;
  batch.box([x + .056, y - .040, fore], [.228, .026, .103], '#262623', yaw);
  batch.oval([x + .108, y - .014, fore], [.079, .034, .051], '#49403a', [0, yaw, -.1]);
  batch.oval([x + .021, y + .011, z], [.067, .058, .047], '#51473e', [0, yaw, -.3]);
  batch.tube([x, y + .018, z], [x - .008, y + .085, z], .044, '#665649', .047, 9);
  batch.ring([x - .006, y + .081, z], .045, .006, '#755c4b', true);
  for (let i = 0; i < 4; i++) {
    const lx = x + .023 + i * .017, ly = y + .058 - i * .008;
    batch.tube([lx, ly, fore - .025], [lx + .009, ly - .004, fore + .022], .004, '#ab9476', .003, 4);
    batch.box([x + .132 - i * .047, y - .054, fore], [.021, .006, .094], '#181918', yaw);
  }
}

export function bones(parent: THREE.Object3D, name: string, position: Coordinates, yaw: number, pose: Pose, variant = 0) {
  const figure = new THREE.Group();
  figure.name = name;
  figure.position.set(...position);
  figure.rotation.y = yaw;
  figure.rotation.z = pose === 'prone' ? Math.PI * .49 : pose === 'slumped' ? -.06 : 0;
  parent.add(figure);
  const body = solidBatch(figure, name + ' · remains');
  const graft = pose === 'graft' || pose === 'suspended';
  const prone = pose === 'prone';
  const slumped = pose === 'slumped';
  const seated = pose === 'slumped' || pose === 'graft';
  const hip: Coordinates = [prone ? .076 : 0, seated ? .545 : .78, 0];
  const suspended = pose === 'suspended';
  const lean = suspended ? [0, .081, -.11, .128][variant] : 0;
  const height = suspended ? [.037, -.106, .092, -.042][variant] : 0;
  const shoulderX = slumped ? .21 : prone ? .072 : -.040;
  const shoulder: Coordinates = [shoulderX + lean, (slumped ? .958 : seated ? 1.045 : 1.30) + height,
    slumped ? .067 : .027];
  const head: Coordinates = [shoulder[0] + (slumped ? .14 : prone ? .066 : -.058), shoulder[1] + (slumped ? .116 : .193), slumped ? .071 : .014];
  body.oval(hip, [.107, .108, .150], fabric, [0, .16, .30]);
  body.thread([hip, [.007, hip[1] + .20, -.026],
    [shoulder[0] - .036, shoulder[1] - .12, .017], shoulder], .041, wornBone, 7);
  body.tube(shoulder, head, .046, tissue, .029);
  for (const side of [-1, 1]) {
    const shoulderLift = suspended && variant === 2 && side === -1 ? .24 : 0;
    const clothed = side === -1 && pose !== 'graft' && pose !== 'suspended';
    const clavicle: Coordinates = [shoulder[0] + .017, shoulder[1] - .02 + side * (slumped ? -.039 : .026) + shoulderLift, shoulder[2] * .57 + side * .166];
    const elbow: Coordinates = seated ? [side > 0 ? .27 : -.017, .72 + side * (slumped ? -.064 : .046), side * .195]
      : [prone ? .034 : .12, .98 + side * .09 + shoulderLift * 2, side * (prone ? .40 : .21)];
    const wrist: Coordinates = seated ? [side > 0 ? .407 : .19, .49 + side * (slumped ? -.025 : .047), side * .156]
      : [prone ? .021 : .21, .77 + side * .11 + shoulderLift * 3, side * (prone ? .49 : .16)];
    body.tube(shoulder, clavicle, .049, wornBone);
    body.tube(clavicle, elbow, clothed ? .065 : .033, clothed ? fabric : bone, clothed ? .046 : .026, 7);
    body.tube(elbow, wrist, side === 1 ? .026 : .040, side === 1 ? tissue : fabric, .018, 7);
    if (clothed) {
      const lapel: Coordinates = [shoulder[0] + .081, shoulder[1] - .13, -.055];
      const belt: Coordinates = [hip[0] + .145, hip[1] + .024, -.091];
      const shoulderCloth: Coordinates = [clavicle[0] + .067, clavicle[1] + .051, clavicle[2] - .04];
      const sleeve: Coordinates = [elbow[0] - .019, elbow[1] + .063, elbow[2] - .032];
      const hem: Coordinates = [hip[0] + .064, hip[1] - .122, -.192];
      const sidePleat: Coordinates = [shoulder[0] + .112, shoulder[1] - .29, -.184];
      if (slumped) {
        // Torn front panel lies over the near ribs, facing the terminal aisle.
        const edge: Coordinates = [.421, .815, -.044];
        const crease: Coordinates = [.367, .705, -.147];
        const lower: Coordinates = [.265, .546, -.065];
        const top: Coordinates = [.345, .974, -.168];
        const cuff: Coordinates = [.189, .616, -.21];
        for (const [a, b, c, color] of [
          [top, edge, crease, '#d0c6ad'], [top, crease, cuff, '#a6997f'],
          [crease, lower, cuff, '#91826a'], [lower, hem, cuff, '#b1a48d'],
          [shoulderCloth, top, sleeve, '#b6aa92'], [top, cuff, sleeve, '#998e79'],
        ] as [Coordinates, Coordinates, Coordinates, string][]) {
          body.triangle(a,b,c,color);
          body.triangle(c,b,a,color);
        }
        body.thread([top, edge, crease, lower], .009, '#e1cfb2');
        body.box([.386,.785,-.112],[.018,.053,.084],'#655340',.53);
        body.box([.399,.793,-.107],[.016,.026,.067],'#d1bf99',.53);
      }
      body.triangle(shoulderCloth, lapel, sidePleat, '#565b54');
      body.triangle(shoulderCloth, sidePleat, sleeve, '#4b4e46');
      body.triangle(sidePleat, lapel, belt, '#696e60');
      body.triangle(sidePleat, belt, hem, '#4f5148');
      body.triangle(sidePleat, hem, sleeve, '#6b6a59');
      body.tube(shoulderCloth, lapel, .016, '#877c67', .006, 5);
      body.thread([lapel, [lapel[0] + .007, lapel[1] - .16, lapel[2] - .009], belt], .009, seam);
      body.tube([clavicle[0], clavicle[1], clavicle[2] - .034],
        [elbow[0], elbow[1] + .052, elbow[2] - .025], .068, '#585a50', .049, 9);
    }
    if (side === 1) body.tube([elbow[0] + .022, elbow[1], elbow[2]], wrist, .012, wornBone, .009, 5);
    body.oval(elbow, [.033, .032, .036], tissue);
    hand(body, wrist, side, prone ? -1 : 1);

    for (let i = 0; i < 7; i++) {
      const fraction = i / 6;
      const y = shoulder[1] - .06 - fraction * .30;
      const x = THREE.MathUtils.lerp(shoulder[0], hip[0], fraction);
      const width = .104 + .073 * Math.sin((fraction * .61 + .18) * Math.PI);
      const rib: Coordinates[] = [[x - .045, y, side * .018], [x - .052, y - .032, side * width * .70],
        [x + .047, y - .067, side * width], [x + .137, y - .089, side * width * .72],
        [x + .151, y - .102, side * .030]];
      body.thread(rib, .012 + width * .025, i % 3 ? bone : wornBone, 5);
      if (pose === 'graft' && side > 0 && i % 2 === 1) {
        body.tube(rib[2], [x + .32, y + .15 + fraction * .07, .28], .020, wornBone, .006, 6);
      }
      if (clothed && i < 5) {
        const hem: Coordinates = [rib[3][0] + .018, rib[3][1] - .093, rib[3][2] * .81];
        body.triangle(rib[1], rib[2], hem, i % 2 ? fabric : seam);
        body.triangle(rib[2], rib[3], hem, fabric);
      }
    }
    const knee: Coordinates = seated ? [side === 1 ? .35 : .288, .43 + side * .047, side * .132]
      : [prone ? .050 : side === 1 ? .19 : -.045, .421 + side * .048, side * .125];
    const ankle: Coordinates = seated ? [side === 1 ? .51 : .29, .055, side * .181]
      : [prone ? .047 : side === 1 ? -.065 : -.10, .056 + (graft ? .19 : 0), side * .16];
    const bare = graft || side > 0 && prone;
    const waist: Coordinates = [hip[0], hip[1], side * .105];
    body.tube(waist, knee, bare ? .048 : .084, bare ? tissue : '#645f50', bare ? .033 : .061, 8);
    body.tube(knee, ankle, bare ? .028 : .054, bare ? wornBone : '#514d43', bare ? .016 : .041, 7);
    if (bare) body.tube([knee[0] + .022, knee[1], knee[2] + side * .018], ankle, .017, tissue, .010);
    body.oval(knee, [.047, .044, .041], bare ? bone : '#817564');
    foot(body, ankle, side, bare);
  }
  if (slumped) {
    const collar: Coordinates = [.283, .938, .118];
    const shoulderSeam: Coordinates = [.183, .922, .244];
    const armpit: Coordinates = [.252, .743, .234];
    const lapel: Coordinates = [.297, .807, .087];
    const fold: Coordinates = [.241, .664, .149];
    const hipSeam: Coordinates = [.101, .549, .177];
    const hangingHem: Coordinates = [.096, .325, .231];
    const rippedEdge: Coordinates = [.228, .467, .134];
    // Separate warm cloth folds and discolored canvas from the exposed ribs.
    body.triangle(collar, lapel, shoulderSeam, '#beb397');
    body.triangle(shoulderSeam, lapel, armpit, '#a59a82');
    body.triangle(armpit, lapel, fold, '#b2a78b');
    body.triangle(armpit, fold, hipSeam, '#81755f');
    body.triangle(hipSeam, fold, rippedEdge, '#a2967c');
    body.triangle(hipSeam, rippedEdge, hangingHem, '#887964');
    const pocketCorners: Coordinates[] = [[.28, .785, .124], [.269, .772, .188], [.268, .713, .179], [.277, .72, .134]];
    body.triangle(pocketCorners[0], pocketCorners[2], pocketCorners[1], '#8f826a');
    body.triangle(pocketCorners[0], pocketCorners[3], pocketCorners[2], '#a99e83');
    body.thread(pocketCorners, .003, '#5c5143', 4);
    body.tube([.272, .775, .150], [.29, .827, .155], .0042, '#75653f', .0032, 5);
    const discoloration: Coordinates[] = [[.258, .734, .158], [.227, .612, .177], [.234, .503, .141], [.175, .474, .178]];
    body.triangle(discoloration[0], discoloration[1], discoloration[2], '#786451');
    body.triangle(discoloration[1], discoloration[3], discoloration[2], '#75614b');
    for (let i = 0; i < 7; i++) {
      const y = .345 + i * .021;
      const seamX = .099 + i * .020;
      body.tube([seamX, y, .220 - .015 * i], [seamX - .031, y - .023, .228 - .015 * i],
        .0028, '#ac9c7e', .001, 4);
    }
    for (let i = 0; i < 3; i++) {
      body.oval([.298 - i * .019, .792 - i * .075, .103 + i * .018], [.005, .008, .009], '#575141',
        [0, 0, .32], true);
    }
    body.thread([shoulderSeam, armpit, hipSeam, hangingHem], .009, '#928676', 4);
    body.thread([collar, lapel, fold, rippedEdge], .007, '#b0a38d', 4);
    body.tube([.203, .786, .213], [.278, .66, .195], .061, '#7d7768', .043, 8);
    body.triangle([.284, .75, .161], [.275, .70, .188], [.255, .71, .205], '#a09985');
    body.tube([.085, .535, -.15], [.101, .354, -.219], .039, '#67685b', .012, 7);
  }
  if (!graft) {
    body.thread([[shoulder[0] + .06, shoulder[1], -.130], [shoulder[0] + .094, shoulder[1] -.09, -.096],
      [shoulder[0] + .105, shoulder[1] -.13, -.109]], .010, '#9a8a76');
  }
  const torso = body.finish()!;
  const skullParts = solidBatch(figure, name + ' · skull');
  skull(skullParts, graft);
  if (slumped) {
    const scar: Coordinates[] = [[.005, .113, .056], [.031, .084, .072], [.049, .061, .076],
      [.061, .067, .067], [.069, .035, .081], [.083, .027, .067]];
    skullParts.thread(scar, .0046, '#4d3e32', 4);
    for (let i = 0; i < scar.length - 1; i++) {
      const [x, y, z] = scar[i];
      skullParts.tube([x - .006, y - .004, z], [x + .006, y + .005, z + .002], .0024, '#8d7b60', .0013, 4);
    }
  }
  const skullMesh = skullParts.finish()!;
  const transform = new THREE.Matrix4().compose(new THREE.Vector3(...head),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(slumped ? -.26 : .22, slumped ? -.05 : -.13, slumped ? -.73 : -.13)),
    new THREE.Vector3(1, 1, 1));
  skullMesh.geometry.applyMatrix4(transform);
  const combined = mergeGeometries([torso.geometry, skullMesh.geometry])!;
  torso.geometry.dispose();
  skullMesh.geometry.dispose();
  figure.remove(skullMesh);
  torso.geometry = combined;
  return figure;
}
