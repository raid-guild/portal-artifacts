import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import walkerUrl from '../../../public/desert-walker/assets/walker.glb?url';
import horizonUrl from './horizon.png?url';
import { addExterior } from './exterior';
import { addCultivationRig } from './gardener-rig';

function addBasin(scene: THREE.Scene, panorama: THREE.Texture, low: boolean) {
  scene.background = new THREE.Color('#b5bb91');
  scene.fog = new THREE.Fog('#d3ba86', 56, 415);
  panorama.colorSpace = THREE.SRGBColorSpace;
  panorama.wrapS = THREE.MirroredRepeatWrapping;
  // Project the same painted horizon onto a closed sky so low angles can
  // look upward without finding the top of the panorama cylinder.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(458, 52, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, toneMapped: false, depthWrite: false,
    uniforms: { panorama: { value: panorama }, zenith: { value: new THREE.Color('#a7bb9b') } },
    vertexShader: `
      varying vec3 skyPoint;
      void main() {
        skyPoint = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D panorama;
      uniform vec3 zenith;
      varying vec3 skyPoint;
      void main() {
        float horizontal = max(length(skyPoint.xz), .001);
        float altitude = skyPoint.y / horizontal;
        float v = altitude * 1.44 + .5;
        float u = atan(skyPoint.x, skyPoint.z) * .63661977 + 2.;
        vec3 pigment = texture2D(panorama, vec2(u, clamp(v, .001, .999))).rgb;
        pigment = mix(pigment, zenith, smoothstep(.89, 1.16, v));
        gl_FragColor = vec4(pigment, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  sky.position.set(-35, 39, 0);
  sky.rotation.y = .32;
  sky.renderOrder = -1;
  sky.name = 'Painted mesas and sage sky';
  scene.add(sky);

  const floor = new THREE.PlaneGeometry(835, 835, 170, 170).rotateX(-Math.PI / 2);
  const xyz = floor.getAttribute('position');
  const colors = new Float32Array(xyz.count * 3);
  const sand = new THREE.Color('#dfac75');
  const bright = new THREE.Color('#efc597');
  const shade = new THREE.Color('#b9825c');
  const color = new THREE.Color();
  for (let i = 0; i < xyz.count; i++) {
    const x = xyz.getX(i) - 30;
    const z = xyz.getZ(i);
    const crosswind = z + 6 * Math.sin(x * .023) + 2.4 * Math.sin(x * .072);
    const crest = Math.pow(.5 + .5 * Math.cos(crosswind * .139 + .26 * Math.sin(x * .055)), 2.8);
    const amplitude = THREE.MathUtils.smoothstep(Math.abs(z), 17, 57)
      * (1 - THREE.MathUtils.smoothstep(Math.abs(z), 290, 390));
    const altitude = (5.6 * crest + 1.1 * Math.cos(x * .024 + z * .026)) * amplitude;
    const lee = Math.sin(crosswind * .139 + .26 * Math.sin(x * .055));
    color.copy(sand).lerp(lee > 0 ? shade : bright, Math.abs(lee) * amplitude * .36);
    color.toArray(colors, i * 3);
    xyz.setXYZ(i, x, altitude - .016, z);
  }
  floor.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  floor.computeVertexNormals();
  const floorMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  floorMaterial.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 basinVertex;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nbasinVertex = position;');
    shader.fragmentShader = 'varying vec3 basinVertex;\n' + shader.fragmentShader.replace('#include <color_fragment>',
      `#include <color_fragment>
      vec2 p = basinVertex.xz;
      float wave = p.y * 7.3 + p.x * 2.25 + sin(p.x * .68 + p.y * .29) * 2. + sin(p.x * .21 + p.y * .47) * 3.1;
      float ripple = cos(wave) * (1. - smoothstep(.33, 2.6, fwidth(wave)));
      float drift = sin(p.y * .91 + p.x * .32 + 2.3 * cos(p.y * .28 - p.x * .14));
      diffuseColor.rgb *= .978 + .033 * ripple + .023 * drift;
      `);
  };
  const sandMesh = new THREE.Mesh(floor, floorMaterial);
  sandMesh.name = 'Wind-shaped basin floor';
  sandMesh.receiveShadow = true;
  scene.add(sandMesh);

  // Keep soft contact shading on weaker devices without a shadow-map pass.
  const contact = low ? new THREE.Mesh(new THREE.PlaneGeometry(14, 10).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `
        varying vec2 shadowUv;
        void main() {
          shadowUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec2 shadowUv;
        void main() {
          vec2 p = (shadowUv - vec2(.52, .48)) * 2.;
          p.x += p.y * .34;
          float core = 1. - smoothstep(.1, .80, length(p));
          gl_FragColor = vec4(.23, .15, .18, .33 * core);
        }`,
    })) : undefined;
  if (contact) {
    contact.position.set(2, .048, 1.5);
    contact.renderOrder = 3;
    scene.add(contact);
  }

  const sun = new THREE.DirectionalLight('#ffe3b6', 2.46);
  sun.castShadow = !low;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.camera.left = -27;
  sun.shadow.camera.right = 27;
  sun.shadow.camera.top = 22;
  sun.shadow.camera.bottom = -22;
  sun.shadow.camera.near = .5;
  sun.shadow.camera.far = 96;
  sun.shadow.normalBias = .027;
  sun.shadow.bias = -.00013;
  const skyFill = new THREE.HemisphereLight('#dae7ef', '#966f46', 1.80);
  const bounce = new THREE.DirectionalLight('#d9e4f3', .39);
  bounce.position.set(10, 9, 15);
  scene.add(sun, sun.target, skyFill, bounce);
  return (headX: number) => {
    sun.position.set(headX - 27, 32, -22);
    sun.target.position.set(headX + 10, 1, 0);
    if (contact) contact.position.x = headX + 1.4;
  };
}

export async function createWorld(scene: THREE.Scene, renderer: THREE.WebGLRenderer, low: boolean) {
  const [{ scene: walker }, panorama] = await Promise.all([
    new GLTFLoader().loadAsync(walkerUrl),
    new THREE.TextureLoader().loadAsync(horizonUrl),
  ]);
  const bounds = new THREE.Box3().setFromObject(walker);
  const origin = bounds.getCenter(new THREE.Vector3());
  origin.y = bounds.min.y;
  walker.name = 'X19 Gardener';
  walker.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    object.castShadow = materials.some(material => !material.transparent);
    object.receiveShadow = true;
    for (const material of materials) {
      if (material.name === 'RaidGuild_Canonical_Oxide_Decal') material.forceSinglePass = true;
      // The underlying cab geometry remains visible through tinted glazing.
      // A separate transmission pass over the dense canopy is unnecessary.
      if (material instanceof THREE.MeshPhysicalMaterial && material.transmission > 0) material.transmission = 0;
    }
  });
  const drive = addExterior(walker, false);
  const seedSpray = addCultivationRig(walker, low);
  walker.position.sub(origin);
  // The gait owns the Walker's local chassis pose. Keep travel on its parent
  // so a previous frame's world translation cannot affect the next sample.
  const track = new THREE.Group();
  track.add(walker);
  scene.add(track);
  const light = addBasin(scene, panorama, low);
  drive.beginDrive();
  let lastTime = 0;
  return {
    walker,
    update(time: number, spray?: boolean) {
      const elapsed = THREE.MathUtils.clamp(time, 0, 120);
      if (elapsed < lastTime) {
        drive.resetDrive();
        drive.beginDrive();
      }
      lastTime = elapsed;
      // Sample the existing foot solver in gait time. The run ends with its
      // regular braking and recovery so the feet finish planted.
      const gait = drive.setGait(elapsed * 2.8, 328);
      const { x, z } = gait.pose;
      track.position.set(x, 0, z);
      track.updateMatrixWorld();
      seedSpray(elapsed, renderer.getPixelRatio(), spray ?? gait.moving);
      light(x);
      return x;
    },
  };
}
