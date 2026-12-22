import {
  AdditiveBlending, BufferGeometry, Camera, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute,
  MathUtils, Mesh, MeshBasicMaterial, Points, Object3D, ShaderMaterial, Vector3,
} from 'three';

const tau = Math.PI * 2;
const noInterference = (_x: number, _z: number) => 0;
const sunRay = new Vector3(37, -31, 22).normalize();
const amber = new Color('#ffe5a0');
const smooth = (min: number, max: number, value: number) => MathUtils.smoothstep(value, min, max);

export type GroveLifeAnchor = { x: number; y: number; z: number; age: number; seed: number };

type GroveLifeContext = {
  anchors: readonly GroveLifeAnchor[];
  sunlight: number;
  activity: number;
  viewHeight: number;
  sunlightRay: Vector3;
  interference: (x: number, z: number) => number;
  groundAt(x: number, z: number): number;
};

function canopyMaturity(headX: number, x: number, age: number) {
  return smooth(10, 60, age) * smooth(13, 29, x - headX);
}

function dynamicPositions(count: number) {
  return new Float32BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
}

function uploadPrefix(attribute: Float32BufferAttribute, count: number) {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

function shafts(scene: Object3D, low: boolean) {
  const rows = Array.from({ length: 10 }, (_, i) => i - 4).flatMap(k => {
    const x = 26 + 23 * k;
    const z = .5 + 2.8 * Math.sin(k * 1.73);
    return [
      { x, z, height: 10.8, width: 1.21, opacity: .47, seed: k * 1.71 },
      { x: x + 5.0, z: z - 3, height: 9.3, width: .72, opacity: .39, seed: k * 2.9 + 1.7 },
      ...(!low ? [{ x: x - 4.5, z: z + 3.2, height: 10.5, width: .53, opacity: .37, seed: k * 3.3 + 4.9 }] : []),
    ];
  });
  const campaignRows = Array.from({ length: 10 }, () =>
    ({ x: 0, z: 0, height: 8.6, width: 1.05, opacity: .46, seed: 0 }));
  const vertices = dynamicPositions(rows.length * 6);
  const coordinates = new Float32Array(vertices.count * 2);
  const powers = new Float32BufferAttribute(new Float32Array(vertices.count), 1).setUsage(DynamicDrawUsage);
  const uvs = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1];
  for (let i = 0; i < rows.length; i++) coordinates.set(uvs, 12 * i);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', vertices);
  geometry.setAttribute('uv', new Float32BufferAttribute(coordinates, 2));
  geometry.setAttribute('power', powers);
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    forceSinglePass: true, uniforms: { tint: { value: amber }, tick: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float power;
      varying vec2 beamUV;
      varying float beamPower;
      varying vec3 beamPosition;
      void main() {
        beamUV = uv;
        beamPower = power;
        beamPosition = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 tint;
      uniform float tick;
      varying vec2 beamUV;
      varying float beamPower;
      varying vec3 beamPosition;
      void main() {
        float u = abs(beamUV.x * 2. - 1.);
        float y = beamUV.y;
        float soft = pow(1. - smoothstep(.02, 1., u), 1.25);
        float extent = smoothstep(.0, .18, y) * (1. - smoothstep(.43, .91, y));
        float strands = .74 + .16 * sin(beamUV.x * 23. + y * 2.) + .10 * sin(beamUV.x * 52. - y * 2.);
        float mist = .81 + .19 * sin(beamPosition.x * .72 + beamPosition.y * .4 + tick * .43);
        gl_FragColor = vec4(tint, soft * extent * strands * mist * beamPower);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Sun through the canopy';
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  scene.add(mesh);
  const bottom = new Vector3();
  const top = new Vector3();
  const center = new Vector3();
  const right = new Vector3();
  const cameraVector = new Vector3();
  return (headX: number, age: number, time: number, density: number, camera: Camera, grove?: GroveLifeContext) => {
    let visibleRows = 0;
    if (age > 10) {
      const viewHeight = 1 - smooth(5, 22, grove?.viewHeight ?? camera.position.y);
      const ray = grove?.sunlightRay ?? sunRay;
      const activeRows = grove ? campaignRows : rows;
      const count = grove?.anchors.length ?? rows.length;
      for (let i = 0; i < count; i++) {
        const row = activeRows[i];
        const anchor = grove?.anchors[i];
        const x = anchor?.x ?? row.x, z = anchor?.z ?? row.z;
        const distance = Math.hypot(camera.position.x - x, camera.position.z - z);
        const mature = anchor ? smooth(24, 64, anchor.age) : canopyMaturity(headX, row.x, age);
        const nearForest = (1 - smooth(26, 56, distance)) * smooth(1.1, 5.5, distance);
        const strength = mature * row.opacity * viewHeight * nearForest * smooth(.35, .85, density) * (grove?.sunlight ?? 1);
        if (strength < .012) continue;
        bottom.set(x, (anchor?.y ?? 0) + .08, z);
        top.copy(bottom).addScaledVector(ray, -row.height / Math.max(.35, -ray.y));
        center.copy(bottom).lerp(top, .5);
        cameraVector.subVectors(camera.position, center).normalize();
        right.crossVectors(ray, cameraVector).normalize();
        const shimmer = .91 + .09 * Math.sin(time * .7 + (anchor?.seed ?? row.seed));
        for (let j = 0; j < 6; j++) {
          const vertex = visibleRows * 6 + j;
          const tip = uvs[j * 2 + 1] > .5;
          const base = tip ? top : bottom;
          const width = row.width * (tip ? .6 : 1.38) * (uvs[j * 2] * 2 - 1);
          vertices.setXYZ(vertex, base.x + right.x * width, base.y + right.y * width, base.z + right.z * width);
          powers.setX(vertex, strength * shimmer);
        }
        visibleRows++;
      }
    }
    mesh.visible = visibleRows > 0;
    geometry.setDrawRange(0, visibleRows * 6);
    if (visibleRows) {
      uploadPrefix(vertices, visibleRows * 6);
      uploadPrefix(powers, visibleRows * 6);
      material.uniforms.tick.value = time;
    }
  };
}

function pollen(scene: Object3D, low: boolean) {
  const perShaft = low ? 26 : 55;
  const vertices = dynamicPositions((perShaft + 4) * 10);
  const strengths = new Float32BufferAttribute(new Float32Array(vertices.count), 1).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', vertices);
  geometry.setAttribute('strength', strengths);
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float strength;
      varying float glow;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = strength < 0. ? clamp(75. / -view.z, 1.5, 13.) : clamp(42. / -view.z, 1.45, 5.2);
        glow = strength;
      }`,
    fragmentShader: /* glsl */ `
      varying float glow;
      void main() {
        float distanceToCenter = length(gl_PointCoord - .5) * 2.;
        float core = pow(1. - smoothstep(0., 1., distanceToCenter), 1.8);
        if (glow < 0.) {
          vec2 leaf = gl_PointCoord * 2. - 1.;
          leaf.y += leaf.x*.47;
          float silhouette = 1.-smoothstep(.73,1.,abs(leaf.x)+2.0*abs(leaf.y));
          vec3 shade = mix(vec3(.20,.29,.057),vec3(.46,.57,.19),smoothstep(-.3,.23,leaf.y));
          gl_FragColor = vec4(shade, -glow * silhouette);
        } else {
          gl_FragColor = vec4(1., .89, .53, core * glow);
        }
        #include <colorspace_fragment>
      }`,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 6;
  points.name = 'Pollen caught in sunbeams';
  scene.add(points);
  return (headX: number, age: number, time: number, density: number, camera: Camera, grove?: GroveLifeContext) => {
    let count = 0;
    if (age > 10 && (grove?.viewHeight ?? camera.position.y) < 14) {
      const limit = grove?.anchors.length ?? 10;
      for (let i = 0; i < limit; i++) {
        const anchor = grove?.anchors[i];
        const k = anchor?.seed ?? i - 4;
        const x = anchor?.x ?? 26 + 23 * k;
        const z = anchor?.z ?? .5 + 2.8 * Math.sin(k * 1.73);
        const distance = Math.hypot(camera.position.x - x, camera.position.z - z);
        const mature = anchor ? smooth(24, 64, anchor.age) : canopyMaturity(headX, x, age);
        const still = grove?.interference(x, z) ?? 0;
        const strength = (1 - still * .88) * mature * (1 - smooth(15, 30, distance)) * smooth(.35, 1.2, density) * (grove?.sunlight ?? 1);
        if (strength < .025) continue;
        for (let i = 0; i < perShaft; i++) {
          const seed = i * 4.332 + k * 9.241;
          const rise = (i * .618033 + time * (.022 + .01 * Math.sin(seed))) % 1;
          const y = rise * 7.8 + .14;
          const nearShaft = i % 3 === 0;
          const offsetX = nearShaft ? 5 : 0;
          const offsetZ = nearShaft ? -3 : 0;
          const swayX = Math.cos(seed * 7.3 + time * .68) * (.6 + .5 * Math.sin(seed * 4.7));
          const swayZ = Math.sin(seed * 2.9 + time * .49) * (.15 + .74 * Math.abs(Math.cos(seed)));
          const ray = grove?.sunlightRay ?? sunRay;
          const height = Math.max(.35, -ray.y);
          vertices.setXYZ(count, x + offsetX - y * ray.x / height + swayX,
            y + (anchor?.y ?? 0), z + offsetZ - y * ray.z / height + swayZ);
          strengths.setX(count, strength * smooth(0, .16, rise) * (1 - smooth(.85, 1, rise)) * (.44 + .4 * Math.sin(seed * 2.1 + time * 1.2)));
          count++;
        }
        if (anchor && !low && time > 0) for (let leaf = 0; leaf < 4; leaf++) {
          const fall = (leaf * .229 + k * .127 + time * .084) % 1;
          const drawX = x + 2.2 * fall + 1.71 * Math.sin(fall * 8 + leaf);
          const drawZ = z - .9 * fall + 2.05 * Math.cos(fall * 7 + leaf * 1.7);
          vertices.setXYZ(count, drawX, anchor.y + .68 + 7.1 * (1 - fall), drawZ);
          strengths.setX(count++, -strength * Math.sin(fall * Math.PI) * .82);
        }
      }
    }
    points.visible = count > 0;
    geometry.setDrawRange(0, count);
    if (count) {
      uploadPrefix(vertices, count);
      uploadPrefix(strengths, count);
    }
  };
}

type LocalPoint = readonly [lateral: number, height: number, forward: number];
type Surface = readonly [a: LocalPoint, b: LocalPoint, c: LocalPoint, color: Color, flapping?: number];

const ivory = new Color('#fff5d4');
const cream = new Color('#e8d4aa');
const feather = new Color('#a69a82');
const bill = new Color('#d9984a');
const amberWing = new Color('#ffc854');
const orangeWing = new Color('#dd7726');
const indigoWing = new Color('#547b9c');
const ink = new Color('#463a29');

function birdSurfaces() {
  const pieces: Surface[] = [
    [[0, .09, .39], [-.13, 0, .13], [0, .14, .03], ivory],
    [[0, .09, .39], [0, .14, .03], [.13, 0, .13], ivory],
    [[0, .09, .39], [.13, 0, .13], [0, -.1, .02], cream],
    [[0, .09, .39], [0, -.1, .02], [-.13, 0, .13], cream],
    [[0, .14, .03], [-.13, 0, .13], [0, 0, -.46], cream],
    [[0, .14, .03], [0, 0, -.46], [.13, 0, .13], ivory],
    [[0, -.1, .02], [0, 0, -.46], [-.13, 0, .13], cream],
    [[0, -.1, .02], [.13, 0, .13], [0, 0, -.46], feather],
    [[-.055, .075, .365], [0, .065, .52], [.055, .075, .365], bill],
  ];
  for (const side of [-1, 1]) {
    const at = (lateral: number, height: number, forward: number): LocalPoint => [lateral * side, height, forward];
    const root = at(.085, .03, .17);
    const shoulder = at(.39, .018, .25);
    const elbow = at(.62, -.035, .13);
    const wrist = at(.91, -.07, -.05);
    const tip = at(1.16, -.11, -.35);
    const innerRear = at(.40, -.05, -.27);
    const outerRear = at(.70, -.09, -.29);
    pieces.push(
      [root, shoulder, innerRear, ivory, 1],
      [shoulder, elbow, innerRear, ivory, 1],
      [elbow, wrist, outerRear, ivory, 1],
      [elbow, outerRear, innerRear, cream, 1],
      [wrist, tip, outerRear, cream, 1],
      [wrist, at(1.03, -.092, -.35), outerRear, ivory, 1],
      [wrist, at(.91, -.086, -.37), outerRear, feather, 1],
      [at(.03, -.012, -.20), at(.16, -.023, -.57), at(.045, -.035, -.515), cream],
    );
  }
  return pieces;
}

function butterflySurfaces(blue: boolean) {
  const pieces: Surface[] = [
    [[0, .025, .12], [-.023, .005, .07], [0, 0, -.17], ink],
    [[0, .025, .12], [0, 0, -.17], [.023, .005, .07], ink],
  ];
  for (const side of [-1, 1]) {
    const at = (lateral: number, height: number, forward: number): LocalPoint => [lateral * side, height, forward];
    const root = at(.016, .008, 0);
    const shoulder = at(.09, .01, .19);
    const tip = at(.265, .014, .20);
    const outer = at(.23, .01, .055);
    const notch = at(.15, .01, -.034);
    const tail = at(.185, .02, -.125);
    const rear = at(.09, .01, -.153);
    const bright = blue ? indigoWing : amberWing;
    pieces.push(
      [root, shoulder, at(.219, .012, .145), bright, 1],
      [shoulder, tip, at(.219, .012, .145), ink, 1],
      [tip, outer, at(.219, .012, .145), ink, 1],
      [root, at(.219, .012, .145), notch, bright, 1],
      [at(.219, .012, .145), outer, notch, orangeWing, 1],
      [root, notch, rear, orangeWing, 1],
      [notch, tail, rear, bright, 1],
      [tail, at(.14, .022, -.164), rear, ink, 1],
    );
  }
  return pieces;
}

function animals(scene: Object3D, low: boolean) {
  const bird = birdSurfaces();
  const butterfly = butterflySurfaces(false);
  const blueButterfly = butterflySurfaces(true);
  const flockSize = low ? 6 : 8;
  const circuits = 10;
  const swarmSize = low ? 5 : 9;
  const vertices = dynamicPositions((bird.length * flockSize + butterfly.length * swarmSize) * circuits * 3);
  const colors = dynamicPositions(vertices.count);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', vertices);
  geometry.setAttribute('color', colors);
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
  mesh.name = 'Ivory canopy birds and butterflies';
  mesh.frustumCulled = false;
  scene.add(mesh);
  let count = 0;
  function draw(model: Surface[], x: number, y: number, z: number, yaw: number, scale: number, flap: number, bank: number) {
    const directionX = Math.cos(yaw);
    const directionZ = Math.sin(yaw);
    const flapCos = Math.cos(flap);
    const flapSin = Math.sin(flap);
    for (const [a, b, c, color, wing] of model) {
      write(a);
      write(b);
      write(c);
      function write([lateral, height, forward]: LocalPoint) {
        const span = Math.abs(lateral);
        const lx = wing ? Math.sign(lateral) * (Math.min(span, .05) + Math.max(0, span - .05) * flapCos) : lateral;
        const ly = height + bank * lateral + (wing ? Math.max(0, span - .05) * flapSin : 0);
        vertices.setXYZ(count, x + (forward * directionX - lx * directionZ) * scale,
          y + ly * scale, z + (forward * directionZ + lx * directionX) * scale);
        colors.setXYZ(count, color.r, color.g, color.b);
        count++;
      }
    }
  }
  return (headX: number, age: number, time: number, density: number, camera: Camera, grove?: GroveLifeContext) => {
    count = 0;
    if (grove) {
      for (const anchor of grove.anchors) {
        const distance = Math.hypot(camera.position.x - anchor.x, camera.position.z - anchor.z);
        const abundance = smooth(24, 64, anchor.age) * grove.activity * (1 - grove.interference(anchor.x, anchor.z));
        if (abundance < .08) continue;
        if (distance < 88) for (let i = 0; i < (low ? 2 : 3); i++) {
          const phase = time * (.42 + i * .045) + i * 2.1 + anchor.seed;
          const x = anchor.x + (6.3 + i) * Math.sin(phase);
          const z = anchor.z + (4.6 + i) * Math.cos(phase);
          const y = Math.max(anchor.y, grove.groundAt(x, z)) + 8.8 + i * .45 + .68 * Math.sin(phase * 1.5);
          const yaw = Math.atan2(-Math.sin(phase), Math.cos(phase));
          const glide = smooth(-.4, .46, Math.sin(time * 1.77 + i * .9));
          const flap = .10 + .66 * glide * Math.sin(time * 15.2 + i * 1.21);
          draw(bird, x, y, z, yaw, (.75 + i * .13) * abundance * (1 - smooth(72, 88, distance)),
            flap, -.22 * Math.sin(phase));
        }
        if (distance < 27 && grove.viewHeight < 13) for (let i = 0; i < (low ? 2 : 4); i++) {
          const phase = time * (1.23 + (i % 3) * .16) + i * 2.09 + anchor.seed;
          const x = anchor.x - 2.5 + i * 1.3 + 1.27 * Math.cos(phase);
          const z = anchor.z + 1.53 * Math.sin(phase);
          const y = grove.groundAt(x, z) + .95 + (i % 3) * .32 + .54 * Math.sin(phase * 2.15 + i);
          const yaw = Math.atan2(1.53 * Math.cos(phase), -1.27 * Math.sin(phase));
          draw(i % 3 === 2 ? blueButterfly : butterfly, x, y, z, yaw,
            (.61 + (i % 3) * .19) * abundance * (1 - smooth(14, 27, distance)),
            .24 + .91 * Math.sin(time * 29 + i * 2.7), .21 * Math.sin(phase));
        }
      }
    }
    if (!grove && age >= 28) {
      // Local circuits repeat at each canopy opening. The routes use study time
      // and fixed world coordinates so pause, restart and scrubbing are repeatable.
      for (let grove = -4; grove < 6; grove++) {
        const centerX = 18 + 23 * grove;
        const distance = Math.abs(camera.position.x - centerX);
        if (centerX < headX + 11 || distance > 104) continue;
        const abundance = smooth(27, 60, age) * smooth(headX + 11, headX + 23, centerX) * (1 - smooth(82, 104, distance));
        for (let i = 0; i < flockSize; i++) {
          const distant = i >= 3;
          const phase = time * .55 + i * .69 + grove * 1.23;
          const radiusX = distant ? 8 + i * .63 : 5.2 + i * .88;
          const radiusZ = distant ? 7.0 : 2.8;
          const x = centerX + radiusX * Math.sin(phase);
          const z = (distant ? 1.0 : -7.4) + radiusZ * Math.cos(phase);
          const height = (distant ? 11.8 : 4.55) + i * .31 + .64 * Math.sin(phase + 1.1);
          const yaw = Math.atan2(-radiusZ * Math.sin(phase), radiusX * Math.cos(phase));
          const glide = smooth(-.4, .46, Math.sin(time * 1.77 + i * .9));
          const flap = .10 + .66 * glide * Math.sin(time * 15.2 + i * 1.21);
          const scale = (distant ? .66 : .89) + .12 * Math.sin(i * 6.9);
          draw(bird, x, height, z, yaw, scale * abundance, flap, -.22 * Math.sin(phase));
        }
      }
    }
    if (!grove && age >= 12 && camera.position.y < 13) {
      for (let grove = -4; grove < 6; grove++) {
        const center = 29.5 + 23 * grove;
        const nearby = 1 - smooth(14, 30, Math.abs(camera.position.x - center));
        const plantAge = smooth(headX + 10, headX + 19, center);
        const abundance = swarmSize * smooth(.4, 1.2, density) * nearby * plantAge;
        for (let i = 0; i < Math.ceil(abundance); i++) {
          const phase = time * (1.23 + (i % 3) * .16) + i * 2.09 + grove;
          const centerX = center - 3.5 + i * .93;
          const x = centerX + 1.27 * Math.cos(phase) + .36 * Math.cos(phase * 2.6);
          const z = -4.9 + (i % 5) * 1.18 + 1.53 * Math.sin(phase);
          const y = .74 + (i % 3) * .32 + .54 * Math.sin(phase * 2.15 + i);
          const yaw = Math.atan2(1.53 * Math.cos(phase), -1.27 * Math.sin(phase));
          draw(i % 3 === 2 ? blueButterfly : butterfly, x, y, z, yaw,
            (.61 + (i % 3) * .19) * smooth(10, 28, age) * smooth(0, 1, abundance - i),
            .24 + .91 * Math.sin(time * 29 + i * 2.7), .21 * Math.sin(phase));
        }
      }
    }
    mesh.visible = count > 0;
    geometry.setDrawRange(0, count);
    if (count) {
      uploadPrefix(vertices, count);
      uploadPrefix(colors, count);
    }
  };
}

export function createLife(scene: Object3D, low: boolean) {
  const updateShafts = shafts(scene, low);
  const updatePollen = pollen(scene, low);
  const updateAnimals = animals(scene, low);
  const localCamera = new Camera();
  const context: GroveLifeContext = {
    anchors: [], sunlight: 1, activity: 1, viewHeight: 0,
    sunlightRay: new Vector3(), groundAt: () => 0, interference: () => 0,
  };
  return {
    updateCampaign(anchors: readonly GroveLifeAnchor[], time: number, observer: Vector3, light: Vector3,
      daylight: number, activity: number, groundAt: (x: number, z: number) => number,
      interference = noInterference) {
      localCamera.position.copy(observer);
      context.anchors = anchors;
      context.sunlight = daylight;
      context.activity = activity;
      context.viewHeight = observer.y - groundAt(observer.x, observer.z);
      context.sunlightRay.copy(light).normalize().negate();
      context.groundAt = groundAt;
      context.interference = interference;
      updateShafts(0, 90, time, 1.5, localCamera, context);
      updatePollen(0, 90, time, 1.5, localCamera, context);
      updateAnimals(0, 90, time, 1.5, localCamera, context);
    },
    update(headX: number, age: number, time: number, density: number, camera: Camera) {
      updateShafts(headX, age, time, density, camera);
      updatePollen(headX, age, time, density, camera);
      updateAnimals(headX, age, time, density, camera);
    },
  };
}
