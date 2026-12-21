import {
  BufferGeometry, DirectionalLight, InstancedMesh, Light, Material, MathUtils, Mesh, PerspectiveCamera,
  Points, Scene, ShaderMaterial, SkinnedMesh, Texture, Vector3, type WebGLRenderer,
} from 'three';
import { colonyThanksStart } from './gardener-broadcast';
import { makeLandingBird } from './gardener-film-bird';
import { createForest } from './gardener-forest';
import { createLife } from './gardener-life';
import { createWorld } from './gardener-world';

export const gardenerDuration = 29;

const plantStart = 4.9;
const birdStart = colonyThanksStart + 1.5;
const ridgeStart = 17.3;
const holdStart = 24;
const smooth = (seconds: number, start: number, end: number) => MathUtils.smoothstep(seconds, start, end);

export const gardenerBeats = [
  { at: 0, title: 'The Gardener', caption: 'Cultivation tanks online.' },
  { at: plantStart, title: 'First planting', caption: '' },
  { at: birdStart, title: 'The first grove', caption: '' },
  { at: ridgeStart, title: '', caption: '' },
  { at: holdStart, title: '', caption: 'We agreed to grow a forest.' },
] as const;

// The foreground dune rises alongside the walkway. Its lip hides the Walker
// near the end of the ridge shot, while its feet stay on the original solver.
function shapeRidge(scene: Scene) {
  const floor = scene.getObjectByName('Wind-shaped basin floor');
  if (!(floor instanceof Mesh)) return;
  const geometry = floor.geometry as BufferGeometry;
  const vertices = geometry.getAttribute('position');
  const colors = geometry.getAttribute('color');
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i);
    const z = vertices.getZ(i);
    const envelope = smooth(-x, 31, 68) * (1 - smooth(-x, 89, 139));
    const center = -14.2 + 1.55 * Math.sin(x * .062);
    const crossSection = Math.exp(-(((z - center) / 11.4) ** 2)) * smooth(-z, 4.4, 11.5);
    const crest = envelope * crossSection;
    vertices.setY(i, vertices.getY(i) + 8.7 * crest);
    const clay = 1 - .08 * crest;
    colors.setXYZ(i, colors.getX(i) * clay, colors.getY(i) * clay, colors.getZ(i) * clay);
  }
  vertices.needsUpdate = colors.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
}

function disposeScene(scene: Scene) {
  const geometry = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  scene.traverse(object => {
    if (object instanceof InstancedMesh) object.dispose();
    if (object instanceof SkinnedMesh) object.skeleton.dispose();
    if (object instanceof DirectionalLight) object.shadow.dispose();
    if (!(object instanceof Mesh || object instanceof Points)) return;
    geometry.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material);
    }
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof Texture) textures.add(value);
    }
    const uniforms = material instanceof ShaderMaterial ? material.uniforms : {};
    for (const uniform of Object.values(uniforms)) {
      if (uniform.value instanceof Texture) textures.add(uniform.value);
    }
    material.dispose();
  }
  for (const asset of geometry) asset.dispose();
  for (const texture of textures) {
    texture.dispose();
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) texture.image.close();
  }
  scene.clear();
}

