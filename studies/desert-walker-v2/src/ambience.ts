import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import type { GaitState } from './gait';
import { createLabAudio } from './lab-audio';
import { createQuietAudio } from './quiet-audio';
import type { Voyage } from './voyage';
import truckUrl from './truck.wav?url';

type Switch = 'stable' | 'lights' | 'headlights' | 'drive';
type DroneSound = 'release' | 'flight' | 'latch' | 'idle';
type CabinLight = { light: THREE.PointLight; intensity: number };

const { clamp, lerp, smoothstep } = THREE.MathUtils;

// Ford F350 cold start and idle, DAVESTALKER, CC0: https://freesound.org/people/DAVESTALKER/sounds/443319/
const truckLoopStart = 3;

function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makeControls(model: THREE.Object3D, voyage: boolean) {
  const control = new THREE.Group();
  control.name = voyage ? 'Port cockpit switch panel' : 'Stabilizers and deck lamps switchplate';
  if (voyage) {
    control.position.set(-3.37, 3.50, .782);
    control.rotation.y = .45;
  } else control.position.set(-3.401, 3.288, -.028);
  model.add(control);
  const metal = new THREE.MeshStandardMaterial({
    name: 'Stripped switchplate hardware', roughness: .84, metalness: .24, vertexColors: true,
  });
  function colored(geometry: THREE.BufferGeometry, color: number) {
    const count = geometry.getAttribute('position').count;
    const rgb = new Float32Array(count * 3);
    const tint = new THREE.Color(color);
    for (let i = 0; i < count; i++) tint.toArray(rgb, i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    const piece = geometry.index ? geometry.toNonIndexed() : geometry;
    if (piece !== geometry) geometry.dispose();
    return piece;
  }
  function hardware(pieces: THREE.BufferGeometry[], name: string) {
    const geometry = mergeGeometries(pieces)!;
    pieces.forEach((part) => part.dispose());
    const mesh = new THREE.Mesh(geometry, metal);
    mesh.name = name;
    return mesh;
  }

  const plate = [colored(new RoundedBoxGeometry(.095, voyage ? .305 : .17, voyage ? .307 : .361, 1, .014), 0x6b5542)];
  const facingX = .049;
  const side = voyage ? .139 : .166;
  const end = voyage ? .137 : .065;
  for (const z of [-side, side]) {
    for (const y of [-end, end]) {
      plate.push(colored(new THREE.CylinderGeometry(.008, .008, .009, 6)
        .rotateZ(Math.PI / 2).translate(facingX, y, z), 0xa78b6b));
    }
  }
  const keys: Switch[] = ['stable', 'lights'];
  const zones = voyage
    ? [[.073, .073], [.073, -.073], [-.073, __GAME__ ? .073 : -.073]]
    : [[0, .085], [0, -.085]];
  if (voyage) {
    keys.push('headlights');
    if (__GAME__) {
      zones.push([-.073, -.073]);
      keys.push('drive');
    }
  }
  for (const [y, z] of zones) {
    plate.push(colored(new THREE.CylinderGeometry(.025, .027, .014, 8)
      .rotateZ(Math.PI / 2).translate(facingX, y, z), 0xb29a78));
    plate.push(colored(new THREE.TorusGeometry(.017, .003, 5, 12)
      .rotateY(Math.PI / 2).translate(facingX + .008, y, z), 0x332b23));
  }
  if (voyage && !__GAME__) {
    plate.push(colored(new RoundedBoxGeometry(.011, .081, .097, 1, .005)
      .translate(facingX, -.073, .073), 0x514941));
    for (const z of [.038, .108]) {
      plate.push(colored(new THREE.CylinderGeometry(.004, .004, .005, 6)
        .rotateZ(Math.PI / 2).translate(facingX + .007, -.073, z), 0x9c896e));
    }
  }
  control.add(hardware(plate, 'Bolted, oxidized switchplate'));

  const card = document.createElement('canvas');
  // Keep the original drawing coordinates for the four campaign switch legends.
  const legendSize = __GAME__ && voyage ? 352 : 512;
  const height = voyage ? 512 : 256;
  card.width = legendSize;
  card.height = voyage ? legendSize : height;
  const ctx = card.getContext('2d')!;
  if (__GAME__ && voyage) ctx.scale(legendSize / 512, legendSize / 512);
  ctx.fillStyle = '#34352e';
  ctx.fillRect(0, 0, 512, height);
  ctx.strokeStyle = '#98876b';
  ctx.lineWidth = 3;
  ctx.strokeRect(7, 8, 498, height - 16);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(256, 18);
  ctx.lineTo(256, height - 18);
  if (voyage) {
    ctx.moveTo(18, 256);
    ctx.lineTo(494, 256);
  }
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8d6a8';
  ctx.font = 'bold 27px monospace';
  if (voyage) {
    ctx.fillText('STABILIZE', 128, 52);
    ctx.fillText('DECK LAMPS', 384, 52);
    if (__GAME__) {
      ctx.fillText('HEADLIGHTS', 128, 308);
      ctx.fillText('WALK / PARK', 384, 308);
    } else ctx.fillText('HEADLIGHTS', 384, 308);
  } else {
    ctx.fillText('STABILIZE', 128, 62);
    ctx.fillText('DECK LAMPS', 384, 62);
    ctx.font = '500 18px monospace';
    ctx.fillStyle = '#bca57a';
    ctx.fillText('PARK LOCK', 128, 217);
    ctx.fillText('24 VOLT', 384, 217);
  }
  const random = seededRandom(2429);
  for (let i = 0; i < 700; i++) {
    ctx.globalAlpha = random() * .17;
    ctx.fillStyle = i % 3 ? '#d5bd8e' : '#171a16';
    ctx.fillRect(random() * 512, random() * height, .6 + random() * 4, .8 + random());
  }
  const legend = new THREE.CanvasTexture(card);
  legend.colorSpace = THREE.SRGBColorSpace;
  legend.anisotropy = 4;
  const labels = new THREE.Mesh(new THREE.PlaneGeometry(voyage ? .286 : .32, voyage ? .284 : .143).rotateY(Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: legend, roughness: .96 }));
  labels.position.x = facingX;
  labels.name = voyage ? 'Port switch legends' : 'Worn stabilizer and deck lamps lettering';
  control.add(labels);

  const targets: THREE.Mesh[] = [];
  const names = ['Stabilizer', 'Deck lamps', 'Headlight'];
  const capColors = [0xac4d2e, 0xc2b492, 0x698378];
  if (__GAME__) {
    names.push('Drive');
    capColors.push(0xc88940);
  }
  const toggles = zones.map(([y, z], index) => {
    const pieces = [
      colored(new THREE.CylinderGeometry(.006, .011, .044, 7).rotateZ(Math.PI / 2)
        .translate(.022, 0, 0), 0x9b8d7c),
      colored(new RoundedBoxGeometry(.026, .030, .035, 1, .007)
        .translate(.053, 0, 0), capColors[index]),
    ];
    if (__GAME__ && keys[index] === 'drive') {
      // Chipped edges and an inset grit line on the amber Bakelite handle.
      pieces.push(
        colored(new THREE.BoxGeometry(.001, .005, .022).translate(.066, -.004, 0), 0x64442d),
        colored(new THREE.BoxGeometry(.001, .003, .012).translate(.066, .008, -.005), 0xe6b77f),
      );
    }
    const lever = hardware(pieces, names[index] + ' toggle lever');
    lever.position.set(facingX + .01, y, z);
    control.add(lever);

    const lampMaterial = new THREE.MeshStandardMaterial({ roughness: .51 });
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(.008, 12).rotateY(Math.PI / 2), lampMaterial);
    lamp.position.set(facingX + .003, y - .04, z + .043);
    control.add(lamp);

    const target = new THREE.Mesh(new THREE.PlaneGeometry(voyage ? .14 : .157, voyage ? .14 : .15).rotateY(Math.PI / 2));
    target.visible = false;
    target.position.set(facingX + (voyage ? .036 : .08), y, z);
    target.name = (index === 0 ? 'Stabilize' : names[index]) + ' switch target';
    target.userData.action = keys[index];
    targets.push(target);
    control.add(target);

    let current: boolean | undefined;
    return (on: boolean) => {
      if (current === on) return;
      current = on;
      lever.rotation.z = on ? .54 : -.58;
      lampMaterial.color.set(on ? (index === 0 ? '#8abf85' : '#dca866') : '#3d3228');
      lampMaterial.emissive.copy(lampMaterial.color);
      lampMaterial.emissiveIntensity = on ? .9 : 0;
    };
  });

  return { targets, lock: toggles[0], lamps: toggles[1], headlights: toggles[2],
    ...(__GAME__ ? { drive: toggles[3] } : {}),
  };
}

