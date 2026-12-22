import {
  AdditiveBlending, BufferGeometry, CylinderGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, MathUtils,
  Mesh, Object3D, Points, ShaderMaterial, Vector3, Vector4,
} from 'three';
import { nearestWell, sites } from './chapter';
import type { FieldLog } from './discovery';
import { growth } from './harvest';
import { gustAt } from './quiet-between';

const { smoothstep } = MathUtils;
const tau = Math.PI * 2;
const fractional = (value: number) => value - Math.floor(value);
const scatter = (index: number) => fractional(index * .61803398875);

export function windColumn(time: number, index: number) {
  const age = fractional((time + index * 13.7 + 9) / 52);
  return {
    drift: 35 * age,
    opacity: smoothstep(age, 0, .17) * (1 - smoothstep(age, .79, 1)),
  };
}

export function createBasinDrift(parent: Object3D, heightAt: (x: number, z: number) => number) {
  const positions = new Float32BufferAttribute(new Float32Array(256 * 3), 3).setUsage(DynamicDrawUsage);
  const dust = new Float32BufferAttribute(new Float32Array(256 * 3), 3).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('drift', dust);
  geometry.setDrawRange(0, 0);
  const viewport = new Vector4();
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { pixels: { value: 480 }, dark: { value: 0 }, wind: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 drift;
      uniform float pixels;
      varying vec3 packet;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * view;
        float scale = projectionMatrix[1][1] * pixels * .5;
        gl_PointSize = clamp(drift.x * scale / max(1., -view.z), 1., 76.);
        packet = drift;
      }`,
    fragmentShader: /* glsl */ `
      uniform float dark, wind;
      varying vec3 packet;
      void main() {
        vec2 p = gl_PointCoord * 2. - 1.;
        float envelope = 1. - smoothstep(.2, 1., length(p));
        vec3 tint;
        if (packet.z < .5) {
          float grain = sin(p.x*12.+p.y*16.) * sin(p.x*31.-p.y*13.);
          envelope *= .70 + .30 * grain;
          tint = mix(vec3(.70,.42,.24), vec3(.28,.32,.43), dark);
        } else if (packet.z < 1.5) {
          float streak = p.y + p.x*.16 + .15*sin(p.x*5.+wind);
          envelope *= 1. - smoothstep(.027,.21,abs(streak));
          envelope *= .55 + .45*sin(p.x*12.-p.y*7.+wind);
          tint = mix(vec3(.93,.73,.46), vec3(.33,.44,.57), dark);
        } else if (packet.z < 2.5) {
          float ripple = p.y + .13 * sin(12.*p.x + wind);
          envelope *= smoothstep(.06,.50,ripple) * (1.-smoothstep(.44,.88,ripple));
          tint = vec3(.97,.83,.61);
        } else {
          float tilt = .56*sin(packet.x * 61. + wind * .4);
          float ellipse = length(vec2(p.x*.85, p.y*2.8+p.x*tilt));
          envelope = 1. - smoothstep(.49,.89,ellipse);
          tint = mix(vec3(.58,.042,.032), vec3(.28,.049,.068), dark);
        }
        gl_FragColor = vec4(tint, packet.y * envelope);
        #include <colorspace_fragment>
      }`,
  });
  const points = new Points(geometry, material);
  points.name = 'Basin wind columns, mirage, and drifting petals';
  points.frustumCulled = false;
  points.onBeforeRender = renderer => {
    material.uniforms.pixels.value = renderer.getCurrentViewport(viewport).w;
  };
  parent.add(points);
  let count = 0;
  let lastTime = -Infinity, lastX = Infinity, lastZ = Infinity;
  let previousHour = -1, previousStorm = -1, previousLow: boolean, previousReduced: boolean;
  function add(x: number, y: number, z: number, size: number, alpha: number, kind: number) {
    if (alpha < .004) return;
    positions.setXYZ(count, x, y, z);
    dust.setXYZ(count++, size, alpha, kind);
  }

  return (x: number, z: number, yaw: number, hour: number, night: number, storm: number, seconds: number,
    low: boolean, reduced: boolean, log: FieldLog) => {
    material.uniforms.dark.value = night;
    material.uniforms.wind.value = reduced ? 0 : seconds % 360;
    const elapsed = seconds - lastTime;
    if (elapsed >= 0 && elapsed < (low ? .092 : .052)
        && Math.abs(lastX - x) + Math.abs(lastZ - z) < 1.4 && previousLow === low
        && previousReduced === reduced && Math.abs(previousHour - hour) < .25 && Math.abs(previousStorm - storm) < .03) return;
    lastTime = seconds;
    lastX = x;
    lastZ = z;
    previousLow = low;
    previousReduced = reduced;
    previousHour = hour;
    previousStorm = storm;
    count = 0;
    const time = reduced ? 9 : seconds;
    const gust = reduced ? .45 : gustAt(time);
    const clear = 1 - smoothstep(storm, .32, .75);
    // The wind cells stay in the basin. The player can cross a column without dragging it along.
    const cell = 105;
    const centerX = Math.floor(x / cell);
    const centerZ = Math.floor(z / cell);
    for (let i = -2; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const ix = centerX + i;
      const iz = centerZ + j;
      const seed = 19 * ix + 101 * iz;
      if (fractional(seed * .73) > .59) continue;
      const { drift, opacity } = windColumn(time, seed);
      const cx = (ix + .28 + scatter(seed) * .43) * cell + drift;
      const cz = (iz + .24 + scatter(seed * 11) * .48) * cell - drift * .29;
      const gap = Math.hypot(x - cx, z - cz);
      const density = opacity * clear * smoothstep(gap, 12, 32)
        * (1 - smoothstep(gap, 106, 158)) * (1 - night * .64);
      if (density < .03) continue;
      const cy = heightAt(cx, cz);
      const packets = low ? 8 : 14;
      for (let p = 0; p < packets; p++) {
        const height = ((p + .5) / packets) ** 1.65;
        const angle = tau * scatter(p * 7) + time * (1.9 - .7 * height);
        const r = .29 + 2.6 * height ** 2;
        add(cx + Math.cos(angle) * r + height * height * 4.6, cy + .32 + height * 12.3,
          cz + Math.sin(angle) * r - height * 1.6, 2.5 + height * 4.8,
          density * (.26 - .11 * height), 0);
      }
    }
    // Skimming sand and heat haze move slowly across the player's route at different depths.
    const far = -Math.cos(yaw), across = Math.sin(yaw);
    const haze = smoothstep(hour, 10.3, 12.1) * (1 - smoothstep(hour, 15.7, 17.2)) * clear;
    for (let p = 0; p < (low ? 13 : 27); p++) {
      const v = fractional(scatter(p * 2) + time * (.021 + scatter(p) * .018));
      const forward = (p % 3 === 0 ? 16 : 47) + 68 * scatter(p);
      const side = 102 * (v - .5);
      const px = x + forward * far + side * across;
      const pz = z + forward * across - side * far;
      const shade = smoothstep(v, 0, .15) * (1 - smoothstep(v, .85, 1));
      add(px, heightAt(px, pz) + .23, pz, 8.5 + 7 * scatter(p * 3),
        shade * (.031 + gust * .12) * (.7 + storm * .3), 1);
      if (!low && forward > 62) {
        add(px, heightAt(px, pz) + .19, pz, 12.6, shade * haze * .13, 2);
      }
    }
    const bloomId = nearestWell(x, z, 'flower');
    const bloom = sites[bloomId];
    const petals = (1 - smoothstep(Math.hypot(x - bloom.x, z - bloom.z), 15, 48))
      * clear * (.36 + gust * .64) * growth(log, bloomId) * (1 - night * .65);
    if (petals > .03) for (let p = 0; p < (low ? 8 : 19); p++) {
      const v = fractional(scatter(p * 3) + time * (.17 + scatter(p * 9) * .07));
      const px = bloom.x + (scatter(p) - .5) * 12 + 12.7 * v;
      const pz = bloom.z + (scatter(p * 4) - .5) * 11 - 4 * v;
      const lift = Math.sin(v * Math.PI) * (1.6 + gust * 1.7);
      add(px, heightAt(px, pz) + .38 + lift, pz, .10 + scatter(p) * .10,
        petals * Math.sin(v * Math.PI) * .72, 3);
    }
    geometry.setDrawRange(0, count);
    points.visible = count > 0;
    positions.needsUpdate = dust.needsUpdate = points.visible;
  };
}

export function duskWeight(hour: number) {
  return 1 - smoothstep(Math.sin((hour - 6) * Math.PI / 12), -.32, .04);
}

export function lampPulse(time: number, reduced: boolean) {
  if (reduced) return .73;
  const pulse = fractional((time + 1.7) / 7.6);
  return pulse > .65 && pulse < .695 ? .26
    : pulse > .707 && pulse < .74 ? .51
    : .78 + .14 * Math.sin(time * .87);
}

export function signalLights(parent: Object3D, name: string, positions: readonly (readonly [number, number, number])[],
  color: readonly [number, number, number], width: number, minSize = 2) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions.flat(), 3));
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: {
      pixels: { value: 480 },
      light: { value: 0 },
      tint: { value: color },
      width: { value: width },
      minSize: { value: minSize },
    },
    vertexShader: /* glsl */ `
      uniform float pixels, width, minSize;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(width * pixels * projectionMatrix[1][1] / max(1., -eye.z), minSize, 66.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float light;
      uniform vec3 tint;
      void main() {
        float d = length(gl_PointCoord * 2. - 1.);
        float core = 1.-smoothstep(.055,.33,d);
        float halo = (1.-smoothstep(.12,1.,d)) * .35;
        gl_FragColor = vec4(mix(tint,vec3(1.,.93,.76),core), (core + halo*(1.-core)) * light);
        #include <colorspace_fragment>
      }`,
  });
  const lights = new Points(geometry, material);
  lights.name = name;
  lights.visible = false;
  const viewport = new Vector4();
  lights.onBeforeRender = renderer => {
    material.uniforms.pixels.value = renderer.getCurrentViewport(viewport).w;
  };
  parent.add(lights);
  return (strength: number) => {
    lights.visible = strength > .015;
    material.uniforms.light.value = strength;
  };
}

export function dustyLampBeam(parent: Object3D, name: string, start: Vector3, end: Vector3, radius: number) {
  const vertical = new Vector3(0, 1, 0);
  const axis = start.clone().sub(end);
  const geometry = new CylinderGeometry(.035, radius, axis.length(), 12, 1, true);
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    uniforms: { strength: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 beamUv;
      varying vec3 normalEye, positionEye;
      void main() {
        beamUv = uv;
        vec4 eye = modelViewMatrix * vec4(position,1.);
        positionEye = eye.xyz;
        normalEye = normalMatrix * normal;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */ `
      uniform float strength;
      varying vec2 beamUv;
      varying vec3 normalEye, positionEye;
      void main() {
        float distanceFade = smoothstep(.03,.78,beamUv.y) * (1.-smoothstep(.91,1.,beamUv.y));
        float crossSection = abs(dot(normalize(normalEye),normalize(positionEye)));
        gl_FragColor = vec4(.88,.66,.34, strength * distanceFade * crossSection * crossSection);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  mesh.position.copy(start).lerp(end, .5);
  mesh.quaternion.setFromUnitVectors(vertical, axis.normalize());
  mesh.visible = false;
  parent.add(mesh);
  return (strength: number) => {
    mesh.visible = strength > .012;
    material.uniforms.strength.value = strength;
  };
}
