import * as THREE from 'three';
import { heightAt, stainLimit, updateNearbyStains } from './terrain';
import { flowerIds, sites } from './chapter';
import type { FieldLog } from './discovery';
import { growth } from './harvest';

const bedShapes = [
  { xScale: 1, zScale: 1, yaw: 0 },
  { xScale: .68, zScale: .81, yaw: -.52 },
  { xScale: .86, zScale: .58, yaw: .62 },
  { xScale: .73, zScale: .77, yaw: -.22 },
  { xScale: .79, zScale: .66, yaw: .32 },
  { xScale: .71, zScale: .83, yaw: -.81 },
];
const visibleRangeSquared = 45 ** 2;
const halfWidth = 6;
const halfLength = 11;
const tau = Math.PI * 2;
const smooth = THREE.MathUtils.smoothstep;

function randomSequence(seed: number) {
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
}

function density(x: number, z: number) {
  const bend = -.255 * z + .53 * Math.sin(z * .72);
  const u = x - bend;
  const ragged = .25 * Math.sin(z * 2.53 + x * 1.35) + .24 * Math.sin(x * 3.7 - z * 1.39);
  const bank = Math.hypot(u / 2.75, (z + .34) / 7.45) + ragged * .35;
  const finger = Math.hypot((u + 2.3) / 1.7, (z + 2.93) / 2.65) + ragged * .27;
  const islands = Math.min(Math.hypot((u - 2.9) / .85, (z - 4.9) / 1.08),
    Math.hypot((u + 2.1) / .79, (z - 7.4) / .74),
    Math.hypot((u - 1.9) / .64, (z + 7.75) / .77));
  const driftGap = Math.exp(-((u - .65 * Math.sin(z * .84) + .18) ** 2) * 7)
    * Math.exp(-((z - .42) ** 2) * .2);
  return (1 - smooth(Math.min(bank, finger, islands + ragged * .16), .65, 1.16)) * (1 - .83 * driftGap);
}

type Sprig = { x: number; z: number; size: number; yaw: number; tilt: number; tint: number };
type Point = [number, number, number];
export type BlossomCloseup = { eye: [number, number]; aim: [number, number] };

