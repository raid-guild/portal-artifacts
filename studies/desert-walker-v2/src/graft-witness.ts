import * as THREE from 'three';
import { DetailBatch } from './exterior';

const TAU = 2 * Math.PI;
const { lerp, clamp, smoothstep } = THREE.MathUtils;
type Point = readonly [number, number, number];
const point = (at: Point) => new THREE.Vector3(...at);
const up = new THREE.Vector3(0, 1, 0);
const lateral = new THREE.Vector3(0, 0, 1);

// Relative to the drone charging boss. The curled silhouette stays above
// the roof and well forward of the large growths over the rear axle.
const dock = [-1.16, 5.955, 0] as const;
const curled: Point[] = [
  [0, 0, 0], [.05, .31, -.095], [-.16, .50, -.35], [-.58, .60, -.45],
  [-.97, .59, -.29], [-1.09, .47, .06], [-.80, .50, .26],
];
const raised: Point[] = [
  [0, 0, 0], [.04, .89, -.13], [.29, 2.56, -.48], [-.28, 4.29, -.72],
  [-1.62, 5.15, -.66], [-3.29, 5.14, -.38], [-4.76, 4.53, .02],
];

type Strand = {
  radius: number; reach: number; phase: number; turns: number;
  start: number; end: number; color: number;
};
const strands: Strand[] = [
  { radius: .171, reach: 0, phase: 0, turns: 0, start: 0, end: 1, color: 0x684046 },
  { radius: .111, reach: .154, phase: .4, turns: 2.3, start: 0, end: 1, color: 0x975e63 },
  { radius: .121, reach: .154, phase: 2.55, turns: 2.32, start: 0, end: 1, color: 0x7f4b52 },
  { radius: .106, reach: .165, phase: 4.66, turns: 2.24, start: 0, end: 1, color: 0xa36966 },
  { radius: .037, reach: .228, phase: 1.38, turns: 2.04, start: .01, end: .97, color: 0x543a43 },
  { radius: .028, reach: .245, phase: 3.71, turns: 2.42, start: 0, end: 1, color: 0xbc806c },
  { radius: .026, reach: .24, phase: .99, turns: 2.62, start: .06, end: .95, color: 0x986761 },
  { radius: .023, reach: .28, phase: 5.4, turns: 1.96, start: .20, end: .84, color: 0x482f40 },
  { radius: .019, reach: .28, phase: 2.0, turns: 3.58, start: .18, end: 1, color: 0x735c51 },
  { radius: .015, reach: .4, phase: 3.8, turns: 2.64, start: .45, end: 1, color: 0x5e444d },
  { radius: .013, reach: .44, phase: .8, turns: 2.7, start: .31, end: .83, color: 0x765449 },
  { radius: .014, reach: .42, phase: 5.8, turns: 3.06, start: .59, end: 1, color: 0x603543 },
];

