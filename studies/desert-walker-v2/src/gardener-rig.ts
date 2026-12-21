import * as THREE from 'three';
import { DetailBatch } from './exterior';

type Point = readonly [number, number, number];

const iron = 0x3e3024;
const bronze = 0x82502a;
const brass = 0xbc8b47;
const highlight = 0xe9b864;
const copper = 0xa85e37;
const bolt = 0xccb07b;

const axisX = new THREE.Vector3(1, 0, 0);
const axisY = new THREE.Vector3(0, 1, 0);
const cylinderX = new THREE.Quaternion().setFromUnitVectors(axisY, axisX);
const ringX = new THREE.Quaternion().setFromAxisAngle(axisY, Math.PI / 2);

export function addCultivationRig(walker: THREE.Object3D, low: boolean) {
  const rig = new THREE.Group();
  rig.name = 'Gardener cultivation rig';
  walker.add(rig);
  const structure = new DetailBatch(new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .68, metalness: .23,
  }));
  const leaves = new DetailBatch(new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .93, side: THREE.DoubleSide,
  }));
  const glass = new THREE.MeshStandardMaterial({
    color: 0x98cb56, emissive: 0x26360d, emissiveIntensity: .44,
    transparent: true, opacity: .55, depthWrite: false, roughness: .29,
  });
  const culture = new THREE.MeshStandardMaterial({
    color: 0x6e972c, emissive: 0x66821a, emissiveIntensity: .54,
    roughness: .48,
  });
  const glassGeometry = new THREE.CylinderGeometry(.50, .50, 1.58, 28);
  // Give the liquid a visible flat meniscus in the curved green sight glass.
  const liquidProfile = new THREE.Shape();
  liquidProfile.absarc(0, 0, .48, Math.PI * 1.09, Math.PI * 1.91, false);
  liquidProfile.closePath();
  const liquidGeometry = new THREE.ExtrudeGeometry(liquidProfile, { depth: 1.56, bevelEnabled: false });
  liquidGeometry.translate(0, 0, -.78);
  liquidGeometry.rotateY(Math.PI / 2);

  function valve(at: Point, radius: number, side: number) {
    const [x, y, z] = at;
    const out = new THREE.Vector3(0, 0, side);
    structure.cylinder(new THREE.Vector3(x, y, z - .03 * side), out, radius * .46, .20, bronze);
    structure.add(new THREE.TorusGeometry(radius, .014, 6, 15), highlight, new THREE.Vector3(x, y, z));
    for (let i = 0; i < 3; i++) {
      const angle = i * Math.PI * 2 / 3;
      structure.rod(at, [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, z], .013, brass);
    }
  }

  function vine(side: number) {
    const points: Point[] = [
      [2.93, 4.34, side * 1.63], [2.53, 4.37, side * 1.87], [2.2, 4.18, side * 2.18],
      [2.00, 3.97, side * 2.25], [1.66, 4.10, side * 2.18], [1.39, 3.81, side * 2.10],
      [1.46, 3.46, side * 2.02], [1.29, 3.35, side * 1.92],
    ].map(([x, y, z]) => [x + .94, y + .36, z]);
    structure.tube(points, .016, 0x455224);
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'centripetal');
    const petal = new THREE.SphereGeometry(1, 6, 3);
    const leaf = new THREE.SphereGeometry(1, 6, 3);
    for (let i = 0; i < 31; i++) {
      const along = i / 31;
      const p = curve.getPoint(along);
      const tilt = i * 2.401;
      const edge = new THREE.Vector3(p.x + .11 * Math.cos(tilt), p.y + .12 * Math.sin(tilt), p.z + side * .061);
      leaves.add(leaf.clone().scale(.051, .115, .015),
        [0x4b6e2e, 0x789843, 0x9ab84b, 0x6a8b36][i % 4], edge,
        new THREE.Quaternion().setFromEuler(new THREE.Euler(side * .31, i * .3, tilt)));
      if (i % 7 !== 0) continue;
      const flower = edge.clone().add(new THREE.Vector3(.032, .027, side * .033));
      for (let ring = 0; ring < 5; ring++) {
        const angle = ring * Math.PI * 2 / 5 + tilt;
        leaves.add(petal.clone().scale(.037, .022, .013), 0xf8e5ad,
          flower.clone().add(new THREE.Vector3(.039 * Math.cos(angle), .039 * Math.sin(angle), 0)),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), angle));
      }
      leaves.add(petal.clone().scale(.026, .026, .022), 0xe4a62c, flower);
    }
    petal.dispose();
    leaf.dispose();
  }

  for (const side of [-1, 1]) {
    // The high saddles leave a clear sightline through the rearmost portholes.
    const x = 2.67;
    const y = 4.34;
    const z = side * 1.72;
    const at = new THREE.Vector3(x, y, z);
    const tank = new THREE.Mesh(glassGeometry, glass);
    tank.position.copy(at);
    tank.quaternion.copy(cylinderX);
    rig.add(tank);
    const fluid = new THREE.Mesh(liquidGeometry, culture);
    fluid.position.copy(at);
    rig.add(fluid);
    for (const direction of [-1, 1]) {
      const endX = x + direction * .82;
      structure.add(new THREE.SphereGeometry(.51, 20, 9).scale(.41, 1, 1), bronze, new THREE.Vector3(endX, y, z));
      structure.cylinder(new THREE.Vector3(endX, y, z), axisX, .518, .14, brass, 24);
      structure.cylinder(new THREE.Vector3(endX + direction * .174, y, z), axisX, .19, .07, iron, 12);
      structure.cylinder(new THREE.Vector3(endX + direction * .217, y, z), axisX, .125, .06, bolt, 12);
      for (let i = 0; i < 10; i++) {
        const angle = i * Math.PI * 2 / 10;
        const normal = new THREE.Vector3(0, Math.cos(angle), Math.sin(angle));
        const radial = new THREE.Vector3(endX, y, z).addScaledVector(normal, .523);
        structure.cylinder(radial, normal, .031, .026, bolt, 6);
      }
      for (const ridge of [-.065, .065]) {
        structure.add(new THREE.TorusGeometry(.510, .023, 5, 24), highlight,
          new THREE.Vector3(endX + ridge, y, z), ringX);
      }
    }
    for (const strap of [-.38, .39]) {
      structure.cylinder(new THREE.Vector3(x + strap, y, z), axisX, .517, .084, brass, 25);
      // Closed ring straps mask the liquid. Only their rim can be seen outside the glass.
      structure.add(new THREE.TorusGeometry(.516, .011, 5, 28), highlight,
        new THREE.Vector3(x + strap + .039, y, z), ringX);
      structure.box([x + strap, y - .425, z - side * .35], [.17, .21, .25], iron);
      structure.rod([x + strap, y - .50, z], [x + strap, y - .79, side * 1.00], .058, bronze);
      structure.rod([x + strap, y - .50, z], [x + strap + .20, y - 1.20, side * 1.06], .04, bolt);
    }
    structure.tube([[x - .83, y + .28, z], [x - .96, y + .47, z], [x - .95, y + .64, z - side * .18],
      [x - .80, y + .65, z - side * .33], [x - .67, y + .66, side * .90]], .065, copper);
    structure.tube([[x + .57, y - .39, z], [x + .70, y - .57, z], [x + 1.05, y - .64, z - side * .03],
      [x + 1.23, y - .79, z - side * .22], [x + .93, y - 1.36, side * 1.31], [3.58, 2.78, side * 1.26]], .062, copper);
    structure.tube([[x - .50, y - .43, z], [x - .61, y - .44, z], [x - .87, y - .32, z - side * .29],
      [x - .96, y - .19, side * 1.20]], .046, iron);
    const gauge = new THREE.Vector3(x - .31, y - .31, z + side * .48);
    const normal = new THREE.Vector3(0, 0, side);
    structure.cylinder(gauge, normal, .142, .096, bronze, 19);
    gauge.addScaledVector(normal, .055);
    structure.cylinder(gauge, normal, .106, .019, 0xf8dfa9, 19);
    const faceZ = gauge.z + side * .014;
    structure.rod([gauge.x, gauge.y, faceZ], [gauge.x + .052, gauge.y + .052, faceZ], .012, 0x872d1b, 5);
    for (let i = 0; i < 7; i++) {
      const angle = Math.PI * (.08 + i * .14);
      structure.rod([gauge.x + .086 * Math.cos(angle), gauge.y + .086 * Math.sin(angle), faceZ],
        [gauge.x + .071 * Math.cos(angle), gauge.y + .071 * Math.sin(angle), faceZ], .004, iron, 4);
    }
    valve([x + .56, y - .42, z + side * .36], .105, side);
    structure.cylinder(new THREE.Vector3(x + .26, y + .51, z), axisY, .105, .065, bronze, 12);
    structure.cylinder(new THREE.Vector3(x + .26, y + .57, z), axisY, .125, .051, bolt, 12);
    vine(side);
  }

  // Folding truss below the exhaust. The mechanical joints remain readable
  // against the taller spray, and the pipe stays clear of the rear feet.
  const nozzlePositions: Point[] = [];
  for (const side of [-1, 1]) {
    const boom: Point[] = [[3.58, 2.78, side * 1.26], [4.68, 2.76, side * 1.49],
      [5.02, 2.71, side * 2.46], [5.10, 2.65, side * 3.51]];
    structure.tube(boom, .037, copper, 23);
    structure.rod([3.55, 2.98, side * .70], boom[0], .067, iron);
    structure.rod(boom[0], [4.66, 2.97, side * 1.49], .054, iron);
    for (let i = 1; i < boom.length; i++) {
      const base = boom[i];
      const prev = boom[i - 1];
      const upper: Point = [base[0] - .055, base[1] + .19 - .022 * i, base[2]];
      const upperPrev: Point = [prev[0] - .055, prev[1] + .19 - .022 * (i - 1), prev[2]];
      structure.rod(upperPrev, upper, .035, brass);
      structure.rod(prev, upper, .026, bronze);
      structure.rod(upperPrev, base, .027, highlight);
      structure.cylinder(new THREE.Vector3(...base), axisX, .081, .063, bronze, 8);
      structure.cylinder(new THREE.Vector3(base[0] + .043, base[1], base[2]), axisX, .038, .027, bolt, 6);
      for (const blend of [.35, .78]) {
        const outlet = new THREE.Vector3(...prev).lerp(new THREE.Vector3(...base), blend);
        structure.cylinder(outlet, axisY, .046, .076, brass);
        outlet.y -= .061;
        structure.cylinder(outlet, axisY, .055, .041, highlight);
        nozzlePositions.push([outlet.x, outlet.y, outlet.z]);
      }
    }
  }
  structure.mount(rig, 'Brass vessels, plumbing and spreader').castShadow = true;
  leaves.mount(rig, 'Flowering vines on cultivation vessels');

  return addSeedSpray(rig, nozzlePositions, low);
}

