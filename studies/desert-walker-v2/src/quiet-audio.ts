import { markPumpKnock } from './pump-layout';
import { MathUtils, Vector3, type Camera, type Object3D } from 'three';
import { fixedSites } from './chapter';
import { WRECK, type FieldLog } from './discovery';
import { groveAt, gustAt } from './quiet-between';
import { protectedSignal } from './quiet-radio';
import type { Voyage } from './voyage';

const { lerp, smoothstep } = MathUtils;
const tau = 2 * Math.PI;
const { ridge, pump, hollow, greenhouse, watchtower, lab, oasis } = fixedSites;
const sites = [
  { name: 'wreck', point: WRECK, range: 42, level: .065, tone: 620, spacing: 13 },
  { name: 'ridge', point: ridge, range: 39, level: .12, tone: 1160, spacing: 17 },
  { name: 'pump', point: pump, range: 49, level: .06, tone: 245, spacing: 14 },
  { name: 'hollow', point: hollow, range: 32, level: .20, tone: 280, spacing: 9 },
  { name: 'greenhouse', point: greenhouse, range: 41, level: .11, tone: 1830, spacing: 8 },
  { name: 'watchtower', point: watchtower, range: 40, level: .071, tone: 1030, spacing: 19 },
  { name: 'lab', point: lab, range: 68, level: .075, tone: 320, spacing: 22 },
  { name: 'oasis', point: oasis, range: 78, level: .24, tone: 730, spacing: 18 },
] as const;
type Sound = (typeof sites)[number]['name'] | 'night' | 'grove' | 'specimen' | 'settle';
type Point = { x: number; z: number };

export function strongestSite(x: number, z: number) {
  let index = -1;
  let weight = 0;
  for (let i = 0; i < sites.length; i++) {
    const { point, range } = sites[i];
    const distance = Math.hypot(point.x - x, point.z - z);
    const reach = 1 - smoothstep(distance, range * .23, range);
    if (reach > weight) {
      weight = reach;
      index = i;
    }
  }
  return { site: sites[index], weight };
}

export function discoveryHush(log: FieldLog | undefined, pose: Point) {
  if (!log || log.grafted) return 0;
  const surveyed = log.chapter?.surveyed;
  const near = (site: Point, end: number) => 1 - smoothstep(Math.hypot(site.x - pose.x, site.z - pose.z), end, end * 1.8);
  return Math.max(log.approachShown ? 0 : near(WRECK, 36), surveyed?.includes('lab') ? 0 : near(lab, 42),
    surveyed?.includes('oasis') ? 0 : near(oasis, 63)) * .75;
}

