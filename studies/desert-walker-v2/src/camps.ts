import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shoreProps } from './shore';

type Point = [number, number, number];

const iron = 0x484541;
const rust = 0x9c5435;
const steel = 0x686962;
const brass = 0xb59b65;
const wood = 0x7c5c42;
const teal = 0x576f65;
const leather = 0x453733;
const linen = 0xc9a478;
const amber = 0xf4ab52;
const yAxis = new THREE.Vector3(0, 1, 0);

export function workshop() {
  const pieces: THREE.BufferGeometry[] = [];
  const lightSites: Point[] = [];
  function paint(part: THREE.BufferGeometry, tint: number, grain = .11) {
    const mesh = part.index ? part.toNonIndexed() : part;
    if (mesh !== part) part.dispose();
    mesh.deleteAttribute('uv');
    const vertices = mesh.getAttribute('position');
    const color = new THREE.Color(tint);
    const colors = new Float32Array(vertices.count * 3);
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
      const speckle = Math.sin(161 * x + 47 * y - 45 * z) * Math.cos(-28 * x + 17 * y + 71 * z);
      const mottling = Math.sin(12 * x - 16 * y + 19 * z);
      const wear = 1 + grain * (.75 * speckle + .25 * mottling);
      colors[i * 3] = color.r * wear;
      colors[i * 3 + 1] = color.g * wear;
      colors[i * 3 + 2] = color.b * wear;
    }
    mesh.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    pieces.push(mesh);
  }
  function box(p: Point, dims: Point, tint: number, angle = 0) {
    paint(new THREE.BoxGeometry(...dims).rotateY(angle).translate(...p), tint);
  }
  function tube(a: Point, b: Point, radius: number, tint: number, top = radius, sides = 8) {
    const end = new THREE.Vector3(...b);
    const vector = end.clone().sub(new THREE.Vector3(...a));
    const part = new THREE.CylinderGeometry(top, radius, vector.length(), sides);
    part.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(yAxis, vector.normalize()));
    paint(part.translate(...end.lerp(new THREE.Vector3(...a), .5).toArray()), tint);
  }
  function line(nodes: Point[], radius: number, tint: number) {
    const path = new THREE.CatmullRomCurve3(nodes.map(pt => new THREE.Vector3(...pt)));
    paint(new THREE.TubeGeometry(path, nodes.length * 3, radius, 5, false), tint);
  }
  function torus(p: Point, radius: number, thickness: number, tint: number, angle = 0) {
    paint(new THREE.TorusGeometry(radius, thickness, 6, 22).rotateY(angle).translate(...p), tint);
  }
  function finish() {
    const result = mergeGeometries(pieces)!;
    for (const piece of pieces) piece.dispose();
    return result;
  }
  return { paint, box, tube, line, torus, finish, lightSites };
}

type Workshop = ReturnType<typeof workshop>;
type StationStyle = 'camp' | 'pump' | 'beacon';
type Placard = { point: Point; width: number; kind: StationStyle };

function crate(w: Workshop, x: number, y: number, z: number, width: number, tint: number) {
  const depth = width * .63;
  const height = width * .45;
  w.box([x, y + height / 2, z], [width, height, depth], tint);
  w.box([x, y + height, z], [width + .024, .036, depth + .024], tint);
  for (const side of [-1, 1]) {
    w.box([x + side * width * .32, y + height * .47, z + depth / 2 + .006], [.033, height, .026], iron);
    w.box([x + side * width * .32, y + height / 2 + .031, z + depth / 2 + .022], [.061, .045, .012], brass);
    w.box([x + side * width * .32, y + height + .018, z], [.037, .017, depth + .016], steel);
  }
  w.box([x, y + height / 2 -.012, z + depth / 2 + .012], [width * .25, .027, .035], iron);
}

