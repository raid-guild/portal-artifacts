import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Coordinates = [x: number, y: number, z: number];
export const point = (p: Coordinates) => new THREE.Vector3(...p);

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

let material: THREE.MeshStandardMaterial | undefined;

export function labMaterial() {
  if (material) return material;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(128, 128);
  const random = seeded(7134);
  // Periodic value noise gives the paint a mix of mineral grain and flaked edges.
  function noise(size: number) {
    const samples = Float32Array.from({ length: size * size }, random);
    const mix = THREE.MathUtils.lerp;
    return (x: number, y: number) => {
      const ix = Math.floor(x), iy = Math.floor(y);
      const dx = x - ix, dy = y - iy;
      const at = (ox: number, oy: number) => samples[(iy + oy + size) % size * size + (ix + ox + size) % size];
      const u = dx * dx * (3 - 2 * dx), v = dy * dy * (3 - 2 * dy);
      return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v);
    };
  }
  const patches = noise(8), chips = noise(27), sand = noise(57);
  for (let z = 0; z < 128; z++) {
    for (let x = 0; x < 128; x++) {
      const u = x / 128, v = z / 128;
      const weather = patches(8 * u, 8 * v);
      const edge = chips(27 * u, 27 * v) + .48 * weather;
      const flake = THREE.MathUtils.smoothstep(edge, .77, .97);
      const grain = sand(57 * u, 57 * v);
      const pit = THREE.MathUtils.smoothstep(grain, .83, 1);
      const lightLip = flake * (1 - THREE.MathUtils.smoothstep(edge, .81, .91));
      const shade = 251 - 15 * weather - 23 * flake - 23 * grain - 33 * pit + 34 * lightLip;
      image.data.set([shade, shade - 10 * flake, shade - 16 * flake, 255], (z * 128 + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  ctx.lineWidth = .65;
  for (let i = 0; i < 43; i++) {
    const x = random() * 128, y = random() * 128, length = 2 + random() ** 3 * 15;
    const bend = (random() - .5) * length;
    for (const dx of [-128, 0, 128]) for (const dy of [-128, 0, 128]) {
      const u = x + dx, v = y + dy;
      ctx.strokeStyle = i % 4 ? '#5d524732' : '#feeed56b';
      ctx.beginPath();
      ctx.moveTo(u, v);
      ctx.lineTo(u + length * .19, v + bend * .39);
      ctx.lineTo(u + length * .71, v + bend * .66);
      ctx.lineTo(u + length, v + bend);
      ctx.stroke();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  material = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: .83, emissive: '#110e09' });
  return material;
}

export function solidBatch(parent: THREE.Object3D, name: string, surface: 'mixed' | 'concrete' | 'steel' = 'mixed') {
  let shapes: THREE.BufferGeometry[] = [];
  const color = new THREE.Color();
  const scale = surface === 'concrete' ? .46 : surface === 'steel' ? .83 : .66;
  const verticalScale = scale * (surface === 'steel' ? .51 : .83);

  function shape(geometry: THREE.BufferGeometry, paint: string) {
    const result = geometry.index ? geometry.toNonIndexed() : geometry;
    if (result !== geometry) geometry.dispose();
    const position = result.getAttribute('position');
    const normal = result.getAttribute('normal');
    const colors = new Float32Array(position.count * 3);
    const uv = new Float32Array(position.count * 2);
    color.set(paint);
    for (let i = 0; i < position.count; i += 3) {
      const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i)), nz = Math.abs(normal.getZ(i));
      const dominantX = nx >= Math.max(ny, nz), dominantY = ny >= Math.max(nx, nz);
      for (let j = i; j < i + 3; j++) {
        const x = position.getX(j), y = position.getY(j), z = position.getZ(j);
        const shade = .969 + .031 * Math.sin(31 * x + 41 * y + 43 * z);
        colors.set([color.r * shade, color.g * shade, color.b * shade], j * 3);
        const u = dominantX ? z : x, v = dominantY ? z : y;
        uv.set([u * scale + v * .061, v * verticalScale - u * .043], j * 2);
      }
    }
    result.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    result.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    shapes.push(result);
  }

  function tube(a: Coordinates, b: Coordinates, radius: number, paint: string, top = radius, sides = 6) {
    const start = point(a), end = point(b);
    const direction = end.clone().sub(start);
    if (direction.lengthSq() < .00001) return;
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
    const center = start.lerp(end, .5);
    shape(new THREE.CylinderGeometry(top, radius, direction.length(), sides).applyQuaternion(rotation)
      .translate(center.x, center.y, center.z), paint);
  }

  function thread(points: Coordinates[], width: number, paint: string, sides = 5) {
    for (let i = 1; i < points.length; i++) tube(points[i - 1], points[i], width, paint, width, sides);
  }

  return {
    box(p: Coordinates, size: Coordinates, paint: string, yaw = 0) {
      shape(new THREE.BoxGeometry(...size).rotateY(yaw).translate(...p), paint);
    },
    oval(p: Coordinates, size: Coordinates, paint: string, tilt: Coordinates = [0, 0, 0], faceted = false) {
      const geometry = faceted ? new THREE.IcosahedronGeometry(1, 0) : new THREE.SphereGeometry(1, 9, 6);
      shape(geometry.scale(...size).rotateX(tilt[0]).rotateY(tilt[1]).rotateZ(tilt[2]).translate(...p), paint);
    },
    tube, thread, shape,
    ring(p: Coordinates, radius: number, thickness: number, paint: string, horizontal = false, yaw = 0) {
      const ring = new THREE.TorusGeometry(radius, thickness, 6, radius < .2 ? 12 : 30);
      if (horizontal) ring.rotateX(Math.PI / 2);
      shape(ring.rotateY(yaw).translate(...p), paint);
    },
    triangle(a: Coordinates, b: Coordinates, c: Coordinates, paint: string) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3));
      geo.computeVertexNormals();
      shape(geo, paint);
    },
    finish(castShadow = false) {
      if (!shapes.length) return;
      const merged = mergeGeometries(shapes);
      shapes.forEach(geometry => geometry.dispose());
      shapes = [];
      if (!merged) throw new Error('Could not assemble ' + name);
      const mesh = new THREE.Mesh(merged, labMaterial());
      mesh.name = name;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    },
  };
}

export type SolidBatch = ReturnType<typeof solidBatch>;

export function plane(parent: THREE.Object3D, name: string, position: Coordinates, size: [number, number],
  material: THREE.Material, rotation = 0) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...size), material);
  mesh.name = name;
  mesh.position.set(...position);
  mesh.rotation.y = rotation;
  parent.add(mesh);
  return mesh;
}

export function label(parent: THREE.Object3D, name: string, lines: [string, string], position: Coordinates,
  size: [number, number], rotation = 0, ink = '#e8d6aa', color = '#333d35') {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 120;
  const ctx = canvas.getContext('2d')!;
  const random = seeded(3928);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 384, 120);
  ctx.lineWidth = 3;
  ctx.strokeStyle = ink + '88';
  ctx.strokeRect(9, 9, 366, 102);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px monospace';
  ctx.fillText(lines[0], 192, 57, 340);
  ctx.font = '22px monospace';
  ctx.fillText(lines[1], 192, 89, 338);
  for (let i = 0; i < 320; i++) {
    ctx.fillStyle = random() < .5 ? color + 'a0' : '#31241b37';
    ctx.fillRect(random() * 384, random() * 120, random() * 24, random() * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const surface = new THREE.MeshBasicMaterial({ map: texture });
  return plane(parent, name, position, size, surface, rotation);
}