function flesh() {
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff, vertexColors: true, roughness: .54, metalness: 0,
  });
  material.customProgramCacheKey = () => 'graft-witness-tissue';
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vVessel;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvVessel = uv;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vVessel;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float fibers = .12 * sin(vVessel.y * 157. + sin(vVessel.x * 6.283) * 2.)
          + .077 * sin(vVessel.y * 702. + vVessel.x * 87.);
        float bands = .12 * sin(vVessel.y * 94. + vVessel.x * 12.566);
        float blotch = .12 * sin(vVessel.x * 18.849 + sin(vVessel.y * 20.) * .55) * sin(vVessel.y * 31.8);
        diffuseColor.rgb *= .86 + fibers + bands + blotch;
      `);
  };
  return material;
}

function makeBraid(low: boolean, parent: THREE.Object3D) {
  const skin = flesh();
  const segments = low ? 25 : 42;
  const sides = low ? 7 : 9;
  const palette = strands.slice(0, low ? 9 : strands.length);
  const ring = sides + 1;
  const block = (segments + 1) * ring;
  const count = block * palette.length;
  const coords = new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const normals = new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const color = new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3);
  const uv = new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2);
  const indices = new Uint16Array(segments * sides * palette.length * 6);
  const sample = new THREE.Color();
  let index = 0;
  palette.forEach((strand, n) => {
    const base = new THREE.Color(strand.color);
    for (let i = 0; i <= segments; i++) for (let j = 0; j <= sides; j++) {
      const u = i / segments;
      const v = j / sides;
      const vertex = n * block + i * ring + j;
      sample.copy(base).multiplyScalar(.83 + .16 * Math.sin(u * 17 + n * 1.17) + .14 * Math.sin(v * TAU));
      color.setXYZ(vertex, sample.r, sample.g, sample.b);
      uv.setXY(vertex, u, v);
      if (i === segments || j === sides) continue;
      indices[index++] = vertex;
      indices[index++] = vertex + 1;
      indices[index++] = vertex + ring;
      indices[index++] = vertex + 1;
      indices[index++] = vertex + ring + 1;
      indices[index++] = vertex + ring;
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', coords);
  geometry.setAttribute('normal', normals);
  geometry.setAttribute('color', color);
  geometry.setAttribute('uv', uv);
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  const mesh = new THREE.Mesh(geometry, skin);
  mesh.name = 'Witness · braided tendril';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  parent.add(mesh);

  const center = new THREE.Vector3();
  const prior = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const s = Array.from({ length: ring }, (_, i) => Math.sin(i / sides * TAU));
  const c = Array.from({ length: ring }, (_, i) => Math.cos(i / sides * TAU));

  return (curve: THREE.CatmullRomCurve3, growth: number, time: number, surge: number) => {
    palette.forEach((strand, n) => {
      for (let i = 0; i <= segments; i++) {
        const u = i / segments;
        const at = lerp(strand.start, strand.end, u);
        curve.getPoint(at, center);
        curve.getPoint(Math.max(0, at - .004), prior);
        curve.getPoint(Math.min(1, at + .004), tangent).sub(prior).normalize();
        normal.crossVectors(tangent, lateral).normalize();
        binormal.crossVectors(tangent, normal);
        const angle = strand.phase + at * (strand.turns * TAU + .6 * (1 - growth)) + .19 * Math.sin(at * 8 - time * 1.55);
        const taper = lerp(1.20, .54, smoothstep(at, .05, .96)) + .28 * smoothstep(at, .91, 1);
        const bow = n > 8 ? .59 + .48 * Math.sin(u * Math.PI) * growth : 1;
        const reach = strand.reach * taper * bow * lerp(.76, 1, growth);
        center.addScaledVector(normal, Math.cos(angle) * reach).addScaledVector(binormal, Math.sin(angle) * reach);
        const pulse = Math.pow(Math.max(0, Math.cos(time * (6.03 + 2.1 * surge) - at * 7.7)), 6);
        const ridge = 1 + .057 * Math.sin(at * 89 + n * .66) + .043 * Math.sin(at * 163);
        const ends = n > 6 ? .47 + .53 * Math.sin(u * Math.PI) : 1;
        const radius = strand.radius * taper * ridge * ends * (1 + .12 * pulse * (1 + surge));
        for (let j = 0; j <= sides; j++) {
          const v = n * block + i * ring + j;
          const x = normal.x * c[j] + binormal.x * s[j];
          const y = normal.y * c[j] + binormal.y * s[j];
          const z = normal.z * c[j] + binormal.z * s[j];
          coords.setXYZ(v, center.x + radius * x, center.y + radius * y, center.z + radius * z);
          normals.setXYZ(v, x, y, z);
        }
      }
    });
    coords.needsUpdate = true;
    normals.needsUpdate = true;
  };
}

function addOcellus(parent: THREE.Group, offset: Point, normal: Point, radius: number, n: number, low: boolean) {
  const socket = new THREE.Group();
  socket.position.copy(point(offset));
  const facing = new THREE.Vector3(0, 0, 1);
  socket.quaternion.setFromUnitVectors(facing, point(normal).normalize());
  parent.add(socket);

  const glow = { value: 0 };
  const gaze = { value: new THREE.Vector2() };
  const eyeMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xd8ae6b, roughness: .32, metalness: 0, clearcoat: 1, clearcoatRoughness: .12, specularIntensity: .84,
  });
  eyeMaterial.customProgramCacheKey = () => 'graft-witness-ocellus';
  eyeMaterial.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { gaze, glow });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 ocellus;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nocellus = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec2 gaze;
      uniform float glow;
      varying vec3 ocellus;
    `).replace('#include <color_fragment>', `#include <color_fragment>
      vec2 p = ocellus.xy - gaze;
      float r = length(p);
      float angle = atan(p.y, p.x + .00001);
      float irisEdge = .758 + .018 * cos(angle * 11.);
      float noiseRing = .6 + .21 * sin(angle * 71. + r * 18. + sin(angle * 17.))
        + .12 * sin(angle * 217. + r * 53.) + .08 * sin(r * 98. + angle * 17.);
      vec3 amber = mix(vec3(.21, .073, .026), vec3(.75, .475, .104), noiseRing);
      amber += vec3(.12, .060, .007) * exp(-25. * abs(r - .57));
      vec3 limbus = mix(amber, vec3(.095, .040, .024), smoothstep(.69, .79, r));
      vec3 outside = vec3(.33, .214, .137);
      float vein = smoothstep(.87, .98, sin(angle * 30. + r * 54.) * sin(angle * 17.));
      outside *= 1. - vein * .55;
      vec3 col = mix(limbus, outside, smoothstep(irisEdge, .86, r));
      col = mix(vec3(.009, .006, .005), col, smoothstep(.302 + glow * .21, .321 + glow * .21, r));
      float witnessCatchlight = 1. - smoothstep(.032, .126, length(ocellus.xy - vec2(-.26,.29)));
      col = mix(col, vec3(.88,.76,.59), witnessCatchlight * .95);
      diffuseColor.rgb *= mix(outside, col, smoothstep(.11,.24,ocellus.z));
    `);
  };
  const segments = low ? 20 : 29;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(1, segments, low ? 12 : 18), eyeMaterial);
  eye.scale.set(radius, radius * .86, radius * .64);
  eye.receiveShadow = true;
  socket.add(eye);

  const rimGeometry = new THREE.TorusGeometry(radius * .915, radius * .135, 7, segments);
  const rimVertices = rimGeometry.getAttribute('position');
  for (let i = 0; i < rimVertices.count; i++) {
    const x = rimVertices.getX(i);
    const y = rimVertices.getY(i);
    const z = rimVertices.getZ(i);
    const angle = Math.atan2(y, x);
    const fold = 1 + .049 * Math.sin(angle * 3 + n + .46) + .025 * Math.sin(angle * 7 + n * .32);
    rimVertices.setXYZ(i, x * fold, y * fold, z + radius * .08 * Math.sin(angle * 2 + n));
  }
  rimGeometry.computeVertexNormals();
  const rim = new THREE.Mesh(rimGeometry, new THREE.MeshStandardMaterial({
    color: 0x885552, roughness: .48,
  }));
  rim.scale.set(1.06, .89, .78);
  rim.position.z = radius * .29;
  socket.add(rim);
  const folds = new DetailBatch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 }));
  for (let side = 0; side < 2; side++) {
    for (let row = 0; row < 3; row++) {
      const trace: [number, number, number][] = [];
      for (let i = 0; i <= 15; i++) {
        const a = (i / 15 + side) * Math.PI;
        const drift = (1.011 + .102 * row) * radius;
        const ragged = 1 + .04 * Math.sin(a * 5.8 + row * 1.7) + .07 * Math.sin(a * 2.5 + n);
        trace.push([Math.cos(a) * drift * ragged, Math.sin(a) * drift * .89 * ragged,
          radius * (.34 - .18 * row + .06 * Math.sin(i * .7 + row))]);
      }
      folds.tube(trace, radius * (.095 - row * .017), row === 1 ? 0x68434b : 0xab7067, low ? 13 : 19);
    }
  }
  folds.mount(socket, 'Raised organic eyelids');
  return (time: number, growth: number, surge: number) => {
    const cycle = (time * (1 + .12 * n) + .86 * n) % 4.82;
    const blink = 1 - smoothstep(Math.abs(cycle - 2.06), .015, .171);
    eye.scale.y = radius * (.86 - (.65 * blink + .12 * (1 - growth)) * (1 - .3 * surge));
    gaze.value.set(.126 * Math.sin(time * .93 + n * 1.7), .08 * Math.sin(time * .68 + n * 4.7));
    glow.value = clamp(.21 + .14 * Math.sin(time * 1.66 + n * .67) + .6 * surge, 0, 1);
  };
}

