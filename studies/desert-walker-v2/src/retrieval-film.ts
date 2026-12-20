import * as THREE from 'three';
import { heightAt } from './terrain';

export const filmDuration = 30.5;

const planetFragment = `
  uniform float aspect;
  uniform float drift;
  varying vec2 image;

  float noiseKey(vec2 point) {
    vec3 cell = fract(vec3(point.xyx) * vec3(.1031, .1030, .0973));
    cell += dot(cell, cell.yzx + 33.33);
    return fract((cell.x + cell.y) * cell.z);
  }

  float terrainNoise(vec2 point) {
    vec2 cell = floor(point);
    vec2 rate = fract(point);
    rate = rate * rate * (3.0 - 2.0 * rate);
    return mix(mix(noiseKey(cell), noiseKey(cell + vec2(1, 0)), rate.x),
               mix(noiseKey(cell + vec2(0, 1)), noiseKey(cell + vec2(1, 1)), rate.x), rate.y);
  }

  float stars(vec2 position, float spacing, float rarity, float radius) {
    vec2 grid = position * spacing;
    vec2 cell = floor(grid);
    vec2 offset = fract(grid) - .5;
    offset += vec2(noiseKey(cell + 23.0), noiseKey(cell + 57.0)) * .50 - .25;
    float light = noiseKey(cell);
    return (1.0 - smoothstep(radius * .24, radius, length(offset))) *
      smoothstep(rarity, 1.0, light);
  }

  void main() {
    vec2 view = vec2((image.x * 2.0 - 1.0) * aspect, image.y * 2.0 - 1.0);
    vec2 center = vec2(-.44 * min(aspect, 1.35), -.77 - drift * .10);
    float radius = 1.14 + .06 * drift;
    vec2 point = (view - center) / radius;
    float range = length(point);
    vec3 sunDirection = normalize(vec3(-.61, .48, .52));
    float sunlight = max(0.0, dot(normalize(vec3(point, .001)), sunDirection));
    vec3 color = vec3(.019, .024, .037);
    color += vec3(.035, .020, .040) * max(0.0, 1.0 - range * .56);
    color += vec3(.58, .61, .70) * stars(view, 98.0, .940, .20);
    color += vec3(.86, .70, .56) * stars(view + .34, 59.0, .985, .11);
    float corona = exp(-max(0.0, range - 1.0) * 41.0);
    color += vec3(.31, .23, .35) * corona * (.24 + .83 * sunlight);

    if (range < 1.0) {
      vec3 surface = vec3(point, sqrt(max(0.0, 1.0 - dot(point, point))));
      vec2 ground = vec2(atan(surface.x, surface.z) + drift * .16, surface.y) * 3.0;
      float swell = terrainNoise(ground * 2.7);
      float fans = terrainNoise(ground * 7.1 + swell * 2.4);
      float sand = terrainNoise(ground * 17.2 - fans * 2.8);
      float grit = terrainNoise(ground * 79.0);
      float striation = sin(ground.y * 23.0 + ground.x * 2.3 + 3.9 * swell + fans);
      float deposit = smoothstep(.37, .76, .52 * swell + .34 * fans + .14 * sand);
      vec3 land = mix(vec3(.54, .31, .29), vec3(.86, .61, .37), deposit);
      land += vec3(.066, .040, .027) * (striation * fans + sand + .25 * grit);
      float illumination = smoothstep(-.21, .73, dot(surface, sunDirection));
      vec3 dark = vec3(.097, .075, .114);
      vec3 nearHorizon = vec3(.50, .34, .41) * (.36 + .71 * sunlight);
      color = mix(dark, land, illumination);
      color = mix(color, nearHorizon, pow(range, 11.0) * .61);
    }
    color += (noiseKey(gl_FragCoord.xy) - .5) * .012;
    gl_FragColor = vec4(color, 1.0);
  }
`;

