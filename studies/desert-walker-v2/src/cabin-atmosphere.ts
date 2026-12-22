import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cabRandom } from './cab-textures';
import type { Voyage } from './voyage';
import { gustAt } from './quiet-between';

export function cabinAtmosphere(ctx: Voyage) {
  const { model, canvas } = ctx;
  const cabin = model.getObjectByName('Walking deck · lining, furniture and pressure fittings') ?? model;
  const dust = new THREE.Group();
  dust.name = 'Dust over the cabin light';
  cabin.add(dust);

  // Two light patches just behind the portholes and one across the pilot's side of the glass.
  const shafts = [
    [-3.16, 3.79, -.46], [-1.48, 3.77, .85], [.43, 3.82, .85],
  ];
  const offsets = new Float32Array(45 * 4);
  const random = cabRandom(492);
  for (let i = 0; i < offsets.length; i++) offsets[i] = random();
  const positions = new THREE.Float32BufferAttribute(new Float32Array(45 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(-1.3, 3.7, .4), 2.6);
  const sprite = [
      0,  12,  36,  12,   0,
     12, 100, 210, 100,  12,
     36, 210, 255, 210,  36,
     12, 100, 210, 100,  12,
      0,  12,  36,  12,   0,
  ];
  // PointsMaterial samples the green channel for an alpha map.
  const alpha = new Uint8Array(25 * 4);
  for (let i = 0; i < 25; i++) {
    alpha[4 * i + 1] = sprite[i];
    alpha[4 * i + 3] = 255;
  }
  const map = new THREE.DataTexture(alpha, 5, 5);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const motes = new THREE.Points(geometry, new THREE.PointsMaterial({
    size: .0068, color: '#ffe2ac', alphaMap: map, transparent: true, depthWrite: false, opacity: .38,
  }));
  motes.renderOrder = 5;
  dust.add(motes);

  const tie = new THREE.Group();
  tie.name = 'Hanging cable loop';
  // The hanger begins at the deck's upper service rail and sits outside the clear aisle.
  tie.position.set(-1.31, 4.304, .708);
  cabin.add(tie);
  const loop = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-.022, 0, .009),
    new THREE.Vector3(-.102, -.159, -.015),
    new THREE.Vector3(-.089, -.294, -.051),
    new THREE.Vector3(.015, -.349, -.075),
    new THREE.Vector3(.145, -.265, -.063),
    new THREE.Vector3(.162, -.137, -.028),
    new THREE.Vector3(.068, -.061, .009),
  ]);
  const tube = new THREE.TubeGeometry(loop, 22, .009, 6);
  const socket = new THREE.CylinderGeometry(.016, .016, .032, 10).translate(.067, -.079, .005);
  const flex = mergeGeometries([tube, socket])!;
  tube.dispose();
  socket.dispose();
  tie.add(new THREE.Mesh(flex, new THREE.MeshStandardMaterial({ color: '#453c30', roughness: .81 })));

  let lastDust = -Infinity;
  return () => {
    const view = canvas.dataset.camera;
    const occupied = view === 'cockpit' || view === 'deck' || view === 'bunk' || view === 'culture' ||
      view === 'monitor' || view === 'hatch' || view === 'service';
    const sun = Math.max(0, Math.sin((ctx.hour - 6) * Math.PI / 12));
    const sunlight = sun * (1 - ctx.storm * .82);
    dust.visible = occupied && !ctx.reduced && sunlight > .14;
    if (dust.visible && ctx.time - lastDust >= .066) {
      lastDust = ctx.time;
      const cap = canvas.dataset.qualityPreset === 'low' ? 21 : 45;
      geometry.setDrawRange(0, cap);
      motes.material.opacity = .18 + sunlight * .27;
      for (let i = 0; i < cap; i++) {
        const [x, y, z] = shafts[i % shafts.length];
        const seed = offsets[i * 4];
        const t = (ctx.time * (.085 + seed * .06) + offsets[i * 4 + 1]) % 1;
        const swell = Math.sin(Math.PI * t);
        const lateral = offsets[i * 4 + 2] - .5;
        const vertical = offsets[i * 4 + 3] - .5;
        positions.setXYZ(i, x + (t - .5) * .72, y - t * .30 + vertical * .36 * swell,
          z - t * (z > 0 ? .75 : -.86) + lateral * .36 * swell);
      }
      positions.needsUpdate = true;
    }
    const moving = ctx.drive === 'walking' || ctx.drive === 'parking';
    const gust = canvas.dataset.hatch === 'open' ? gustAt(ctx.time) * (.024 + ctx.storm * .05) : 0;
    tie.rotation.x = ctx.reduced ? 0 : Math.sin(ctx.time * 3.8) * ((moving ? .10 : .014) + gust);
    tie.rotation.z = ctx.reduced ? 0 : Math.sin(ctx.time * 2.7 + .8) * (moving ? .13 : .021);
  };
}
