import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DynamicDrawUsage,
  InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, MathUtils,
  Mesh, Object3D, PlaneGeometry, Points, Scene, ShaderMaterial,
} from 'three';
import type { GraftFrame } from './graft-drive';

function generator(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function cloudTexture() {
  const side = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext('2d')!;
  const pixels = ctx.createImageData(side, side);
  const hash = (x: number, y: number) => {
    const value = Math.sin(x * 106.714 + y * 171.36) * 23917.11;
    return value - Math.floor(value);
  };
  function noise(x: number, y: number) {
    const u = Math.floor(x);
    const v = Math.floor(y);
    const fx = MathUtils.smoothstep(x - u, 0, 1);
    const fy = MathUtils.smoothstep(y - v, 0, 1);
    return MathUtils.lerp(MathUtils.lerp(hash(u, v), hash(u + 1, v), fx),
      MathUtils.lerp(hash(u, v + 1), hash(u + 1, v + 1), fx), fy);
  }
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const u = x / side * 2 - 1;
    const v = y / side * 2 - 1;
    const puffs = .58 * noise(u * 3.7 + 9, v * 3.7 + 7)
      + .29 * noise(u * 8.7 - 3, v * 8.7 + 1) + .13 * noise(u * 19.1, v * 19.1);
    const radial = Math.hypot(u, v);
    const volume = (1 - MathUtils.smoothstep(radial, .21, .78 + .19 * puffs))
      * MathUtils.lerp(.46, 1, puffs);
    const index = (y * side + x) * 4;
    pixels.data[index] = pixels.data[index + 1] = pixels.data[index + 2] = Math.round(
      255 * MathUtils.clamp(.62 * puffs + .2 * noise(u * 40, v * 40) + .18, 0, 1));
    pixels.data[index + 3] = Math.round(volume * 255);
  }
  ctx.putImageData(pixels, 0, 0);
  return new CanvasTexture(canvas);
}

