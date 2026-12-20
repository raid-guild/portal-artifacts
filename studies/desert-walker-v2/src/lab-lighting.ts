import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { labCircuit } from './lab-conditions';
import { seeded } from './lab-materials';

function airborneFlecks(drift: { value: number }) {
  const random = seeded(219043);
  const positions: number[] = [];
  const flecks: number[] = [];
  // Center and size of the air around the hall, lower bay, breach and stairs.
  for (const [x, y, z, width, height, length, count] of [
    [0, 2.76, 1, 15, 3.1, 18, 740],
    [0, .28, -14, 17, 3.8, 11, 510],
    [1.1, 3.45, -8.7, 13, 4.5, 6, 230],
    [0, .55, 16.3, 13, 5.8, 11, 320],
  ]) {
    for (let i = 0; i < count; i++) {
      positions.push(x + (random() - .5) * width, y, z + (random() - .5) * length);
      flecks.push(random(), height, random(), random());
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('fleck', new THREE.Float32BufferAttribute(flecks, 4));
  const cloud = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { drift },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      uniform float drift;
      attribute vec4 fleck;
      varying vec3 pigment;
      varying float opacity;
      varying float angle;
      varying float flatten;
      void main() {
        float phase = fleck.x * 6.283;
        float time = drift * mix(.62,1.18,fleck.w);
        float fall = fract(fleck.x - drift * mix(.047,.108,fleck.z) / fleck.y);
        vec3 p = position + vec3(sin(time*.42+phase)*.34,
          fall*fleck.y + sin(time*.56+phase)*.13, cos(time*.37+phase)*.29);
        vec4 eye = modelViewMatrix * vec4(p,1.);
        float distance = length(eye.xyz);
        float envelope = smoothstep(0.,.14,fall) * (1.-smoothstep(.87,1.,fall));
        opacity = envelope * smoothstep(.55,2.8,distance) * (1.-smoothstep(13.,23.,distance));
        opacity *= mix(.20,.72,fleck.w);
        float size = mix(1.4,5.4,fleck.z*fleck.z);
        gl_PointSize = clamp(size * 5.2 / max(2.,-eye.z), 1.15,5.7);
        pigment = mix(vec3(.59,.49,.73),vec3(.95,.81,.66),fleck.w);
        if (fleck.z > .91) pigment = vec3(.80,.38,.46);
        angle = phase + sin(time*.49+phase)*.85;
        flatten = .73 + .22*sin(time*.79+phase);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying vec3 pigment;
      varying float opacity;
      varying float angle;
      varying float flatten;
      void main() {
        vec2 p = gl_PointCoord * 2. - 1.;
        float c = cos(angle), s = sin(angle);
        p = mat2(c,-s,s,c)*p;
        p.y /= flatten;
        float contour = length(p) + .13*p.x - .12*p.x*p.y;
        float alpha = opacity*(1.-smoothstep(.29,.89,contour));
        if (alpha < .012) discard;
        gl_FragColor = vec4(pigment,alpha);
        #include <colorspace_fragment>
      }`,
  }));
  // The shader moves points higher than their stored origins.
  cloud.frustumCulled = false;
  cloud.renderOrder = 5;
  cloud.name = 'Lab 7 · airborne flecks';
  return cloud;
}

export function addLabLighting(detail: THREE.Group) {
  const fixturePoints = [
    [-5.75, 5.53, 7.5], [5.35, 5.53, 1.7], [-5.75, 5.53, -4.1],
    [6.57, 4.75, -8.1], [3.91, 4.23, -15.45], [-1.4, 4.23, -17.9],
  ] as const;
  const warm = new THREE.Color('#ffc987');
  const cold = new THREE.Color('#bbd9cf');
  const color = new THREE.Color();
  const lenses = fixturePoints.map(([x, y, z]) => new THREE.BoxGeometry(.62, .046, .19).translate(x, y, z));
  const fixtureGeometry = mergeGeometries(lenses)!;
  const stride = lenses[0].getAttribute('position').count;
  for (const lens of lenses) lens.dispose();
  const colors = new THREE.Float32BufferAttribute(new Float32Array(stride * 3 * fixturePoints.length), 3);
  fixtureGeometry.setAttribute('color', colors);
  const fixtures = new THREE.Mesh(fixtureGeometry, new THREE.MeshBasicMaterial({ vertexColors: true }));
  fixtures.name = 'Lab 7 · emergency fixture lenses';
  detail.add(fixtures);

  const taskLights = [0, 1, 2, 4].map(i => {
    const [x, y, z] = fixturePoints[i];
    const lamp = new THREE.PointLight(i === 2 ? cold : warm, 0, i === 4 ? 12 : 10, 1.6);
    lamp.name = 'Lab 7 · failing work light';
    lamp.position.set(x, y - .60, z);
    detail.add(lamp);
    return { lamp, circuit: i };
  });
  const strength = fixturePoints.map(() => 0);

  // Thin banks of cold fog hug the floor without filling the player’s view.
  // All layers share one buffer and a procedural shader.
  const banks = [
    [0, .38, 14.5, 53, 49], [0, .84, 9, 59, 57], [2, 1.26, 11, 56, 49],
    [-1, 2.74, 2, 15, 17.5], [1, 2.89, 2, 13, 17.5], [.5, 3.41, 1, 13.5, 20], [0, .35, -14, 18, 11.5],
  ];
  const shapes = banks.map(([x, y, z, width, depth]) =>
    new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2).translate(x, y, z));
  const fogGeometry = mergeGeometries(shapes)!;
  for (const shape of shapes) shape.dispose();
  const drift = { value: 0 };
  const mist = new THREE.Mesh(fogGeometry, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: { drift },
    vertexShader: `
      varying vec2 zone;
      varying vec3 where;
      varying float range;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        zone = uv;
        where = position;
        range = length(eye.xyz);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying vec2 zone;
      varying vec3 where;
      varying float range;
      uniform float drift;
      float ripple(vec2 p) {
        return sin(p.x + sin(p.y) * .997) + .73*cos(p.y - sin(p.x*.64));
      }
      void main() {
        vec2 p = where.xz * vec2(.35,.62) + vec2(drift*.11, -drift*.08);
        float cloud = ripple(p) + .34*ripple(p*2.15+8.7);
        vec2 side = min(zone, 1.-zone);
        float edge = smoothstep(0.,.225,min(side.x,side.y));
        float density = (.16+.54*smoothstep(-.45,1.65,cloud)) * edge;
        float distant = smoothstep(1.1,4.,range)*(1.-smoothstep(26.,58.,range));
        gl_FragColor = vec4(vec3(.16,.049,.21), density*distant*.43);
        #include <colorspace_fragment>
      }`,
  }));
  mist.name = 'Lab 7 · drifting floor mist';
  mist.renderOrder = 4;
  const flecks = airborneFlecks(drift);
  detail.add(mist, flecks);

  return (distance: number, closeOnFoot: boolean, seconds: number, reduced: boolean) => {
    fixtures.visible = closeOnFoot || distance < 24;
    mist.visible = distance < 56;
    flecks.visible = mist.visible;
    for (const { lamp, circuit } of taskLights) {
      lamp.visible = distance < 49;
      lamp.intensity = (circuit === 4 ? 23 : 17) * labCircuit(seconds, reduced, circuit);
    }
    drift.value = reduced ? 4 : seconds;
    if (!fixtures.visible) return;
    for (let i = 0; i < fixturePoints.length; i++) {
      const level = labCircuit(seconds, reduced, i);
      if (strength[i] === level) continue;
      strength[i] = level;
      color.copy(i === 2 || i === 3 ? cold : warm).multiplyScalar(level);
      for (let j = 0; j < stride; j++) colors.setXYZ(i * stride + j, color.r, color.g, color.b);
      colors.needsUpdate = true;
    }
  };
}
