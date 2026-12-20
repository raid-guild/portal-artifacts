import * as THREE from 'three';
import { oasisX, oasisZ, shoreDistance, shorePoint, shoreProps } from './shore';
import { heightAt } from './terrain';

const { lerp } = THREE.MathUtils;
const TAU = Math.PI * 2;
type Point = THREE.Vector3;
type Pools = { darkness: { value: number }; seconds: { value: number } };
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sandY = (x: number, z: number) => heightAt(oasisX + x, oasisZ + z);
function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

class Facets {
  private positions: number[] = [];
  private colors: number[] = [];
  private tint = new THREE.Color();

  face(a: Point, b: Point, c: Point, color: number, shade = 1) {
    this.positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    this.tint.setHex(color).multiplyScalar(shade);
    for (let i = 0; i < 3; i++) this.colors.push(this.tint.r, this.tint.g, this.tint.b);
  }

  quad(a: Point, b: Point, c: Point, d: Point, color: number, shade = 1) {
    this.face(a, b, c, color, shade);
    this.face(a, c, d, color, shade * .95);
  }

  attach(parent: THREE.Group, name: string, material: THREE.MeshBasicMaterial) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    parent.add(mesh);
  }
}

function facetsMaterial() {
  return new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true, toneMapped: false });
}

function ring(center: Point, radius: number, sides: number, spin: number, stretch = 1) {
  return Array.from({ length: sides }, (_, i) => {
    const angle = TAU * i / sides + spin;
    return v(center.x + Math.cos(angle) * radius * stretch, center.y, center.z + Math.sin(angle) * radius);
  });
}

function sleeve(batch: Facets, bottom: Point[], top: Point[], color: number, strength = 1) {
  for (let i = 0; i < bottom.length; i++) {
    const j = (i + 1) % bottom.length;
    const light = strength * (.84 + .26 * Math.cos(TAU * i / bottom.length - 1.2));
    batch.quad(bottom[i], bottom[j], top[j], top[i], color, light);
  }
}

const bark = [0x976b44, 0xa17a50, 0x98704d, 0x88684a];
const palmLeaf = [0x386450, 0x426d55, 0x507a5d, 0x345b4d, 0x5c8261, 0x466550];
const dryLeaf = [0x816745, 0x92784c, 0x6b573d];
const rocks = [0xb5a289, 0x9e9684, 0xa59782, 0x806f62, 0xb89d82];
const scrub = [0x677d4e, 0x4f6c42, 0x718653, 0x6e8053, 0x477456, 0x416859];

