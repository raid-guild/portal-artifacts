import { dubDelay } from './graft-pulse';
import type { GraftFrame, GraftImpact } from './graft-drive';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function createGraftAudio() {
  let graph: ReturnType<typeof buildAudio> | undefined;
  let enabled = false;
  let released = false;
  let lastPhase: number | undefined;
  let nextRestingPulse = Infinity;
  let resting = false;

  function setEnabled(on: boolean) {
    if (released) return;
    enabled = on;
    if (on && !graph && window.AudioContext) {
      try {
        graph = buildAudio(new AudioContext());
      } catch {
        enabled = false;
      }
    }
    if (on) {
      lastPhase = undefined;
      resting = false;
      void graph?.context.resume().catch(() => {});
    } else {
      graph?.level(0);
    }
  }

  function update(frame: GraftFrame, paused: boolean, inside = false, surge = 0) {
    if (!graph) return;
    const running = enabled && !paused;
    graph.level(running ? .82 : 0);
    if (!running) {
      lastPhase = undefined;
      return;
    }
    const effort = clamp(frame.speed / 3.7, 0, 1);
    graph.motor(effort, frame.phase, inside, surge);
    if (__GAME__) {
      const wasResting = resting;
      resting = !inside && surge < .08 && frame.speed < .035;
      const now = graph.context.currentTime;
      if (resting && !wasResting) nextRestingPulse = now + .9;
      if (resting && now >= nextRestingPulse) {
        graph.heartbeat(.34);
        nextRestingPulse = now + 1.9 + .14 * Math.sin(now);
      }
    }
    if (!inside && surge < .08 && (!__GAME__ || !resting) && lastPhase !== undefined && frame.phase < lastPhase - .5) graph.heartbeat(effort);
    lastPhase = frame.phase;
    for (const [index, impact] of frame.impacts.entries()) {
      graph.landing(impact, effort, index * .014, inside, surge);
    }
  }

  function dispose() {
    if (released) return;
    released = true;
    enabled = false;
    graph?.level(0);
    void graph?.context.close().catch(() => {});
    graph = undefined;
  }

  return {
    setEnabled, update, dispose,
    pulseBeat(charge: number, surge: number, bpm: number, rate: number) {
      if (enabled) graph?.pulseBeat(charge, surge, bpm, rate);
    },
    accent(frenzy: boolean, charge: number, perfectSync = false) {
      if (enabled) graph?.accent(frenzy, charge, perfectSync);
    },
  };
}