export function createGardenerFilm(renderer: WebGLRenderer, low: boolean) {
  const scene = new Scene();
  scene.name = 'Gardener ending';
  const camera = new PerspectiveCamera(47, 1, .09, 940);
  const eye = new Vector3();
  const look = new Vector3();
  const vessel = new Vector3();
  const dish = new Vector3(-2.18, 5.48, .36);
  const dishWide = new Vector3(-8.5, 7.6, 8.8);
  const dishClose = new Vector3(-4.10, 6.38, 2.09);
  const dishTight = new Vector3(-3.78, 6.10, 1.62);
  const receiverWide = new Vector3(-7.5, 6.55, -7.7);
  let world: Awaited<ReturnType<typeof createWorld>> | undefined;
  let forest: ReturnType<typeof createForest> | undefined;
  let life: ReturnType<typeof createLife> | undefined;
  let bird: ReturnType<typeof makeLandingBird> | undefined;
  let fill: Light | undefined;
  let disposed = false;
  let shadowTime = -Infinity;

  function render(seconds: number) {
    // Campaign rendering updates shadows on demand. Refresh the separate
    // film sun as it follows the Walker, including the film's first frame.
    if (!low && (seconds < shadowTime || seconds - shadowTime >= .1)) {
      renderer.shadowMap.needsUpdate = true;
      shadowTime = seconds;
    }
    renderer.render(scene, camera);
  }

  const ready = createWorld(scene, renderer, low).then(asset => {
    if (disposed) {
      disposeScene(scene);
      return;
    }
    world = asset;
    shapeRidge(scene);
    forest = createForest(scene, low, {
      from: -58,
      through: 17,
      clearing: (x, z) => x > -6 && x < 12 && z > -12.9 && z < -4.4,
    });
    life = createLife(scene, low);
    bird = makeLandingBird(scene);
    // The dish sequence comes before the first planting.
    forest.update(0, 0, 0, low ? 1.05 : 1.5);
    life.updateCampaign([], 0, eye, lightDirection, 1, 1, floorLevel);
    bird.update(0);
    fill = new DirectionalLight('#c8d998', .08);
    fill.position.set(1, 4, -5);
    scene.add(fill);
  }).catch(error => {
    disposeScene(scene);
    throw error;
  });

  function dishFrame(seconds: number, aspect: number, reduced: boolean, openDuration: number, forestStart: number) {
    if (disposed || !world) return;
    const portrait = MathUtils.clamp((.94 - aspect) / .52, 0, 1);
    const executiveTime = seconds - openDuration;
    const executiveEnd = forestStart - openDuration;
    world.update(0, false);
    world.walker.visible = true;
    world.walker.updateMatrixWorld();
    look.copy(dish);
    if (seconds < 3.2) {
      eye.lerpVectors(dishWide, dishClose, reduced ? 0 : smooth(seconds, 0, 3.2));
      look.y -= reduced ? 1.45 : 1.45 * (1 - smooth(seconds, 0, 3.2));
    } else if (executiveTime < executiveEnd * .59) {
      const drift = reduced ? .25 : smooth(seconds, 3.2, openDuration + executiveEnd * .59);
      eye.lerpVectors(dishClose, dishTight, drift);
    } else {
      // Give the enforcement order room with a wider view on the opposite side.
      const drift = reduced ? 0 : smooth(executiveTime, executiveEnd * .59, executiveEnd);
      eye.copy(receiverWide);
      eye.x += drift * .65;
      eye.z -= drift * 1.38;
      look.y -= .95 + drift * .33;
    }
    // On tall screens the receiver sits over the sky above the Walker.
    look.y += portrait * .46;
    if (fill) fill.intensity = executiveTime < 0 ? .45 : .16;
    camera.aspect = Math.max(.32, aspect);
    camera.fov = 39 + portrait * 31;
    camera.position.copy(eye.applyMatrix4(world.walker.matrixWorld));
    camera.lookAt(look.applyMatrix4(world.walker.matrixWorld));
    camera.updateProjectionMatrix();
    render(seconds);
  }

  function frame(seconds: number, aspect: number, reduced: boolean) {
    if (disposed || !world || !forest || !life || !bird) return;
    const portrait = MathUtils.clamp((.94 - aspect) / .52, 0, 1);
    const actual = MathUtils.clamp(seconds, 0, gardenerDuration);
    const time = reduced
      ? actual < plantStart ? 2.5 : actual < birdStart ? 8.95
        : actual < ridgeStart ? 16.35 : actual < holdStart ? 20.0 : 26.7
      : actual;
    // Reduced motion holds a static grove shot. Keep the bird out of that
    // shot until Colony 043's reply has cleared.
    bird.update(reduced && actual >= birdStart && actual < 14.9 ? birdStart : time);

    let grow = 0;
    let head = 0;
    if (time < plantStart) {
      const drift = smooth(time, 0, plantStart);
      head = world.update(Math.max(0, time - 2.75) * 1.4, time >= 2.75 && !reduced);
      world.walker.updateMatrixWorld();
      vessel.set(2.70, 4.34, -1.72).applyMatrix4(world.walker.matrixWorld);
      look.copy(vessel);
      look.x -= .26 * drift;
      look.y -= .18 * drift;
      eye.copy(vessel).add(new Vector3(3.9 + drift * 1.1, 1.25 - .42 * drift, -5.5 - portrait * 2.25));
      camera.fov = 34 + portrait * 11;
    } else if (time < birdStart) {
      const drift = smooth(time, plantStart, birdStart);
      head = world.update(8 + 12 * drift, !reduced);
      grow = 6 + 35 * drift;
      // Keep the whole silhouette and cultivation rig in view until the
      // colony finishes its reply. A tall viewport needs room on both sides.
      eye.set(head + 8.7 - drift * .5, 2.65 + 1.65 * drift + portrait * 1.4, -10.7 - portrait * 5.6);
      look.set(head + .84, 2.33 - drift * .18, 0);
      camera.fov = 49 + portrait * 18;
    } else if (time < ridgeStart) {
      const drift = smooth(time, birdStart, ridgeStart);
      head = world.update(46 + 15 * drift, false);
      grow = 62 + 105 * drift;
      look.copy(bird.perch);
      look.y += .32;
      const followBird = smooth(time, 11.95, 12.5) * (1 - smooth(time, 14.1, 15.4));
      look.lerp(bird.position, .76 * followBird);
      eye.set(-3.55 + drift * 1.4, 1.77 - drift * .22, -10.65 + drift * .8 - portrait * .5);
      camera.fov = 43 + portrait * 10;
    } else if (time < holdStart) {
      const drift = smooth(time, ridgeStart, holdStart);
      head = world.update(64 + 56 * (time - ridgeStart) / (holdStart - ridgeStart), !reduced);
      grow = 180;
      eye.set(-23 - drift * 17 + portrait * 1.5, 2.4 + 1.9 * drift + portrait * 1.9, -24.6 - portrait * 2.5);
      look.set(-42.5 - 13 * drift + 6 * smooth(time, 21.8, holdStart), 2.25 + drift * .76, -.36);
      camera.fov = 45 + portrait * 12;
    } else {
      const drift = smooth(time, holdStart, gardenerDuration);
      head = world.update(120, false);
      grow = 180;
      eye.set(1.5 - 6.4 * portrait - 3.8 * drift, 29 + 14 * portrait + drift * 3.5,
        -33 - 13 * portrait + drift * 2.4);
      look.set(-23.0 - portrait * 3.2, 1.75 + .65 * drift, .78);
      camera.fov = 44 + portrait * 11;
    }

    const plantingLine = Math.max(-53, head);
    if (fill) fill.intensity = time < plantStart ? .11 + .7 * smooth(time, 2.4, 3.25) : .12;
    world.walker.visible = time < holdStart;
    camera.aspect = Math.max(.32, aspect);
    camera.position.copy(eye);
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    forest.update(plantingLine, grow, time, low ? 1.05 : 1.5, camera.position);

    // Focus the forest life around the path the film actually plants.
    const habitats = [
      { x: -6, y: 0, z: -3.7, seed: 11, age: Math.max(0, grow - 33) },
      { x: -22, y: 0, z: -1, seed: 18, age: Math.max(0, grow - 49) },
      { x: -40, y: 0, z: 2, seed: 25, age: Math.max(0, grow - 70) },
    ];
    const active = habitats.filter(anchor => anchor.x > plantingLine + 8);
    life.updateCampaign(active, time, eye, lightDirection, 1, 1, floorLevel);
    render(time);
  }

  return {
    ready,
    dishFrame,
    frame,
    dispose() {
      if (disposed) return;
      disposed = true;
      disposeScene(scene);
      world = forest = life = bird = undefined;
      renderer.shadowMap.needsUpdate = true;
    },
  };
}

const lightDirection = new Vector3(-37, 31, -22);
const floorLevel = () => 0;