function addCloud(scene: Scene, low: boolean) {
  const upperCount = low ? 26 : 56;
  const lowerCount = low ? 15 : 34;
  const cloudCount = upperCount + lowerCount;
  const fleckCount = low ? 11 : 23;
  const count = cloudCount + fleckCount;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const random = generator(913);
  const packets = Array.from({ length: cloudCount }, (_, i) => ({
    lane: i < upperCount ? i / upperCount : (i - upperCount) / lowerCount,
    lowDrift: i >= upperCount,
    side: random() * 2 - 1, height: random(),
    size: random(), swirl: random() * 6.28, tone: random(),
  }));
  const positions = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  const shape = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
  const geometry = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(1, 1);
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.getAttribute('position'));
  geometry.setAttribute('uv', quad.getAttribute('uv'));
  geometry.setAttribute('centre', positions);
  geometry.setAttribute('shape', shape);
  geometry.instanceCount = count;
  const surgeFactor = { value: 0 };
  const cloud = new Mesh(geometry, new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      grainMap: { value: cloudTexture() },
      bruised: { value: new Color('#533653') },
      edges: { value: new Color('#ad7884') },
      surge: surgeFactor,
    },
    vertexShader: `
      attribute vec3 centre;
      attribute vec4 shape;
      varying vec2 puffUv;
      varying float density;
      varying float tone;
      void main() {
        vec4 centreView = modelViewMatrix * vec4(centre, 1.);
        vec2 xy = position.xy * shape.x;
        centreView.xy += vec2(xy.x * 1.28, xy.y);
        gl_Position = projectionMatrix * centreView;
        mat2 roll = mat2(cos(shape.y), sin(shape.y), -sin(shape.y), cos(shape.y));
        puffUv = roll * (uv - .5) + .5;
        density = shape.z;
        tone = shape.w;
      }
    `,
    fragmentShader: `
      uniform sampler2D grainMap;
      uniform vec3 bruised;
      uniform vec3 edges;
      uniform float surge;
      varying vec2 puffUv;
      varying float density;
      varying float tone;
      void main() {
        if (tone > 1.) {
          vec2 spore = puffUv * 2. - 1.;
          float body = 1. - smoothstep(.09, .87, abs(spore.x) + abs(spore.y) * 1.42);
          gl_FragColor = vec4(.51,.23,.49, body * density);
          #include <colorspace_fragment>
          return;
        }
        vec4 cloud = texture2D(grainMap, puffUv);
        vec2 inside = smoothstep(vec2(0.), vec2(.10), min(puffUv, 1. - puffUv));
        float light = clamp(cloud.r * .72 + puffUv.y * .32 + tone * .14 - .16, 0., 1.);
        vec3 core = mix(bruised, vec3(.038, .012, .058), surge * .73);
        vec3 lit = mix(edges, vec3(.42, .15, .43), surge * .62);
        gl_FragColor = vec4(mix(core, lit, light), cloud.a * density * inside.x * inside.y);
        #include <colorspace_fragment>
      }
    `,
  }));
  cloud.name = 'Rolling purple wake';
  cloud.frustumCulled = false;
  cloud.renderOrder = 4;
  scene.add(cloud);
  return (time: number, frame: GraftFrame, intensity: number, surge: number) => {
    const growth = MathUtils.clamp(surge, 0, 1) * intensity;
    surgeFactor.value = growth;
    const pressure = MathUtils.clamp(frame.speed / 3.35, .23, 1.35);
    const drift = time * .165 + frame.distance * .024;
    for (let i = 0; i < cloudCount; i++) {
      const puff = packets[i];
      const age = (puff.lane + drift * (puff.lowDrift ? 1.29 : 1)) % 1;
      const run = MathUtils.lerp(2.2, puff.lowDrift ? 30 : 34, intensity) * (1 + .34 * growth);
      const x = (puff.lowDrift ? 2.2 : 3.8) + run * age;
      const spread = 1 + age * (5.2 + 2.3 * growth);
      const z = .16 + puff.side * spread + .5 * Math.sin(time * .65 + puff.swirl + age * 4.);
      const rise = puff.lowDrift ? age * (1.3 + 1.8 * puff.height) : (age ** .77) * (6.5 + 4.8 * puff.height);
      const base = puff.lowDrift ? .32 + .38 * puff.height : .64 + 1.5 * puff.height;
      const roll = Math.sin(age * 17 - time * .78 + puff.swirl) * (.12 + age * .54);
      const y = base + rise * intensity * (1 + .67 * growth) + roll * (1 + growth);
      positions.setXYZ(i, x, y, z);
      const fade = MathUtils.smoothstep(age, 0, .04) * (1 - MathUtils.smoothstep(age, .8, 1));
      const billow = puff.lowDrift ? 1.6 + 2.1 * puff.size : 3.4 + 3.9 * puff.size;
      const size = (1.4 + billow * age ** .52) * MathUtils.lerp(.37, 1, intensity) * (1 + .51 * growth);
      const density = Math.min(1, fade * MathUtils.lerp(puff.lowDrift ? .22 : .26, puff.lowDrift ? .86 : .95, intensity)
        * (.6 + .4 * pressure) * (1 + .58 * growth));
      shape.setXYZW(i, size, puff.swirl - time * .48 - age * 5, density, puff.tone);
    }
    const speckClock = reduced.matches ? .4 : time;
    for (let i = 0; i < fleckCount; i++) {
      const v = (i * .618034 + speckClock * (.18 + .045 * Math.cos(i))) % 1;
      const angle = i * 2.4 + speckClock * .48;
      const r = .8 + 2.8 * v;
      const index = cloudCount + i;
      positions.setXYZ(index, 2.1 + v * (4 + frame.speed * .4) + Math.cos(angle) * r,
        2.1 + v * 4.2 + Math.sin(i * 1.2) * 1.65, .08 + Math.sin(angle) * r);
      const fade = Math.sin(v * Math.PI) * intensity;
      shape.setXYZW(index, .065 + .15 * fade, angle, fade * (.58 + .37 * growth), 2);
    }
    positions.needsUpdate = shape.needsUpdate = true;
  };
}