function buildAudio(context: AudioContext) {
  const master = context.createGain();
  master.gain.value = 0;
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -20;
  limiter.knee.value = 15;
  limiter.ratio.value = 6;
  limiter.attack.value = .004;
  limiter.release.value = .235;
  master.connect(limiter).connect(context.destination);

  let seed = 91833;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const grit = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = grit.getChannelData(0);
  let brown = 0;
  for (let i = 0; i < samples.length; i++) {
    const grain = random() * 2 - 1;
    brown = .88 * brown + .12 * grain;
    samples[i] = grain * .53 + brown * .85;
  }

  const bass = context.createOscillator();
  bass.type = 'triangle';
  bass.frequency.value = 33;
  const torque = context.createOscillator();
  torque.type = 'sawtooth';
  torque.frequency.value = 46;
  const load = context.createGain();
  load.gain.value = .045;
  const cabinet = context.createBiquadFilter();
  cabinet.type = 'lowpass';
  cabinet.frequency.value = 159;
  cabinet.Q.value = .8;
  bass.connect(cabinet);
  const overtones = context.createGain();
  overtones.gain.value = .36;
  torque.connect(overtones).connect(cabinet);
  cabinet.connect(load).connect(master);
  bass.start();
  torque.start();

  const wind = context.createBufferSource();
  wind.buffer = grit;
  wind.loop = true;
  const gust = context.createBiquadFilter();
  gust.type = 'lowpass';
  gust.frequency.value = 260;
  const air = context.createGain();
  air.gain.value = .06;
  wind.connect(gust).connect(air).connect(master);
  wind.start();

  function voice(when: number, from: number, to: number, strength: number, hold: number,
    type: OscillatorType, output: AudioNode) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, when);
    oscillator.frequency.exponentialRampToValueAtTime(to, when + hold * .65);
    envelope.gain.setValueAtTime(.0001, when);
    envelope.gain.exponentialRampToValueAtTime(Math.max(.001, strength), when + .018);
    envelope.gain.exponentialRampToValueAtTime(.0001, when + hold);
    oscillator.connect(envelope).connect(output);
    oscillator.start(when);
    oscillator.stop(when + hold + .006);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
  }

  function noise(when: number, frequency: number, level: number, duration: number, output: AudioNode,
    type: BiquadFilterType = 'bandpass', q = .72) {
    const source = context.createBufferSource();
    source.buffer = grit;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, when);
    envelope.gain.linearRampToValueAtTime(level, when + .024);
    envelope.gain.exponentialRampToValueAtTime(.0001, when + duration);
    source.connect(filter).connect(envelope).connect(output);
    source.start(when, random() * (grit.duration - duration - .02));
    source.stop(when + duration + .008);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
  }

  function landing(impact: GraftImpact, effort: number, delay: number, inside: boolean, surge: number) {
    const when = context.currentTime + .010 + delay;
    const fore = impact.name.includes('Front');
    const pan = context.createStereoPanner();
    pan.pan.value = clamp(-impact.x / 11 + impact.z / 24, -.62, .62);
    pan.connect(master);
    const heft = (.68 + effort * .32 + surge * .21) * (inside ? .22 : 1);
    // The lower impact carries weight. The delayed grit and a brief ringing
    // harmonic describe the broad metal sole pivoting into the sand.
    voice(when, fore ? 83 : 74, fore ? 32 : 27, heft * .24, .34, 'triangle', pan);
    noise(when + .009, fore ? 425 : 360, heft * .75, .265, pan);
    if (!inside) noise(when + .035, 1550 + 380 * surge, heft * .31, .38, pan, 'highpass');
    noise(when + .105, fore ? 678 : 485, heft * .22, .39, pan, 'bandpass', 2.1);
    voice(when + .044, fore ? 211 : 183, fore ? 166 : 135, heft * .041, .13, 'triangle', pan);
    window.setTimeout(() => pan.disconnect(), 550);
  }

  function heartbeat(effort: number) {
    const now = context.currentTime + .02;
    voice(now, 64, 30, .16 * effort + .022, .25, 'sine', master);
    voice(now + .175, 53, 27, .115 * effort + .016, .19, 'sine', master);
    noise(now + .1, 530, .16 * effort, .22, master);
  }

  function pulseBeat(charge: number, surge: number, bpm: number, rate: number) {
    const t = context.currentTime + .012;
    const dub = t + dubDelay(bpm) / rate;
    const weight = 1 + .26 * charge + .12 * surge;
    // Long low chamber thump, then a tighter, higher valve closure.
    // The quiet harmonics keep the pair audible on small speakers.
    voice(t, 82, 36, .46 * weight, .245, 'triangle', master);
    voice(t + .012, 154, 83, .135 * weight, .16, 'sine', master);
    noise(t, 265, .32 * weight, .105, master, 'bandpass', 1.8);
    voice(dub, 108, 53, .34 * weight, .158, 'triangle', master);
    voice(dub + .004, 202, 116, .105 * weight, .113, 'sine', master);
    noise(dub, 405, .31 * weight, .085, master, 'bandpass', 2);
  }

  function accent(frenzy: boolean, charge: number, perfectSync = false) {
    const t = context.currentTime + .008;
    if (frenzy) {
      voice(t, 118, 32, .64, .48, 'triangle', master);
      voice(t + .04, 245, 78, .32, .7, 'sawtooth', master);
      noise(t + .28, 900, .69, .62, master, 'bandpass', 1.9);
      noise(t + .75, 590, .86, .95, master);
      if (perfectSync) {
        voice(t + .10, 66, 37, .34, .62, 'sine', master);
        voice(t + .21, 91, 44, .26, .63, 'triangle', master);
      }
    } else {
      voice(t, 132 + 75 * charge, 72 + 25 * charge, .27, .115, 'triangle', master);
      noise(t, 1010 + 370 * charge, .31, .096, master);
    }
  }

  return {
    context,
    level(value: number) {
      master.gain.setTargetAtTime(value, context.currentTime, .044);
    },
    motor(effort: number, phase: number, inside: boolean, surge: number) {
      const t = context.currentTime;
      const pulse = Math.sin(phase * Math.PI * 4);
      const breath = __GAME__ && effort < .06 ? .014 * (.5 + .5 * Math.sin(t * 1.88)) : 0;
      bass.frequency.setTargetAtTime(31 + effort * (14 + 2 * pulse) + surge * 11, t, .08);
      torque.frequency.setTargetAtTime(44 + effort * (19 - 3 * pulse) + surge * 17, t, .08);
      cabinet.frequency.setTargetAtTime(inside ? 119 : 153 + effort * 61 + 35 * surge, t, .14);
      load.gain.setTargetAtTime(inside ? .023 : .046 + effort * (.047 + pulse * .014) + surge * .04, t, .09);
      gust.frequency.setTargetAtTime(inside ? 205 : 260 + effort * (252 + 40 * pulse) + 220 * surge, t, .25);
      air.gain.setTargetAtTime(inside ? .028 : .105 + effort * .12 + surge * .09 + breath, t, .22);
    },
    landing,
    heartbeat,
    pulseBeat,
    accent,
  };
}