function loopSource(context: AudioContext, duration: number, sample: (t: number) => number) {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.round(rate * duration), rate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = sample(i / rate);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

function makeSoundBuffer(
  context: AudioContext, duration: number,
  fill: (samples: Float32Array, rate: number) => void,
) {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.round(rate * duration), rate);
  fill(buffer.getChannelData(0), rate);
  return buffer;
}

function fillFootfall(samples: Float32Array, rate: number, random: () => number) {
  const tau = 2 * Math.PI;
  // Irregular little breaks in the salt crust follow the first hard hit.
  const cracks = [0, .014, .031, .052, .071, .108, .139, .187];
  const force = [1, .66, .62, .45, .56, .42, .28, .19];
  let slowNoise = 0;
  let rolledNoise = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    const white = random() * 2 - 1;
    slowNoise += (white - slowNoise) * .012;
    rolledNoise += (white - rolledNoise) * .22;
    const attack = Math.min(1, t * 220);
    const weight = attack * (
      Math.sin(tau * (35 * t + 1.74 * (1 - Math.exp(-t * 16)))) * Math.exp(-t * 12) * .58
      + Math.sin(tau * 83 * t) * Math.exp(-t * 21) * .23
      + slowNoise * Math.exp(-t * 13) * .55
    );
    let crumble = 0;
    for (const [index, onset] of cracks.entries()) {
      const age = t - onset;
      if (age >= 0) crumble += force[index] * Math.min(1, age * 1100) * Math.exp(-age * 92);
    }
    const crunch = (rolledNoise - slowNoise) * crumble * 1.34;
    // A short descending flex followed by several inharmonic partials.
    const snapAge = t - .102;
    const snap = snapAge < 0 ? 0 : Math.min(1, snapAge * 1800) * (
      Math.sin(tau * (173 * snapAge + 1.37 * (1 - Math.exp(-snapAge * 98)))) * .43 * Math.exp(-snapAge * 38)
      + Math.sin(tau * 371 * snapAge) * .22 * Math.exp(-snapAge * 32)
      + Math.sin(tau * 698 * snapAge) * .14 * Math.exp(-snapAge * 53)
      + (white - rolledNoise) * .28 * Math.exp(-snapAge * 120)
    );
    samples[i] = Math.tanh((weight + crunch + snap) * 1.25) * .92;
  }
}

function fillServo(samples: Float32Array, rate: number, random: () => number) {
  const tau = 2 * Math.PI;
  let phase = 0;
  let noise = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    const white = random() * 2 - 1;
    noise += (white - noise) * .12;
    const frequency = 109 + 143 * smoothstep(t, 0, .23) - 113 * smoothstep(t, .28, .67);
    phase += tau * frequency / rate;
    const modulation = .75 + .25 * Math.sin(tau * 31 * t) * Math.sin(tau * 7.3 * t);
    const rasp = Math.atan(2.1 * (Math.sin(phase) + .37 * Math.sin(3 * phase + .6 * Math.sin(tau * 22 * t))));
    const coil = Math.sin(phase * 2.51 + .63 * Math.sin(phase * .38));
    const envelope = smoothstep(t, 0, .027) * (1 - smoothstep(t, .31, .66));
    samples[i] = envelope * modulation * (.37 * rasp + .20 * coil + .38 * noise);
  }
}

function fillGrateScrape(samples: Float32Array, rate: number) {
  const random = seededRandom(72041);
  const tau = 2 * Math.PI;
  let slow = 0;
  let fast = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    const white = random() * 2 - 1;
    slow += .027 * (white - slow);
    fast += .28 * (white - fast);
    const drag = .64 + .22 * Math.sin(tau * 24 * t) + .14 * Math.sin(tau * 51 * t);
    const steel = .074 * Math.sin(tau * (647 * t - 240 * t * t)) +
      .045 * Math.sin(tau * (1327 * t - 330 * t * t));
    const envelope = smoothstep(t, 0, .018) * (1 - smoothstep(t, .12, .337));
    samples[i] = envelope * drag * (1.28 * (fast - slow) + steel);
  }
}

function fillLock(samples: Float32Array, rate: number, strikes = [0, .079, .187, .263]) {
  const random = seededRandom(49843);
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    const noise = random() * 2 - 1;
    let pressure = 0;
    for (let j = 0; j < strikes.length; j++) {
      const age = t - strikes[j];
      if (age < 0) break;
      const phase = age * 2 * Math.PI;
      const weight = Math.sin(phase * (53 + j * 6)) * Math.exp(-age * 35);
      const ring = Math.sin(phase * 264) + .6 * Math.sin(phase * 593);
      pressure += Math.min(age * 1600, 1) * (
        .55 * weight + .23 * ring * Math.exp(-age * 54) + .36 * noise * Math.exp(-age * 190)
      ) * (1 - .11 * j);
    }
    samples[i] = pressure;
  }
}

