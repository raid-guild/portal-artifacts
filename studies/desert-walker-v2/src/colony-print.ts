import * as THREE from 'three';
import printUrl from './assets/colony-prints.webp';

// All of the colony's printed matter shares one atlas. Each row gives the
// four paper corners in atlas pixels, accounting for the original perspective.
const corners = {
  portrait: [414, 506, 585, 494, 371, 722, 553, 731],
  emblem: [595, 539, 657, 537, 591, 600, 650, 600],
  water: [20, 490, 333, 589, 11, 911, 355, 875],
  marked: [9, 126, 342, 106, 9, 467, 342, 472],
  clean: [355, 105, 726, 80, 355, 472, 726, 478],
  harvest: [748, 39, 1066, 3, 748, 471, 1069, 477],
};
let ink: THREE.MeshStandardMaterial | undefined;

export async function prepareColonyPrints() {
  if (!ink) {
    const map = await new THREE.TextureLoader().loadAsync(printUrl);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    ink = new THREE.MeshStandardMaterial({ map, roughness: .92, emissiveMap: map,
      emissive: 0xffffff, emissiveIntensity: .13 });
  }
}

export function colonyPrint(kind: keyof typeof corners, width: number, height: number) {
  if (!ink) throw new Error('Colony prints must load before the discovery scenes');
  const face = new THREE.PlaneGeometry(width, height, 8, 8);
  const uv = face.getAttribute('uv');
  const c = corners[kind];
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    const coord = (j: number) => THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(c[j+4], c[j+6], u), THREE.MathUtils.lerp(c[j], c[j+2], u), v);
    uv.setXY(i, coord(0) / 1084, 1 - coord(1) / 920);
  }
  const print = new THREE.Mesh(face, ink);
  print.name = 'Colony print · ' + kind;
  return print;
}