function makeCrown(parent: THREE.Group, low: boolean) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62 });
  const tissue = new DetailBatch(material);
  const origin = new THREE.Vector3();
  const backing = new THREE.Vector3();
  function nodule(at: Point, dimensions: Point, color: number) {
    const g = new THREE.SphereGeometry(1, low ? 12 : 19, low ? 8 : 12);
    const [sx, sy, sz] = dimensions;
    const positions = g.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const y = positions.getY(i);
      const z = positions.getZ(i);
      const lobe = 1 + .051 * Math.sin(x * 10) * Math.cos(y * 11 + z * 8) + .043 * Math.sin(z * 5 + y * 4);
      positions.setXYZ(i, x * sx * lobe, y * sy * lobe, z * sz * lobe);
    }
    g.computeVertexNormals();
    tissue.add(g, color, point(at));
  }
  nodule([0, 0, .03], [.55, .39, .40], 0x764953);
  nodule([-.335, .29, -.02], [.235, .21, .168], 0x95645f);
  nodule([.24, .36, .012], [.205, .19, .187], 0x865759);
  nodule([.38, -.32, .03], [.22, .19, .17], 0x90615b);
  for (let k = 0; k < 15; k++) {
    const a = k / 15 * TAU;
    const x = Math.cos(a);
    const y = Math.sin(a);
    const thickness = .016 + .016 * (.5 + .5 * Math.sin(k * 17.77));
    const length = .38 + .4 * (.5 + .5 * Math.sin(k * 4.23));
    const line: [number, number, number][] = [
      [x * .2, y * .23, .36], [x * .44, y * .32, .23], [x * .53, y * .38, -.13],
      [x * length, y * length * .65 - .13, -.18], [x * (length + .13), y * length * .76 - .33, -.10],
    ];
    const samples = low ? 10 : 16;
    const sides = 6;
    const path = new THREE.CatmullRomCurve3(line.map(point));
    const filament = new THREE.TubeGeometry(path, samples, thickness, sides);
    const vertices = filament.getAttribute('position');
    const surface = new THREE.Vector3();
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      path.getPointAt(t, backing);
      const taper = lerp(1, .13, smoothstep(t, .46, 1));
      for (let j = 0; j <= sides; j++) {
        const vertex = i * (sides + 1) + j;
        surface.fromBufferAttribute(vertices, vertex).lerp(backing, 1 - taper);
        vertices.setXYZ(vertex, surface.x, surface.y, surface.z);
      }
    }
    filament.computeVertexNormals();
    tissue.add(filament, k % 3 === 2 ? 0xbe816b : k % 3 ? 0x75484c : 0x57343e, origin);
  }
  tissue.mount(parent, 'Witness · nerve crown');
  const eyes = [
    addOcellus(parent, [.03, -.075, -.275], [.02, .035, -1], .381, 0, low),
    addOcellus(parent, [-.36, .28, -.149], [-.46, .23, -.86], .162, 1, low),
    addOcellus(parent, [.242, .384, -.097], [.24, .57, -.81], .123, 2, low),
    addOcellus(parent, [.425, -.294, -.103], [.55, -.48, -.79], .166, 3, low),
  ];
  return (time: number, growth: number, surge: number) => {
    for (const eye of eyes) eye(time, growth, surge);
  };
}