function lantern(w: Workshop, glows: Workshop, x: number, y: number, z: number) {
  w.tube([x, y - .057, z], [x, y - .033, z], .049, iron, .043);
  w.tube([x, y + .049, z], [x, y + .074, z], .045, steel, .053);
  w.tube([x, y - .034, z], [x, y + .05, z], .032, brass);
  for (const [u, v] of [[.037, 0], [-.037, 0], [0, -.037]]) {
    w.tube([x + u, y - .033, z + v], [x + u, y + .052, z + v], .005, iron);
  }
  glows.tube([x, y - .033, z], [x, y + .046, z], .0315, amber, .0335);
  glows.lightSites.push([x, y, z]);
}

function awning(w: Workshop, glows: Workshop): Placard {
  for (const x of [-.86, .86]) {
    for (const z of [-.62, .73]) {
      const high = z > 0 ? 1.57 : 1.31;
      w.tube([x, .012, z], [x, high, z], .029, wood, .022);
      w.tube([x, high - .157, z], [x, high - .106, z], .032, iron);
      const peg: Point = [x * 1.22, .028, z * 1.15];
      w.line([[x, high - .09, z], [x * 1.14, .63, z * 1.08], peg], .008, leather);
      w.tube([peg[0], .002, peg[2]], peg, .021, iron);
    }
    w.tube([x, 1.301, -.645], [x, 1.557, .76], .03, wood);
  }
  function clothHeight(x: number, z: number) {
    return 1.43 + z * .18 - (.054 + .018 * Math.cos(z * 8)) * (1 - (x / .90) ** 2)
      + .018 * Math.sin(x * 11 + z * 3);
  }
  const fabric = [0xc59764, 0xb98756, 0xc7a373, 0xbd925d, 0xa47248];
  for (let panel = 0; panel < 5; panel++) {
    const left = -.915 + panel * .366;
    const sheet = new THREE.PlaneGeometry(.366, 1.49, 6, 15).rotateX(-Math.PI / 2);
    const position = sheet.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i) + left + .183;
      const z = position.getZ(i) + .05 + Math.sin(x * 19) * .015;
      position.setXYZ(i, x, clothHeight(x, z), z);
    }
    sheet.computeVertexNormals();
    w.paint(sheet, fabric[panel], .26);
    const seam = [-.69, -.25, .21, .79].map(z => [left, clothHeight(left, z) + .005, z] as Point);
    w.line(seam, .008, wood);
  }
  const hangingHem = new THREE.PlaneGeometry(1.83, .19, 28, 5);
  const vertices = hangingHem.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i);
    const top = (vertices.getY(i) + .095) / .19;
    const z = .795 + .023 * Math.sin(x * 20);
    const sag = (1 - top) * (.14 + .034 * Math.cos(x * 12 + .7));
    vertices.setXYZ(i, x, clothHeight(x, z) - sag, z + sag * .15);
  }
  hangingHem.computeVertexNormals();
  w.paint(hangingHem, 0xa97b51, .31);
  for (const x of [-.57, -.2, .16, .51]) {
    w.box([x, .021, -.34], [.33, .037, .60], wood);
  }
  w.box([0, .065, -.32], [1.42, .018, .59], 0x9e7857);
  for (const x of [-.61, -.45, .45, .61]) w.box([x, .076, -.32], [.031, .008, .57], 0xa96344);
  w.tube([.19, .136, -.5], [.67, .136, -.5], .102, linen, .098, 12);
  w.torus([.674, .138, -.5], .072, .008, leather, Math.PI / 2);
  for (const x of [.32, .57]) w.tube([x, .137, -.5], [x + .031, .137, -.5], .108, leather);
  crate(w, -.59, .026, .18, .43, teal);
  crate(w, .62, .025, .27, .34, rust);
  crate(w, .59, .185, .27, .27, wood);

  w.box([-.52, .338, -.36], [.52, .045, .37], wood);
  for (const x of [-.72, -.33]) for (const z of [-.495, -.215]) {
    w.box([x, .179, z], [.035, .32, .04], iron);
  }
  w.box([-.52, .45, -.37], [.378, .165, .187], teal);
  w.box([-.52, .451, -.266], [.344, .132, .02], iron);
  w.box([-.568, .466, -.252], [.114, .041, .014], brass);
  for (const x of [-.521, -.474, -.425]) w.tube([x, .416, -.256], [x, .416, -.229], .012, steel);
  for (let i = 0; i < 6; i++) {
    const x = -.666 + i * .02;
    w.box([x, .416, -.25], [.01, .013, .008], steel);
  }
  w.tube([-.661, .526, -.4], [-.768, 1.08, -.43], .006, steel, .003);
  w.line([[-.469, .505, -.452], [-.406, .569, -.454], [-.376, .404, -.443], [-.329, .292, -.54]], .006, leather);
  w.tube([.296, 1.48, .394], [.296, 1.324, .394], .009, iron);
  lantern(w, glows, .296, 1.259, .394);
  w.box([0, 1.396, .842], [.575, .189, .017], wood);
  for (const x of [-.237, .237]) {
    w.tube([x, 1.492, .844], [x, 1.555, .759], .006, leather);
  }
  return { kind: 'camp', point: [0, 1.396, .852], width: .545 };
}

