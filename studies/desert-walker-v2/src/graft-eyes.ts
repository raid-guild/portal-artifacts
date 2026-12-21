import * as THREE from 'three';
import { DetailBatch } from './exterior';

type Point = readonly [number, number, number];
type EyeSpec = {
  name: string;
  position: Point;
  normal: Point;
  radius: Point;
  hue: number;
  blinkOffset: number;
  cloudy?: boolean;
};
const TAU = Math.PI * 2;
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const vector = (point: Point) => new THREE.Vector3(...point);
const forward = new THREE.Vector3(0, 0, 1);

function warmVeins(low: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = low ? 256 : 512;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(canvas.width, canvas.height);
  ctx.lineCap = 'round';
  ctx.fillStyle = '#cda98a';
  ctx.fillRect(0, 0, 1, 1);
  const gradient = ctx.createRadialGradient(.5, .5, .18, .5, .5, .52);
  gradient.addColorStop(0, '#ffedd1');
  gradient.addColorStop(.65, '#ddbd91');
  gradient.addColorStop(1, '#937568');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1, 1);

  let seed = 39617;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 2300; i++) {
    ctx.fillStyle = i % 2 ? '#6a3d342a' : '#fff2d928';
    ctx.fillRect(next(), next(), .001 + next() * .006, .001 + next() * .004);
  }

  function branch(theta: number, radius: number, length: number, width: number, depth: number) {
    const bend = (next() - .5) * .5;
    const samples = 6;
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const angle = theta + t * bend + Math.sin(t * 9.5) * .056 * t;
      const r = radius - t * length;
      const x = .5 + Math.cos(angle) * r;
      const y = .5 + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineWidth = width;
    ctx.strokeStyle = depth === 2 ? '#7c35489a' : '#77334880';
    ctx.stroke();
    if (depth <= 0 || radius - length < .21) return;
    for (const side of [-1, 1]) {
      branch(theta + bend * .6 + side * .19, radius - length * .62, length * (.55 + next() * .27), width * .65, depth - 1);
    }
  }
  for (let i = 0; i < 33; i++) {
    branch(i * TAU / 33 + next() * .08, .50, .076 + next() * .18, .0012 + next() * .0047, 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function eyeSurface(veins: THREE.Texture, spec: EyeSpec) {
  const pupil = { value: 0 };
  const gaze = { value: new THREE.Vector2() };
  const iris = { value: new THREE.Color(spec.hue) };
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: .76, metalness: 0, map: veins,
    clearcoat: 1, clearcoatRoughness: .085,
    specularIntensity: .9,
  });
  material.customProgramCacheKey = () => 'graft-eye-iris';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { gaze, pupil, iris });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 eyeLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\neyeLocal = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '')
      .replace('#include <common>', `#include <common>
      uniform vec2 gaze;
      uniform float pupil;
      uniform vec3 iris;
      varying vec3 eyeLocal;

      float eyeHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
    `).replace('#include <color_fragment>', `#include <color_fragment>
      vec2 eyeUV = eyeLocal.xy - gaze;
      eyeUV.y *= .96;
      float radius = length(eyeUV + vec2(0.0001));
      float angle = atan(eyeUV.y, eyeUV.x);
      float rim = .733 + sin(angle * 7.) * .012 + sin(angle * 17.) * .006;
      float fibers = sin(angle * 43. + sin(angle * 13.) * 2. + radius * 18.) * .22
        + sin(angle * 103. + sin(radius * 51.) + sin(angle * 9.) * 3.) * .18
        + sin(angle * 172. - 22. * radius) * .12 + sin(angle * 234. + 54. * radius) * .09;
      float strata = sin(72. * radius + sin(angle * 12.) + angle * 2.) * .08;
      float center = .238 + .213 * pupil + .008 * sin(19. * angle);
      float pupilMask = 1. - smoothstep(center - .013, center + .018, radius);
      float irisMask = 1. - smoothstep(rim - .028, rim + .03, radius);
      float limbus = smoothstep(rim - .17, rim + .005, radius);
      float collar = exp(-14. * abs(radius - center - .072));
      vec3 warm = iris * (.79 + fibers + strata + collar * .22) + vec3(.026,.009,.003);
      warm *= 1. - .74 * limbus;
      vec3 sclera = texture2D(map, eyeLocal.xy * .5 + .5).rgb;
      sclera = mix(vec3(.47,.28,.20), sclera, .82);
      sclera *= .94 - .25 * smoothstep(.68, 1.05, radius);
      vec3 organ = mix(sclera, warm, irisMask * step(.0, eyeLocal.z));
      organ = mix(organ, vec3(.005,.0025,.006), pupilMask * step(.0, eyeLocal.z));
      diffuseColor.rgb *= organ;
    `).replace('#include <opaque_fragment>', `float highlightMask = smoothstep(.11,.24,eyeLocal.z);
      vec2 reflection = eyeLocal.xy - vec2(.32,.28);
      reflection.x += .18 * reflection.y;
      vec2 curved = reflection / (1. + .35 * dot(reflection,reflection));
      float skyGlint = 1. - smoothstep(.62, 1.0, length(curved / vec2(.42,.31)));
      vec2 bars = abs(fract(vec2(curved.x * 3.7, curved.y * 5.4) + vec2(.24,.22)) - .5);
      float panes = smoothstep(.065,.105,bars.x) * smoothstep(.065,.10,bars.y);
      float sun = 1. - smoothstep(.028,.063,length(reflection - vec2(.075,.097)));
      float grain = eyeHash(floor(eyeLocal.xy * 518.)) - .5;
      outgoingLight += highlightMask * (skyGlint * panes * vec3(.23,.135,.078) + sun * vec3(.76,.48,.27)) * (.88 + .15 * grain);
      #include <opaque_fragment>
    `);
  };
  return { material, pupil, gaze };
}

