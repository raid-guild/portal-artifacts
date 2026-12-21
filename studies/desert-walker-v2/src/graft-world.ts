import {
  BackSide, Box3, Color, DirectionalLight, Fog, HemisphereLight, MathUtils,
  Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, Scene,
  ShaderMaterial, SphereGeometry, SRGBColorSpace, Texture, TextureLoader, Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import walkerUrl from '../../../public/desert-walker/assets/walker.glb?url';
import horizonUrl from './horizon.png?url';

function addSky(scene: Scene, horizon: Texture) {
  horizon.colorSpace = SRGBColorSpace;
  scene.fog = new Fog('#ddafa1', 22, 148);
  const sunDirection = new Vector3(.115, .256, 1).normalize();
  const sky = new Mesh(new SphereGeometry(248, 40, 22), new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      horizon: { value: horizon },
      twilight: { value: new Color('#edb5a0') },
      sunDirection: { value: sunDirection },
      sunlight: { value: new Color('#ffe9bc') },
    },
    vertexShader: `
      varying vec3 dome;
      void main() {
        dome = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D horizon;
      uniform vec3 twilight;
      uniform vec3 sunlight;
      uniform vec3 sunDirection;
      varying vec3 dome;
      float grain(vec2 p) {
        return fract(sin(dot(p, vec2(147.13, 237.31))) * 43621.92);
      }
      void main() {
        vec3 dir = normalize(dome);
        float altitude = dir.y / max(length(dir.xz), .001);
        float v = altitude * 1.47 + .451;
        float u = atan(dir.x, dir.z) / 6.2831853 + .375;
        vec3 pigment = texture2D(horizon, vec2(fract(u), clamp(v, .002, .998))).rgb;
        float openSky = smoothstep(.52, .69, v);
        vec3 mesa = pigment * vec3(.976, .89, 1.11);
        vec3 skyTint = twilight * (pigment.r + .61);
        pigment = mix(mesa, skyTint, openSky);
        pigment = mix(pigment, twilight * .87, smoothstep(.83, 1.1, v) * .46);
        float sun = acos(clamp(dot(sunDirection, dir), -1., 1.));
        float edge = max(fwidth(sun), .0004);
        float disc = 1. - smoothstep(.102 - edge, .102 + edge, sun);
        float glow = (1. - smoothstep(.07, .23, sun)) * .26;
        pigment = mix(pigment, sunlight, glow + disc * (1. - glow));
        pigment *= .98 + .035 * grain(gl_FragCoord.xy);
        gl_FragColor = vec4(pigment, 1.);
        #include <colorspace_fragment>
      }
    `,
  }));
  sky.name = 'Apricot sky, ivory sun, painted mesas';
  sky.position.y = -2;
  sky.frustumCulled = false;
  sky.renderOrder = -5;
  scene.add(sky);
}

function addSand(scene: Scene, low: boolean) {
  const floor = new PlaneGeometry(440, 440, low ? 62 : 108, low ? 62 : 108).rotateX(-Math.PI / 2);
  const xyz = floor.getAttribute('position');
  for (let i = 0; i < xyz.count; i++) {
    const x = xyz.getX(i);
    const z = xyz.getZ(i);
    const lee = Math.sin(z * .097 + x * .02 + 1.2 * Math.sin(x * .035));
    const dunes = MathUtils.smoothstep(Math.abs(z), 10, 34) * Math.pow(.5 + .5 * lee, 3) * 2.6;
    const ridge = .73 * Math.sin(x * .079 + z * .013) * MathUtils.smoothstep(Math.abs(z), 17, 42);
    xyz.setY(i, ridge + dunes + (1.55 * Math.cos(z * .106 - x * .017) - 1.65)
      * MathUtils.smoothstep(Math.abs(z), 4.5, 13) - .014);
  }
  floor.computeVertexNormals();
  const crossing = { value: 0 };
  const material = new MeshStandardMaterial({ color: '#bb876b', roughness: 1 });
  material.onBeforeCompile = shader => {
    shader.uniforms.crossing = crossing;
    shader.vertexShader = 'varying vec2 sandPosition;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsandPosition = position.xz;');
    shader.fragmentShader = 'varying vec2 sandPosition;\nuniform float crossing;\n' + shader.fragmentShader.replace('#include <color_fragment>',
      `#include <color_fragment>
      vec2 sand = sandPosition - vec2(crossing, 0.);
      float drifts = sin(sand.x * .46 + sand.y * .33 + sin(sand.y * .19) * 3.2);
      float sweeping = sand.y * 9.1 + sand.x * 4.3 + sin(sand.x * .77 + sand.y * .43) * 2.3
        + sin(sand.x * .20 + sand.y * .31) * 4.;
      float wrinkle = sin(sweeping);
      float definition = 1. - smoothstep(.2, 3.4, fwidth(sweeping));
      float etched = -smoothstep(.49, .98, wrinkle) * definition * .133;
      float fleck = fract(sin(dot(floor(sand * vec2(57., 75.)), vec2(26.7, 178.3))) * 4763.8);
      diffuseColor.rgb *= .99 + etched + .065 * drifts + .081 * (fleck - .5);
      `);
  };
  const mesh = new Mesh(floor, material);
  mesh.name = 'Scrolling etched sand';
  mesh.receiveShadow = true;
  scene.add(mesh);
  return (distance: number) => { crossing.value = distance; };
}

function addLight(scene: Scene, low: boolean) {
  const sun = new DirectionalLight('#ffcd98', 2.86);
  sun.position.set(-8, 14, 19);
  sun.target.position.set(0, 1.9, 0);
  sun.castShadow = !low;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.camera.left = -17;
  sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 14;
  sun.shadow.camera.bottom = -13;
  sun.shadow.camera.near = .4;
  sun.shadow.camera.far = 58;
  sun.shadow.normalBias = .025;
  sun.shadow.bias = -.00015;
  const fill = new HemisphereLight('#f9ddeb', '#68424f', 1.62);
  const bounce = new DirectionalLight('#ffe1c2', 1.22);
  bounce.position.set(-5, 4.5, -11);
  scene.add(sun, sun.target, fill, bounce);
  if (!low) return;

  const shade = new Mesh(new PlaneGeometry(14, 6).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 pad;
      void main() {
        pad = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec2 pad;
      void main() {
        vec2 lean = vec2(pad.x - pad.y * .21, pad.y);
        float shade = (1. - smoothstep(.26, 1., length(lean))) * .37;
        gl_FragColor = vec4(.20, .12, .20, shade);
      }
    `,
  }));
  shade.position.set(1.5, .012, -.6);
  shade.renderOrder = 2;
  scene.add(shade);
}

export async function createGraftWorld(scene: Scene, low: boolean) {
  const [{ scene: walker }, horizon] = await Promise.all([
    new GLTFLoader().loadAsync(walkerUrl),
    new TextureLoader().loadAsync(horizonUrl),
  ]);
  const bounds = new Box3().setFromObject(walker);
  const origin = bounds.getCenter(new Vector3());
  origin.y = bounds.min.y;
  walker.name = 'Grafted X19';
  walker.position.sub(origin);
  walker.traverse(object => {
    if (!(object instanceof Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    object.castShadow = materials.some(material => !material.transparent);
    object.receiveShadow = true;
    for (const material of materials) {
      if (material.name === 'RaidGuild_Canonical_Oxide_Decal') material.forceSinglePass = true;
      if (material instanceof MeshPhysicalMaterial) material.transmission = 0;
    }
  });
  scene.add(walker);
  addSky(scene, horizon);
  addLight(scene, low);
  return { walker, update: addSand(scene, low) };
}