function pumpHouse(w: Workshop, glows: Workshop): Placard {
  const tankZ = -.32;
  for (let i = 0; i < 5; i++) {
    w.box([-.67 + i * .33, .035, -.14], [.312, .070, 1.26], i % 2 ? wood : steel);
  }
  for (const x of [-.47, .47]) {
    for (const z of [tankZ - .26, tankZ + .26]) {
      w.tube([x, .058, z], [x * .79, .425, z * .96], .049, iron);
    }
    w.tube([x, .14, tankZ - .33], [x * .8, .34, tankZ + .32], .021, steel);
  }
  w.tube([-.58, .63, tankZ], [.58, .63, tankZ], .35, rust, .35, 24);
  w.tube([-.666, .63, tankZ], [-.571, .63, tankZ], .271, iron, .353, 20);
  w.tube([.575, .63, tankZ], [.664, .63, tankZ], .357, rust, .272, 20);
  for (const x of [-.489, .461]) {
    w.tube([x - .035, .63, tankZ], [x + .035, .63, tankZ], .362, iron, .364, 24);
    for (const [ry, rz] of [[.97, .12], [.59, .81], [-.23, .97]]) {
      w.tube([x - .044, .63 + ry * .35, tankZ + rz * .35], [x + .041, .63 + ry * .35, tankZ + rz * .35], .021, brass, .021, 6);
    }
  }
  w.tube([-.19, .937, tankZ], [-.19, 1.033, tankZ], .095, rust);
  w.tube([-.19, 1.03, tankZ], [-.19, 1.067, tankZ], .112, brass);
  w.line([[.515, .71, -.04], [.579, .65, .106], [.575, .302, .243], [.414, .243, .303], [.236, .24, .3]], .07, brass);
  w.tube([.238, .23, .3], [.226, .23, .30], .093, iron);
  w.line([[-.27, .239, .28], [-.44, .205, .54], [-.54, .112, .66], [-.7, .102, .74], [-.79, .083, .77]], .049, teal);
  w.box([-.025, .183, .315], [.5, .236, .326], iron);
  w.box([0, .339, .315], [.354, .102, .302], teal);
  for (let i = 0; i < 7; i++) w.box([-.16 + i * .051, .31, .32], [.016, .082, .318], brass);
  w.tube([-.003, .45, .19], [-.003, .45, .705], .033, steel);
  w.torus([-.003, .45, .683], .247, .021, iron);
  w.torus([-.003, .45, .693], .246, .011, rust);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    w.tube([-.003, .45, .681], [-.003 + Math.cos(a) * .236, .45 + Math.sin(a) * .236, .689], .013, brass);
  }
  w.tube([-.161, .621, .691], [-.161, .621, .748], .034, wood);
  w.tube([.37, .43, .01], [.37, 1.007, .01], .027, steel);
  w.tube([.37, .99, .01], [.37, .99, .12], .079, iron);
  w.tube([.37, .99, .11], [.37, .99, .128], .066, linen);
  w.tube([.37, .991, .134], [.4, 1.027, .134], .004, iron);
  lantern(w, glows, -.59, 1.084, -.33);
  w.tube([-.59, .984, -.33], [-.59, 1.042, -.33], .038, brass);
  w.box([0, .752, .038], [.58, .19, .027], iron);
  return { kind: 'pump', point: [0, .752, .053], width: .55 };
}