function buildAudio(canvas: HTMLCanvasElement) {
  // Ease the drivetrain under the radio at the pilot seat.
  // Soften the machinery throughout the hull, retaining the extra damping at the seat.
  const mechanicalLevel = (inside: boolean) => !inside ? 1 : canvas.dataset.camera === 'cockpit' ? .68 : .85;
  const context = new AudioContext();
  const master = context.createGain();
  const engine = context.createGain();
  const wind = context.createGain();
  const creak = context.createGain();
  const hydraulic = context.createGain();
  const glassGrit = context.createGain();
  const engineRate = 2 ** (-2 / 12);
  const rumble = context.createBiquadFilter();
  rumble.type = 'lowshelf';
  rumble.frequency.value = 108;
  const engineTone = context.createBiquadFilter();
  const windTone = context.createBiquadFilter();
  const creakTone = context.createBiquadFilter();
  const valveTone = context.createBiquadFilter();
  const gritTone = context.createBiquadFilter();
  gritTone.type = 'bandpass';
  gritTone.frequency.value = 2550;
  gritTone.Q.value = 1.15;
  glassGrit.gain.value = 0;
  const compressor = context.createDynamicsCompressor();
  engineTone.type = 'lowpass';
  engineTone.frequency.value = 3800;
  engineTone.Q.value = .58;
  windTone.type = 'lowpass';
  windTone.Q.value = .65;
  creakTone.type = 'bandpass';
  creakTone.Q.value = 1.4;
  valveTone.type = 'bandpass';
  valveTone.Q.value = 2.8;
  for (const channel of [master, engine, wind, creak, hydraulic]) channel.gain.value = 0;
  engine.connect(master);
  wind.connect(master);
  creak.connect(master);
  hydraulic.connect(master);
  glassGrit.connect(master);
  compressor.threshold.value = -8;
  compressor.knee.value = 8;
  compressor.ratio.value = 3;
  compressor.attack.value = .006;
  compressor.release.value = .22;
  master.connect(compressor);
  // Leave headroom for coincident piston knocks and foot impacts.
  const output = context.createGain();
  output.gain.value = .8;
  compressor.connect(output).connect(context.destination);

  const random = seededRandom(18843);
  const impactBuffer = makeSoundBuffer(context, .65, (samples, rate) =>
    fillFootfall(samples, rate, seededRandom(75963)));
  const servoBuffer = makeSoundBuffer(context, .68, (samples, rate) =>
    fillServo(samples, rate, seededRandom(39747)));
  const lockBuffer = makeSoundBuffer(context, .53, fillLock);
  const grateScrape = makeSoundBuffer(context, .34, fillGrateScrape);
  const grateLatch = makeSoundBuffer(context, .22, (samples, rate) => fillLock(samples, rate, [0]));
  const fieldTap = __GAME__ ? makeSoundBuffer(context, .64, (samples, rate) => {
    for (const time of [0, .105, .428]) {
      for (let j = 0; j < .095 * rate; j++) {
        const t = j / rate;
        samples[Math.floor(time * rate) + j] += (Math.sin(t * 6100) + .34 * Math.sin(t * 9830)) * .37 * Math.exp(-t * 71);
      }
    }
  }) : undefined;
  const faultChime = __GAME__ ? makeSoundBuffer(context, .42, (samples, rate) => {
    const tau = 2 * Math.PI;
    for (let i = 0; i < samples.length; i++) {
      const time = i / rate;
      const age = time < .132 ? time : time - .132;
      const pitch = time < .132 ? 780 : 531;
      samples[i] = Math.min(1, age * 540) * Math.exp(-22 * age) *
        (.55 * Math.sin(tau * pitch * age) + .15 * Math.sin(tau * pitch * 2.08 * age));
    }
  }) : undefined;
  const air = loopSource(context, 7, () => random() * 2 - 1);
  const strain = loopSource(context, 5, () => random() * 2 - 1);
  engineTone.connect(rumble).connect(engine);
  air.connect(windTone).connect(wind);
  air.connect(gritTone).connect(glassGrit);
  strain.connect(creakTone).connect(creak);
  strain.connect(valveTone).connect(hydraulic);
  for (const source of [air, strain]) source.start();

  let fan: OscillatorNode | undefined;
  let fanLevel: GainNode | undefined;
  let fanTone: BiquadFilterNode | undefined;
  let fanPower = 0;
  function dronePower(power: number) {
    if (power === fanPower) return;
    fanPower = power;
    const now = context.currentTime;
    if (power && !fan) {
      const motor = context.createOscillator();
      const level = context.createGain();
      const casing = context.createBiquadFilter();
      motor.type = 'triangle';
      motor.frequency.value = 68;
      casing.type = 'bandpass';
      casing.frequency.value = 490;
      casing.Q.value = 2.4;
      level.gain.value = 0;
      air.connect(casing).connect(level);
      motor.connect(level).connect(master);
      motor.start();
      fan = motor;
      fanLevel = level;
      fanTone = casing;
    }
    fanLevel?.gain.setTargetAtTime(power * .072, now, .22);
    fan?.frequency.setTargetAtTime(68 + power * 57, now, .34);
    fanTone?.frequency.setTargetAtTime(385 + power * 295, now, .30);
  }

  let truckBuffer: Promise<AudioBuffer> | undefined;
  let truck: AudioBufferSourceNode | undefined;
  let truckLevel: GainNode;
  let truckStartedAt = Infinity;
  let nextCreak = 3.5;
  let localGust = 0;
  let hush = 0;
  function groan(strength: number, pitch: number) {
    const t = context.currentTime;
    const duration = .63 + random() * .48;
    creakTone.frequency.cancelScheduledValues(t);
    creakTone.frequency.setValueAtTime(pitch, t);
    creakTone.frequency.exponentialRampToValueAtTime(pitch * .57, t + duration);
    creak.gain.cancelScheduledValues(t);
    creak.gain.setValueAtTime(.0001, t);
    creak.gain.exponentialRampToValueAtTime(strength, t + .10);
    creak.gain.exponentialRampToValueAtTime(strength * .42, t + .24);
    creak.gain.exponentialRampToValueAtTime(.0001, t + duration);
  }

  function playLegSound(
    buffer: AudioBuffer, event: { name: string; z: number; id: number }, inside: boolean,
    cutoff: number, gain: number, speed: number, offset = 0,
  ) {
    const source = context.createBufferSource();
    const casing = context.createBiquadFilter();
    const level = context.createGain();
    const panner = context.createStereoPanner();
    source.buffer = buffer;
    source.playbackRate.value = (event.name.includes('Rear') ? .94 : 1.06) * speed + (event.id % 3) * .022;
    casing.type = 'lowpass';
    casing.frequency.value = cutoff;
    level.gain.value = gain;
    panner.pan.value = clamp(event.z * .23, -.48, .48) * (inside ? .39 : 1);
    source.connect(casing).connect(level).connect(panner).connect(master);
    source.addEventListener('ended', () => {
      source.disconnect();
      casing.disconnect();
      level.disconnect();
      panner.disconnect();
    }, { once: true });
    source.start(0, offset);
  }

  return {
    context,
    ...(__GAME__ ? {
      labLevel: createLabAudio(context, master),
      quiet: () => createQuietAudio(context, master, air),
      localWeather(gust: number, quiet: number) { localGust = gust; hush = quiet; },
    } : {}),
    async startEngine(cold: boolean, shouldStart: () => boolean) {
      if (truck) return;
      truckBuffer ??= fetch(truckUrl).then(async (response) => {
        if (!response.ok) throw new Error('Unable to load the Walker diesel recording.');
        return context.decodeAudioData(await response.arrayBuffer());
      }).catch((error: unknown) => {
        truckBuffer = undefined;
        throw error;
      });
      const buffer = await truckBuffer;
      if (truck || !shouldStart()) return;
      truck = context.createBufferSource();
      truck.buffer = buffer;
      truck.playbackRate.value = engineRate;
      truck.loop = true;
      truck.loopStart = truckLoopStart;
      truck.loopEnd = buffer.duration;
      const source = truck;
      const level = truckLevel = context.createGain();
      source.connect(level).connect(engineTone);
      source.addEventListener('ended', () => {
        source.disconnect();
        level.disconnect();
      }, { once: true });
      const now = context.currentTime;
      truckStartedAt = cold ? now : -Infinity;
      source.start(now, cold ? 0 : truckLoopStart);
    },
    stopEngine(fade: number) {
      if (!truck) return;
      const now = context.currentTime;
      if (fade) {
        truckLevel.gain.setValueAtTime(1, now);
        truckLevel.gain.linearRampToValueAtTime(0, now + fade);
      }
      truck.stop(now + fade);
      truck = undefined;
    },
    level(enabled: boolean, volume = 1) {
      master.gain.setTargetAtTime(enabled ? .72 * volume : 0, context.currentTime, .045);
    },
    footfall(contact: GaitState['contacts'][number], inside: boolean) {
      const gain = inside ? .94 : 1.2;
      playLegSound(impactBuffer, contact, inside, inside ? 1360 : 4600, __GAME__ ? gain * mechanicalLevel(inside) : gain,
        __GAME__ ? .96 + (contact.id % 5) * .019 : 1);
    },
    servo(swing: NonNullable<GaitState['swing']>, inside: boolean) {
      const gain = inside ? .61 : .77;
      playLegSound(servoBuffer, swing, inside, inside ? 1050 : 2600,
        __GAME__ ? gain * mechanicalLevel(inside) : gain,
        (swing.recovery ? 1.22 : 1) * (__GAME__ ? .96 + (swing.id % 4) * .027 : 1), Math.min(swing.age, .43));
    },
    lock(on: boolean, inside: boolean) {
      groan(on ? .20 : .14, on ? 365 : 470);
      playLegSound(lockBuffer, { name: '', z: 0, id: 0 }, inside,
        inside ? 1550 : 3900, on ? 1.28 : .44, on ? .88 : 1.3);
    },
    grate(open: boolean, aft: boolean, inside: boolean) {
      playLegSound(open ? grateScrape : grateLatch, { name: '', z: .04, id: 0 }, inside,
        open ? 3200 : 2300, open ? .55 : .75, aft ? .9 : 1);
    },
    ...(__GAME__ ? {
      fieldTap(inside: boolean) {
        if (fieldTap) playLegSound(fieldTap, { name: '', z: 1, id: 0 }, inside, 2650, .19, 1);
      },
      faultChime() {
        if (faultChime) playLegSound(faultChime, { name: '', z: .6, id: 0 }, true, 1950, .36, 1);
      },
      cruiseRelay() {
        playLegSound(grateLatch, { name: '', z: .6, id: 0 }, true, 2400, .34, 1.9);
      },
      driveClick(walking: boolean, inside: boolean) {
        playLegSound(grateLatch, { name: '', z: .71, id: 0 }, inside,
          2200, .46, walking ? 1.72 : 1.48);
      },
    } : {}),
    dronePower,
    droneLatch(locked: boolean, inside: boolean) {
      playLegSound(lockBuffer, { name: '', z: -.45, id: 0 }, inside,
        inside ? 1850 : 3650, locked ? .73 : .45, locked ? 1.25 : 1.72, .071);
    },
    mix(exposure: number, range: number, dust: number, stable: boolean, inside: boolean, load = 0, storm = 0, governed = false) {
      const t = context.currentTime;
      const gust = .78 + .15 * Math.sin(t * .63) + .07 * Math.sin(t * 1.31 + .9) + (__GAME__ ? localGust * .48 : 0);
      const starting = t - truckStartedAt < truckLoopStart / engineRate;
      // Keep the starter clear and let the bass build as the legs take the load.
      rumble.gain.setTargetAtTime(starting ? 0 : .6 + 7.5 * load, t, .19);
      const mixLevel = __GAME__ ? mechanicalLevel(inside) : 1;
      // The damaged governor hunts under load even after the weather clears.
      const hunt = __GAME__ && governed && !starting && load ? Math.sin(t * 6.9) : 0;
      engine.gain.setTargetAtTime(mixLevel * (lerp(1.14, 1.25, exposure) + load * .17 + hunt * .13) / (1 + (range / 6) ** 2), t, .14);
      const cutoff = starting ? lerp(1650, 4800, exposure) : lerp(720, 2800, exposure) + load * 240;
      engineTone.frequency.setTargetAtTime(cutoff, t, .15);
      if (!starting && truck) truck.playbackRate.setTargetAtTime(engineRate * (1 + load * .064 + hunt * .054), t, .30);
      wind.gain.setTargetAtTime((lerp(.032, .20, exposure) + dust * .15 + storm * .34) * gust
        * (__GAME__ ? 1 - hush * .57 : 1), t, .22);
      windTone.frequency.setTargetAtTime(lerp(170 + storm * 210, 550 + dust * 430, exposure), t, .21);
      // Fine grit rattles the glazing in short bursts inside each gust.
      const crackle = smoothstep(Math.sin(t * 13.8) * Math.sin(t * 2.6 + .3), .14, .62);
      const grit = storm ** 2 + (__GAME__ ? (inside ? .45 : .21) * localGust : 0);
      glassGrit.gain.setTargetAtTime(grit * (inside ? .052 : .15) * (.15 + crackle * .85), t, .023);
      // Hydraulic pressure rises with engine load and bleeds off after each plant.
      hydraulic.gain.setTargetAtTime(mixLevel * load * (inside ? .034 : .068), t, .08);
      valveTone.frequency.setTargetAtTime(170 + 290 * load, t, .12);
      if (inside && !load && t >= nextCreak) {
        groan(stable ? .21 : .37, 300 + random() * 280);
        nextCreak = t + 6 + random() * 8;
      }
    },
    groan,
  };
}