function palm(batch: Facets, x: number, z: number, radius: number, rand: () => number) {
  const y = sandY(x, z) - .022;
  const spin = rand() * TAU;
  const height = lerp(2.45, 4.15, rand());
  const width = Math.min(radius * .65, height * .058);
  const lean = lerp(.16, .81, rand());
  const bend = rand() * TAU;
  const trunkColor = bark[Math.floor(rand() * bark.length)];
  const trunk = (p: number) => v(x + Math.cos(bend) * lean * p ** 1.8, y + height * p,
    z + Math.sin(bend) * lean * p ** 1.8);
  const trunkSides = 7;
  let previous = ring(trunk(0), width * 1.34, trunkSides, spin);
  // Raised growth scars carry the ink-like bands up each leaning trunk.
  for (let j = 1; j <= 13; j++) {
    const p = j / 13;
    const base = width * lerp(1, .66, p);
    const shoulder = ring(trunk(p - .013), base * 1.05, trunkSides, spin + p * .13);
    const end = ring(trunk(p), base * 1.01, trunkSides, spin + p * .13);
    sleeve(batch, previous, shoulder, trunkColor, .93 + rand() * .18);
    sleeve(batch, shoulder, end, 0x4c4735);
    previous = end;
  }
  const crown = trunk(1);
  sleeve(batch, ring(v(crown.x, crown.y - .27, crown.z), width * .72, 7, spin),
    ring(v(crown.x, crown.y + .08, crown.z), width * 1.50, 7, spin + .1), 0x67724a);
  const spread = height * lerp(.48, .66, rand());
  for (let i = 0; i < 16; i++) {
    const tier = i < 9 ? 0 : i < 14 ? 1 : 2;
    const phase = tier === 0 ? i / 9 : tier === 1 ? (i - 9) / 5 : (i - 14) / 2;
    const bearing = spin + TAU * phase + tier * .53 + rand() * .26;
    const length = spread * (tier === 0 ? 1 : tier === 1 ? .86 : .73) * lerp(.76, 1.17, rand());
    const rise = tier === 0 ? .22 : tier === 1 ? .55 : .87;
    const droop = tier === 0 ? .32 + rand() * .23 : .06 + rand() * .28;
    const side = v(-Math.sin(bearing), 0, Math.cos(bearing));
    const hue = palmLeaf[Math.floor(rand() * palmLeaf.length)];
    const spine = (p: number) => v(
      crown.x + Math.cos(bearing) * p * length,
      crown.y + length * (Math.sin(p * Math.PI * .9) * rise * .53 + (rise - droop) * p ** 2),
      crown.z + Math.sin(bearing) * p * length,
    );
    for (let j = 0; j < 6; j++) {
      const from = j / 6;
      const to = (j + 1) / 6;
      const a = spine(from);
      const b = spine(to);
      const leafWidth = length * .24 * Math.sin(Math.PI * ((from + to) * .5)) ** .8;
      for (const sign of [-1, 1]) {
        const tip = spine(lerp(from, to, .96)).addScaledVector(side, leafWidth * sign * lerp(.87, 1.13, rand()));
        tip.y -= leafWidth * .33;
        const edge = spine(lerp(from, to, .44)).addScaledVector(side, leafWidth * sign * .68);
        edge.y -= leafWidth * .13;
        batch.face(a, edge, b, hue, sign < 0 ? 1.19 : .78);
        batch.face(edge, tip, b, hue, sign < 0 ? .91 : .62);
      }
      batch.quad(a.clone().addScaledVector(side, -.009), a.clone().addScaledVector(side, .009),
        b.clone().addScaledVector(side, .006), b.clone().addScaledVector(side, -.006), 0x9a8853, .77);
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = spin + i / 6 * TAU;
    const droop = v(crown.x + .46 * Math.cos(a), crown.y - .55, crown.z + .46 * Math.sin(a));
    batch.face(crown.clone().add(v(.13, -.1, 0)), crown.clone().add(v(-.13, -.18, 0)),
      droop, dryLeaf[i % dryLeaf.length]);
  }
  for (let i = 0; i < 9; i++) {
    const a = spin + i * 2.4;
    const center = v(crown.x + .22 * Math.cos(a), crown.y - .16 - rand() * .16, crown.z + .22 * Math.sin(a));
    const topRing = ring(center, .041, 5, a, 1.17);
    sleeve(batch, topRing, ring(center.clone().add(v(0, .09, 0)), .020, 5, a), 0xb8783f, lerp(.6, 1.15, rand()));
  }
}

function stone(batch: Facets, x: number, z: number, r: number, rise: number, rand: () => number, color?: number) {
  const y = sandY(x, z) - r * .10;
  const phase = rand() * TAU;
  const tint = color ?? rocks[Math.floor(rand() * rocks.length)];
  const outline = ring(v(x, y, z), r, 6, phase, lerp(.76, 1.09, rand()));
  const collar = outline.map(p => v(lerp(x, p.x, lerp(.80, .98, rand())), y + rise * lerp(.29, .78, rand()),
    lerp(z, p.z, lerp(.80, 1.03, rand()))));
  const cap = v(x + r * lerp(-.3, .3, rand()), y + rise, z + r * lerp(-.3, .3, rand()));
  for (let i = 0; i < 6; i++) {
    const next = (i + 1) % 6;
    const shade = .86 + .20 * Math.cos(i * TAU / 6 + phase + 1.2);
    batch.quad(outline[i], outline[next], collar[next], collar[i], tint, shade * .74);
    batch.face(collar[i], collar[next], cap, tint, shade);
  }
}

function grass(batch: Facets, x: number, z: number, height: number, dense: boolean, rand: () => number) {
  const y = sandY(x, z) - .012;
  const count = dense ? 12 : 7;
  const tint = scrub[Math.floor(rand() * scrub.length)];
  for (let i = 0; i < count; i++) {
    const angle = i * 2.399 + rand() * .53;
    const h = height * lerp(.44, 1.10, rand());
    const length = h * lerp(.32, 1.12, rand());
    const root = v(x + Math.cos(angle) * .07, y, z + Math.sin(angle) * .07);
    const center = v(root.x + Math.cos(angle) * length * .37, y + h * .78, root.z + Math.sin(angle) * length * .37);
    const edge = v(-Math.sin(angle) * h * .10, 0, Math.cos(angle) * h * .10);
    const tip = v(root.x + Math.cos(angle) * length, y + h, root.z + Math.sin(angle) * length);
    batch.face(root, center.clone().add(edge), tip, tint, .77 + rand() * .66);
    batch.face(root, tip, center.clone().sub(edge), tint, .58 + rand() * .45);
    if (dense && i % 4 === 0) {
      const seed = center.clone().lerp(tip, .76);
      batch.face(seed, seed.clone().addScaledVector(edge, .86), tip.clone().add(v(0, .065, 0)), 0xac9b63);
    }
  }
}

function scrubMound(batch: Facets, x: number, z: number, radius: number, rand: () => number) {
  const y = sandY(x, z);
  const tint = scrub[Math.floor(rand() * scrub.length)];
  for (let i = 0; i < 5; i++) {
    const offset = rand() * .58 * radius;
    const angle = i * 2.4;
    const ph = rand() * TAU;
    const r = radius * lerp(.29, .50, rand());
    const center = v(x + Math.cos(angle) * offset, y + radius * lerp(.14, .32, rand()), z + Math.sin(angle) * offset);
    const rim = ring(center, r, 6, ph, 1.12);
    const low = ring(center.clone().setY(y - .025), r * .73, 6, ph, 1.16);
    const topCenter = center.clone().add(v(r * -.13, r * lerp(.35,.62,rand()), r * -.27));
    const top = ring(topCenter, r * .48, 6, ph + .24, .83);
    for (let k = 0; k < 6; k++) {
      const n = (k + 1) % 6;
      const value = .69 + .20 * Math.cos(k * TAU / 6 + ph + 1.1);
      batch.quad(low[k], low[n], rim[n], rim[k], tint, value);
      batch.quad(rim[k], rim[n], top[n], top[k], tint, value + rand() * .47);
      batch.face(top[k], top[n], topCenter.clone().add(v(0, r * .13, 0)), tint, 1.03 + rand() * .31);
    }
  }
}

function talusLeaves(batch: Facets, x: number, z: number, size: number, rand: () => number) {
  const center = v(x, sandY(x, z) + .015, z);
  const baseAngle = rand() * TAU;
  const color = scrub[Math.floor(rand() * scrub.length)];
  for (let i = 0; i < 8; i++) {
    const a = baseAngle + i * 2.4;
    const span = size * lerp(.42, .97, rand());
    const branch = v(Math.cos(a) * span, size * lerp(.16, .69, rand()), Math.sin(a) * span);
    const tip = center.clone().add(branch);
    const breakPoint = center.clone().lerp(tip, .49);
    const side = v(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(span * .16);
    const top = breakPoint.clone().add(v(0, span * .12, 0));
    for (const flip of [-1, 1]) {
      const shoulder = breakPoint.clone().addScaledVector(side, flip);
      batch.face(center, shoulder, top, color, flip < 0 ? 1.35 : .83);
      batch.face(top, shoulder, tip, color, flip < 0 ? 1.15 : .74);
    }
  }
}

function addContactShadows(parent: THREE.Group, pools: Pools) {
  const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
      vertexShader: `
        varying vec2 mask;
        #include <fog_pars_vertex>
        void main(){
          mask=uv*2.-1.;
          vec4 mvPosition=modelViewMatrix*instanceMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: `
        varying vec2 mask;
        uniform float darkness;
        #include <fog_pars_fragment>
        void main(){
          float soft=1.-smoothstep(.18,1.,length(mask));
          gl_FragColor=vec4(.17,.10,.13,soft*mix(.31,.14,darkness));
          #include <fog_fragment>
          #include <colorspace_fragment>
        }
      `,
      transparent: true, depthWrite: false, fog: true, toneMapped: false,
    }), shoreProps.length);
  shadows.material.uniforms.darkness = pools.darkness;
  const rand = seededRandom(55);
  const stamp = new THREE.Object3D();
  let count = 0;
  for (const prop of shoreProps) {
    if (prop.kind !== 'palm' && prop.kind !== 'rock') continue;
    const palm = prop.kind === 'palm';
    stamp.position.set(prop.x + (palm ? .70 : .12), sandY(prop.x, prop.z) + .027 + count * .000013,
      prop.z + (palm ? .40 : .08));
    stamp.scale.set(palm ? 1.6 + rand() : prop.r * 1.29, 1, palm ? .54 + rand() * .22 : prop.r * .90);
    stamp.rotation.set(0, -.65, 0);
    stamp.updateMatrix();
    shadows.setMatrixAt(count++, stamp.matrix);
  }
  shadows.name = 'Scattered shadows at the feet of the palms and rocks';
  shadows.count = count;
  shadows.renderOrder = 2;
  parent.add(shadows);
}

function addPalmShadows(parent: THREE.Group, pools: Pools) {
  const rand = seededRandom(4144);
  const points: number[] = [];
  const bankDistance: number[] = [];
  const mask = (a: Point, b: Point, c: Point) => {
    for (const p of [a, b, c]) {
      points.push(p.x, sandY(p.x, p.z) + .060, p.z);
      bankDistance.push(shoreDistance(oasisX + p.x, oasisZ + p.z));
    }
  };
  for (const prop of shoreProps) {
    if (prop.kind !== 'palm') continue;
    const root = v(prop.x, 0, prop.z);
    const length = 2.5 + rand() * 2.1;
    const crown = root.clone().add(v(length, 0, length * .66));
    const side = v(.05, 0, -.075);
    mask(root.clone().add(side), root.clone().sub(side), crown);
    for (let i = 0; i < 11; i++) {
      const a = i * TAU / 11 + rand() * .19;
      const longest = lerp(.86, 2.02, rand());
      const spine = v(Math.cos(a) * longest, 0, Math.sin(a) * longest);
      const cross = v(-Math.sin(a), 0, Math.cos(a));
      for (let j = 0; j < 4; j++) {
        const start = crown.clone().addScaledVector(spine, j / 4);
        const mid = crown.clone().addScaledVector(spine, (j + .82) / 4);
        const end = crown.clone().addScaledVector(spine, (j + 1.17) / 4);
        const width = Math.sin(Math.PI * ((j + .55) / 4)) * longest * .18;
        mask(start, mid.clone().addScaledVector(cross, width), end);
        mask(start, end, mid.clone().addScaledVector(cross, -width));
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('bankDistance', new THREE.Float32BufferAttribute(bankDistance, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), darkness: pools.darkness },
    vertexShader: `
      attribute float bankDistance;
      varying float dryDistance;
      #include <fog_pars_vertex>
      void main(){
        dryDistance=bankDistance;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      varying float dryDistance;
      uniform float darkness;
      #include <fog_pars_fragment>
      void main(){
        float dry=smoothstep(.04,.32,dryDistance);
        gl_FragColor=vec4(.135,.093,.116,mix(.27,.045,darkness)*dry);
        #include <fog_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true, depthWrite: false, fog: true, toneMapped: false, side: THREE.DoubleSide,
  });
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Broken palm frond shadows on the dry sand';
  mesh.renderOrder = 3;
  parent.add(mesh);
}

function shorelineSurfaces(parent: THREE.Group, pools: Pools) {
  const divisions = 144;
  const waterPositions: number[] = [];
  const waterCoords: number[] = [];
  const waterIndices: number[] = [];
  const bands = [0, .23, .40, .68, .87, .94, .977, 1];
  for (let r = 0; r < bands.length; r++) {
    for (let i = 0; i <= divisions; i++) {
      const a = TAU * i / divisions;
      const point = shorePoint(a);
      const fraction = bands[r];
      waterPositions.push(point.x * fraction, .040, point.z * fraction);
      waterCoords.push(fraction, a);
      if (!r || i === divisions) continue;
      const at = r * (divisions + 1) + i;
      const before = at - divisions - 1;
      waterIndices.push(before, at + 1, at, before, before + 1, at + 1);
    }
  }
  const waterGeometry = new THREE.BufferGeometry();
  waterGeometry.setAttribute('position', new THREE.Float32BufferAttribute(waterPositions, 3));
  waterGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(waterCoords, 2));
  waterGeometry.setIndex(waterIndices);
  const water = new THREE.Mesh(waterGeometry, new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), ...pools },
    side: THREE.DoubleSide, fog: true, toneMapped: false,
    vertexShader: `
      varying vec2 ground;
      varying vec2 bands;
      varying vec3 world;
      #include <fog_pars_vertex>
      void main() {
        ground = position.xz;
        bands = uv;
        world = (modelMatrix * vec4(position,1.)).xyz;
        vec4 mvPosition = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      varying vec2 ground;
      varying vec2 bands;
      varying vec3 world;
      uniform float darkness;
      uniform float seconds;
      #include <fog_pars_fragment>

      float noise(vec2 p) {
        vec3 h=fract(p.xyx*.1031);
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float field(vec2 p) {
        vec2 c=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(noise(c),noise(c+vec2(1,0)),f.x),
          mix(noise(c+vec2(0,1)),noise(c+1.),f.x),f.y);
      }

      void main() {
        vec2 p=ground;
        vec3 V=normalize(cameraPosition-world);
        float yaw=bands.y;
        float r=bands.x;
        float depth=smoothstep(.48,.995,r+(field(p*.21)-.46)*.063);
        float stoneRidge=smoothstep(.84,.953,r);
        vec3 deep=vec3(.016,.146,.167);
        vec3 shelf=vec3(.062,.375,.383);
        vec3 shallow=vec3(.195,.466,.404);
        vec3 color=mix(deep,mix(shelf,shallow,stoneRidge),depth);
        float fan=pow(clamp(1.-abs(V.y),0.,1.),3.2);
        color=mix(color, vec3(.330,.411,.455), fan * .43);
        float current=seconds*.42;
        vec2 warp=p+vec2(.84*sin(p.y*.59+current*.27),.63*cos(p.x*.38-current*.31));
        float swell=sin(warp.x*2.22 + warp.y*1.67 - current);
        float ripple=sin(p.x*4.47 + p.y*2.05 + swell*.88 - current*2.5);
        float grain=field(vec2(p.x*1.45,p.y*5.3-current));
        float rippleLight=smoothstep(.30,.93,ripple) * (.17+grain*.83);
        float glitter=smoothstep(.87,.995,swell*.50+.50) * smoothstep(.86,.995,ripple*.50+.50)
          * smoothstep(.48,.81,grain) * (fan*.88+.12);
        float ink=smoothstep(.84,.94,-ripple) * (1.-smoothstep(.12,.49,grain));
        color+=vec3(.039,.083,.083)*rippleLight + vec3(.32,.42,.41)*glitter;
        color-=vec3(.018,.039,.043)*ink;
        // Pale, broken waterlines follow the modeled bank.
        float wash=r + .003 * sin(current + yaw*21.) + .002 * cos(yaw*43.-current*.55);
        float aa=max(.00065, fwidth(wash));
        float rim=(1.-smoothstep(.001,.0034+aa,abs(wash-.990))) * (.42 + .58 * field(p*2.));
        float second=(1.-smoothstep(0.,.0027+aa,abs(wash-.977))) * smoothstep(.42,.79,field(p*.88));
        color+=vec3(.30,.33,.24)*(rim*.87+second*.31);
        vec3 nightColor=color*vec3(.23,.34,.58) + glitter*vec3(.018,.029,.047);
        ${__GAME__ ? `
        // Faint blue pinpricks gather in the shallow current at night.
        vec2 cells = warp * 3.8;
        vec2 key = floor(cells);
        vec2 place = vec2(noise(key + 3.1), noise(key - 6.9)) * .66 + .17;
        float sparkle = 1. - smoothstep(.025, .072, length(fract(cells) - place));
        float cohort = noise(key + 18.17);
        float pulse = .65 + .35 * sin(current * 2. + cohort * 32.);
        nightColor += vec3(.008, .114, .092) * sparkle * step(.92, cohort) * pulse * smoothstep(.32, .92, r);
        ` : ''}
        gl_FragColor=vec4(mix(color,nightColor,darkness),1.);
        #include <fog_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  water.name = 'Sirocco water · shelf, ripple and wind glitter';
  parent.add(water);

  const bankPositions: number[] = [];
  const bankColors: number[] = [];
  const bankIndices: number[] = [];
  const colors = [0x76897b, 0x9a9579, 0xb69c73, 0xd3b489, 0xdaba90];
  const opacity = [1, .86, .63, .23, 0];
  const edge = [0, .24, .59, 1.21, 1.98];
  const tint = new THREE.Color();
  const rand = seededRandom(8456);
  for (let j = 0; j < edge.length; j++) {
    for (let i = 0; i <= divisions; i++) {
      const a = i * TAU / divisions;
      const offset = edge[j] * (1 + .21 * Math.sin(a * 11.0) + .12 * Math.cos(a * 27.0));
      const point = shorePoint(a, offset);
      bankPositions.push(point.x, sandY(point.x, point.z) + .049 - .025 * j / 4, point.z);
      tint.setHex(colors[j]).multiplyScalar(lerp(.88, 1.08, rand()));
      bankColors.push(tint.r, tint.g, tint.b, opacity[j]);
      if (!j || i === divisions) continue;
      const at = j * (divisions + 1) + i;
      const before = at - divisions - 1;
      bankIndices.push(before, at, at + 1, before, at + 1, before + 1);
    }
  }
  const bankGeometry = new THREE.BufferGeometry();
  bankGeometry.setAttribute('position', new THREE.Float32BufferAttribute(bankPositions, 3));
  bankGeometry.setAttribute('color', new THREE.Float32BufferAttribute(bankColors, 4));
  bankGeometry.setIndex(bankIndices);
  const material = facetsMaterial();
  material.transparent = true;
  material.depthWrite = false;
  material.forceSinglePass = true;
  material.onBeforeCompile = shader => {
    shader.vertexShader = `varying vec2 shoreSand;
${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nshoreSand=position.xz;');
    shader.fragmentShader = `varying vec2 shoreSand;
${shader.fragmentShader}`
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 gritCell = floor(shoreSand * 38.);
        float grit = fract(52.9829189 * fract(dot(gritCell, vec2(.06711, .00584))));
        diffuseColor.rgb *= .88 + grit * .25;
        diffuseColor.a *= .86 + grit * .14;
      `);
  };
  material.customProgramCacheKey = () => 'sirocco-feathered-bank';
  const bank = new THREE.Mesh(bankGeometry, material);
  bank.name = 'Wet sand feathered into native dune sand';
  parent.add(bank);
  return material;
}

function addShoal(parent: THREE.Group) {
  const fish = new THREE.Group();
  fish.name = 'Sirocco shallow-water shoal';
  parent.add(fish);
  const bodies = new Facets();
  const tones = [0x4e8883, 0x638c86, 0x76a295];
  const random = seededRandom(3172);
  for (let i = 0; i < 21; i++) {
    const x = (random() - .5) * 2.65;
    const z = (random() - .5) * 1.24;
    const size = lerp(.58, 1.22, random());
    const center = v(x, 0, z);
    const nose = v(x + .138 * size, 0, z - .02);
    const tail = v(x - .109 * size, 0, z + .014);
    const tint = tones[i % tones.length];
    bodies.quad(nose, v(x + .012, 0, z - .055 * size), tail, v(x - .02, 0, z + .042 * size), tint);
    bodies.face(tail, v(x - .171 * size, 0, z - .019), v(x - .168 * size, 0, z + .043), tint, .69);
    bodies.face(nose.clone().lerp(center, .2).setY(.001), v(x + .013, .001, z - .042), center.clone().setY(.001),
      0x94baab, .73);
  }
  const material = facetsMaterial();
  bodies.attach(fish, 'Minnows in the sunlit shelf', material);
  fish.position.y = .046;
  return {
    update(darkness: number, seconds: number) {
      const angle = -.79 + .20 * Math.sin(seconds * .19);
      const { x, z } = shorePoint(angle, -2.85 - .65 * Math.sin(seconds * .4));
      fish.position.x = x;
      fish.position.z = z;
      fish.rotation.y = -angle - Math.PI * .49 + Math.PI * THREE.MathUtils.smoothstep(Math.cos(seconds * .19), -.28, .28);
      material.color.setScalar(1 - .72 * darkness);
    },
  };
}

export function makeShoreArt(parent: THREE.Group) {
  const near = new THREE.Group();
  near.name = 'Reeds, mineral pebbles and low shore scrub';
  parent.add(near);
  const shoal = __GAME__ ? addShoal(near) : undefined;
  const pools = { darkness: { value: 0 }, seconds: { value: 0 } };
  const bankMaterial = shorelineSurfaces(parent, pools);
  const rand = seededRandom(5714);
  const grove = new Facets();
  const fine = new Facets();
  for (const prop of shoreProps) {
    if (prop.kind === 'palm') {
      palm(grove, prop.x, prop.z, prop.r, rand);
      for (let i = 0; i < 4; i++) {
        const a = rand() * TAU;
        const x = prop.x + Math.cos(a) * prop.r * .81;
        const z = prop.z + Math.sin(a) * prop.r * .81;
        grass(fine, x, z, .20 + rand() * .22, false, rand);
      }
    } else if (prop.kind === 'rock') {
      stone(grove, prop.x, prop.z, prop.r * .93, prop.r * lerp(.57,.92,rand()), rand);
      const a = rand() * TAU;
      scrubMound(fine, prop.x + Math.cos(a)*prop.r*.68, prop.z + Math.sin(a)*prop.r*.68, prop.r * .42, rand);
    }
  }
  // Leave a continuous strip of dry sand between the scrub belts. The wet
  // belt hugs the water, the outer one grows in irregular terraces under palms.
  for (let i = 0; i < 214; i++) {
    const a = TAU * i / 214 + rand() * .019;
    const patch = .52 + .24 * Math.sin(a * 7 + .2) + .18 * Math.cos(a * 13.0);
    const arrivalGap = Math.abs(Math.atan2(Math.sin(a - .38), Math.cos(a - .38))) < .17;
    if (arrivalGap) continue;
    if (rand() < patch + .15) {
      const p = shorePoint(a, .76 + rand() * .34);
      const size = lerp(.45, .87, rand());
      scrubMound(grove, p.x, p.z, size, rand);
      if (i % 3 === 0) talusLeaves(fine, p.x, p.z, size * .78, rand);
    }
    if (rand() < patch + .32) {
      const p = shorePoint(a, lerp(5.34, 6.9, rand()));
      const size = lerp(.54, 1.18, rand());
      scrubMound(grove, p.x, p.z, size, rand);
      if (i % 2 === 0) {
        const outer = shorePoint(a + .012, 7.3 + rand() * 1.72);
        talusLeaves(fine, outer.x, outer.z, size * .71, rand);
        grass(fine, outer.x + .21, outer.z, .34 + rand() * .22, false, rand);
      }
    }
  }
  for (let i = 0; i < 211; i++) {
    const angle = i / 211 * TAU + rand() * .027;
    const patch = .60 + .27 * Math.sin(angle * 8 + .8) + .13 * Math.cos(angle * 17);
    if (rand() < patch) {
      const shore = shorePoint(angle, lerp(.32, 1.14, rand()));
      const height = lerp(.23, .67, rand());
      grass(fine, shore.x, shore.z, height, height > .48, rand);
      if (rand() > .62) scrubMound(fine, shore.x, shore.z, .21 + rand() * .18, rand);
    }
    const point = shorePoint(angle, lerp(.14, 6.9, rand()));
    const radius = lerp(.045, .19, rand()) * lerp(.55, 1.13, rand());
    stone(fine, point.x, point.z, radius, radius * lerp(.26, .79, rand()), rand);
    if (i % 3 === 0) {
      const outer = shorePoint(angle, 4.5 + rand()*3.6);
      grass(fine, outer.x, outer.z, .13 + rand()*.27, false, rand);
    }
  }
  const groveMaterial = facetsMaterial();
  const nearMaterial = facetsMaterial();
  grove.attach(parent, 'Ringed date palms and strata boulders', groveMaterial);
  fine.attach(near, 'Tide-line detail', nearMaterial);
  addContactShadows(parent, pools);
  addPalmShadows(parent, pools);
  const settings = matchMedia('(prefers-reduced-motion: reduce)');
  return {
    update(distance: number) {
      near.visible = distance < 65;
    },
    setLight(darkness: number, dust: number, seconds: number) {
      pools.darkness.value = darkness;
      pools.seconds.value = settings.matches ? 0 : seconds;
      if (__GAME__) shoal?.update(darkness, pools.seconds.value);
      const fade = (1 - darkness * .75) * (1 - dust * .19);
      groveMaterial.color.setRGB(fade * (1 - darkness * .09), fade, fade + darkness * .06);
      nearMaterial.color.copy(groveMaterial.color);
      bankMaterial.color.copy(groveMaterial.color);
    },
  };
}