function beacon(w: Workshop, glows: Workshop): Placard {
  function post(level: number, signX: number, signZ: number): Point {
    const span = .77 - .214 * level;
    return [span * signX, .04 + level, span * signZ];
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const foot = post(0, x, z);
    const top = post(2.57, x, z);
    w.box([foot[0], .041, foot[2]], [.181, .081, .173], wood);
    w.box([foot[0], .089, foot[2]], [.139, .022, .139], steel);
    w.tube(foot, top, .049, iron, .028);
    for (let i = 0; i < 4; i++) {
      const low = .18 + .59 * i;
      const high = low + .59;
      w.tube(post(low, x, z), post(high, -x, z), .017, i % 2 ? steel : rust, .017, 6);
      w.tube(post(low, x, z), post(high, x, -z), .017, i % 2 ? rust : steel, .017, 6);
      const p = post(low, x, z);
      w.tube([p[0], p[1] - .027, p[2]], [p[0], p[1] + .028, p[2]], .048, brass);
    }
  }
  w.box([0, 2.633, 0], [.585, .075, .58], iron);
  w.box([0, 2.801, 0], [.295, .25, .285], rust, .12);
  w.tube([0, 2.90, 0], [0, 3.498, 0], .019, brass, .012);
  w.tube([-.47, 3.25, -.006], [.441, 3.23, .005], .013, steel);
  for (const x of [-.31, -.18, .174, .310]) {
    w.tube([x, 3.235, -.126], [x, 3.245, .153], .008, brass);
  }
  for (const x of [-.19, .19]) {
    w.tube([x, .12, -.696], [x * .78, 2.62, -.35], .020, steel);
  }
  for (let i = 0; i < 11; i++) {
    const u = i / 11;
    const y = .24 + u * 2.40;
    const z = -.69 + u * .35;
    w.tube([-.188 + u * .039, y, z], [.188 - u * .039, y, z], .016, brass);
  }
  const reflector = new THREE.SphereGeometry(.25, 16, 6, 0, Math.PI * 2, 0, 1.31)
    .scale(1, .44, 1).rotateX(-Math.PI / 2).translate(.007, 2.31, .67);
  w.paint(reflector, teal, .32);
  w.torus([.007, 2.31, .638], .244, .01, brass);
  for (const x of [-.16, .16]) w.tube([x, 2.37, .658], [.007, 2.32, .839], .011, iron);
  w.tube([.007, 2.32, .733], [.007, 2.32, .859], .026, brass);
  w.line([[.007, 2.28, .599], [-.122, 2.02, .454], [-.258, 1.79, .353], [-.258, 1.15, .277], [.03, .648, .262]], .009, iron);
  crate(w, .26, .04, .24, .51, teal);
  lantern(w, glows, 0, 3.015, .018);
  lantern(w, glows, .22, .54, .48);
  w.box([0, .86, .592], [1.258, .026, .032], steel);
  w.box([0, .86, .609], [.55, .184, .018], iron);
  return { kind: 'beacon', point: [0, .86, .619], width: .52 };
}