function addSeedSpray(parent: THREE.Group, outlets: Point[], low: boolean) {
  const count = outlets.length * (low ? 17 : 37);
  const positions = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const swirl = new Float32Array(count);
  const size = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions.set(outlets[i % outlets.length], i * 3);
    phase[i] = (i * .61803399) % 1;
    swirl[i] = (i * .38196601) % 1;
    size[i] = .5 + (i * .414214) % 1;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('phase', new THREE.BufferAttribute(phase, 1));
  geometry.setAttribute('swirl', new THREE.BufferAttribute(swirl, 1));
  geometry.setAttribute('grainSize', new THREE.BufferAttribute(size, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, ratio: { value: 1 } },
    vertexShader: `
      attribute float phase;
      attribute float swirl;
      attribute float grainSize;
      uniform float time;
      uniform float ratio;
      varying float heat;
      void main() {
        float age = fract(phase + time * (.64 + swirl * .38));
        vec3 location = position;
        location.x += age * (1.2 + swirl * 3.7);
        location.y -= age * (.56 + age * 2.23) + .07 * sin(age * 9. + phase * 6.283);
        location.z += age * ((swirl - .5) * 2.8 + .28 * sin(time * 4. + phase * 10.));
        heat = (1. - smoothstep(.46, 1., age)) * smoothstep(0., .045, age);
        vec4 view = modelViewMatrix * vec4(location, 1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = ratio * clamp(57. * grainSize / -view.z, 1.25, 6.);
      }`,
    fragmentShader: `
      varying float heat;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float halo = (1. - smoothstep(.16, 1., r)) * heat;
        gl_FragColor = vec4(mix(vec3(1., .52, .13), vec3(1., .97, .67), 1. - r), halo * .94);
      }`,
  });
  const spray = new THREE.Points(geometry, material);
  spray.frustumCulled = false;
  spray.visible = false;
  spray.name = 'Windblown golden seed spray';
  parent.add(spray);
  return (time: number, ratio: number, planting: boolean) => {
    spray.visible = planting;
    material.uniforms.time.value = time;
    material.uniforms.ratio.value = ratio;
  };
}