export function addGraftWitness(walker: THREE.Object3D, low: boolean) {
  const organ = new THREE.Group();
  organ.name = 'Graft Witness';
  organ.position.copy(point(dock));
  walker.add(organ);

  const collar = new DetailBatch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .71 }));
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU;
    const c = Math.cos(a);
    const s = Math.sin(a);
    collar.tube([[c * .23, .22, s * .22], [c * .36, .04, s * .36], [c * .47, -.09, s * .47],
      [c * .50, -.17, s * .49], [c * .58, -.29, s * .50]],
    .035 + .013 * (i % 3), i % 3 === 1 ? 0xb17766 : 0x75444f, 12);
  }
  collar.mount(organ, 'Witness · roots in charging collar');

  const nodes = curled.map(point);
  const curve = new THREE.CatmullRomCurve3(nodes, false, 'catmullrom', .46);
  const shape = makeBraid(low, organ);
  const bulb = new THREE.Group();
  bulb.name = 'Witness · eye cluster';
  organ.add(bulb);
  const observe = makeCrown(bulb, low);

  const focus = new THREE.Object3D();
  focus.name = 'Witness · optical axis';
  focus.rotation.y = Math.PI / 2;
  organ.add(focus);
  let extension = 0;

  function pose(time: number, growth: number, surge: number) {
    extension = clamp(growth, 0, 1);
    nodes.forEach((p, i) => {
      // The tension travels from the collar out, deliberately leaving the tip
      // curled until the stalk lifts clear of the roof hardware.
      const bend = smoothstep(extension * 1.31 - i * .052, 0, 1);
      const amount = i / (nodes.length - 1);
      p.set(lerp(curled[i][0], raised[i][0], bend),
        lerp(curled[i][1], raised[i][1], bend), lerp(curled[i][2], raised[i][2], bend));
      const sway = amount * smoothstep(extension, .15, .97);
      p.x += Math.sin(time * 1.28 - amount * 4.2) * sway * (.18 + surge * .17);
      p.y += Math.cos(time * .82 - amount * 4.) * sway * .053;
      p.z += Math.sin(time * 1.02 - amount * 2.7) * sway * (.27 + surge * .22);
    });
    shape(curve, extension, time, surge);
    bulb.position.copy(nodes[nodes.length - 1]);
    bulb.rotation.set(.06 + .18 * Math.sin(time * .94), lerp(.78, .54, extension) + .14 * Math.sin(time * .65),
      .16 * Math.cos(time * .74));
    bulb.scale.setScalar(.78 + .24 * extension + .035 * Math.sin(time * 2.6));
    // The view hovers just above the corneas, outside the surrounding skin.
    // A 360° sweep can tilt down without clipping through the nearest eye.
    focus.position.copy(bulb.position).addScaledVector(up, .78);
    focus.position.x -= .43;
    observe(time, extension, surge);
  }

  pose(0, 0, 0);
  return {
    focus,
    pose,
    get extension() { return extension; },
    renderPose(time: number, surge: number) {
      pose(time, extension, surge);
    },
    update(dt: number, time: number, deployed: boolean, surge: number, defer = false) {
      const step = clamp(dt, 0, .5) * (deployed ? .53 : .69);
      extension = clamp(extension + (deployed ? step : -step), 0, 1);
      if (!defer) pose(time, extension, surge);
    },
  };
}
