import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { heightAt } from './terrain';
import { duskWeight, dustyLampBeam, signalLights } from './world-quiet';
import { bypassSide, bypassWalker, roamingPose, roamingTrackFade, trackLifetime } from './roaming-route';
import { createPassingSignal } from './passing-signal';

const tau = Math.PI * 2;
const iron = '#332e2a';
const steel = '#625d50';
const brass = '#a88961';
const rust = '#966249';
const paint = '#bf8056';
const leather = '#6c4834';

type Point = [number, number, number];

function batch(parent: THREE.Object3D, material: THREE.MeshStandardMaterial) {
  const geometries: THREE.BufferGeometry[] = [];
  function add(geometry: THREE.BufferGeometry, colour: string, at: Point, rotation: Point = [0, 0, 0]) {
    geometry.rotateX(rotation[0]).rotateY(rotation[1]).rotateZ(rotation[2]).translate(...at);
    const positions = geometry.getAttribute('position');
    const rgb = new Float32Array(positions.count * 3);
    const tint = new THREE.Color(colour);
    if (!geometry.index) geometry.setIndex(Array.from({ length: positions.count }, (_, i) => i));
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
      const shade = .82 + .114 * Math.sin(39 * x + 23 * y + 17 * z) + .066 * Math.cos(67 * x - 31 * y + 41 * z);
      rgb[i * 3] = tint.r * shade;
      rgb[i * 3 + 1] = tint.g * shade;
      rgb[i * 3 + 2] = tint.b * shade;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    geometries.push(geometry);
  }
  function box(at: Point, size: Point, colour: string, rotation?: Point) {
    add(new THREE.BoxGeometry(...size), colour, at, rotation);
  }
  function rounded(at: Point, size: Point, colour: string, bevel: number, rotation?: Point) {
    add(new RoundedBoxGeometry(...size, 2, bevel), colour, at, rotation);
  }
  function rod(from: Point, to: Point, r: number, colour: string, sides = 9, taper = r) {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const axis = b.clone().sub(a);
    const tube = new THREE.CylinderGeometry(taper, r, axis.length(), sides, 1);
    tube.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
    add(tube, colour, a.add(b).multiplyScalar(.5).toArray());
  }
  function ring(at: Point, r: number, thickness: number, colour: string, arc = tau) {
    add(new THREE.TorusGeometry(r, thickness, 6, 28, arc), colour, at, [0, Math.PI / 2, 0]);
  }
  function finish(name: string, shadows = true) {
    const geometry = mergeGeometries(geometries);
    geometries.forEach(piece => piece.dispose());
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
  return { add, box, rounded, rod, ring, finish };
}

type BasinPoint = { x: number; z: number };

export function createAutomaticWalker(basin: THREE.Object3D) {
  const finish = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .79, metalness: .21 });
  const walker = new THREE.Group();
  walker.name = 'Automatic X19';
  basin.add(walker);
  const nightRig = new THREE.Group();
  nightRig.name = 'Distant automatic Walker lamps';
  basin.add(nightRig);
  const headlamps = signalLights(nightRig, 'Automatic Walker headlamp glow',
    [[-2.18, 1.43, -.49], [-2.18, 1.43, .49]], [1, .65, .24], .91, 3.2);
  const beams = dustyLampBeam(nightRig, 'Automatic Walker beams through windblown grit',
    new THREE.Vector3(-2.20, 1.43, 0), new THREE.Vector3(-25, -.8, 0), 3.25);
  const runningLamp = signalLights(nightRig, 'Automatic Walker tail lamp',
    [[2.146, 1.58, -.04]], [.76, .09, .04], .46);
  const hull = new THREE.Group();
  walker.add(hull);
  const shell = batch(hull, finish);
  shell.rod([-1.38, 1.72, 0], [1.77, 1.72, 0], .79, rust, 18, .65);
  // Individual cladding panels have the same shape as the hull. Dark thin
  // bands remain between them where grit has gathered along the seams.
  for (let i = 0; i < 9; i++) {
    const x = -1.22 + i * .322;
    const r = .793 - (x + 1.38) * .045;
    shell.rod([x - .153, 1.72, 0], [x + .153, 1.72, 0], r + .008, i % 3 ? paint : '#ad7353', 18, r - .005);
    if (i % 2 === 0) shell.ring([x + .159, 1.72, 0], r - .007, .028, steel);
    for (const side of [-1, 1]) {
      shell.box([x + .105, 1.86, side * (r - .006)], [.042, .044, .034], brass);
      shell.box([x + .105, 1.35, side * (r * .88)], [.036, .041, .027], iron);
    }
  }
  shell.rod([1.58, 1.72, 0], [2.02, 1.72, 0], .666, iron, 18, .55);
  shell.ring([1.68, 1.72, 0], .644, .061, brass);
  shell.rod([1.97, 1.72, 0], [2.11, 1.72, 0], .49, steel, 16, .42);
  shell.rod([2.10, 1.72, 0], [2.13, 1.72, 0], .32, iron, 14);
  for (const side of [-1, 1]) {
    shell.rod([-1.24, 1.22, side * .69], [1.55, 1.22, side * .59], .051, iron);
    shell.box([-.27, 1.92, side * .752], [.61, .25, .06], iron);
    shell.box([-.27, 1.92, side * .79], [.52, .17, .024], '#394038');
    shell.box([.47, 1.74, side * .735], [.28, .43, .05], rust);
    shell.box([1.03, 1.53, side * .68], [.37, .18, .06], brass);
  }
  shell.rod([.41, 2.38, -.34], [.41, 2.91, -.34], .066, iron);
  shell.rod([.41, 2.88, -.34], [.59, 2.91, -.34], .068, steel);
  shell.ring([.41, 2.55, -.34], .108, .021, brass);
  shell.rod([-.63, 2.46, .14], [-.63, 2.86, .14], .027, brass);
  const dish = new THREE.Group();
  dish.position.set(-.63, 2.92, .14);
  hull.add(dish);
  const antenna = batch(dish, finish);
  antenna.add(new THREE.SphereGeometry(.27, 12, 6, 0, Math.PI), rust, [0, 0, 0], [.38, .28, -.4]);
  antenna.finish('Searching dish', false);
  shell.rod([.89, 2.41, .28], [.89, 3.15, .28], .016, steel);
  shell.rod([.93, 2.34, 0], [1.47, 2.28, 0], .19, iron);
  shell.box([.49, 2.31, 0], [1.68, .08, .85], rust);

  // Keep the empty seat and the locked forward lever visible through the cab frame.
  const cabBelly = new THREE.CylinderGeometry(.64, .36, Math.hypot(1.16, .24), 10, 1, false, 0, Math.PI);
  shell.add(cabBelly, paint, [-1.92, 1.24, 0], [0, 0, -Math.PI / 2 + Math.atan2(.24, 1.16)]);
  shell.box([-1.94, 1.38, 0], [1.13, .09, .91], steel, [0, 0, .08]);
  shell.box([-1.94, 1.42, .43], [1.14, .08, .039], brass, [0, 0, .08]);
  shell.box([-1.94, 1.42, -.43], [1.14, .08, .039], brass, [0, 0, .08]);
  shell.ring([-1.39, 1.73, 0], .72, .056, brass);
  shell.ring([-2.02, 1.70, 0], .61, .043, rust, Math.PI * 1.88);
  shell.ring([-2.47, 1.60, 0], .38, .039, brass);
  for (let i = 0; i < 7; i++) {
    const angle = (i + .5) * tau / 7;
    const y = Math.sin(angle);
    const z = Math.cos(angle);
    shell.rod([-1.39, 1.73 + .72 * y, .72 * z], [-2.02, 1.70 + .61 * y, .61 * z], .024, rust);
    shell.rod([-2.02, 1.70 + .61 * y, .61 * z], [-2.47, 1.60 + .38 * y, .38 * z], .023, brass);
  }
  shell.rod([-1.401, 1.72, 0], [-1.387, 1.72, 0], .66, '#7c573e', 21);
  shell.rounded([-1.60, 1.48, 0], [.38, .12, .51], iron, .026);
  shell.rounded([-1.64, 1.536, 0], [.42, .088, .50], leather, .035);
  shell.rounded([-1.465, 1.77, 0], [.12, .55, .48], '#40372c', .043, [0, 0, -.12]);
  shell.rounded([-1.509, 1.77, 0], [.084, .53, .45], '#74573e', .035, [0, 0, -.12]);
  shell.box([-1.67, 1.57, -.14], [.29, .016, .048], '#c2a984', [0, -.34, 0]);
  shell.box([-1.77, 1.582, -.17], [.067, .024, .062], brass, [0, -.34, 0]);
  shell.rounded([-2.20, 1.58, 0], [.18, .21, .74], '#3e3730', .024);
  shell.rounded([-2.108, 1.585, 0], [.028, .154, .697], steel, .011);
  shell.ring([-2.018, 1.75, 0], .14, .017, '#605045');
  shell.rod([-2.014, 1.75, -.124], [-2.014, 1.75, .124], .012, steel);
  shell.rod([-2.014, 1.75, 0], [-2.014, 1.626, 0], .012, steel);
  shell.rod([-2.137, 1.69, 0], [-2.002, 1.75, 0], .032, iron);
  shell.rounded([-1.87, 1.46, .39], [.31, .086, .144], '#4b4236', .014);
  shell.box([-1.88, 1.506, .39], [.259, .016, .113], '#877151');
  shell.box([-1.875, 1.516, .39], [.215, .009, .026], iron);
  shell.rod([-1.86, 1.54, .39], [-2.02, 1.81, .40], .026, brass);
  shell.rod([-2.02, 1.81, .34], [-2.02, 1.83, .46], .053, '#9c4936');
  for (const z of [-.245, -.109, .105, .241]) {
    shell.rod([-2.105, 1.59, z], [-2.079, 1.59, z], .052, '#302b24', 15);
    shell.rod([-2.079, 1.59, z], [-2.076, 1.59, z], .041, '#c2ae83', 14);
    shell.rod([-2.072, 1.587, z], [-2.071, 1.616, z + .019 * Math.sign(z)], .0035, '#964835', 4);
  }
  for (const side of [-1, 1]) {
    shell.rod([-2.04, 1.43, side * .49], [-2.19, 1.43, side * .49], .093, steel, 10);
    shell.rod([-2.188, 1.43, side * .49], [-2.201, 1.43, side * .49], .064, '#c4b188', 10);
  }
  shell.finish('Sand-worn hull and open cab');

  const seatShot = new THREE.Object3D();
  seatShot.name = 'Automatic Walker empty seat';
  seatShot.position.set(-1.75, 1.72, .12);
  hull.add(seatShot);
  const close = batch(hull, finish);
  for (let i = 0; i < 8; i++) {
    const y = 1.56 + .058 * i;
    close.rod([-1.57 + (y - 1.77) * .12, y, -.179], [-1.57 + (y - 1.77) * .12, y, .179], .007, i % 2 ? '#a17d56' : '#554431', 5);
    const x = -1.80 + i * .048;
    close.rod([x, 1.577, -.195], [x, 1.577, .195], .004, '#a28362', 5);
    close.box([-1.881 + i * .031, 1.519, .429], [.008, .003, .012], i === 1 ? '#a14e36' : '#cdb584');
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const x = -2.39 + i * .118;
      close.rod([x, 1.426 + .08 * (x + 1.94), side * .411],
        [x, 1.442 + .08 * (x + 1.94), side * .411], .018, i % 3 ? steel : brass, 6);
    }
    for (let i = 0; i < 7; i++) {
      const x = -.83 + .31 * i;
      close.box([x, 2.3, side * .44], [.06, .028, .046], steel);
      close.box([x + .085, 1.55, side * (.72 - (x + .83) * .037)], [.06, .032, .018], '#8a4f37', [0, 0, side * .24]);
    }
    close.box([-.78, 1.83, side * .783], [.37, .115, .021], '#e2c997');
    for (let i = 0; i < 4; i++) {
      close.box([-.9 + i * .073, 1.83, side * .796], [.026, .048, .008], '#605147');
    }
  }
  close.finish('Walker fasteners and survey markings', false);

  const down = new THREE.Vector3(0, -1, 0);
  const axis = new THREE.Vector3();
  function leg(x: number, side: number, index: number) {
    const hip = new THREE.Vector3(x, 1.42, side * .54);
    const knee = new THREE.Vector3();
    const ankle = new THREE.Vector3();
    const upper = new THREE.Group();
    const lower = new THREE.Group();
    const foot = new THREE.Group();
    walker.add(upper, lower, foot);
    const piston = batch(upper, finish);
    piston.rod([0, .035, -.16], [0, .035, .16], .145, steel);
    piston.rod([0, 0, 0], [0, -1, 0], .103, rust);
    piston.rod([0, -.1, side * .12], [0, -.74, side * .18], .049, iron);
    piston.rod([0, -.34, side * .154], [0, -.91, side * .192], .028, brass);
    piston.finish('Hip and upper cylinder');
    const shin = batch(lower, finish);
    shin.rod([0, 0, -.12], [0, 0, .12], .12, iron);
    shin.rod([0, -.05, 0], [0, -1, 0], .078, steel, 8, .055);
    shin.rod([.061, -.25, side * .042], [.07, -.83, side * .051], .034, rust);
    shin.finish('Knee and strut');
    const plate = batch(foot, finish);
    plate.box([0, -.041, 0], [.53, .109, .32], iron);
    plate.box([0, .002, 0], [.38, .084, .232], steel);
    for (const end of [-1, 1]) plate.box([end * .21, .019, 0], [.038, .056, .31], brass);
    plate.finish('Tread shoe');
    return (distance: number, moving: number, liftBody: number, turn: number) => {
      const cycle = (distance / .91 + index * .25) % 1;
      const swing = Math.max(0, (cycle - .63) / .37);
      const reach = swing ? Math.cos(Math.PI * swing) : 2 * cycle / .63 - 1;
      const stride = moving * .37 * reach;
      const lift = moving * .26 * Math.sin(Math.PI * swing);
      const direction = x < 0 ? -1 : 1;
      knee.set(x + direction * .4 + stride * .48, .87 + lift * .31, side * 1.12);
      ankle.set(x + direction * .39 + stride, .098 + lift, side * 1.46);
      // Place each foot against the terrain in basin coordinates.
      const px = walker.position.x + ankle.x * Math.cos(turn) + ankle.z * Math.sin(turn);
      const pz = walker.position.z - ankle.x * Math.sin(turn) + ankle.z * Math.cos(turn);
      ankle.y += heightAt(px, pz) - walker.position.y;
      hip.y = 1.42 + liftBody;
      function align(segment: THREE.Group, from: THREE.Vector3, to: THREE.Vector3) {
        segment.position.copy(from);
        axis.copy(to).sub(from);
        segment.scale.y = axis.length();
        segment.quaternion.setFromUnitVectors(down, axis.normalize());
      }
      align(upper, hip, knee);
      align(lower, knee, ankle);
      foot.position.copy(ankle);
    };
  }
  const poseLegs = [leg(-1.18, 1, 0), leg(1.23, -1, 1), leg(-1.18, -1, 2), leg(1.23, 1, 3)];
  const plates = hull.getObjectByName('Walker fasteners and survey markings')!;

  // The main shadow camera stays near the player. Put a soft contact patch on
  // the sand under the other Walker, using terrain heights at each vertex.
  const shadowSize = 32;
  const shadowPixels = new Uint8Array(shadowSize * shadowSize * 4).fill(255);
  const shadowWidth = 6.6, shadowDepth = 5;
  for (let row = 0; row < shadowSize; row++) for (let col = 0; col < shadowSize; col++) {
    const x = ((col + .5) / shadowSize - .5) * shadowWidth;
    const z = (.5 - (row + .5) / shadowSize) * shadowDepth;
    const belly = 1 - THREE.MathUtils.smoothstep(Math.hypot((x - .15) / 3.05, (z - .16) / 1.27), .22, 1);
    const sole = 1 - THREE.MathUtils.smoothstep(Math.hypot((Math.abs(x) - 1.6) / .92, (Math.abs(z) - 1.46) / .66), .02, 1);
    shadowPixels[(row * shadowSize + col) * 4 + 3] = 100 * belly + 71 * sole;
  }
  const shadowMap = new THREE.DataTexture(shadowPixels, shadowSize, shadowSize);
  shadowMap.magFilter = THREE.LinearFilter;
  shadowMap.needsUpdate = true;
  const shadowSurface = new THREE.PlaneGeometry(shadowWidth, shadowDepth, 5, 4).rotateX(-Math.PI / 2);
  const shadowVertices = shadowSurface.getAttribute('position') as THREE.BufferAttribute;
  shadowVertices.setUsage(THREE.DynamicDrawUsage);
  const shadowMaterial = new THREE.MeshBasicMaterial({
    color: '#594231', map: shadowMap, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2,
  });
  const contactShadow = new THREE.Mesh(shadowSurface, shadowMaterial);
  contactShadow.name = 'Walker contact shadow';
  contactShadow.frustumCulled = false;
  walker.add(contactShadow);
  let shadowX = Infinity, shadowZ = Infinity, shadowYaw = Infinity;

  function updateShadow(x: number, z: number, yaw: number, storm: number) {
    shadowMaterial.opacity = 1 - .56 * storm;
    if (shadowX === x && shadowZ === z && shadowYaw === yaw) return;
    shadowX = x;
    shadowZ = z;
    shadowYaw = yaw;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = 0; i < shadowVertices.count; i++) {
      const dx = shadowVertices.getX(i), dz = shadowVertices.getZ(i);
      const y = heightAt(x + dx * c + dz * s, z - dx * s + dz * c);
      shadowVertices.setY(i, y - walker.position.y + .034);
    }
    shadowVertices.needsUpdate = true;
  }

  // A single bounded draw for both rows of treads. Rebuild from past journey
  // timestamps so an offscreen pass or save reload leaves the same trail.
  const spacing = .9;
  const steps = Math.ceil(trackLifetime / spacing);
  const capacity = 2 * steps;
  const footprints: { tick: number; pose: ReturnType<typeof roamingPose> }[] = [];
  const geometry = new THREE.PlaneGeometry(.60, .43).rotateX(-Math.PI / 2);
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('trackOpacity', alpha);
  const material = new THREE.MeshBasicMaterial({ color: '#69422d', transparent: true, depthWrite: false });
  const size = 32;
  const texels = new Uint8Array(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const edge = Math.max(Math.abs(x - 15.5) / 14, Math.abs(y - 15.5) / 13)
      + .08 * Math.sin(14 * x + 19 * y);
    const grooves = x > 4 && x < 28 && (x % 8) < 3;
    texels[(y * size + x) * 4 + 3] = Math.max(0, Math.min(1, (1 - edge) * 6)) * (grooves ? 150 : 90);
  }
  material.map = new THREE.DataTexture(texels, size, size);
  material.map.magFilter = THREE.LinearFilter;
  material.map.needsUpdate = true;
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float trackOpacity; varying float vTrackOpacity;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrackOpacity = trackOpacity;');
    shader.fragmentShader = 'varying float vTrackOpacity;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vTrackOpacity;');
  };
  const tracks = new THREE.InstancedMesh(geometry, material, capacity);
  tracks.name = 'Fading Walker tracks';
  tracks.frustumCulled = false;
  tracks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  tracks.count = 0;
  basin.add(tracks);
  const along = new THREE.Vector3();
  const across = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  let lastTrail = -Infinity;
  let trailSeed = -1;

  // Hold the side choice while passing an obstacle, so someone stepping onto
  // the route does not make the Walker switch sides halfway through its detour.
  let walkerSide = 0;
  let pedestrianSide = 0;
  let lastTime = -Infinity;
  let journeyHour = 15.5;
  const passingSignal = createPassingSignal();
  return {
    walker,
    update(seconds: number, seed: number, player: BasinPoint, storm: number, reduced: boolean, pedestrian?: BasinPoint,
      hour = journeyHour, clearScene = true) {
      journeyHour = hour;
      if (seconds < lastTime || seed !== trailSeed) {
        walkerSide = pedestrianSide = 0;
        footprints.length = 0;
      }
      const previousTime = lastTime;
      lastTime = seconds;
      const scheduled = roamingPose(seconds, seed);
      const delay = Math.hypot(scheduled.x - player.x, scheduled.z - player.z);
      if (delay > 47) walkerSide = 0;
      else walkerSide ||= bypassSide(scheduled, player);
      if (!pedestrian || Math.hypot(scheduled.x - pedestrian.x, scheduled.z - pedestrian.z) > 36) pedestrianSide = 0;
      else pedestrianSide ||= bypassSide(scheduled, pedestrian);
      function aroundPlayer(when: number) {
        let next = roamingPose(when, seed);
        if (walkerSide) next = bypassWalker(next, player, walkerSide, 12);
        if (pedestrian && pedestrianSide) next = bypassWalker(next, pedestrian, pedestrianSide, 5);
        return next;
      }

      const pose = aroundPlayer(seconds);
      const before = (walkerSide || pedestrianSide) && !pose.stopped ? aroundPlayer(seconds - .12) : undefined;
      const yaw = before ? Math.atan2(pose.z - before.z, before.x - pose.x) : pose.yaw;
      const range = Math.hypot(pose.x - player.x, pose.z - player.z);
      walker.visible = range < 295 * (1 - .54 * storm);
      walker.position.set(pose.x, heightAt(pose.x, pose.z), pose.z);
      walker.rotation.y = yaw;
      const darkness = duskWeight(hour);
      const signal = darkness * (1 - THREE.MathUtils.smoothstep(range, 265, 395))
        * (1 - THREE.MathUtils.smoothstep(storm * range, 14, 75));
      nightRig.visible = signal > .015;
      const heading = nightRig.visible
        ? ((player.x - pose.x) * -Math.cos(yaw) + (player.z - pose.z) * Math.sin(yaw)) / Math.max(range, 1) : 0;
      const acknowledge = passingSignal(seconds, seed, scheduled.pass,
        nightRig.visible && darkness > .9 && storm < .15 && !reduced && clearScene,
        range >= 60 && range <= 85 && heading > .58 && pose.speed > .3);
      if (nightRig.visible) {
        const frontal = THREE.MathUtils.smoothstep(heading, -.15, .48);
        nightRig.position.copy(walker.position);
        nightRig.rotation.y = yaw;
        headlamps(signal * (.17 + .83 * frontal) * acknowledge);
        runningLamp(signal * (1 - frontal) * .59);
        beams(signal * .21 * (1 - THREE.MathUtils.smoothstep(range, 41, 88)) * acknowledge);
      }
      plates.visible = range < 66;
      contactShadow.visible = range < 115;
      if (walker.visible) {
        if (contactShadow.visible) updateShadow(pose.x, pose.z, yaw, storm);
        const stride = pose.speed * .74;
        const bounce = reduced ? 0 : Math.sin(pose.distance * 14.2) * .031 * stride;
        hull.position.y = bounce;
        dish.rotation.y = reduced || !pose.stopped ? 0 : Math.sin(seconds * .35) * 1.1;
        for (const leg of poseLegs) leg(pose.distance, stride, bounce, yaw);
      }

      tracks.visible = delay < 112;
      const latest = Math.floor(seconds / spacing);
      if (tracks.visible && latest >= 0 && (walkerSide || pedestrianSide) && Math.floor(previousTime / spacing) !== latest) {
        footprints[latest % steps] = { tick: latest, pose: aroundPlayer(latest * spacing) };
      }
      if (!tracks.visible || (seed === trailSeed && seconds >= lastTrail && seconds - lastTrail < .45)) return;
      lastTrail = seconds;
      trailSeed = seed;
      const lag = 1.45;
      const end = Math.floor((seconds - lag) / spacing);
      let i = 0;
      for (let tick = end; tick >= Math.max(0, Math.ceil((seconds - trackLifetime) / spacing)); tick--) {
        const when = tick * spacing;
        const saved = footprints[tick % steps];
        // Keep detour tracks fixed when the vehicle or pedestrian moves away.
        const past = saved?.tick === tick ? saved.pose : roamingPose(when, seed);
        if (past.speed < .28 || Math.hypot(past.x - player.x, past.z - player.z) > 60) continue;
        const s = Math.sin(past.yaw), c = Math.cos(past.yaw);
        for (const side of [-1, 1]) {
          const x = past.x + s * side * 1.46 + c * side * .14;
          const z = past.z + c * side * 1.46 - s * side * .14;
          const y = heightAt(x, z);
          along.set(c, (heightAt(x + c * .25, z - s * .25) - y) * 4, -s).normalize();
          across.set(s, (heightAt(x + s * .22, z + c * .22) - y) / .22, c).normalize();
          normal.crossVectors(across, along).normalize();
          matrix.makeBasis(along, normal, across).setPosition(x, y + .022, z);
          tracks.setMatrixAt(i, matrix);
          alpha.setX(i++, roamingTrackFade(seconds - when));
        }
      }
      tracks.count = i;
      tracks.instanceMatrix.needsUpdate = alpha.needsUpdate = true;
    },
  };
}
