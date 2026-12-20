import * as THREE from 'three';

type Air = {
  scene: THREE.Scene;
  floor: THREE.MeshBasicMaterial;
  sun: THREE.DirectionalLight;
  fill: THREE.HemisphereLight;
  bounce: THREE.DirectionalLight;
  shadow: THREE.ShadowMaterial;
};

/** Use the same local air in the cockpit, on foot and in optical views. */
export function makeLabAtmosphere({ scene, floor, sun, fill, bounce, shadow }: Air) {
  const sky = scene.getObjectByName('Night sky and painted desert horizon') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  const fogNoon = new THREE.Color('#4b3153');
  const fogNight = new THREE.Color('#25192e');
  const plume = new THREE.Color();
  const haze = { value: 0 };
  sky.material.uniforms.labAir = haze;
  sky.material.uniforms.labFogColor = { value: plume };
  // The production build compacts shader expressions, but leaves directives.
  const output = '#include <colorspace_fragment>';
  sky.material.fragmentShader = 'uniform float labAir;\nuniform vec3 labFogColor;\n' + sky.material.fragmentShader.replace(
    output,
    `float rise = smoothstep(.009,.52,dir.y);
    float cloud = sin(longitude*51. + dir.y*14.) * .08 + sin(longitude*71. - dir.y*37.) * .06;
    vec3 plum = labFogColor * mix(vec3(1.),vec3(.54,.53,.73),rise);
    plum += cloud * rise * labFogColor;
    plum += gl_FragColor.rgb * smoothstep(.025,.24,dir.y) * .088;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, plum, labAir);
    ${output}`,
  );
  const fog = scene.fog as THREE.Fog;
  const coolKey = new THREE.Color('#af83c8');
  const coolFill = new THREE.Color('#a895ce');
  const plumGround = new THREE.Color('#583658');
  const dimSand = new THREE.Color('#61506b');
  return (strength: number, night: number) => {
    haze.value = strength;
    if (strength <= 0) return;
    const { lerp } = THREE.MathUtils;
    sun.color.lerp(coolKey, strength * .92);
    sun.intensity *= lerp(1, .16, strength);
    fill.color.lerp(coolFill, strength * .88);
    fill.groundColor.lerp(plumGround, strength);
    fill.intensity *= lerp(1, .37 + night * .23, strength);
    bounce.intensity *= lerp(1, .22, strength);
    shadow.opacity *= lerp(1, .66, strength);
    floor.color.lerp(dimSand, strength * (.91 - night * .77));
    fog.color.lerp(plume.copy(fogNoon).lerp(fogNight, night), strength);
    fog.near = lerp(fog.near, 2.8, strength);
    fog.far = lerp(fog.far, 38, strength);
  };
}