function makeOrbit() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 15);
  camera.position.z = 8;
  const skyMaterial = new THREE.ShaderMaterial({
    uniforms: { aspect: { value: 1 }, drift: { value: 0 } },
    vertexShader: `
      varying vec2 image;
      void main() {
        image = uv;
        gl_Position = vec4(position.xy, 0.9999, 1.0);
      }
    `,
    fragmentShader: planetFragment,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  const skyGeometry = new THREE.PlaneGeometry(2, 2);
  const sky = new THREE.Mesh(skyGeometry, skyMaterial);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);

  const body = new THREE.CylinderGeometry(.031, .052, .29, 7).rotateZ(-Math.PI / 2);
  const spar = new THREE.BoxGeometry(.084, .19, .045);
  const radiator = new THREE.BoxGeometry(.074, .14, .023);
  const bridge = new THREE.BoxGeometry(.076, .016, .025);
  const engine = new THREE.CylinderGeometry(.022, .014, .056, 7).rotateZ(-Math.PI / 2);
  const hull = new THREE.MeshStandardMaterial({ color: '#9b8173', metalness: .32, roughness: .74, flatShading: true });
  const plates = new THREE.MeshStandardMaterial({ color: '#463d4b', metalness: .35, roughness: .69 });
  const cabinLamp = new THREE.MeshBasicMaterial({ color: '#ffc68f' });
  const motorLamp = new THREE.MeshBasicMaterial({ color: '#d9a3a4' });

  function freighter() {
    const ship = new THREE.Group();
    ship.add(new THREE.Mesh(body, hull), new THREE.Mesh(spar, hull));
    for (const sign of [-1, 1]) {
      const panel = new THREE.Mesh(radiator, plates);
      panel.position.set(-.038, sign * .074, .017);
      ship.add(panel);
      const drive = new THREE.Mesh(engine, motorLamp);
      drive.position.set(-.168, sign * .058, 0);
      ship.add(drive);
    }
    const cabin = new THREE.Mesh(bridge, cabinLamp);
    cabin.position.set(.089, .021, .023);
    ship.add(cabin);
    return ship;
  }

  const ships = Array.from({ length: 6 }, freighter);
  for (const ship of ships) scene.add(ship);
  const key = new THREE.DirectionalLight('#ffdabd', 3);
  key.position.set(-4, 4, 3);
  scene.add(key, new THREE.HemisphereLight('#a599c8', '#47313b', 1.2));

  return {
    frame(renderer: THREE.WebGLRenderer, progress: number, aspect: number) {
      camera.left = -aspect;
      camera.right = aspect;
      camera.updateProjectionMatrix();
      skyMaterial.uniforms.aspect.value = aspect;
      skyMaterial.uniforms.drift.value = progress;
      for (let i = 0; i < ships.length; i++) {
        const size = 1 / (1 + i * .72);
        const lane = i % 2 === 0 ? 1 : -1;
        const spread = Math.min(aspect, 1.4);
        const x = spread * (.83 - i * .19) - spread * progress * (.20 - i * .009);
        const y = .64 - i * .112 - progress * (.20 - i * .012) + lane * .035;
        const ship = ships[i];
        ship.position.set(x, y, .5 - i * .15);
        ship.rotation.set(-.24, .42 + i * .08, Math.PI + .56);
        ship.scale.setScalar(size * Math.min(1.22, aspect + .27));
      }
      renderer.render(scene, camera);
    },
    dispose() {
      for (const geometry of [skyGeometry, body, spar, radiator, bridge, engine]) geometry.dispose();
      for (const material of [skyMaterial, hull, plates, cabinLamp, motorLamp]) material.dispose();
    },
  };
}