function dustEffects(scene: THREE.Scene, weatherEnabled: boolean) {
  const drift = new THREE.BufferGeometry();
  const grit = new Float32Array((weatherEnabled ? 286 : 104) * 6);
  const coords = new THREE.BufferAttribute(grit, 3).setUsage(THREE.DynamicDrawUsage);
  drift.setAttribute('position', coords);
  const streaks = new THREE.LineSegments(drift, new THREE.LineBasicMaterial({
    color: '#f2d3ab', transparent: true, opacity: 0, depthWrite: false, fog: false,
  }));
  streaks.frustumCulled = false;
  streaks.visible = false;
  streaks.name = 'Drifting salt grit';
  scene.add(streaks);

  const veilMaterial = new THREE.ShaderMaterial({
    uniforms: { density: { value: 0 }, clock: { value: 0 } },
    vertexShader: 'varying vec2 vPt; void main(){vPt=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader: `
      uniform float density;
      uniform float clock;
      varying vec2 vPt;
      void main(){
        float bands = .50 + .24*sin(vPt.y*17.0 + 1.6*sin(vPt.x*4.5-clock*.86) + clock*.78)
                          + .16*sin(vPt.y*37.0 + vPt.x*3.5 - clock*.48);
        gl_FragColor=vec4(.84,.59,.38,density*(.14+.4*bands));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), veilMaterial);
  veil.name = 'Desert dust haze';
  veil.frustumCulled = false;
  veil.renderOrder = 30;
  veil.visible = false;
  scene.add(veil);

  const baselineFog = scene.fog instanceof THREE.Fog ? scene.fog : null;
  const baseNear = baselineFog?.near ?? 24;
  const baseFar = baselineFog?.far ?? 104;
  const baseColor = baselineFog?.color.clone() ?? new THREE.Color('#fbd1a6');
  const gritColor = new THREE.Color('#efd0a4');
  const random = seededRandom(3341);
  const grains = Array.from({ length: grit.length / 6 }, () => ({
    x: random(), y: random(), z: random(), spin: random(),
  }));
  return (camera: THREE.Camera, time: number, density: number, outdoor: boolean, storm: number, quality = 1) => {
    if (baselineFog && !weatherEnabled) {
      baselineFog.near = lerp(baseNear, 2.8, density);
      baselineFog.far = lerp(baseFar, 21, density);
      baselineFog.color.copy(baseColor).lerp(gritColor, density * .75);
    }
    veil.visible = density > .005;
    veilMaterial.uniforms.density.value = density;
    veilMaterial.uniforms.clock.value = time;
    streaks.visible = outdoor || storm > .13;
    if (!streaks.visible) return;
    const visibleGrains = Math.min(grains.length, Math.floor(
      ((outdoor ? 104 : 8) + storm * (outdoor ? 182 : 152)) * quality
    ));
    drift.setDrawRange(0, visibleGrains * 2);
    streaks.material.opacity = (outdoor ? .18 : .065) + density * .29 + storm * (outdoor ? .15 : .12);
    const span = 17;
    for (let i = 0; i < (__GAME__ ? visibleGrains : grains.length); i++) {
      const grain = grains[i];
      const offset = i * 6;
      const x = camera.position.x + ((grain.x + time * (.14 + grain.spin * .07 + storm * .29)) % 1 - .5) * span;
      const y = .16 + grain.y * (grain.spin < .68 - storm * .18 ? .64 + storm : 2.3 + storm * 3.1);
      const z = camera.position.z + ((grain.z + time * (.065 + storm * .4)) % 1 - .5) * span;
      if (!outdoor && Math.abs(x) < 4.32 && Math.abs(z) < 1.57) {
        grit[offset] = grit[offset + 3] = x;
        grit[offset + 1] = grit[offset + 4] = y;
        grit[offset + 2] = grit[offset + 5] = z;
        continue;
      }
      grit[offset] = x;
      grit[offset + 1] = y;
      grit[offset + 2] = z;
      grit[offset + 3] = x + .09 + grain.spin * .19 + storm * .45;
      grit[offset + 4] = y + .016;
      grit[offset + 5] = z + .043 + storm * .20;
    }
    coords.needsUpdate = true;
  };
}

function footDust(scene: THREE.Scene, camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement) {
  const slots = 32;
  const maxPuffs = 2;
  const random = seededRandom(92631);
  const particles = Array.from({ length: slots }, (_, index) => {
    const angle = random() * 2 * Math.PI;
    const speed = .36 + .9 * random();
    return {
      along: Math.cos(angle) * speed,
      across: Math.sin(angle) * speed,
      lift: .38 + random() * .8,
      size: .52 + random() * .75,
      start: random() * .085,
      grain: index >= 19 ? 1 : 0,
    };
  });
  const position = new Float32Array(maxPuffs * slots * 3);
  const details = new Float32Array(maxPuffs * slots * 4);
  const geometry = new THREE.BufferGeometry();
  const positionAttribute = new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage);
  const detailAttribute = new THREE.BufferAttribute(details, 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positionAttribute);
  geometry.setAttribute('dust', detailAttribute);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      focal: { value: 1 },
      powder: { value: new THREE.Color('#c18e5e') },
      grains: { value: new THREE.Color('#a56f46') },
    },
    vertexShader: `
      attribute vec4 dust;
      uniform float focal;
      varying vec4 fleck;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(dust.x * focal / max(.1, -view.z), 1., 96.);
        fleck = dust;
      }
    `,
    fragmentShader: `
      varying vec4 fleck;
      uniform vec3 powder;
      uniform vec3 grains;
      void main() {
        vec2 p = 2. * gl_PointCoord - 1.;
        float r = length(p);
        float edge = .83 + .10 * sin(5. * atan(p.y, p.x) + fleck.w) + .07 * sin(p.x * 19. - p.y * 11.);
        float cloud = (1. - smoothstep(.05, edge, r)) * (1. - .21 * sin(p.x * 26. + p.y * 11. + fleck.w));
        float grain = 1. - smoothstep(.29, .92, r);
        float alpha = fleck.y * mix(cloud, grain, fleck.z);
        if (alpha < .005) discard;
        gl_FragColor = vec4(mix(powder * mix(1.08, .82, gl_PointCoord.y), grains, fleck.z), alpha);
        #include <colorspace_fragment>
      }
    `,
  });
  const group = new THREE.Points(geometry, material);
  group.name = 'Planted foot dust and grit';
  group.visible = false;
  group.frustumCulled = false;
  scene.add(group);

  return (state: GaitState | undefined) => {
    group.visible = Boolean(state?.moving && state.contacts.length);
    if (!state?.moving || !group.visible) return;
    material.uniforms.focal.value = canvas.height * .5 * camera.projectionMatrix.elements[5];
    const density = __GAME__ ? Number(canvas.dataset.graphicsDust) || 1 : 1;
    const visibleSlots = Math.ceil(slots * density);
    const puffCount = Math.min(maxPuffs, state.contacts.length);
    geometry.setDrawRange(0, puffCount * visibleSlots);
    for (let puff = 0; puff < puffCount; puff++) {
      const contact = state.contacts[puff];
      const turn = (contact.id % 7) * 1.91;
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      for (let i = 0; i < visibleSlots; i++) {
        const particle = particles[Math.floor(i / density)];
        const t = clamp(contact.age - particle.start, 0, 1);
        const spread = .2 + (1 - Math.exp(-2.3 * t)) * (particle.grain ? 1.46 : .62);
        const dx = particle.along * c - particle.across * s;
        const dz = particle.along * s + particle.across * c;
        const offset = (puff * visibleSlots + i) * 3;
        const attr = (puff * visibleSlots + i) * 4;
        position[offset] = contact.x + spread * dx + t * .28;
        position[offset + 1] = contact.y + .035 + (particle.grain
          ? Math.max(0, t * particle.lift * 3.6 - 6.3 * t * t)
          : particle.lift * (.12 + .27 * t));
        position[offset + 2] = contact.z + spread * dz + t * .29;
        details[attr] = particle.size * (particle.grain ? .025 : (.35 + .66 * t));
        const fade = smoothstep(t, 0, .074) * (1 - smoothstep(t, .10, particle.grain ? .49 : .94));
        details[attr + 1] = fade * (particle.grain ? .83 : .34);
        details[attr + 2] = particle.grain;
        details[attr + 3] = i * 1.4 + turn;
      }
    }
    positionAttribute.needsUpdate = true;
    detailAttribute.needsUpdate = true;
  };
}