function lidSurface(spec: EyeSpec) {
  const material = new THREE.MeshStandardMaterial({ roughness: .58, color: 0x885452 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 lidUV;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nlidUV = uv;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 lidUV;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float furrow = sin(lidUV.y * 67. + sin(lidUV.x * 16.) * 1.1);
        float fibers = sin(lidUV.x * 179. + lidUV.y * 49.);
        float wetRim = 1. - smoothstep(.015,.23,lidUV.y);
        float mottled = .74 + .15 * furrow + .1 * fibers + .19 * sin(lidUV.x * 33. + lidUV.y * 28.);
        diffuseColor.rgb *= mottled + wetRim * .46;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.31,.125,.096), wetRim * .32);
        diffuseColor.rgb *= .69 + .31 * sin(lidUV.x * 3.14159);
      `);
  };
  material.color.setHex(spec.cloudy ? 0x6c4447 : 0x925d55);
  return material;
}

function makeLid(parent: THREE.Group, spec: EyeSpec, upper: boolean, low: boolean) {
  const columns = low ? 20 : 32;
  const rows = low ? 6 : 8;
  const positions = new THREE.BufferAttribute(new Float32Array((columns + 1) * (rows + 1) * 3), 3)
    .setUsage(THREE.DynamicDrawUsage);
  const normals = new THREE.BufferAttribute(new Float32Array(positions.array.length), 3).setUsage(THREE.DynamicDrawUsage);
  const uv = new THREE.BufferAttribute(new Float32Array((columns + 1) * (rows + 1) * 2), 2);
  const indices: number[] = [];
  for (let i = 0; i <= columns; i++) {
    for (let j = 0; j <= rows; j++) {
      const index = i * (rows + 1) + j;
      uv.setXY(index, i / columns, j / rows);
      if (i === columns || j === rows) continue;
      const next = index + rows + 1;
      if (upper) indices.push(index, next, index + 1, next, next + 1, index + 1);
      else indices.push(index, index + 1, next, next, index + 1, next + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('normal', normals);
  geometry.setAttribute('uv', uv);
  geometry.setIndex(indices);
  const lid = new THREE.Mesh(geometry, lidSurface(spec));
  lid.frustumCulled = false;
  lid.receiveShadow = true;
  parent.add(lid);

  let last = -1;
  return (blink: number, heartbeat: number) => {
    const closing = clamp(blink + heartbeat * (upper ? .057 : .037), 0, 1);
    if (Math.abs(closing - last) < .0027) return;
    last = closing;
    const topSign = upper ? 1 : -1;
    const [rx, ry, rz] = spec.radius;
    for (let i = 0; i <= columns; i++) {
      const u = i / columns;
      const x = lerp(-.9999, .9999, u);
      const section = Math.sqrt(1 - x * x);
      const twist = .13 * x - .045 * Math.cos(u * 11.);
      const open = upper ? (spec.cloudy ? .43 : .91) : (spec.cloudy ? -.43 : -.92);
      const edge = lerp(open, upper ? -.161 : -.01, closing) + twist;
      for (let j = 0; j <= rows; j++) {
        const v = j / rows;
        const angle = lerp(edge, topSign * 2.58, v);
        const fold = .033 * Math.cos(39. * v + u * 8.) * Math.sin(v * Math.PI) + .048 * Math.exp(-v * 19.);
        const swollen = 1.043 + fold + .055 * Math.sin(Math.PI * v) * section;
        const y = Math.sin(angle) * section;
        const z = Math.cos(angle) * section;
        const index = i * (rows + 1) + j;
        positions.setXYZ(index, x * rx * 1.016, y * ry * swollen, z * rz * swollen);
        normals.setXYZ(index, x / rx, y / ry, z / rz);
      }
    }
    positions.needsUpdate = normals.needsUpdate = true;
  };
}

function rootedSocket(walker: THREE.Object3D, low: boolean) {
  const flesh = new DetailBatch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .51 }));
  const roots: Point[][] = [
    [[-3.39, 4.45, -.68], [-3.29, 4.51, -.74], [-3.07, 4.45, -.81], [-2.87, 4.54, -.84], [-2.53, 4.68, -.59], [-2.16, 4.74, -.61]],
    [[-3.43, 4.06, -.94], [-3.39, 4.12, -1.015], [-3.20, 4.15, -1.11], [-3.08, 4.14, -1.13], [-2.81, 4.09, -1.20], [-2.59, 4.10, -1.275]],
    [[-3.65, 3.68, -.88], [-3.60, 3.53, -.99], [-3.56, 3.39, -1.04], [-3.31, 3.28, -1.18], [-3.12, 3.30, -1.235], [-2.99, 3.38, -1.24]],
    [[-3.99, 4.22, -.68], [-3.89, 4.29, -.80], [-3.61, 4.32, -.88], [-3.38, 4.42, -.84], [-3.23, 4.50, -.77], [-3.04, 4.48, -.85]],
    [[-3.91, 3.63, -.74], [-3.88, 3.57, -.86], [-3.76, 3.55, -.96], [-3.59, 3.51, -1.056], [-3.40, 3.35, -1.17], [-3.17, 3.32, -1.21]],
    [[-3.43, 4.35, .47], [-3.27, 4.46, .66], [-3.09, 4.46, .81], [-2.84, 4.60, .70], [-2.63, 4.74, .45], [-2.39, 4.78, .45]],
    [[-3.66, 4.29, .39], [-3.63, 4.20, .65], [-3.48, 4.14, .80], [-3.30, 4.10, 1.05], [-3.19, 3.93, 1.14], [-3.02, 3.80, 1.23]],
  ];
  for (let i = 0; i < roots.length; i++) {
    const points = roots[i];
    flesh.tube(points, i < 2 ? .095 : .078, i % 2 ? 0x704449 : 0x694048, low ? 9 : 14);
    for (let strand = 0; strand < (low ? 3 : 5); strand++) {
      const fibers = points.map(([x, y, z], j): Point => {
        const angle = strand * 2.29 + j * .81;
        return [x - .028, y + Math.sin(angle) * .089, z + Math.cos(angle) * .062];
      });
      flesh.tube(fibers, .016 + strand % 3 * .007, [0x865e5c, 0xbc8581, 0x4c303a][strand % 3], low ? 8 : 13);
    }
  }

  for (const [position, size] of [
    [[-3.31, 4.52, -.64], [.24, .15, .10]],
    [[-3.41, 4.25, -.98], [.22, .13, .09]],
    [[-3.62, 3.53, -.89], [.17, .13, .10]],
    [[-3.40, 4.24, .84], [.18, .14, .10]],
  ] as [Point, Point][]) {
    const socket = new THREE.SphereGeometry(1, low ? 10 : 14, low ? 8 : 12);
    socket.scale(...size);
    flesh.add(socket, 0x765058, vector(position));
  }
  return flesh.mount(walker, 'Graft ocular roots');
}

function brokenGlass(parent: THREE.Group, radius: Point) {
  const [x, y, z] = radius;
  const bases: number[][] = [
    [-.77, .45, -.50, .72, -.59, .40],
    [.40, .75, .65, .61, .46, .47],
    [-.68, -.52, -.34, -.81, -.38, -.45],
    [.52, -.71, .80, -.53, .54, -.44],
  ];
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xc3a483, transparent: true, opacity: .64, roughness: .16,
    clearcoat: 1, metalness: .24, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true,
  });
  const segments: number[] = [];
  const points: number[] = [];
  for (const base of bases) {
    const corners: number[][] = [];
    for (let i = 0; i < base.length; i += 2) {
      const sx = base[i];
      const sy = base[i + 1];
      const depth = Math.sqrt(Math.max(.05, 1.02 - sx * sx - sy * sy));
      const p = [sx * x, sy * y, z * depth + (i === 4 ? .082 : .022)];
      corners.push(p);
      points.push(...p);
    }
    for (let i = 0; i < 3; i++) segments.push(...corners[i], ...corners[(i + 1) % 3]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  parent.add(new THREE.Mesh(geometry, material));
  const outline = new THREE.BufferGeometry();
  outline.setAttribute('position', new THREE.Float32BufferAttribute(segments, 3));
  parent.add(new THREE.LineSegments(outline, new THREE.LineBasicMaterial({
    color: 0xc8ab90, opacity: .46, transparent: true, depthWrite: false,
  })));
}

function addEye(parent: THREE.Object3D, spec: EyeSpec, texture: THREE.Texture, low: boolean, lids: boolean) {
  const socket = new THREE.Group();
  socket.name = spec.name;
  socket.position.copy(vector(spec.position));
  socket.quaternion.setFromUnitVectors(forward, vector(spec.normal).normalize());
  parent.add(socket);
  const surface = eyeSurface(texture, spec);
  const geometry = new THREE.SphereGeometry(1, low ? 26 : 44, low ? 17 : 28);
  const eye = new THREE.Mesh(geometry, surface.material);
  eye.scale.set(...spec.radius);
  eye.receiveShadow = true;
  socket.add(eye);
  const updateUpper = lids ? makeLid(socket, spec, true, low) : undefined;
  const updateLower = lids ? makeLid(socket, spec, false, low) : undefined;

  return {
    socket,
    update(time: number, phase: number, ebb: number) {
      const contraction = Math.pow(Math.max(0, Math.cos(TAU * phase)), 9);
      const blinkPhase = (time + spec.blinkOffset) % (spec.cloudy ? 4.6 : 5.17);
      const blink = (1 - smoothstep(Math.abs(blinkPhase - 3.42), .02, spec.cloudy ? .22 : .156))
        * (1 - .77 * ebb);
      const glance = spec.cloudy ? -.16 : .048;
      surface.gaze.value.set(glance + Math.sin(time * (spec.cloudy ? 1.31 : .76) + spec.blinkOffset) * .105,
        .049 * Math.sin(time * 1.38 + spec.blinkOffset));
      surface.pupil.value = clamp(.10 + .13 * Math.sin(time * 1.63 + spec.blinkOffset) + .035 * contraction + .85 * ebb, 0, 1);
      updateUpper?.(spec.cloudy ? .18 + .75 * blink : blink, contraction);
      updateLower?.(spec.cloudy ? .12 + .54 * blink : .78 * blink, contraction);
    },
  };
}

export function addGraftEyes(walker: THREE.Object3D, low: boolean) {
  const texture = warmVeins(low);
  const roots = rootedSocket(walker, low);
  const mainRadius: Point = [.665, .508, .318];
  const dominant = addEye(walker, {
    name: 'Graft dominant eye',
    position: [-3.841, 3.906, -.395],
    normal: [-.89, .085, -.45],
    radius: mainRadius,
    hue: 0xc5a254,
    blinkOffset: .61,
  }, texture, low, true);
  const satellite = addEye(walker, {
    name: 'Graft clouded eye',
    position: [-3.528, 4.118, .725],
    normal: [-.72, .19, .65],
    radius: [.273, .195, .205],
    hue: 0xa9a181,
    cloudy: true,
    blinkOffset: 2.33,
  }, texture, low, true);
  const ocelli = [
    addEye(walker, {
      name: 'Graft upper ocellus',
      position: [-3.329, 4.201, -.966],
      normal: [-.56, .24, -.79],
      radius: [.094, .072, .070],
      hue: 0x845448,
      blinkOffset: 3.1,
    }, texture, low, false),
    addEye(walker, {
      name: 'Graft lower ocellus',
      position: [-3.407, 4.004, -1.047],
      normal: [-.56, .12, -.82],
      radius: [.073, .087, .074],
      hue: 0x97695a,
      blinkOffset: 4.36,
    }, texture, low, false),
  ];

  brokenGlass(dominant.socket, mainRadius);
  const sockets = [dominant, satellite, ...ocelli];
  const focus = new THREE.Object3D();
  focus.position.set(0, 0, .19);
  dominant.socket.add(focus);
  const scale = new THREE.Vector3();
  return {
    focus,
    update(time: number, intensity: number, phase: number, surge: number) {
      const growth = smoothstep(intensity, .18, .83);
      const visible = growth > .001;
      roots.visible = visible;
      for (const eye of sockets) {
        eye.socket.visible = visible;
        if (!visible) continue;
        eye.socket.scale.copy(scale.setScalar(lerp(.53, 1, growth)));
        eye.update(time, phase, surge);
      }
    },
  };
}