export function createRetrievalFilm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, model: THREE.Object3D) {
  const oasis = scene.getObjectByName('Sirocco oasis and moored survey airship');
  const airship = oasis?.getObjectByName('Moored survey balloon');
  const gondola = airship?.getObjectByName('Sirocco retrieval gondola');
  const rigging = oasis?.getObjectByName('Taut mooring lines');
  const shore = oasis?.getObjectByName('Sirocco shore');
  const orbit = makeOrbit();
  const camera = new THREE.PerspectiveCamera(49, 1, .09, 780);
  const walker = model.getWorldPosition(new THREE.Vector3());
  oasis?.worldToLocal(walker);
  const outward = new THREE.Vector3(walker.x, 0, walker.z).normalize();
  if (outward.lengthSq() < .5) outward.set(1, 0, 0);
  const side = new THREE.Vector3(-outward.z, 0, outward.x);
  const base = new THREE.Vector3(-7.7, 34.46, -4.6);
  const berth = walker.clone().addScaledVector(side, 8).addScaledVector(outward, -2.3);
  if (oasis) berth.y = heightAt(oasis.position.x + berth.x, oasis.position.z + berth.z) + 1.26;
  const lift = berth.clone().addScaledVector(side, 14).addScaledVector(outward, -34);
  lift.y += 47;
  const high = lift.clone().addScaledVector(side, 17).addScaledVector(outward, -13);
  high.y += 75;
  const position = new THREE.Vector3();
  const heading = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const original = new THREE.Vector3();

  function frame(seconds: number, aspect: number, reduced: boolean) {
    const width = Math.max(.32, aspect);
    const time = reduced
      ? seconds < 6.8 ? 3.4 : seconds < 12.2 ? 7.65 : seconds < 17.2 ? 14.5 : seconds < 23.5 ? 19.8 : 28.0
      : seconds;
    if (!oasis || !airship || time >= 23.5) {
      orbit.frame(renderer, THREE.MathUtils.smoothstep(time, 23.5, filmDuration), width);
      return;
    }

    if (time < 6.8) {
      const ease = THREE.MathUtils.smoothstep(time, 0, 6.8);
      eye.copy(walker).addScaledVector(outward, 19 - ease * 5).addScaledVector(side, -11 + ease * 2);
      eye.y += 7.3 - ease * 1.2;
      focus.copy(walker).addScaledVector(outward, -4);
      focus.y += 3.5;
      position.copy(base);
      camera.fov = 51;
    } else if (time < 12.2) {
      const ease = THREE.MathUtils.smoothstep(time, 6.8, 12.15);
      position.copy(base).lerp(berth, ease);
      eye.copy(position).addScaledVector(outward, 21 - ease * 3).addScaledVector(side, -18 + ease * 5);
      eye.y += 7 + 6 * Math.sin(ease * Math.PI);
      focus.copy(position);
      focus.y += 8 * (1 - ease);
      camera.fov = 56;
    } else if (time < 17.2) {
      const ease = THREE.MathUtils.smoothstep(time, 13.05, 17.2);
      position.copy(berth).lerp(lift, ease);
      focus.copy(walker).lerp(position, .43 + .10 * ease);
      focus.y += 3;
      eye.copy(focus).addScaledVector(outward, 16 - ease * 8).addScaledVector(side, 18 + ease * 30);
      eye.y += 5 + ease * 8;
      camera.fov = 64;
    } else {
      const ease = THREE.MathUtils.smoothstep(time, 17.2, 23.5);
      position.copy(lift).lerp(high, ease);
      eye.copy(position).addScaledVector(side, -8 - ease * 8).addScaledVector(outward, 12);
      eye.y += 9 + ease * 7;
      focus.set(walker.x * .29, walker.y, walker.z * .29);
      camera.fov = 58;
    }

    const narrow = THREE.MathUtils.smoothstep(1 - width, 0, .6);
    if (narrow) eye.lerp(focus, -narrow * .38);
    camera.fov += 18 * narrow;
    camera.aspect = width;
    camera.updateProjectionMatrix();
    camera.position.copy(oasis.localToWorld(eye));
    camera.lookAt(oasis.localToWorld(focus));

    // Apply displacement to the envelope and gondola for just this frame.
    const { visible } = airship;
    const oldRigging = rigging?.visible;
    const oldGondola = gondola?.visible;
    const oldShore = shore?.visible;
    const fog = scene.fog instanceof THREE.Fog ? scene.fog : undefined;
    const near = fog?.near;
    const far = fog?.far;
    original.copy(airship.position);
    heading.copy(position).sub(base);
    airship.position.add(heading);
    airship.visible = true;
    if (rigging) rigging.visible = time < 6.8;
    if (gondola) gondola.visible = true;
    if (shore) shore.visible = true;
    if (fog && time >= 17.2) {
      fog.near = Math.max(fog.near, 52);
      fog.far = Math.max(fog.far, 190);
    }
    try {
      renderer.render(scene, camera);
    } finally {
      airship.position.copy(original);
      airship.visible = visible;
      if (rigging) rigging.visible = oldRigging!;
      if (gondola) gondola.visible = oldGondola!;
      if (shore) shore.visible = oldShore!;
      if (fog) {
        fog.near = near!;
        fog.far = far!;
      }
    }
  }
  return { frame, dispose: orbit.dispose };
}
