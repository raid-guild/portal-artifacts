import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const material = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: .63, metalness: .23,
});

type Point = [number, number, number];

// The lens faces lie close to the origin, looking along positive Z.
export function surveyGogglesMesh(name: string) {
  const parts: THREE.BufferGeometry[] = [];
  function add(shape: THREE.BufferGeometry, [x, y, z]: Point, shade: string, wear = .17) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    if (shape !== geometry) shape.dispose();
    geometry.translate(x, y, z);
    const pos = geometry.getAttribute('position');
    const paint = new THREE.Color(shade);
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const grit = 1 - wear * Math.sin(pos.getX(i) * 377 + pos.getY(i) * 179 + pos.getZ(i) * 87) ** 2;
      colors.set([paint.r * grit, paint.g * grit, paint.b * grit], i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geometry);
  }
  function barrel(radius: number, depth: number) {
    return new THREE.CylinderGeometry(radius, radius, depth, 12).rotateX(Math.PI / 2).scale(1, .77, 1);
  }
  function seam(points: Point[], radius: number, color: string) {
    const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
    add(new THREE.TubeGeometry(curve, points.length * 3, radius, 5), [0, 0, 0], color);
  }

  for (const x of [-.051, .051]) {
    add(barrel(.048, .045), [x, 0, -.028], '#44372e');
    add(barrel(.046, .013), [x, 0, -.0065], '#a68458', .4);
    add(barrel(.038, .006), [x, 0, -.001], '#302d24');
    add(barrel(.034, .006), [x, 0, .0015], x < 0 ? '#66919a' : '#94b8ba', .16);
    add(new THREE.BoxGeometry(.009, .003, .006), [x + Math.sign(x) * .040, .020, .0005], '#d1b085');
  }
  add(new THREE.BoxGeometry(.025, .014, .025), [0, .003, -.012], '#a58762');
  seam([[.028, .014, .005], [.050, .003, .005], [.044, -.008, .005], [.061, -.022, .005]], .0011, '#d4dcbe');
  seam([[.050, .003, .005], [.059, .009, .005], [.073, .006, .005]], .001, '#354849');
  seam([[-.093, .001, -.02], [-.101, .002, -.084], [-.088, .003, -.168], [-.050, .008, -.217],
    [.026, .007, -.224], [.085, .002, -.178], [.101, -.002, -.087], [.093, .001, -.020]], .008, '#4d4030');
  add(new THREE.BoxGeometry(.014, .023, .034), [.101, .001, -.079], '#7e5e3b');

  const geometry = mergeGeometries(parts)!;
  parts.forEach(part => part.dispose());
  const goggles = new THREE.Mesh(geometry, material);
  goggles.name = name;
  goggles.receiveShadow = true;
  return goggles;
}