function letteredSigns() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 240;
  const pen = canvas.getContext('2d')!;
  const signs = [
    ['SIROCCO', 'FIELD RELAY'],
    ['FRESH WATER', 'PUMP STATION'],
    ['SALT SURVEY', 'SIGNAL POST'],
  ];
  for (const [i, [title, subtitle]] of signs.entries()) {
    const y = 80 * i;
    pen.fillStyle = '#3c504a';
    pen.fillRect(0, y, 256, 80);
    pen.fillStyle = '#bcac84';
    pen.fillRect(5, y + 5, 246, 70);
    pen.fillStyle = '#52645b';
    pen.fillRect(8, y + 8, 240, 64);
    pen.textAlign = 'center';
    pen.fillStyle = '#e0c99c';
    pen.font = 'bold 24px monospace';
    pen.fillText(title, 128, y + 36);
    pen.font = '15px monospace';
    pen.fillText(subtitle, 128, y + 59);
    for (const x of [17, 239]) {
      for (const v of [17, 63]) {
        pen.beginPath();
        pen.arc(x, y + v, 3, 0, Math.PI * 2);
        pen.fill();
      }
    }
    for (let j = 0; j < 350; j++) {
      pen.fillStyle = j & 1 ? '#9e816354' : '#493a3533';
      pen.fillRect(7 + (j * 1511 % 242), y + 7 + (j * 17 % 66), j % 8 + 1, .8);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function softShadows() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 48;
  const pen = canvas.getContext('2d')!;
  const falloff = pen.createRadialGradient(24, 24, 4, 24, 24, 24);
  falloff.addColorStop(0, '#2f261b');
  falloff.addColorStop(.57, '#3f2d22a3');
  falloff.addColorStop(1, '#3f2d2200');
  pen.fillStyle = falloff;
  pen.fillRect(0, 0, 48, 48);
  return new THREE.CanvasTexture(canvas);
}

function lampFalloff() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext('2d')!;
  const ramp = pen.createRadialGradient(32, 32, 0, 32, 32, 31.5);
  ramp.addColorStop(0, '#ffffff');
  ramp.addColorStop(.22, '#ffffffb2');
  ramp.addColorStop(.56, '#ffffff2e');
  ramp.addColorStop(1, '#ffffff00');
  pen.fillStyle = ramp;
  pen.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function bakeLanternSpill(geometry: THREE.BufferGeometry, lightSites: Point[]) {
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const spill = new Float32Array(positions.count);
  for (let i = 0; i < spill.length; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    for (const light of lightSites) {
      const dx = light[0] - x, dy = light[1] - y, dz = light[2] - z;
      const d = Math.hypot(dx, dy, dz);
      const face = Math.abs((dx * normals.getX(i) + dy * normals.getY(i) + dz * normals.getZ(i)) / Math.max(.01, d));
      // Thin cloth shades and double sided sheet metal take light on either side.
      spill[i] += (1 - THREE.MathUtils.smoothstep(d, .18, 1.95)) ** 2 * (.29 + .71 * face);
    }
  }
  geometry.setAttribute('lanternSpill', new THREE.BufferAttribute(spill, 1));
}

export function addCamps(group: THREE.Group) {
  const metal = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .9, metalness: .04, side: THREE.DoubleSide,
  });
  const lanternLevel = { value: 0 };
  metal.onBeforeCompile = shader => {
    shader.uniforms.lanternLevel = lanternLevel;
    shader.vertexShader = 'attribute float lanternSpill; varying float vLanternSpill;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLanternSpill = lanternSpill;');
    shader.fragmentShader = 'varying float vLanternSpill; uniform float lanternLevel;\n' +
      shader.fragmentShader.replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(.95, .37, .107) * vLanternSpill * lanternLevel;
      `);
  };
  metal.customProgramCacheKey = () => 'sirocco-lantern-spill';
  const signs = new THREE.MeshBasicMaterial({ map: letteredSigns(), color: 0xffebcd });
  const lights = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xa3967c });
  const shadow = new THREE.MeshBasicMaterial({
    map: softShadows(), color: 0xb99b87, opacity: .31, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2,
  });
  const falloff = lampFalloff();
  const lightPool = new THREE.MeshBasicMaterial({
    map: falloff, color: 0xffac58, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: 0,
  });
  const halo = new THREE.PointsMaterial({
    map: falloff, color: 0xffd49a, size: .39, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: 0, sizeAttenuation: true,
  });
  const haloPositions: number[] = [];
  const pools: THREE.BufferGeometry[] = [];
  const structures: THREE.BufferGeometry[] = [];
  const stencils: THREE.BufferGeometry[] = [];
  const puddles: THREE.BufferGeometry[] = [];
  const lanterns: THREE.BufferGeometry[] = [];
  for (const spot of shoreProps) {
    if (spot.kind !== 'camp' && spot.kind !== 'pump' && spot.kind !== 'beacon') continue;
    const frame = workshop();
    const glow = workshop();
    const { point, width, kind } = spot.kind === 'camp' ? awning(frame, glow)
      : spot.kind === 'pump' ? pumpHouse(frame, glow) : beacon(frame, glow);
    const angle = Math.atan2(-spot.x, -spot.z);
    const scale = Math.min(1.12, spot.r / 1.42);
    const world = (geometry: THREE.BufferGeometry) => geometry.scale(scale, scale, scale)
      .rotateY(angle).translate(spot.x, 0, spot.z);
    const frameGeometry = frame.finish();
    bakeLanternSpill(frameGeometry, glow.lightSites);
    structures.push(world(frameGeometry));
    lanterns.push(world(glow.finish()));
    for (const point of glow.lightSites) {
      haloPositions.push(...new THREE.Vector3(...point).multiplyScalar(scale).applyAxisAngle(yAxis, angle)
        .add(new THREE.Vector3(spot.x, 0, spot.z)).toArray());
      if (point[1] < 2) {
        const size = 2.9 + point[1] * .51;
        pools.push(world(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2)
          .translate(point[0], .022, point[2])));
      }
    }
    puddles.push(world(new THREE.PlaneGeometry(3.68, 2.88)
      .rotateX(-Math.PI / 2).translate(.18, .019, -.19)));
    const plate = new THREE.PlaneGeometry(width, width * 80 / 256).translate(...point);
    const uv = plate.getAttribute('uv');
    const region = kind === 'camp' ? 2 : kind === 'pump' ? 1 : 0;
    for (let i = 0; i < uv.count; i++) {
      uv.setY(i, (region * 80 + 2 + uv.getY(i) * 76) / 240);
    }
    stencils.push(world(plate));
  }

  function attach(parts: THREE.BufferGeometry[], material: THREE.Material, name: string) {
    if (!parts.length) return undefined;
    const geometry = mergeGeometries(parts)!;
    for (const part of parts) part.dispose();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    group.add(mesh);
    return mesh;
  }
  attach(structures, metal, 'Sirocco canvas camp, pump works and radio tower');
  attach(stencils, signs, 'Sirocco field placards');
  attach(puddles, shadow, 'Camp shadows on the salt');
  attach(lanterns, lights, 'Sirocco amber lanterns');
  const poolsMesh = attach(pools, lightPool, 'Lantern light on the sand');
  const haloGeometry = new THREE.BufferGeometry();
  haloGeometry.setAttribute('position', new THREE.Float32BufferAttribute(haloPositions, 3));
  const lampHalo = new THREE.Points(haloGeometry, halo);
  lampHalo.name = 'Lantern glow';
  group.add(lampHalo);
  if (poolsMesh) poolsMesh.renderOrder = 2;
  lampHalo.renderOrder = 3;
  return (darkness: number, seconds: number) => {
    const brightness = darkness * (.94 + .045 * Math.sin(seconds * 1.6));
    signs.color.setRGB(1 - .39 * darkness, .93 - .44 * darkness, .76 - .42 * darkness);
    lights.color.setScalar(.48 + 2.15 * brightness);
    lanternLevel.value = .58 * brightness;
    lightPool.opacity = .33 * brightness;
    halo.opacity = .72 * brightness;
    shadow.opacity = .35 - .17 * darkness;
    if (poolsMesh) poolsMesh.visible = brightness > .015;
    lampHalo.visible = brightness > .015;
  };
}