/** One noise bed and a small, lazily synthesized library of occasional local sounds. */
export function createQuietAudio(context: AudioContext, output: AudioNode, noise: AudioBufferSourceNode) {
  const cutoff = context.createBiquadFilter();
  cutoff.type = 'lowpass';
  const band = context.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = .8;
  const gain = context.createGain();
  gain.gain.value = 0;
  const bedPan = context.createStereoPanner();
  noise.connect(band).connect(cutoff).connect(gain).connect(bedPan).connect(output);

  const sounds = new Map<Sound, AudioBuffer>();
  const accent = context.createGain();
  accent.connect(output);
  const ear = new Vector3();
  const sourcePoint = new Vector3();
  let previousSite: Sound | undefined;
  let nextSite = 0, nextCabin = 0;
  let drive: Voyage['drive'] = 'parked';
  let settleAt = Infinity;
  let seed = 352636;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  function clip(sound: Sound) {
    const cached = sounds.get(sound);
    if (cached) return cached;
    const rate = 8000;
    const duration = sound === 'grove' ? 2.13 : sound === 'oasis' ? 2.96 : sound === 'settle' ? 1.18 : 1.6;
    const buffer = context.createBuffer(1, Math.ceil(duration * rate), rate);
    const samples = buffer.getChannelData(0);
    let soft = 0;
    let t = 0;
    const pulse = (start: number, decay: number) => t < start ? 0 : Math.exp(-(t - start) * decay) * Math.min(1, (t - start) * 175);
    const tone = (frequency: number) => Math.sin(t * frequency * tau);
    const strikes = () => pulse(.01, 11) + .5 * pulse(.23, 14) + .65 * pulse(.58, 10);
    for (let index = 0; index < samples.length; index++) {
      t = index / rate;
      const grain = random() * 2 - 1;
      soft += (grain - soft) * .19;
      let sample = 0;
      switch (sound) {
        case 'wreck': sample = strikes() * (.26 * tone(184) + .22 * tone(554) + .13 * tone(1109) + .32 * grain); break;
        case 'ridge': sample = (grain - soft) * .6 * Math.sin(t * 5.3) ** 5 * pulse(0, 1.8); break;
        case 'pump': sample = (pulse(.013, 6) + .67 * pulse(.37, 12)) * (.65 * tone(83) + .27 * tone(148) + .23 * soft); break;
        case 'hollow': sample = soft * (.97 + .34 * tone(28)) * (pulse(.18, 3.8) + pulse(.56, 4.3)); break;
        case 'greenhouse': sample = (.8 * pulse(.11, 31) + pulse(.62, 48) + .57 * pulse(1.19, 33)) *
          (.57 * tone(1010 + 65 * Math.sin(t * 20)) + .19 * grain); break;
        case 'watchtower': sample = strikes() * (.32 * tone(120) + .13 * tone(360) + .35 * grain); break;
        case 'lab': sample = (pulse(.019, 7) + .14 * pulse(.28, 9) + .085 * pulse(.52, 5)) *
          (.50 * tone(98) + .30 * tone(291) + .23 * tone(431) + .3 * soft); break;
        case 'oasis': sample = .47 * (tone(42 + 1.5 * Math.sin(t * 4)) + .24 * tone(84)) * Math.sin(Math.PI * t / buffer.duration) ** 2; break;
        case 'night': sample = (.6 * pulse(.1, 10) + pulse(.29, 14) + .42 * pulse(.74, 12)) * (.64 * tone(2200) + .22 * tone(2650)); break;
        case 'grove': {
          const age = t < .61 ? t : t < 1.26 ? t - .61 : t - 1.26;
          const pitch = t < .61 ? 1650 : t < 1.26 ? 2120 : 1710;
          const note = Math.sin(tau * age * (pitch + Math.sin(age * 19) * 240));
          sample = note * Math.max(0, 1 - Math.abs(age - .11) / .11) ** 2 * (.67 + .14 * grain);
          break;
        }
        case 'specimen': sample = strikes() * (.57 * tone(915) + .17 * tone(1764) + .26 * soft); break;
        case 'settle': sample = (pulse(.15, 6.6) + .28 * pulse(.7, 22)) * (.45 * tone(131 - 29 * t) + .26 * tone(303 - 52 * t) + .36 * soft); break;
      }
      samples[index] = sample * Math.min(1, index / 130, (samples.length - index - 1) / 160);
    }
    sounds.set(sound, buffer);
    return buffer;
  }

  function play(sound: Sound, level: number, pan: number, lowpass: number) {
    if (level < .006) return;
    const sample = context.createBufferSource();
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const panner = context.createStereoPanner();
    panner.pan.value = pan;
    const envelope = context.createGain();
    envelope.gain.value = level;
    sample.buffer = clip(sound);
    sample.playbackRate.value = .87 + random() * .30;
    sample.connect(filter).connect(envelope).connect(panner).connect(accent);
    sample.onended = () => {
      sample.disconnect();
      filter.disconnect();
      envelope.disconnect();
      panner.disconnect();
    };
    sample.start();
  }

  function position(point: Point, camera: Camera, basin: Object3D) {
    sourcePoint.set(point.x, 0, point.z);
    basin.localToWorld(sourcePoint);
    camera.worldToLocal(sourcePoint);
    return .88 * sourcePoint.x / Math.max(1, Math.hypot(sourcePoint.x, sourcePoint.z));
  }

  return {
    update(ctx: Voyage, basin: Object3D, cabinet: Object3D | undefined, exposure: number, inside: boolean) {
      const { camera, fieldLog, hour, storm, pose, time } = ctx;
      const now = context.currentTime;
      const protectedAudio = protectedSignal(ctx);
      const quiet = protectedAudio ? .08 : 1 - discoveryHush(fieldLog, pose);
      const night = 1 - smoothstep(hour, 4, 6) + smoothstep(hour, 19.5, 22.2);
      const space = lerp(.072, 1, exposure);
      basin.worldToLocal(ear.copy(camera.position));
      const { site, weight } = strongestSite(ear.x, ear.z);
      const grove = fieldLog && !fieldLog.grafted ? groveAt(fieldLog, ear.x, ear.z) * (1 - night * .8) : 0;
      const nearby = site && weight > .20 ? site : undefined;
      const name = grove > .26 ? 'grove' : nearby?.name ?? (night > .5 ? 'night' : undefined);
      const located = nearby && nearby.name === name;
      const amount = name === 'grove' ? grove : located ? weight : night;
      const pan = located ? position(nearby.point, camera, basin) : .22 * Math.sin(time * .28);
      const audible = quiet * (1 - storm * .85);
      const movement = name === 'oasis' ? .59 + .31 * Math.sin(time * 1.06) + .10 * Math.cos(time * .43)
        : .65 + .35 * Math.sin(time * (name === 'greenhouse' ? 13 : 3));
      const exposureLevel = (located ? nearby.level : name === 'grove' ? .09 : .035) * space;
      band.frequency.setTargetAtTime(name === 'grove' ? 1130 : located ? nearby.tone : 950, now, .22);
      cutoff.frequency.setTargetAtTime(lerp(420, 4200, exposure), now, .15);
      bedPan.pan.setTargetAtTime(pan, now, .19);
      gain.gain.setTargetAtTime(name ? exposureLevel * movement * amount * audible : 0, now, .25);
      accent.gain.setTargetAtTime(protectedAudio ? .05 : 1, now, .10);
      if (drive !== ctx.drive) {
        settleAt = ctx.drive === 'parked' ? now + .72 : Infinity;
        drive = ctx.drive;
      }
      if (name !== previousSite) {
        previousSite = name;
        nextSite = now + 1.4 + random() * 2.1;
      }
      if (!protectedAudio && name && now >= nextSite) {
        nextSite = now + (name === 'grove' ? 4 : nearby?.spacing ?? 27) * (.66 + random() * .9);
        if (name === 'pump') markPumpKnock(time);
        play(name, (name === 'grove' ? .41 : name === 'lab' ? .39 : .29) * space * amount * audible,
          pan, lerp(660, 4400, exposure));
      }
      if (!protectedAudio && inside && now >= settleAt) {
        settleAt = Infinity;
        play('settle', .27, -.45, 1050);
      }
      if (!protectedAudio && inside && cabinet && fieldLog?.samples?.includes('worm') && now >= nextCabin) {
        nextCabin = now + 8 + random() * 13;
        cabinet.getWorldPosition(sourcePoint);
        camera.worldToLocal(sourcePoint);
        const range = sourcePoint.length();
        play('specimen', .29 / (1 + range ** 2), sourcePoint.x * .65 / Math.max(.5, range), 2200);
      }
      return { gust: gustAt(time) * (1 - storm * .35), hush: 1 - quiet, name, amount, pan };
    },
  };
}