function geometryFor(variant: number) {
  const random = randomSequence(1103 + variant * 983);
  const positions: number[] = [];
  const colors: number[] = [];
  const color = new THREE.Color();
  const sage = '#718066';
  const olive = '#434d3a';
  const fold = '#a31625';
  const heart = '#28121a';
  const coat = variant === 0 ? '#fc172e' : '#ec1427';
  const rim = variant === 0 ? '#ff4a48' : '#ff3b2c';
  const height = .30;
  const topX = .05 * (variant - 1);
  const point = (angle: number, radius: number, y: number): Point =>
    [topX + Math.cos(angle) * radius, y, Math.sin(angle) * radius];

  function triangle(a: Point, b: Point, c: Point, ca: string, cb = ca, cc = ca) {
    positions.push(...a, ...b, ...c);
    for (const paint of [ca, cb, cc]) {
      color.set(paint);
      colors.push(color.r, color.g, color.b);
    }
  }

  // Three faces suffice for the pale wiry stem, with a bend just below the crown.
  for (let i = 0; i < 3; i++) {
    const angle = i * tau / 3;
    const next = angle + tau / 3;
    const root = (a: number): Point => [Math.cos(a) * .009, -.03, Math.sin(a) * .009];
    const middle = (a: number): Point => [Math.cos(a) * .008 - .018, .17, Math.sin(a) * .008];
    const tip = (a: number): Point => point(a, .007, height);
    triangle(root(angle), middle(angle), root(next), olive, sage);
    triangle(root(next), middle(angle), middle(next), olive, sage, olive);
    triangle(middle(angle), tip(angle), middle(next), sage, olive, sage);
    triangle(middle(next), tip(angle), tip(next), sage, olive, sage);
  }

  for (let i = 0; i < 5; i++) {
    const basal = i < 2;
    const y = basal ? .037 + i * .013 : .073 + (i - 2) * .040;
    const azimuth = i * 2.37 + variant;
    const forwardX = Math.cos(azimuth);
    const forwardZ = Math.sin(azimuth);
    const leaf = (length: number, width: number, rise: number): Point =>
      [forwardX * length - forwardZ * width - .012, y + rise, forwardZ * length + forwardX * width];
    const stem = leaf(0, 0, 0);
    const crease = leaf(basal ? .082 : .067, 0, .029);
    const left = leaf(.055, basal ? .029 : .021, .01);
    const right = leaf(.055, basal ? -.028 : -.020, .006);
    const tip = leaf(basal ? .157 : .134 - (i - 2) * .016, .008, basal ? .009 : .014);
    triangle(stem, left, crease, olive, sage, '#9a9f72');
    triangle(left, tip, crease, sage, olive, '#9a9f72');
    triangle(stem, crease, right, olive, '#919b73', '#546247');
    triangle(right, crease, tip, '#546247', sage, olive);
  }

  // Petals overlap at the rim. A small ridge down each blade catches the light.
  const petals = variant === 2 ? 4 : 5;
  for (let i = 0; i < petals; i++) {
    const angle = (i + .09 * random()) * tau / petals;
    const radius = variant === 2 ? .051 : .127 + random() * .037;
    const cup = height + (variant === 2 ? .077 : .05 + random() * .047);
    const root = point(angle, .014, height);
    const left = point(angle - .66, radius * .62, cup - .019);
    const right = point(angle + .61, radius * .7, cup - .025);
    const ridge = point(angle - .09, radius * .65, height + .028);
    const lobe = point(angle - .36, radius, cup + .009);
    const lip = point(angle + .08, radius * 1.03, cup - .006);
    const edge = point(angle + .49, radius * .94, cup + .011);
    triangle(root, left, ridge, heart, fold, coat);
    triangle(root, ridge, right, fold, coat, fold);
    triangle(ridge, left, lobe, coat, fold, rim);
    triangle(ridge, lobe, lip, coat, rim, coat);
    triangle(ridge, lip, edge, coat, coat, rim);
    triangle(ridge, edge, right, coat, rim, fold);
  }

  if (variant !== 2) {
    for (let i = 0; i < 9; i++) {
      const a = i * tau / 9;
      const b = a + tau / 9;
      const raised = point(0, 0, height + .037);
      triangle(raised, point(a, .039, height + .014), point(b, .039, height + .013),
        '#241519', heart, i % 2 === 0 ? '#604034' : '#201119');
      triangle(raised, point(a, .016, height + .041), point(b, .016, height + .043),
        '#594633', '#756042', '#2e1f1b');
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function stainedSand(sprigs: Sprig[][]) {
  const width = 192;
  const height = 352;
  const pixels = new Uint8Array(width * height * 4);
  const random = randomSequence(6232026);
  const shadows = new Float32Array(width * height);
  for (const group of sprigs) {
    for (const sprig of group) {
      const u = (sprig.x + halfWidth) / (2 * halfWidth) * width;
      const v = (sprig.z + halfLength) / (2 * halfLength) * height;
      for (let row = Math.max(0, Math.floor(v - 4)); row < Math.min(height, v + 4); row++) {
        for (let col = Math.max(0, Math.floor(u - 4)); col < Math.min(width, u + 4); col++) {
          const dx = col + .5 - u;
          const dz = row + .5 - v;
          const contact = .36 * Math.exp(-(dx ** 2 + dz ** 2) * 1.07);
          const drift = .37 * Math.exp(-((dx - 1.1) ** 2 * .24 + (dz + .6) ** 2 * .34) / sprig.size);
          const index = row * width + col;
          shadows[index] = Math.max(shadows[index], contact + drift);
        }
      }
    }
  }
  const byte = (value: number) => 255 * THREE.MathUtils.clamp(value, 0, 1);
  for (let row = 0; row < height; row++) {
    const z = ((row + .5) / height * 2 - 1) * halfLength;
    for (let col = 0; col < width; col++) {
      const x = ((col + .5) / width * 2 - 1) * halfWidth;
      const grain = random();
      const field = density(x, z);
      const wind = .5 + .5 * Math.sin(z * 13.5 + x * 5.3 + .8 * Math.sin(x * 7.4 - z * 8));
      const fringe = smooth(field, 0, .23);
      const stain = smooth(field + .24 * (grain - .43) + .115 * wind, .095, .72) * fringe;
      const petal = grain > .987 && field > .035 && field < .43 ? .36 : 0;
      const index = row * width + col;
      const shade = shadows[index];
      const value = .55 + wind * .1 + grain * .26 - shade * .76 + petal * .27;
      pixels[index * 4] = byte(value);
      pixels[index * 4 + 1] = byte((.011 + .041 * (1 - stain) + grain * .015) * (1 - shade));
      pixels[index * 4 + 2] = byte((.018 + grain * .029) * (1 - shade));
      pixels[index * 4 + 3] = byte(.972 * Math.max(stain, shade * 1.7, petal));
    }
  }
  const texture = new THREE.DataTexture(pixels, width, height);
  texture.name = 'Blood blossom pigment and contact shadows';
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function nearestBlossoms(flowers: THREE.Object3D, x: number, z: number): THREE.Object3D {
  let nearest = flowers.children[0]!;
  let distance = Infinity;
  for (const bed of flowers.children) {
    const candidate = (x - bed.position.x) ** 2 + (z - bed.position.z) ** 2;
    if (candidate < distance) {
      nearest = bed;
      distance = candidate;
    }
  }
  return nearest;
}

function scatterSprigs() {
  const random = randomSequence(428931);
  const sprigs: Sprig[][] = [[], [], []];
  // Jitter a fine grid so the carpet fills in, but let the same density field
  // that stains the dry sand decide where clusters thin and break apart.
  const cell = .252;
  for (let row = -40; row <= 40; row++) {
    for (let col = -22; col <= 22; col++) {
      const x = (col + random() - .5) * cell;
      const z = (row + random() - .5) * cell;
      const field = density(x, z);
      if (random() > Math.min(1, field * 1.34)) continue;
      const shape = random();
      const variant = shape > .91 ? 2 : shape < .45 ? 0 : 1;
      sprigs[variant].push({ x, z, size: (.72 + .74 * random()) * (.8 + .24 * field),
        yaw: random() * tau, tilt: (random() - .29) * .53, tint: random() });
    }
  }
  // A random prefix of these instances regrows across the whole bed.
  for (const group of sprigs) {
    for (let i = group.length - 1; i > 0; i--) {
      const pick = Math.floor(random() * (i + 1));
      [group[i], group[pick]] = [group[pick], group[i]];
    }
  }
  return sprigs;
}

export function createBlossoms() {
  const mesh = new THREE.Group();
  mesh.name = 'Blood blossoms';
  mesh.visible = false;
  const sprigs = scatterSprigs();
  const beds = flowerIds.map((id, index) => {
    const site = { ...sites[id], ...bedShapes[index % bedShapes.length] };
    const bed = new THREE.Group();
    bed.name = 'Blood blossom bed ' + (index + 1);
    bed.position.set(site.x, 0, site.z);
    bed.visible = false;
    mesh.add(bed);
    const cos = Math.cos(site.yaw);
    const sin = Math.sin(site.yaw);
    const bedOffset = (x: number, z: number): [number, number] => {
      const u = x * site.xScale;
      const v = z * site.zScale;
      return [cos * u - sin * v, sin * u + cos * v];
    };
    // Aim along the bank at a dense part of the same planting pattern.
    bed.userData.blossomCloseup = {
      eye: bedOffset(2.5, -1.7),
      aim: bedOffset(1.0, -4.2),
    } satisfies BlossomCloseup;
    return {
      id, bed, site, cos, sin,
      region: new THREE.Vector4(site.x, site.z, .5 / (halfWidth * site.xScale), .5 / (halfLength * site.zScale)),
      axes: new THREE.Matrix2().set(cos, sin, -sin, cos),
    };
  });

  type Bed = typeof beds[number];
  let detail: ReturnType<typeof createDetail> | undefined;
  let active: Bed | undefined;

  function createDetail() {
    const transform = new THREE.Object3D();
    const tint = new THREE.Color();
    const bright = new THREE.Color('#fff2ef');
    const dark = new THREE.Color('#ae7f86');
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .88 });
    const crops = sprigs.map((plants, variant) => {
      const crop = new THREE.InstancedMesh(geometryFor(variant), material, plants.length);
      crop.name = variant === 2 ? 'Closed blood blossom buds' : 'Scarlet blossom cups';
      crop.receiveShadow = true;
      crop.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      plants.forEach(({ tint: shade }, index) => {
        crop.setColorAt(index, tint.copy(bright).lerp(dark, shade * shade * .74));
      });
      return crop;
    });

    return {
      move({ bed, site, cos, sin }: Bed) {
        // The stain shader uses the inverse of this rotation and scale.
        for (const [variant, crop] of crops.entries()) {
          const plants = sprigs[variant];
          crop.count = plants.length;
          plants.forEach(({ x, z, size, yaw, tilt, tint: shade }, index) => {
            const offX = cos * x * site.xScale - sin * z * site.zScale;
            const offZ = sin * x * site.xScale + cos * z * site.zScale;
            transform.position.set(offX, heightAt(site.x + offX, site.z + offZ) - .022, offZ);
            const fullBloom = variant !== 2 && shade > .87;
            const width = size * (fullBloom ? 1.03 : .88);
            const height = size * (fullBloom ? 1.07 : .80) * (.91 + shade * .19);
            transform.scale.set(width, height, width);
            transform.rotation.set(tilt * .62, yaw - site.yaw, tilt);
            transform.updateMatrix();
            crop.setMatrixAt(index, transform.matrix);
          });
          crop.instanceMatrix.needsUpdate = true;
          crop.computeBoundingSphere();
          bed.add(crop);
        }
      },
      update(amount: number, remnant: boolean) {
        for (const [variant, crop] of crops.entries()) {
          const grown = Math.round(sprigs[variant].length * (variant === 2 ? amount : amount ** 2));
          crop.count = Math.max(grown, remnant ? 1 : 0);
          crop.visible = crop.count > 0;
        }
      },
    };
  }

  const pigment = stainedSand(sprigs);
  const stamps = beds.slice(0, stainLimit);
  const regions = { value: stamps.map(stamp => stamp.region) };
  const axes = { value: new Float32Array(stamps.flatMap(stamp => stamp.axes.elements)) };
  const count = stamps.length;
  const updateStains = updateNearbyStains(beds, bed => bed.site, (bed, index) => {
    regions.value[index] = bed.region;
    axes.value.set(bed.axes.elements, index * 4);
  });
  function tintSand(floor: THREE.MeshBasicMaterial, saltWidth: number) {
    // Keep the stain on the floor itself so every dune LOD, footprint and cast
    // shadow uses the same surface. Expose its texture for the memory counter.
    Object.assign(floor, { blossomPigment: pigment });
    const lightSand = floor.onBeforeCompile;
    floor.onBeforeCompile = (shader, renderer) => {
      lightSand(shader, renderer);
      shader.uniforms.blossomPigment = { value: pigment };
      shader.uniforms.blossomRegions = regions;
      shader.uniforms.blossomAxes = axes;
      shader.vertexShader = 'varying vec2 basinSand;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        basinSand = (uv - .5) * vec2(${saltWidth.toFixed(1)}, -${saltWidth.toFixed(1)});`);
      shader.fragmentShader = `
        uniform sampler2D blossomPigment;
        uniform vec4 blossomRegions[${count}];
        uniform mat2 blossomAxes[${count}];
        varying vec2 basinSand;
      ` + shader.fragmentShader.replace('#include <map_fragment>', `
          #include <map_fragment>
          for (int i = 0; i < ${count}; ++i) {
            vec4 region = blossomRegions[i];
            vec2 offset = basinSand - region.xy;
            // No rotated blossom footprint extends 14 metres from its centre.
            if (any(greaterThan(abs(offset), vec2(14.)))) continue;
            vec2 uv = blossomAxes[i] * offset * region.zw + .5;
            if (all(greaterThan(uv, vec2(0.))) && all(lessThan(uv, vec2(1.)))) {
              vec4 stain = texture2D(blossomPigment, uv);
              diffuseColor.rgb *= mix(vec3(1.), stain.rgb, stain.a);
            }
          }`);
    };
    floor.customProgramCacheKey = () => `walker-headlight-spill-blossom-beds-${count}-${saltWidth}`;
  }

  return {
    mesh, tintSand,
    update(x: number, z: number, log: FieldLog) {
      updateStains(x, z);
      let nearest: Bed | undefined;
      let distance = visibleRangeSquared;
      for (const candidate of beds) {
        const gap = (x - candidate.site.x) ** 2 + (z - candidate.site.z) ** 2;
        if (gap >= distance) continue;
        distance = gap;
        nearest = candidate;
      }
      mesh.visible = !!nearest;
      if (!nearest) return;
      if (active !== nearest) {
        if (active) active.bed.visible = false;
        detail ??= createDetail();
        detail.move(nearest);
        nearest.bed.visible = true;
        active = nearest;
      }
      const remnant = !!log.chapter?.harvests?.[nearest.id] && !log.samples?.includes('flower');
      detail!.update(growth(log, nearest.id), remnant);
    },
  };
}
