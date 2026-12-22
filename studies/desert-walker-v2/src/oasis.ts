import { Mesh, MeshBasicMaterial, DoubleSide, BufferAttribute, BufferGeometry, CanvasTexture, Points, PointsMaterial, AdditiveBlending, MathUtils, Group } from 'three';
import oasisUrl from './oasis.mesh?url';

import { oasisX, oasisZ } from './shore';
import { addCamps } from './camps';
import { makeShoreArt } from './shore-art';
import { addRetrievalAirship } from './sirocco-airship';
import { addFishingRod } from './fishing-rod';

export { oasisX, oasisZ } from './shore';

// The original balloon is the distant landmark. The shoreline sits in its own
// group so the balloon can fade into dust while the near shore remains visible.
export async function createOasis() {
  const response = await fetch(oasisUrl);
  if (!response.ok) throw new Error('Could not load the Sirocco oasis mesh.');
  const buffer = await response.arrayBuffer();
  const [vertices, indices, balloonIndices] = new Uint32Array(buffer, 0, 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(buffer, 12, vertices * 3), 3));
  geometry.setAttribute('color', new BufferAttribute(new Uint8Array(buffer, 12 + vertices * 12, vertices * 4), 4, true));
  geometry.setIndex(new BufferAttribute(new Uint16Array(buffer, 12 + vertices * 16, indices), 1));
  const balloon = new Mesh(geometry, new MeshBasicMaterial({
    vertexColors: true, side: DoubleSide, fog: false, toneMapped: false,
  }));
  const mesh = new Group();
  mesh.name = 'Sirocco oasis and moored survey airship';
  mesh.position.set(oasisX, 0, oasisZ);
  balloon.name = 'Moored survey balloon';
  const coast = new Group();
  coast.name = 'Sirocco shore';
  coast.visible = false;
  mesh.add(balloon, coast);
  const shore = makeShoreArt(coast);
  const lightCamps = addCamps(coast);
  if (__GAME__) addFishingRod(coast);
  const retrieval = __GAME__ ? addRetrievalAirship(balloon, coast) : undefined;
  // The low-detail basket begins below the envelope. Keep it at range and
  // replace it with the detailed retrieval gondola on the local approach.
  let envelopeIndices = balloonIndices;
  if (__GAME__) {
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex()!;
    for (let at = 0; at < balloonIndices; at += 3) {
      if (position.getY(index.getX(at)) >= 35.35) continue;
      envelopeIndices = at;
      break;
    }
  }
  geometry.setDrawRange(0, balloonIndices);
  const flare = document.createElement('canvas');
  flare.width = flare.height = 32;
  const painter = flare.getContext('2d')!;
  const halo = painter.createRadialGradient(16, 16, 0, 16, 16, 16);
  halo.addColorStop(0, '#ffffff');
  halo.addColorStop(.27, '#fff0be');
  halo.addColorStop(.51, '#fdab5990');
  halo.addColorStop(1, '#ff783100');
  painter.fillStyle = halo;
  painter.fillRect(0, 0, 32, 32);
  const navigation = new BufferGeometry();
  navigation.setAttribute('position', new BufferAttribute(new Float32Array([
    -9.83, 35.02, -4.6, -5.56, 35.02, -4.6, -7.68, 34.29, -4.6,
  ]), 3));
  const signal = new Points(navigation, new PointsMaterial({
    map: new CanvasTexture(flare), color: '#ffce91', size: 9, sizeAttenuation: false, transparent: true,
    depthWrite: false, fog: false, toneMapped: false, blending: AdditiveBlending,
  }));
  signal.name = 'Sirocco balloon navigation lamps';
  signal.visible = false;
  balloon.add(signal);
  let distance = Infinity;
  let storm = 0;
  const clarity = { value: 1 };
  balloon.material.onBeforeCompile = (shader) => {
    shader.uniforms.clarity = clarity;
    shader.fragmentShader = `uniform float clarity;
${shader.fragmentShader}`.replace('#include <opaque_fragment>', `
      if (clarity < 1.) {
        float dustPixel = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        if (dustPixel > clarity) discard;
      }
      #include <opaque_fragment>
    `);
  };
  balloon.material.customProgramCacheKey = () => 'walker-oasis-dust';
  function updateVisibility() {
    const dust = 1 - MathUtils.smoothstep(storm * distance, 14, 125);
    clarity.value = __GAME__ ? dust * (1 - .33 * MathUtils.smoothstep(distance, 440, 690)) : dust;
    balloon.visible = distance < (__GAME__ ? 696 : 565) && clarity.value > .04;
  }

  return {
    mesh,
    setLight(darkness: number, dust: number, seconds: number) {
      storm = dust;
      if (coast.visible) {
        shore.setLight(darkness, storm, seconds);
        lightCamps(darkness, seconds);
        if (__GAME__) retrieval?.setLight(darkness);
      }
      updateVisibility();
      signal.visible = darkness > .17 && storm < .91;
      signal.material.size = 8.5 + 112 / (distance + 40);
      signal.material.opacity = clarity.value * (1 - storm) * darkness * (.95 + .05 * Math.cos(seconds * 1.8));
      const haze = Math.min(distance / 450, 1);
      const fade = 1 - darkness * .79;
      balloon.material.color.setRGB(
        fade * (1 - haze * .12), fade * (1 - haze * .06), fade + darkness * .07,
      );
    },
    update(x: number, z: number) {
      distance = Math.hypot(x - oasisX, z - oasisZ);
      updateVisibility();
      coast.visible = distance < 112;
      if (coast.visible) shore.update(distance);
      if (__GAME__) {
        retrieval?.update(distance);
        geometry.setDrawRange(0, distance < 108 ? envelopeIndices : balloonIndices);
      }
    },
  };
}
