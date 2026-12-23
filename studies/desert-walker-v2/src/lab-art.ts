import * as THREE from 'three';
import { buildGraftHangar } from './lab-graft';
import { buildLabRooms } from './lab-rooms';
import { addLabLighting } from './lab-lighting';
import { buildLabShell, exteriorGrowth, glassDome } from './lab-shell';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { labMaterial, seeded, solidBatch } from './lab-materials';

export function buildLab(root: THREE.Group) {
  const silhouette = new THREE.Group();
  silhouette.name = 'Lab 7 · silhouette';
  const detail = new THREE.Group();
  detail.name = 'Lab 7 · rooms and weathered detail';
  root.add(silhouette, detail);
  buildLabShell(silhouette, detail);
  const dome = glassDome(silhouette, detail);
  exteriorGrowth(silhouette, detail, dome);
  buildLabRooms(detail);
  const updateHangarGlints = buildGraftHangar(detail);
  const debris = solidBatch(detail, 'Loose concrete, insulation and broken lab panels');
  const random = seeded(55607);
  for (let i = 0; i < 66; i++) {
    const x = 2.75 + (i % 2 ? 1 : -1) * (2.85 + random() * 3.28), z = 10.69 + random() * 5.13;
    if (Math.abs(x) < 2.75) continue;
    const scale = .028 + random() ** 2 * .24;
    debris.oval([x, scale * .45, z], [scale * (1.2 + random()), scale, scale * 1.23],
      ['#97866c', '#a19578', '#a9947c', '#8f765c'][i % 4], [random(), random() * Math.PI, random()], true);
  }
  for (let i = 0; i < 53; i++) {
    const x = -3.5 + random() * 5.6, z = -10.5 - random() * 2.03;
    const scale = .03 + .15 * random() ** 2;
    debris.oval([x, .125 + scale * .61, z], [scale * 1.44, scale, scale], i % 2 ? '#8a7e6c' : '#afa186',
      [random(), random(), random()], true);
  }
  debris.finish();

  // Direct children built with solidBatch already have their vertices in
  // room coordinates. Leave the interactive objects and their transforms alone.
  for (const zone of [silhouette, detail]) {
    for (const casts of [false, true]) {
      const parts = zone.children.filter((node): node is THREE.Mesh =>
        node instanceof THREE.Mesh && node.material === labMaterial() && node.castShadow === casts);
      if (parts.length < 2) continue;
      const combined = mergeGeometries(parts.map(part => part.geometry));
      if (!combined) continue;
      const mesh = new THREE.Mesh(combined, labMaterial());
      mesh.name = zone.name + (casts ? ' · shell' : ' · fittings');
      mesh.castShadow = casts;
      mesh.receiveShadow = true;
      for (const part of parts) {
        zone.remove(part);
        part.geometry.dispose();
      }
      zone.add(mesh);
    }
  }

  // Retain interaction anchors at all distances. Keep the decorative maps off
  // the materials until the Lab is close enough to be rendered.
  type Surface = THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;
  const decorativeMaps = new Map<Surface, THREE.Texture>();
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const surface = object.material as Surface;
    if (surface.map) decorativeMaps.set(surface, surface.map);
  });
  let mapsShown = true;
  function showMaps(show: boolean) {
    if (mapsShown === show) return;
    for (const [surface, map] of decorativeMaps) {
      surface.map = show ? map : null;
      surface.needsUpdate = true;
    }
    mapsShown = show;
  }
  showMaps(false);
  const updateLighting = addLabLighting(detail);
  return {
    update(distance: number, footDistance: number, time: number, reduced: boolean, shutdownFiled: boolean, graftSeen: boolean) {
      silhouette.visible = distance < 430;
      detail.visible = distance < (detail.visible ? 118 : 108);
      showMaps(detail.visible);
      updateLighting(distance, footDistance < 24, time, reduced);
      const pulse = !detail.visible ? 0 : reduced ? .72 : .66 + .26 * Math.sin(time * 3.4);
      updateHangarGlints(shutdownFiled ? 0 : pulse, graftSeen ? 0 : pulse);
    },
  };
}
