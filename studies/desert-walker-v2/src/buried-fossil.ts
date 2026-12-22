import {
  BufferGeometry, CatmullRomCurve3, Color, ExtrudeGeometry, Float32BufferAttribute, Group, LatheGeometry, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Path, Shape, SphereGeometry, Vector2, Vector3, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fossilPoint, fossilRibs, fossilSite, neckBase, ribBase, ribSpread } from './fossil-layout';
import { heightAt } from './terrain';

const point = (x: number, y: number, z: number) => new Vector3(x, y, z);
const mineral = new Color('#cdb899');
const oldIvory = new Color('#8f755e');
const fracture = new Color('#69514e');
const cavity = new Color('#60483f');

export function createBuriedFossil(basin: Object3D) {
  const root = new Group();
  root.name = 'The buried giant';
  root.position.set(fossilSite.x, 0, fossilSite.z);
  root.rotation.y = fossilSite.yaw;
  root.visible = false;
  basin.add(root);

  function ground(x: number, z: number) {
    const p = fossilPoint(x, z);
    return heightAt(p.x, p.z);
  }
  const parts: BufferGeometry[] = [];
  function add(surface: BufferGeometry, paint: Color, phase: number) {
    const flat = surface.index ? surface.toNonIndexed() : surface;
    if (flat !== surface) surface.dispose();
    flat.deleteAttribute('uv');
    const positions = flat.getAttribute('position');
    const colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i += 3) {
      const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
      const grit = Math.sin(x * 17 + z * 9 + phase) * Math.sin(y * 34 - z * 6);
      const tide = Math.sin(x * 1.8 + z * 2.9 - y * 9 + phase);
      const tint = .89 + .13 * grit + .075 * tide - .16 * Math.max(0, 1 - y / 1.6);
      for (let j = 0; j < 3; j++) colors.set([paint.r * tint, paint.g * tint, paint.b * tint], 3 * (i + j));
    }
    flat.setAttribute('color', new Float32BufferAttribute(colors, 3));
    parts.push(flat);
  }

  function wornLump(at: Vector3, size: Vector3, paint: Color, phase: number, tilt = 0, width = 10, height = 7) {
    const shape = new SphereGeometry(1, width, height);
    const positions = shape.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
      const shift = 1 + .105 * Math.sin(7 * x + y * 4 - z * 3 + phase) * Math.sin(5 * z + 2 * y);
      positions.setXYZ(i, x * shift, y * shift, z * shift);
    }
    shape.computeVertexNormals();
    add(shape.scale(size.x, size.y, size.z).rotateY(tilt).translate(at.x, at.y, at.z), paint, phase);
  }

  function taper(points: Vector3[], thick: number, tip: number, paint: Color, phase: number, sections = 10, sides = 7) {
    const curve = new CatmullRomCurve3(points);
    const frames = curve.computeFrenetFrames(sections, false);
    const vertices: number[] = [], triangles: number[] = [];
    for (let ring = 0; ring <= sections; ring++) {
      const t = ring / sections;
      const center = curve.getPointAt(t);
      const width = thick + (tip - thick) * t;
      for (let side = 0; side < sides; side++) {
        const angle = side / sides * 2 * Math.PI;
        const chip = 1 + .14 * Math.sin(side * 1.65 + ring * .91 + phase);
        const rim = center.clone()
          .addScaledVector(frames.normals[ring], Math.cos(angle) * width * chip)
          .addScaledVector(frames.binormals[ring], Math.sin(angle) * width * chip * .81);
        vertices.push(rim.x, rim.y, rim.z);
        if (ring === sections) continue;
        const a = ring * sides + side, b = ring * sides + (side + 1) % sides;
        triangles.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
    for (let side = 1; side < sides - 1; side++) {
      const end = sections * sides;
      triangles.push(0, side + 1, side, end, end + side, end + side + 1);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
    geometry.setIndex(triangles);
    geometry.computeVertexNormals();
    add(geometry, paint, phase);
  }

  const shadows: number[] = [], shading: number[] = [];
  function shadow(x: number, z: number, w: number, d: number, opacity: number) {
    const steps = 14;
    const pigment = new Color('#60465e');
    function vertex(u: number, v: number, alpha: number) {
      shadows.push(u, ground(u, v) + .065, v);
      shading.push(pigment.r, pigment.g, pigment.b, alpha * opacity);
    }
    for (let i = 0; i < steps; i++) {
      const a = i * Math.PI * 2 / steps, b = (i + 1) * Math.PI * 2 / steps;
      for (const [inner, outer] of [[0, .66], [.66, 1]]) {
        const near = 1 - inner ** 2, far = 1 - outer ** 2;
        vertex(x + w * inner * Math.cos(a), z + d * inner * Math.sin(a), near);
        vertex(x + w * inner * Math.cos(b), z + d * inner * Math.sin(b), near);
        vertex(x + w * outer * Math.cos(a), z + d * outer * Math.sin(a), far);
        vertex(x + w * inner * Math.cos(b), z + d * inner * Math.sin(b), near);
        vertex(x + w * outer * Math.cos(b), z + d * outer * Math.sin(b), far);
        vertex(x + w * outer * Math.cos(a), z + d * outer * Math.sin(a), far);
      }
    }
  }

  for (let i = 0; i < fossilRibs; i++) {
    const { x, z } = ribBase(i);
    const level = ground(x, z);
    const high = level + 2.4 + Math.sin((i + 1) * Math.PI / 13) * 2.6;
    wornLump(point(x, high - .39, z), point(1.22, .64, .98), oldIvory, i);
    wornLump(point(x + .15, high + .29, z), point(.40, .98 + .38 * Math.sin(i), .43), mineral, i, .33);
    for (const side of [-1, 1]) {
      const span = ribSpread(i, side);
      const rake = side > 0 ? 3.05 : 1.7;
      const tipX = x - rake, tipZ = z + side * span;
      const chipped = (i + (side > 0 ? 2 : 0)) % 5 === 1;
      const arch = [
        point(x + .3, high - .3, z + side * .48),
        point(x - .22, high - .16, z + side * span * .25),
        point(x - rake * .42, high - 1.18, z + side * span * .58),
        point(x - rake * .83, level + 1.35, z + side * span * .85),
      ];
      if (!chipped) arch.push(point(tipX, ground(tipX, tipZ) - .42, tipZ));
      taper(arch, .61 - Math.abs(i - 5) * .026, chipped ? .26 : .12, mineral, i + side);
      if (chipped) wornLump(point(tipX - .3, ground(tipX, tipZ) + .09, tipZ), point(.48, .32, .46), oldIvory, i);
      shadow(tipX - 1.45, z + side * span * .65, 3.35, span * .69, .16);
    }
  }

  for (let i = 1; i <= 7; i++) {
    const x = -15 - i * 1.62, z = -i * i * .16;
    const width = 1.06 - i * .075;
    wornLump(point(x, ground(x, z) + (7 - i) * .15 - .3, z), point(width, width * .82, width * 1.23), oldIvory, i);
    if (i < 5) wornLump(point(x + .2, ground(x, z) + (7 - i) * .23, z), point(width * .34, width, width * .42), mineral, i);
    shadow(x - .88, z, width * 2.5, width * 1.9, .23);
  }

  for (let i = 0; i < 5; i++) {
    const { x, z } = neckBase(i);
    const level = ground(x, z);
    wornLump(point(x, level + 1.73 - Math.sin(i * .65) * .86, z), point(1.05, .72, .85), oldIvory, i + 3);
    wornLump(point(x + .15, level + 2.23 - Math.sin(i * .65) * 1.45, z - .19),
      point(.48, .57, .44), mineral, i + 2);
  }

  const skull = ground(18, 0);
  wornLump(point(17.6, skull + 2.26, -.3), point(4.15, 2.63, 2.52), mineral, 17, -.11, 18, 12);
  wornLump(point(21.6, skull + 1.38, .29), point(4.48, 1.43, 1.51), mineral, 2, -.13, 14, 8);
  wornLump(point(23.15, skull + .15, -.1), point(2.31, .93, 1.26), oldIvory, 7, -.05);
  for (const side of [-1, 1]) {
    const z = side * 2.6;
    const brow = [point(16.2, skull + 3.1, z * .78), point(17.86, skull + 4.03, z),
      point(19.81, skull + 3.55, z * 1.17), point(21.1, skull + 2.47, z * .68)];
    taper(brow, .44, .25, mineral, side, 9);
    const cheek = [point(16.2, skull + 3.1, z * .78), point(16.79, skull + 1.67, z * 1.04),
      point(19.15, skull + 1.26, z * 1.16), point(21.1, skull + 2.47, z * .68)];
    wornLump(point(18.68, skull + 2.56, z * .97), point(1.47, 1.05, .41), cavity, side, -.10, 14, 8);
    taper(cheek, .36, .26, oldIvory, -side, 10);
    taper([point(16.25, skull + 1.33, z * .86), point(17.09, skull + .19, z),
      point(21.8, skull + .06, z * .61), point(25.5, skull - .4, z * .4)], .48, .21, oldIvory, side);
    taper([point(15.2, skull + 2.36, z * .61), point(14.64, skull + 3.69, z * 1.03),
      point(13.39, skull + 5.07, z * 1.28), point(12.49, skull + 5.49, z * 1.34)], .67, .19, mineral, 17 + side);
    for (let i = 0; i < 7; i++) {
      const x = 21 + i * .47;
      if (i === 4 && side > 0) continue;
      const y = skull + .96 - .065 * i;
      const zz = side * (1.54 - i * .066);
      taper([point(x, y + .22, zz), point(x + .07, y - .20, zz), point(x - .18, y - .53, zz * .96)],
        .23 - i * .012, .032, mineral, i, 4, 5);
    }
  }
  // Small lines follow the ridges above the sockets and the eroded snout.
  for (let i = 0; i < 8; i++) {
    const x = 17.8 + i * .45;
    const y = skull + 4.65 - .12 * (i - 1) ** 2;
    taper([point(x, y, -.4), point(x + .13, y - .13, -.04), point(x - .04, y - .26, .25)],
      .028, .01, fracture, i, 4, 4);
  }
  function nose(x: number, z: number, raise = 0) {
    const y = Math.sqrt(1 - x * x - z * z);
    const shift = 1 + .105 * Math.sin(7 * x + y * 4 - z * 3 + 2) * Math.sin(5 * z + 2 * y);
    return point(4.48 * x * shift, 1.43 * y * shift + raise, 1.51 * z * shift)
      .applyAxisAngle(point(0, 1, 0), -.13).add(point(21.6, skull + 1.38, .29));
  }
  for (const side of [-1, 1]) {
    taper([nose(.57, .42 * side), nose(.69, .42 * side), nose(.81, .34 * side)],
      .13, .035, cavity, side, 6, 6);
  }
  taper([nose(.15, -.38), nose(.24, -.09, .035), nose(.22, .10, .018), nose(.32, .32)],
    .028, .011, fracture, 7, 7, 4);
  const rust = new Color('#774635');
  const exposedMetal = new Color('#b9865d');
  const soot = new Color('#493a36');
  const gear = new Shape();
  for (let i = 0; i < 48; i++) {
    const angle = i * Math.PI / 24;
    const radius = i % 4 === 1 || i % 4 === 2 ? 1.13 : .93;
    const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
    if (i === 0) gear.moveTo(x, y);
    else gear.lineTo(x, y);
  }
  gear.closePath();
  const hub = new Path();
  hub.absarc(0, 0, .40, 0, Math.PI * 2, true);
  gear.holes.push(hub);
  add(new ExtrudeGeometry(gear, { depth: .31, bevelEnabled: false, curveSegments: 8 })
    .rotateY(-.27).rotateX(-.23).translate(16.1, skull + .63, 2.23), rust, 16);

  taper([point(16.15, skull + .64, 1.78), point(16.08, skull + .73, 2.72)], .32, .30, soot, 5, 3);
  const manifold = ground(2, 3) + 3.9;
  taper([point(1.56, manifold, 3.34), point(2.72, manifold - .18, 3.07),
    point(3.62, manifold - .1, 2.69), point(3.85, manifold + .37, 2.2)], .25, .31, rust, 11, 7);
  const column = (outline: number[][]) => new LatheGeometry(outline.map(([r, y]) => new Vector2(r, y)), 12);
  for (const [x, z, h, lean] of [[2.9, 2.65, 1.50, -.19], [1.56, 3.34, 1.05, .13]]) {
    const base = ground(x, z) + 4.25;
    const broken = (outline: number[][], paint: Color) => {
      const pipe = column(outline);
      const vertices = pipe.getAttribute('position');
      for (let i = 0; i < vertices.count; i++) if (vertices.getY(i) > h * .7) {
        const rim = Math.atan2(vertices.getZ(i), vertices.getX(i));
        vertices.setY(i, vertices.getY(i) - .11 * (1 + Math.sin(3 * rim + x)) - .055 * Math.sin(rim));
      }
      pipe.computeVertexNormals();
      add(pipe.rotateZ(lean).translate(x, base, z), paint, x);
    };
    broken([[.31, -.44], [.29, h - .12], [.20, h - .12], [.22, -.44]], soot);
    broken([[.29, h - .12], [.291, h], [.20, h], [.20, h - .12]], exposedMetal);
    add(column([[.31, -.14], [.40, -.14], [.40, .07], [.31, .07]]).rotateZ(lean)
      .translate(x, base, z), rust, x);
    taper([point(x + .63, base - .54, z - .3), point(x + .23, base - .02, z), point(x + .15, base + .24, z + .14)],
      .24, .075, oldIvory, x, 6, 6);
  }
  shadow(18.1, 0, 7.2, 4.2, .46);
  shadow(22.9, .65, 5.9, 2.65, .34);

  const skeletonShape = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  const skeleton = new Mesh(skeletonShape, new MeshStandardMaterial({
    vertexColors: true, roughness: 1,
  }));
  skeleton.name = 'Scoured skull, ribs and vertebrae';
  skeleton.castShadow = skeleton.receiveShadow = true;
  root.add(skeleton);
  const contact = new BufferGeometry();
  contact.setAttribute('position', new Float32BufferAttribute(shadows, 3));
  contact.setAttribute('color', new Float32BufferAttribute(shading, 4));
  const stain = new Mesh(contact, new MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
  }));
  stain.name = 'Violet shadows in the sand';
  root.add(stain);

  return (pose: { x: number; z: number }, storm: number) => {
    const reach = 218 * (1 - storm * .58);
    root.visible = (pose.x - fossilSite.x) ** 2 + (pose.z - fossilSite.z) ** 2 < reach ** 2;
  };
}