export function createGraftTreads(scene: Scene, low: boolean) {
  const capacity = low ? 60 : 125;
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { oxide: { value: new Color('#47313e') }, berm: { value: new Color('#d0a180') } },
    vertexShader: `
      varying vec2 stamp;
      void main() {
        stamp = uv;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform vec3 oxide;
      uniform vec3 berm;
      varying vec2 stamp;
      void main() {
        vec2 shoe = abs(stamp - .5);
        float edge = length(max(shoe - vec2(.29, .23), 0.));
        float shape = 1. - smoothstep(.14, .21, edge);
        float relief = smoothstep(.024, .14, edge);
        float lug = step(.54, fract(stamp.x * 9.5 + abs(stamp.y - .5) * 3.7));
        vec3 ground = mix(oxide, berm, relief * .58 + lug * .12);
        gl_FragColor = vec4(ground, shape * (.35 + .17 * lug));
        #include <colorspace_fragment>
      }
    `,
  });
  const trace = new InstancedMesh(new PlaneGeometry(1, .9).rotateX(-Math.PI / 2), material, capacity);
  trace.count = 0;
  trace.frustumCulled = false;
  trace.renderOrder = 3;
  trace.name = 'Shallow treads';
  trace.instanceMatrix.setUsage(DynamicDrawUsage);
  scene.add(trace);
  const tread = new Object3D();
  const pending = new Uint8Array(capacity);
  let dirty = false;
  let next = 0;
  return {
    reset() {
      trace.count = 0;
      trace.instanceMatrix.clearUpdateRanges();
      pending.fill(0);
      dirty = false;
      next = 0;
    },
    contact(x: number, z: number, distance: number) {
      tread.position.set(x - distance, .016 + .00006 * next, z);
      tread.updateMatrix();
      trace.setMatrixAt(next, tread.matrix);
      pending[next] = 1;
      dirty = true;
      trace.count = Math.min(capacity, trace.count + 1);
      next = (next + 1) % capacity;
    },
    update(distance: number) {
      trace.position.x = distance;
      if (!dirty) return;
      const buffer = trace.instanceMatrix;
      for (let index = 0; index < trace.count; index++) {
        if (pending[index]) buffer.addUpdateRange(index * 16, 16);
      }
      pending.fill(0);
      buffer.needsUpdate = true;
      dirty = false;
    },
  };
}

