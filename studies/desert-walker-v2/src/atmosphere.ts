import * as THREE from 'three';

const { lerp, smoothstep, euclideanModulo, degToRad } = THREE.MathUtils;
const up = new THREE.Vector3(0, 1, 0);
const noonSand = new THREE.Color('#ffffff');
const duskSand = new THREE.Color('#d39782');
const nightSand = new THREE.Color('#32415b');
const stormSand = new THREE.Color('#ae7957');
const clearFog = new THREE.Color('#fbd1a6');
const duskFog = new THREE.Color('#d4967b');
const nightFog = new THREE.Color('#4c5873');
const stormFog = new THREE.Color('#9b765b');
const weatheredLights = '#fff0bc';

// Trace the skyline in the original 2172 × 724 painting. One byte per
// column stores the first rock pixel relative to row 260, before UV mirroring.
function ridgeProfile() {
  const ridge = new Uint8Array(2172);
  const knots = [
    0,128, 29,127, 36,123, 41,122, 45,117, 63,116, 79,117, 85,116, 98,100,
    142,99, 149,89, 192,84, 229,88, 232,90, 251,91, 262,112, 278,114, 288,128,
    302,131, 315,131, 326,135, 332,135, 337,138, 356,140, 365,141, 383,135,
    392,136, 399,133, 405,135, 410,133, 451,133, 460,129, 476,116, 489,115,
    515,115, 523,112, 526,109, 541,109, 551,102, 568,103, 572,99, 578,97,
    586,87, 592,84, 603,69, 617,68, 630,66, 655,67, 658,65, 665,65, 677,56,
    691,37, 697,23, 724,19, 742,18, 768,15, 796,18, 807,20, 815,19, 825,22,
    879,29, 886,46, 891,51, 898,65, 903,67, 905,70, 920,72, 927,81, 940,83,
    958,83, 964,91, 975,100, 994,105, 999,111, 1014,115, 1061,118, 1070,127,
    1074,128, 1076,132, 1086,134, 1106,135, 1110,134, 1118,136, 1125,135,
    1132,131, 1146,130, 1157,116, 1185,113, 1240,118, 1247,130, 1253,131,
    1255,133, 1264,133, 1272,142, 1288,141, 1296,145, 1317,147, 1323,150,
    1330,151, 1340,156, 1350,155, 1356,159, 1365,159, 1370,155, 1378,155,
    1385,150, 1389,143, 1404,141, 1425,144, 1430,154, 1436,156, 1438,159,
    1461,163, 1473,156, 1492,157, 1497,163, 1511,166, 1520,164, 1530,164,
    1541,155, 1576,156, 1583,162, 1595,163, 1602,166, 1640,169, 1650,162,
    1669,164, 1692,160, 1704,151, 1714,149, 1719,140, 1722,126, 1736,124,
    1749,127, 1753,142, 1757,144, 1758,150, 1766,153, 1770,157, 1791,164,
    1806,166, 1821,169, 1853,164, 1856,158, 1877,159, 1894,158, 1900,152,
    1914,152, 1916,149, 1967,148, 1976,139, 1987,139, 1994,135, 2011,134,
    2017,128, 2025,117, 2065,114, 2113,117, 2118,122, 2144,123, 2147,129,
    2160,136, 2171,135,
  ];
  for (let i = 2; i < knots.length; i += 2) {
    const left = knots[i - 2], right = knots[i];
    for (let x = left; x <= right; ++x) {
      ridge[x] = Math.round(lerp(knots[i - 1], knots[i + 1], (x - left) / (right - left)));
    }
  }
  const map = new THREE.DataTexture(ridge, ridge.length, 1, THREE.RedFormat);
  map.wrapS = THREE.MirroredRepeatWrapping;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

type AtmosphereParts = {
  scene: THREE.Scene;
  panorama: THREE.Texture;
  floor: THREE.MeshBasicMaterial;
  sun: THREE.DirectionalLight;
  fill: THREE.HemisphereLight;
  bounce: THREE.DirectionalLight;
  shadow: THREE.ShadowMaterial;
};

export function makeAtmosphere({ scene, panorama, floor, sun, fill, bounce, shadow }: AtmosphereParts) {
  const skyState = new THREE.Vector4(0, 0, 0, 0);
  const solar = new THREE.Vector3(-8, 6, -7).normalize();
  const moonHomeA = new THREE.Vector3(-.92, .175, -.45).normalize();
  const moonHomeB = new THREE.Vector3(-.74, .245, -.68).normalize();
  const moonA = moonHomeA.clone();
  const moonB = moonHomeB.clone();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(610, 56, 28), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      panorama: { value: panorama }, ridge: { value: ridgeProfile() }, skyState: { value: skyState }, solar: { value: solar },
      moonA: { value: moonA }, moonB: { value: moonB },
    },
    vertexShader: `
      varying vec3 ray;
      varying vec3 localRay;
      void main() {
        localRay = position;
        ray = mat3(modelMatrix) * position;
        // Keep the painted horizon centered on whichever camera is rendering.
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * ray, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 ray;
      varying vec3 localRay;
      uniform sampler2D panorama, ridge;
      uniform vec4 skyState;
      uniform vec3 solar;
      uniform vec3 moonA;
      uniform vec3 moonB;
      const float TAU = 6.2831853;

      float hash(vec2 seed) {
        vec3 p = fract(seed.xyx * .1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float crescent(vec3 dir, vec3 center, float radius, float offset) {
        vec3 right = normalize(cross(vec3(0., 1., 0.), center));
        vec3 up = cross(center, right);
        vec2 p = vec2(dot(dir, right), dot(dir, up));
        float edge = max(.0007, fwidth(length(p)));
        float disk = 1. - smoothstep(radius - edge, radius + edge, length(p));
        float shade = 1. - smoothstep(radius - edge, radius + edge, length(p - vec2(radius * offset, radius * .3)));
        return step(.98, dot(dir, center)) * disk * (1. - shade * .79);
      }

      void main() {
        vec3 dir = normalize(ray);
        vec3 original = normalize(localRay);
        float longitude = atan(original.x, original.z) / TAU;
        float paintedHeight = original.y / max(length(original.xz), .0001);
        float sourceY = clamp(96. * paintedHeight / 90. + .3667, 0., .997);
        // The study's source panorama repeats four times with mirrored edges.
        vec2 uv = vec2(4. * longitude, sourceY);
        vec3 paint = texture2D(panorama, uv).rgb;
        float skyline = 260. + 255. * texture2D(ridge, vec2(uv.x, .5)).r;
        float above = skyline - (1. - uv.y) * 724.;
        float edge = max(.65, .55 * fwidth(above));
        float openSky = smoothstep(-edge, edge, above);
        float night = skyState.x;
        float dusk = skyState.y;
        float dust = skyState.z;
        float higher = smoothstep(.06, .49, dir.y);
        vec3 sunsetHaze = mix(vec3(1.12,.53,.34), vec3(.65,.64,.79), higher);
        vec3 moonlitPaint = paint * vec3(.105,.154,.263);
        vec3 skyBlue = mix(vec3(.062,.082,.127), vec3(.012,.021,.057), higher);
        vec3 color = mix(paint, paint * sunsetHaze + vec3(.065,.020,.027), dusk);
        color = mix(color, mix(moonlitPaint, skyBlue + moonlitPaint * .33, higher * .81), night);

        vec3 landscape = color;
        if (night > .015 && dir.y > .085) {
          vec2 chart = vec2(longitude * 540., dir.y * 151.);
          vec2 cell = floor(chart);
          vec2 p = fract(chart) - vec2(hash(cell + 2.), hash(cell + 26.)) * .73 - .13;
          float star = step(.966, hash(cell)) * (1. - smoothstep(.018, .13, length(p)));
          color += vec3(.77,.85,1.) * star * night * smoothstep(.12,.3,dir.y) * (.28 + .5 * hash(cell + 11.));
          color += vec3(.54,.67,.88) * crescent(dir, moonA, .033, .60) * night * .85;
          color += vec3(.72,.46,.37) * crescent(dir, moonB, .018, -.90) * night * .92;
        }

        float facing = clamp(dot(dir, solar), -1., 1.);
        float sunRim = 1. - smoothstep(.00034,.00051,1. - facing);
        float sunGlow = exp(-154. * (1. - facing));
        color += mix(vec3(1.3,1.04,.64),vec3(1.26,.58,.24),dusk)
          * (sunRim + sunGlow * .18) * (1. - night) * smoothstep(.01,.08,solar.y);
        color = mix(landscape, color, openSky);
        if (dust > .012) {
          float broadGust = sin(longitude * 47. + paintedHeight * 13. + skyState.w * 1.31);
          float windBands = sin(longitude * 81. + paintedHeight * 37. + skyState.w * 2.67 + broadGust);
          float wave = broadGust * .04 + windBands * .018;
          vec3 sandSky = mix(vec3(.49,.29,.17),vec3(.26,.19,.15),higher);
          sandSky = mix(sandSky, vec3(.059,.055,.068),night);
          float wall = max(dust * mix(.89,.65,higher), smoothstep(.62,.96,dust) * .985);
          color = mix(color, sandSky * (1. + wave), wall);
        }
        gl_FragColor = vec4(max(color, 0.), 1.);
        #include <colorspace_fragment>
      }
    `,
  }));
  const skyClock = __GAME__ ? { value: 0 } : undefined;
  const skyHeat = __GAME__ ? { value: 0 } : undefined;
  const reduceSky = __GAME__ ? matchMedia('(prefers-reduced-motion: reduce)') : undefined;
  if (__GAME__ && skyClock && skyHeat) {
    sky.material.uniforms.skyClock = skyClock;
    sky.material.uniforms.skyHeat = skyHeat;
    sky.material.fragmentShader = 'uniform float skyClock, skyHeat;\n' + sky.material.fragmentShader.replace(
      /vec3 paint\s*=\s*texture2D\(panorama,\s*uv\)\.rgb;/, `
        if (skyHeat > .01 && abs(paintedHeight) < .10) {
          float band = 1. - smoothstep(.008,.098,abs(paintedHeight));
          float wave = sin(longitude * 117. + skyClock * 2.6 + paintedHeight * 78.);
          float fine = cos(longitude * 281. - skyClock * 1.7);
          uv += skyHeat * band * vec2(.0012*wave, .0018*wave + .00065*fine);
        }
        vec3 paint = texture2D(panorama, uv).rgb;
      `).replace(
      /vec3 landscape\s*=\s*color;/, `
        vec3 landscape = color;
        if (skyState.x > .18 && dir.y > .11) {
          // A faint band of unresolved stars behind the brighter star field.
          float latitude = dir.y - .32 - .17 * cos(longitude * 7.2 - 1.3);
          float milk = (1. - smoothstep(.014,.15,abs(latitude))) * higher;
          vec2 grains = vec2(longitude * 970., dir.y * 210.);
          float grain = hash(floor(grains));
          float small = 1. - smoothstep(.02,.22,length(fract(grains)-.5));
          color += vec3(.38,.49,.76) * skyState.x * milk * (.026 + small * .6 * step(.79,grain));
          // The short streak happens rarely and fades entirely before the reset.
          float t = fract(skyClock / 114.);
          float meteor = smoothstep(.326,.329,t) * (1. - smoothstep(.337,.342,t));
          vec2 head = vec2(-.26 + (t-.326)*1.7, .39 - (t-.326)*1.5);
          vec2 delta = vec2(longitude,dir.y) - head;
          float trail = smoothstep(-.026,0.,delta.x) * (1.-smoothstep(0.,.002,delta.x));
          trail *= 1. - smoothstep(.00030,.0015,abs(delta.y+delta.x*.87));
          color += vec3(.73,.83,1.) * trail * meteor * skyState.x * (1.-skyState.z);
        }`);
  }
  sky.name = 'Night sky and painted desert horizon';
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);

  const beamStrength = { value: 0 };
  const leftLamp = { value: new THREE.Vector3() };
  const rightLamp = { value: new THREE.Vector3() };
  const beamDirection = { value: new THREE.Vector3(-1, -.21, 0).normalize() };
  floor.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { beamStrength, leftLamp, rightLamp, beamDirection });
    shader.vertexShader = `varying vec3 sandPoint;\n${shader.vertexShader}`.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsandPoint = (modelMatrix * vec4(transformed, 1.)).xyz;');
    shader.fragmentShader = `
      varying vec3 sandPoint;
      uniform float beamStrength;
      uniform vec3 leftLamp;
      uniform vec3 rightLamp;
      uniform vec3 beamDirection;
      float spill(vec3 origin) {
        vec3 delta = sandPoint - origin;
        float travel = length(delta);
        float facing = dot(delta, beamDirection) / max(travel, .01);
        float cone = smoothstep(.957,.987,facing);
        return cone * smoothstep(1., 6., travel) * (1. - smoothstep(10., 37., travel));
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      if (beamStrength > 0.) {
        float lit = spill(leftLamp) + spill(rightLamp);
        diffuseColor.rgb += lit * beamStrength * vec3(.92,.62,.32) * (.44 + diffuseColor.rgb);
      }`);
  };
  floor.customProgramCacheKey = () => 'walker-headlight-spill';

  const flood = new THREE.SpotLight(weatheredLights, 0, 34, .28, .62, 1.3);
  flood.visible = false;
  flood.name = 'Walker forward headlights';
  scene.add(flood, flood.target);
  let walker: THREE.Object3D | undefined;
  let lenses: THREE.MeshStandardMaterial | undefined;
  const fog = scene.fog instanceof THREE.Fog ? scene.fog : undefined;
  const unyawedSun = new THREE.Vector3();
  const moonLight = new THREE.Color('#acbdeb');
  const nightKey = new THREE.Vector3(-.22, .89, .66);
  const hotLight = new THREE.Color('#ffad6b');
  const naturalLight = new THREE.Color('#ffe3bc');
  const warmZenith = new THREE.Color('#d4e0ef');
  const warmGround = new THREE.Color('#a1877c');
  const blueGround = new THREE.Color('#4c536e');
  const beamAim = new THREE.Vector3();
  const beamOrigin = new THREE.Vector3();

  return (hour: number, storm: number, headlights: number, seconds: number, yaw: number, oasisClarity: number) => {
    hour = euclideanModulo(hour, 24);
    const altitudeAngle = (hour - 6) * Math.PI / 12;
    const altitude = Math.sin(altitudeAngle);
    const night = 1 - smoothstep(altitude, -.37, .13);
    const dusk = (1 - smoothstep(Math.abs(altitude), .035, .64)) * (1 - night * .72);
    // Direction is in basin coordinates. The whole vault turns with heading.
    unyawedSun.set(Math.cos(altitudeAngle), Math.max(.045, altitude) * .89, -.59);
    solar.copy(unyawedSun).normalize().applyAxisAngle(up, -yaw);
    sun.position.copy(unyawedSun).lerp(nightKey, night).normalize()
      .applyAxisAngle(up, -yaw).multiplyScalar(13.25);
    sun.color.copy(naturalLight).lerp(hotLight, dusk * .78).lerp(moonLight, night);
    sun.intensity = lerp(2.67 + dusk * .28, .60, night) * (1 - storm * .76);
    fill.color.copy(warmZenith).lerp(moonLight, night * .75);
    fill.groundColor.copy(warmGround).lerp(hotLight, dusk * .32).lerp(blueGround, night);
    fill.intensity = lerp(2.24, 1.20, night) * (1 - storm * .22);
    bounce.intensity = lerp(.68, .48, night) * (1 - storm * .42);
    shadow.opacity = lerp(.48, .17, night) * (1 - .68 * storm);
    floor.color.copy(noonSand).lerp(duskSand, dusk * .72).lerp(nightSand, night)
      .lerp(stormSand, storm * .36);
    if (fog) {
      fog.color.copy(clearFog).lerp(duskFog, dusk * .71).lerp(nightFog, night)
        .lerp(stormFog, storm * .76);
      fog.near = lerp(lerp(24, 45, oasisClarity), 1.9, storm);
      fog.far = lerp(lerp(104, 200, oasisClarity), 15, storm);
    }
    sky.rotation.y = .4 - yaw;
    const moonTransit = -yaw - (hour > 12 ? hour - 23 : hour + 1) * .08;
    moonA.copy(moonHomeA).applyAxisAngle(up, moonTransit);
    moonB.copy(moonHomeB).applyAxisAngle(up, moonTransit);
    skyState.set(night, dusk, storm, seconds * storm);
    if (__GAME__ && skyClock && skyHeat) {
      skyClock.value = reduceSky?.matches ? 0 : seconds;
      skyHeat.value = reduceSky?.matches ? 0 :
        smoothstep(hour, 10.5, 12.3) * (1 - smoothstep(hour, 15.8, 17.2)) * (1 - storm);
    }

    if (!walker) {
      walker = scene.getObjectByName('WalkerPhase2');
      const mesh = walker?.getObjectByName('Walker nose · fluted headlamp lenses');
      if (mesh instanceof THREE.Mesh && mesh.material instanceof THREE.MeshStandardMaterial) lenses = mesh.material;
    }
    if (lenses) lenses.emissiveIntensity = .18 + headlights * 2.65;
    beamStrength.value = headlights * (.19 + night * .79 + storm * .37);
    flood.visible = !!walker && headlights > .005;
    if (walker && flood.visible) {
      walker.updateWorldMatrix(true, false);
      leftLamp.value.set(-4.126, 3.06, -.885).applyMatrix4(walker.matrixWorld);
      rightLamp.value.set(-4.126, 3.06, .885).applyMatrix4(walker.matrixWorld);
      beamDirection.value.set(-1, -.215, 0).transformDirection(walker.matrixWorld);
      beamOrigin.copy(leftLamp.value).lerp(rightLamp.value, .5);
      beamAim.copy(beamOrigin).addScaledVector(beamDirection.value, 17);
      flood.position.copy(beamOrigin);
      flood.target.position.copy(beamAim);
      flood.intensity = 12 * headlights;
    }
    return night;
  };
}