function plasmaExhaust(model: THREE.Object3D, canvas: HTMLCanvasElement) {
  const sheets = [new THREE.ConeGeometry(.34, 1.67, 20, 10, true),
    new THREE.ConeGeometry(.18, 1.11, 16, 8, true)];
  sheets.forEach((sheet, index) => {
    const length = sheet.parameters.height;
    sheet.translate(0, length * .5, 0).rotateZ(-Math.PI / 2);
    const layer = new Float32Array(sheet.attributes.position.count).fill(index);
    sheet.setAttribute('innerPlume', new THREE.BufferAttribute(layer, 1));
  });
  const geometry = mergeGeometries(sheets)!;
  for (const sheet of sheets) sheet.dispose();
  const uniforms = { elapsed: { value: 0 }, pressure: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      uniform float elapsed;
      uniform float pressure;
      attribute float innerPlume;
      varying vec2 jetUV;
      varying float core;
      varying vec3 jetNormal;
      varying vec3 toEye;
      void main() {
        jetUV = uv;
        core = innerPlume;
        float axial = uv.y;
        float angle = uv.x * 6.2831853;
        float fray = axial * (1.0 - axial);
        float ripple = sin(axial * 18.0 - elapsed * 21.0 + angle);
        vec3 p = position;
        p.x *= 1.0 + fray * .08 * ripple;
        p.yz *= 1.0 + axial * (.19 * ripple + .07 * sin(angle * 3.0 - elapsed * 13.0));
        p.yz += fray * vec2(sin(axial * 15.0 - elapsed * 12.0),
                            cos(axial * 13.0 - elapsed * 9.0)) * (.10 + pressure * .07);
        vec4 eyePosition = modelViewMatrix * vec4(p, 1.0);
        jetNormal = normalize(normalMatrix * normal);
        toEye = -eyePosition.xyz;
        gl_Position = projectionMatrix * eyePosition;
      }
    `,
    fragmentShader: `
      uniform float elapsed;
      uniform float pressure;
      varying vec2 jetUV;
      varying float core;
      varying vec3 jetNormal;
      varying vec3 toEye;
      void main() {
        float axial = jetUV.y;
        float angle = jetUV.x * 6.2831853;
        float stream = sin(axial * 37.0 - elapsed * 25.0 + 3.4 * sin(angle * 2.0));
        float filament = sin(axial * 85.0 - elapsed * 39.0 + angle * 3.0);
        float cell = pow(.5 + .5 * stream, 3.0);
        float fray = mix(1.0, .19 + .81 * cell, smoothstep(.40, .96, axial));
        float taper = smoothstep(0.0, .07, axial) * pow(1.0 - axial, .68);
        float edge = sqrt(abs(dot(normalize(jetNormal), normalize(toEye))));
        vec3 blue = mix(vec3(.018, .28, 1.0), vec3(.006, .015, .58), axial);
        vec3 pale = mix(vec3(.78, .99, 1.0), vec3(.018, .42, 1.0), axial * .93);
        vec3 color = mix(blue, pale, core);
        color += (.065 + .095 * core) * (cell + .27 * filament) * vec3(.2, .72, 1.0);
        float alpha = min(.97, taper * edge * fray * (.75 + .35 * cell + .08 * filament)
                          * (1.28 + .83 * core) * pressure);
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
  const plume = new THREE.Mesh(geometry, material);
  plume.name = 'Rear_Engine_Blue_Flame';
  // Match the original GLB's aft engine aperture, which points along +X.
  plume.position.set(4.62, 3.50, 0);
  plume.renderOrder = 2;
  plume.visible = false;
  model.add(plume);
  canvas.dataset.plasma = '0.000';
  const sputters = [.14, .37, .58];

  return (state: GaitState, seconds: number, parkAt: number) => {
    let ignition = smoothstep(seconds, .52, .96);
    for (const start of sputters) {
      const spark = smoothstep(seconds, start - .07, start)
        * (1 - smoothstep(seconds, start, start + .095));
      ignition = Math.max(ignition, spark * .79);
    }
    const coast = 1 - smoothstep(seconds - parkAt, .18, 1.95);
    const pressure = state.parked ? 0 : ignition * coast * lerp(.58, 1.12, state.throttle);
    uniforms.elapsed.value = seconds;
    uniforms.pressure.value = pressure;
    const pulse = 1 + .037 * Math.sin(seconds * 17) + .026 * Math.sin(seconds * 31);
    plume.scale.set(Math.max(.06, pressure) * pulse, .72 + pressure * .31, .72 + pressure * .31);
    plume.visible = pressure > .018;
    const meter = pressure.toFixed(3);
    if (canvas.dataset.plasma !== meter) canvas.dataset.plasma = meter;
  };
}

export function createAmbience(
  model: THREE.Object3D,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  canvas: HTMLCanvasElement,
  lights: CabinLight[],
  render: () => void,
  plasmaEnabled = false,
) {
  const updatePlasma = plasmaEnabled ? plasmaExhaust(model, canvas) : undefined;
  const switches = makeControls(model, plasmaEnabled);
  const cover = model.getObjectByName('Loose aft service cover');
  const lampMesh = model.getObjectByName('Warm cabin lamp filaments') as THREE.Mesh<
    THREE.BufferGeometry, THREE.MeshStandardMaterial
  > | undefined;
  const updateDust = dustEffects(scene, plasmaEnabled);
  const updateFootDust = footDust(scene, camera, canvas);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const ray = new THREE.Raycaster();
  const cursor = new THREE.Vector2();
  const lab = __GAME__ ? scene.getObjectByName('Lab 7') : undefined;
  const basin = __GAME__ ? scene.getObjectByName('Basin coordinates') : undefined;
  const measureQuiet = __GAME__ && new URLSearchParams(location.search).has('measure');
  let journey: Voyage | undefined;
  let cabinet: THREE.Object3D | undefined;
  let quietAudio: ReturnType<typeof createQuietAudio> | undefined;
  const labPoint = __GAME__ ? new THREE.Vector3() : undefined;
  const born = performance.now();
  let stable = false;
  let lamps = true;
  let weather = 0;
  let progressing = false;
  let sound = false;
  let volume = 1;
  let sceneLevel = 1;
  let paused = false;
  let walking = false;
  let engineRunning = false;
  let engineRequest = 0;
  let droneFlying = false;
  let audio: ReturnType<typeof buildAudio> | undefined;
  let timer: number | undefined;
  let frame: number | undefined;
  let lastRender = -Infinity;
  let hatch = canvas.dataset.hatch;
  let lastMix = -Infinity;
  let observedFaults = '';
  let priorCruise: string | undefined;
  let gait: GaitState | undefined;
  let lastContact = -Infinity;
  let lastSwing = -Infinity;

  switches.lock(stable);
  switches.lamps(lamps);
  switches.headlights?.(false);
  if (__GAME__) switches.drive?.(walking);
  canvas.dataset.sound = 'off';
  canvas.dataset.audioState = 'off';

  const isCabin = (view: string | undefined) => (
    view === 'cockpit' || view === 'deck' || view === 'porthole' || view === 'hatch' || view === 'monitor' ||
    view === 'bunk' || view === 'service' || (__GAME__ && view === 'culture')
  );
  const transition = (view: string | undefined) => view === 'stairs' || view === 'outside';

  function renderInterval() {
    if (__GAME__ && sceneLevel < 1) return Infinity;
    const view = canvas.dataset.camera;
    if (canvas.dataset.gaitSampling === 'manual') return Infinity;
    if (!reduceMotion.matches && (isCabin(view) || transition(view) || weather > .03)) return 85;
    if (!reduceMotion.matches && canvas.dataset.arrived === 'true') return 170;
    return progressing ? 900 : Infinity;
  }

  function schedule() {
    if ((!__GAME__ || !paused) && !document.hidden && !gait?.moving && (Number.isFinite(renderInterval()) || sound) && timer === undefined && frame === undefined) {
      timer = window.setTimeout(timerTick, sound ? 105 : Math.max(105, renderInterval()));
    }
  }

  function timerTick() {
    timer = undefined;
    if (document.hidden || gait?.moving) return;
    // Run visual work in a browser frame, so the idle timer cannot queue
    // new GPU work while the browser is waiting to present the previous frame.
    if (performance.now() - lastRender >= renderInterval()) {
      frame = requestAnimationFrame(() => {
        frame = undefined;
        if (document.hidden || gait?.moving) return;
        if (performance.now() - lastRender >= renderInterval()) render();
        else update(false);
      });
    } else {
      // Keep the audio mix current even if movement supplies the frames or
      // the picture stays still under reduced motion.
      update(false);
    }
  }

  function signalling() {
    return sound && audio?.context.state === 'running';
  }

  function update(rendering = true) {
    if (rendering) lastRender = performance.now();
    const view = canvas.dataset.camera;
    const inside = isCabin(view);
    const outside = view === 'outside';
    const stairs = view === 'stairs';
    const now = performance.now();
    const t = (now - born) / 1000;
    const moving = !reduceMotion.matches && (inside || outside || stairs);
    const hatchState = canvas.dataset.hatch;
    const open = hatchState === 'open';
    const dust = clamp(Number(canvas.dataset.dust) || 0, 0, 1);
    const exposure = outside ? 1 : stairs ? clamp(Number(canvas.dataset.exposure) || 0, 0, 1)
      : open ? (view === 'hatch' ? .77 : .41) : .025;

    const phase = (t + 7.3) % 17;
    const dip = moving && lamps && inside ? (1 - smoothstep(Math.abs(phase - 7.5), .07, .42)) : 0;
    let contactDip = 0;
    if (plasmaEnabled && moving && lamps && inside && gait?.moving) {
      for (const plant of gait.contacts) {
        const strength = .45 + .55 * Math.abs(Math.sin(plant.id * 2.34));
        contactDip = Math.max(contactDip, strength * (1 - smoothstep(plant.age, .035, .16)));
      }
    }
    const blink = 1 - dip * (.12 + .05 * Math.sin(t * 49)) - contactDip * (.19 + .06 * Math.sin(t * 61));
    for (const { light, intensity } of lights) {
      light.intensity = lamps && (inside || open && (outside || stairs)) ? intensity * blink : 0;
    }
    if (lampMesh) lampMesh.material.emissiveIntensity = lamps ? 1.45 * blink : 0;
    if (cover && !cover.userData.open) cover.rotation.y = moving && inside
      ? (Math.sin(t * 32) + .36 * Math.sin(t * 45.7)) * (stable ? .0012 : .0044) : 0;
    const outdoor = outside || stairs && exposure > .72;
    const weatherVeil = weather * (inside ? (open ? .22 : .045) : .62);
    const grit = __GAME__ ? Number(canvas.dataset.graphicsDust) || 1 : 1;
    updateDust(camera, reduceMotion.matches ? 0 : t, Math.max(dust, weatherVeil),
      outdoor || !inside && weather > .13, weather, grit);

    const faults = __GAME__ ? canvas.dataset.faults ?? '' : '';
    const cruise = __GAME__ ? canvas.dataset.cruise : undefined;
    if (__GAME__ && inside && !paused && !document.hidden) {
      if (signalling()) {
        if (faults && faults !== observedFaults && faults.split(' ').some(id => !observedFaults.includes(id))) {
          audio?.faultChime?.();
        }
        if (priorCruise === 'held' && cruise === 'active') audio?.cruiseRelay?.();
      }
      observedFaults = faults;
    }
    if (__GAME__) priorCruise = cruise;
    if (audio && sound && audio.context.state === 'running' && !document.hidden && (!__GAME__ || !paused)) {
      if (hatchState !== hatch && (hatchState === 'opening' || hatchState === 'closing')) {
        audio.groan(.55, 560);
      }
      if (now - lastMix > 83 || hatchState !== hatch) {
        const x = Number(canvas.dataset.deckX) || 0;
        const z = Number(canvas.dataset.deckZ) || 0;
        const load = gait?.moving
          ? clamp(.6 + .24 * Math.cos(8 * Math.PI * gait.phase)
            + (gait.throttle - .29) * .45 + Math.max(0, gait.grade) * .95, 0, 1.25)
          : 0;
        const outsideMix = inside || stairs || outside ? exposure : .86;
        if (__GAME__ && journey && basin) {
          const situational = (quietAudio ??= audio.quiet!()).update(journey, basin, cabinet, outsideMix, inside);
          audio.localWeather!(situational.gust, situational.hush);
          if (measureQuiet) {
            canvas.dataset.quietAudio = situational.name ?? 'desert';
            canvas.dataset.quietLevel = situational.amount.toFixed(2);
            canvas.dataset.quietPan = situational.pan.toFixed(2);
          }
        }
        audio.mix(outsideMix, outside ? Math.hypot(x - 2.2, z) : 0, dust,
          stable, inside, load, weather, __GAME__ && faults.includes('throttle'));
        lastMix = now;
      }
    }
    if (__GAME__ && audio?.labLevel) {
      const haze = paused || !sound || document.hidden || audio.context.state !== 'running'
        ? 0 : Number(canvas.dataset.labHaze) || 0;
      if (haze > 0 && lab && labPoint && (outside || stairs)) {
        lab.worldToLocal(labPoint.copy(camera.position));
        const inBuilding = Math.abs(labPoint.x) < 9 && labPoint.z > -20.2 && labPoint.z < 11;
        audio.labLevel(haze * (document.getElementById('lab-video') ? .035 : inBuilding ? .4 : .22));
      } else audio.labLevel(haze * .105);
    }
    hatch = hatchState;
    audio?.dronePower(droneFlying && sound && !document.hidden ? (inside ? .55 : .79) : 0);
    schedule();
  }

  document.addEventListener('visibilitychange', () => {
    audio?.level(sound && !document.hidden, __GAME__ ? volume * sceneLevel : 1);
    if (document.hidden) {
      if (__GAME__) audio?.labLevel?.(0);
      audio?.dronePower(0);
      clearTimeout(timer);
      if (frame !== undefined) cancelAnimationFrame(frame);
      timer = undefined;
      frame = undefined;
    } else {
      render();
    }
  });
  reduceMotion.addEventListener('change', render);

  function startEngine(cold: boolean) {
    const request = ++engineRequest;
    if (!sound || !engineRunning) return;
    void audio?.startEngine(cold, () => request === engineRequest && sound && engineRunning)
      .catch((error: unknown) => console.warn('Walker diesel recording could not start.', error));
  }

  return {
    update,
    ...(__GAME__ ? {
      audioContext() { return audio?.context; },
      setJourney(ctx: Voyage) {
        journey = ctx;
        cabinet = model.getObjectByName('Field specimen cabinet');
      },
      fieldTap() {
        if (!paused && sound && !document.hidden && audio?.context.state === 'running') {
          audio.fieldTap?.(isCabin(canvas.dataset.camera));
        }
      },
      setDriving(on: boolean) {
        if (walking === on) return;
        walking = on;
        switches.drive?.(on);
        if (sound && !paused && !document.hidden && audio?.context.state === 'running') {
          audio.driveClick?.(on, isCabin(canvas.dataset.camera));
        }
      },
      setVolume(value: number) {
        volume = value;
        audio?.level(sound && !document.hidden, volume * sceneLevel);
      },
      setSceneLevel(value: number) {
        sceneLevel = value;
        audio?.level(sound && !document.hidden, volume * sceneLevel);
      },
      pause(value: boolean) {
        paused = value;
        if (paused) {
          audio?.labLevel?.(0);
          clearTimeout(timer);
          if (frame !== undefined) cancelAnimationFrame(frame);
          frame = timer = undefined;
        }
      },
    } : {}),
    grateSound(open: boolean, aft: boolean) {
      if (!sound || document.hidden || audio?.context.state !== 'running') return;
      audio.grate(open, aft, isCabin(canvas.dataset.camera));
    },
    droneSound(event: DroneSound) {
      droneFlying = event === 'release' || event === 'flight';
      const inside = isCabin(canvas.dataset.camera);
      if (!sound || document.hidden || audio?.context.state !== 'running') return;
      audio.dronePower(droneFlying ? (inside ? .55 : .79) : 0);
      if (event === 'release' || event === 'latch') audio.droneLatch(event === 'latch', inside);
    },
    setWeather(storm: number, flow: boolean) { weather = storm; progressing = flow; },
    setGait(state: GaitState, seconds = 0, parkAt = Infinity) {
      gait = state;
      updatePlasma?.(state, seconds, parkAt);
      updateFootDust(state);
      if (state.parked) {
        lastContact = -Infinity;
        lastSwing = -Infinity;
      } else if (state.moving) {
        const activeAudio = sound && !document.hidden && audio?.context.state === 'running' ? audio : undefined;
        const inside = isCabin(canvas.dataset.camera);
        if (state.swing && state.swing.id > lastSwing) {
          lastSwing = state.swing.id;
          if (state.swing.age < .57) activeAudio?.servo(state.swing, inside);
        }
        const previous = lastContact;
        for (const contact of state.contacts) {
          if (contact.id <= previous) continue;
          lastContact = Math.max(lastContact, contact.id);
          if (contact.age < .62) activeAudio?.footfall(contact, inside);
        }
      }
    },
    setStable(on: boolean) {
      stable = on;
      switches.lock(on);
      if (sound && !document.hidden && audio?.context.state === 'running') audio.lock(on, isCabin(canvas.dataset.camera));
    },
    setEngine(running: boolean) {
      engineRunning = running;
      if (running) startEngine(true);
      else {
        engineRequest++;
        audio?.stopEngine(.34);
      }
    },
    setLights(on: boolean) {
      lamps = on;
      switches.lamps(on);
    },
    setHeadlights(on: boolean) {
      switches.headlights?.(on);
    },
    setSound(on: boolean) {
      sound = on;
      canvas.dataset.sound = on ? 'on' : 'off';
      const request = ++engineRequest;
      if (!on) audio?.stopEngine(0);
      if (on && !audio) {
        try {
          audio = buildAudio(canvas);
          audio.context.addEventListener('statechange', () => {
            canvas.dataset.audioState = audio!.context.state;
          });
        } catch {
          sound = false;
          canvas.dataset.sound = 'off';
          canvas.dataset.audioState = 'unavailable';
          return;
        }
      }
      if (on && audio) {
        const context = audio.context;
        canvas.dataset.audioState = context.state;
        void context.resume().then(() => {
          if (!sound) return;
          if (request === engineRequest) startEngine(false);
          lastMix = -Infinity;
          update(false);
        }).catch(() => {
          sound = false;
          audio?.level(false);
          canvas.dataset.sound = 'off';
          canvas.dataset.audioState = 'unavailable';
        });
      }
      audio?.level(on && !document.hidden, __GAME__ ? volume * sceneLevel : 1);
      update(false);
    },
    hitSwitch(event: PointerEvent): Switch | null {
      if (canvas.dataset.camera !== 'cockpit') return null;
      const bounds = canvas.getBoundingClientRect();
      cursor.set((event.clientX - bounds.left) / bounds.width * 2 - 1,
        1 - (event.clientY - bounds.top) / bounds.height * 2);
      ray.setFromCamera(cursor, camera);
      return ray.intersectObjects(switches.targets, false)[0]?.object.userData.action ?? null;
    },
  };
}