function addSandFans(scene: Scene, low: boolean) {
  const capacity = low ? 104 : 220;
  const crownSpores = low ? 9 : 17;
  const wakeSpores = low ? 14 : 32;
  let random = generator(1239);
  const vertices = capacity + crownSpores + wakeSpores;
  const positions = new BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(DynamicDrawUsage);
  const strength = new BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('strength', strength);
  const grit = new Points(geometry, new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      height: { value: 600 },
      husk: { value: new Color('#edc893') },
      shade: { value: new Color('#6c515d') },
      spores: { value: new Color('#c699ab') },
    },
    vertexShader: `
      uniform float height;
      attribute vec3 strength;
      varying vec3 grit;
      void main() {
        grit = strength;
        vec4 view = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(strength.y * height / max(1., -view.z), 1., 19.);
      }
    `,
    fragmentShader: `
      uniform vec3 husk;
      uniform vec3 shade;
      uniform vec3 spores;
      varying vec3 grit;
      void main() {
        float falloff = 1. - smoothstep(.24, .50, length(gl_PointCoord - .5));
        vec3 color = mix(shade, husk, min(1., grit.y * 8.));
        gl_FragColor = vec4(mix(color, spores, grit.z), grit.x * falloff);
        #include <colorspace_fragment>
      }
    `,
  }));
  grit.name = 'Contact sand and drifting flecks';
  grit.frustumCulled = false;
  grit.renderOrder = 6;
  scene.add(grit);
  const grains = Array.from({ length: capacity }, () => ({
    birth: -1000, x: 0, z: 0, side: 0, lift: 0, back: 0, life: 1, size: 0,
  }));
  let next = 0;
  return {
    reset() {
      for (const grain of grains) grain.birth = -1000;
      random = generator(1239);
      next = 0;
    },
    fan(x: number, z: number, time: number, distance: number, power: number) {
      for (let i = 0; i < (low ? 16 : 29); i++) {
        const grain = grains[next];
        next = (next + 1) % capacity;
        grain.birth = time;
        grain.x = x - distance + random() * .66 - .32;
        grain.z = z + (random() - .5) * .7;
        grain.side = (random() * 2 - 1) * (1.2 + power);
        grain.lift = 1.05 + random() * (1.45 + power * 3.4);
        grain.back = .4 + random() * (2.1 + power * 3.7);
        grain.size = random() < .74 ? .052 + random() * .062 : .14 + random() * .22;
        grain.life = .37 + random() * .60;
      }
    },
    update(time: number, distance: number, height: number, intensity: number, surge: number) {
      grit.material.uniforms.height.value = height;
      for (let i = 0; i < capacity; i++) {
        const grain = grains[i];
        const age = time - grain.birth;
        if (age < grain.life && age >= 0) {
          positions.setXYZ(i, grain.x + distance + age * grain.back, Math.max(.02, .08 + grain.lift * age - 5.2 * age * age),
            grain.z + age * grain.side);
          strength.setXYZ(i, Math.pow(1 - age / grain.life, 1.3) * .87, grain.size, 0);
        } else {
          positions.setXYZ(i, 0, 0, 0);
          strength.setXYZ(i, 0, 0, 0);
        }
      }
      for (let i = 0; i < crownSpores + wakeSpores; i++) {
        const crown = i < crownSpores;
        const cycle = (time * (.13 + .037 * (i % 5)) + distance * .011 + i * .618034) % 1;
        const curl = i * 2.51 + time * (.41 + .2 * cycle);
        const x = (crown ? 1 : 5) + cycle * (crown ? 7.5 + surge * 4 : 20 + surge * 10);
        const y = crown ? 4.8 + (2.1 + 2.4 * surge) * cycle + Math.sin(curl) * 1.5
          : 1.2 + cycle * (7.2 + 4.4 * surge) + Math.sin(curl) * 1.3;
        const z = Math.cos(curl) * (crown ? 1.8 + cycle : 3.4 + surge);
        positions.setXYZ(capacity + i, x, y, z);
        strength.setXYZ(capacity + i, intensity * (.71 + .23 * surge) * Math.sin(Math.PI * cycle),
          (.033 + .034 * (i % 3)) * (1 + .70 * surge), 1);
      }
      positions.needsUpdate = strength.needsUpdate = true;
    },
  };
}

export function createGraftWake(scene: Scene, low: boolean) {
  const cloud = addCloud(scene, low);
  const track = createGraftTreads(scene, low);
  const sand = addSandFans(scene, low);
  return {
    reset() { track.reset(); sand.reset(); },
    step(time: number, frame: GraftFrame) {
      for (const impact of frame.impacts) {
        track.contact(impact.x, impact.z, frame.distance);
        sand.fan(impact.x, impact.z, time, frame.distance, Math.min(1.65, frame.speed / 3.35));
      }
    },
    draw(time: number, frame: GraftFrame, intensity: number, height: number, surge = 0) {
      cloud(time, frame, intensity, surge);
      track.update(frame.distance);
      sand.update(time, frame.distance, height, intensity, surge);
    },
  };
}
