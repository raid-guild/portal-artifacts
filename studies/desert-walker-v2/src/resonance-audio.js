/* Resonance sound synthesis. The audio graph is created on the first gesture. */
export function createResonanceAudio() {
  const floor = 0.0001;
  const modes = {
    cruise: { rotor: 43.65, bed: .042, color: 350, root: 293.665, intervals: [0, 2, 7, 9, 12], brightness: .8, space: .52 },
    repair: { rotor: 49, bed: .029, color: 510, root: 246.94, intervals: [0, 5, 7, 12], brightness: 1, space: .21 },
    healing: { rotor: 36.71, bed: .020, color: 205, root: 220, intervals: [0, 3, 7, 12], brightness: .24, space: .36 },
    harvest: { rotor: 46.25, bed: .032, color: 310, root: 261.63, intervals: [0, 3, 5, 10, 12], brightness: .51, space: .23 },
    research: { rotor: 55, bed: .023, color: 560, root: 329.63, intervals: [0, 4, 7, 11, 12], brightness: .72, space: .79 },
    propagation: { rotor: 41.20, bed: .031, color: 370, root: 261.63, intervals: [0, 4, 7, 9, 12], brightness: .33, space: .64 },
    graft: { rotor: 32.70, bed: .036, color: 255, root: 196, intervals: [0, 1, 6, 8, 12], brightness: .53, space: .43 },
  };
  const active = new Set();
  let context, output, hits, bed, bedFilter, lowRotor, brightRotor, wet, motorNoise;
  let verb, impulse, mode = "cruise", profile = modes.cruise;
  let noise, volume = .5, muted = false, paused = false, running = false, suspension;
  let lastPhase = -1, anticipationPlayed = false, lockPlayed = false;
  let lastBedUpdate = -Infinity, style = "";

  function smooth(parameter, value, time, duration = .02) {
    parameter.cancelScheduledValues(time);
    parameter.setTargetAtTime(value, time, duration);
  }

  function position(input, outputNode, pan) {
    const panner = context.createStereoPanner?.();
    if (!panner) {
      input.connect(outputNode);
      return input;
    }
    panner.pan.value = pan;
    input.connect(panner).connect(outputNode);
    return panner;
  }

  function makeNoise() {
    let seed = 6871;
    const sample = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 2147483648 - 1;
    };
    const length = Math.ceil(context.sampleRate * .81);
    noise = context.createBuffer(1, length, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = sample();

    const impulseLength = Math.ceil(context.sampleRate * .39);
    const response = context.createBuffer(2, impulseLength, context.sampleRate);
    for (let side = 0; side < 2; side++) {
      const channel = response.getChannelData(side);
      const delay = Math.round(context.sampleRate * (.017 + side * .006));
      let tail = 0;
      for (let i = delay; i < impulseLength; i++) {
        tail = tail * .49 + .51 * sample();
        channel[i] = tail * (1 - i / impulseLength) ** 4;
      }
      channel[delay] += .5;
      channel[delay * 3] += .16;
    }
    return response;
  }

  function initialize(Audio) {
    context = new Audio();
    output = context.createGain();
    output.gain.value = 0;
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 16;
    compressor.ratio.value = 6;
    compressor.attack.value = .003;
    compressor.release.value = .14;
    output.connect(compressor).connect(context.destination);

    hits = context.createGain();
    hits.connect(output);
    wet = context.createGain();
    wet.gain.value = .22;
    impulse = makeNoise();
    connectReverb();

    bed = context.createGain();
    bed.gain.value = floor;
    bedFilter = context.createBiquadFilter();
    bedFilter.type = "lowpass";
    bedFilter.frequency.value = 380;
    bedFilter.Q.value = .85;
    bedFilter.connect(bed).connect(output);

    lowRotor = context.createOscillator();
    lowRotor.frequency.value = 43.65;
    const lowGain = context.createGain();
    lowGain.gain.value = .55;
    lowRotor.connect(lowGain).connect(bedFilter);

    brightRotor = context.createOscillator();
    brightRotor.type = "triangle";
    brightRotor.frequency.value = 87.3;
    const bright = context.createGain();
    bright.gain.value = .16;
    brightRotor.connect(bright);
    position(bright, bedFilter, .18);

    motorNoise = context.createBufferSource();
    motorNoise.buffer = noise;
    motorNoise.loop = true;
    const rumbleFilter = context.createBiquadFilter();
    rumbleFilter.type = "bandpass";
    rumbleFilter.frequency.value = 186;
    rumbleFilter.Q.value = .5;
    const rumble = context.createGain();
    rumble.gain.value = .28;
    motorNoise.connect(rumbleFilter).connect(rumble);
    position(rumble, bedFilter, -.24);

    const vibrato = context.createOscillator();
    vibrato.frequency.value = .61;
    const depth = context.createGain();
    depth.gain.value = .85;
    vibrato.connect(depth).connect(brightRotor.frequency);
    const flutter = context.createOscillator();
    flutter.frequency.value = 8.9;
    const flutterDepth = context.createGain();
    flutterDepth.gain.value = .065;
    flutter.connect(flutterDepth).connect(rumble.gain);
    [lowRotor, brightRotor, motorNoise, vibrato, flutter].forEach(source => source.start());
  }

  function connectReverb() {
    if (verb) {
      wet.disconnect(verb);
      verb.disconnect();
    }
    verb = context.createConvolver();
    verb.buffer = impulse;
    wet.connect(verb).connect(hits);
  }

  function unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) initialize(Audio);
      if (!paused && context.state !== "running") {
        // The direct resume in the input handler also recovers after mobile interruptions.
        context.resume().catch(() => {});
      }
      smooth(output.gain, paused || muted ? 0 : .71 * volume, context.currentTime, .012);
    } catch {
      // Browsers can disable sound. The game remains playable.
    }
  }

  function envelope(gain, time, level, length, attack = .004) {
    gain.setValueAtTime(floor, time);
    gain.exponentialRampToValueAtTime(level, time + attack);
    gain.exponentialRampToValueAtTime(floor, time + length);
  }

  function playVoice(source, nodes, gain, time, length, pan, send) {
    const panner = position(gain, hits, pan);
    if (panner !== gain) nodes.push(panner);
    if (send) {
      const effect = context.createGain();
      effect.gain.value = send;
      panner.connect(effect).connect(wet);
      nodes.push(effect);
    }

    const voice = { source, gain };
    if (active.size >= 48) {
      const oldest = active.values().next().value;
      active.delete(oldest);
      releaseVoice(oldest);
    }
    active.add(voice);
    source.onended = () => {
      active.delete(voice);
      for (const node of nodes) node.disconnect();
    };
    source.start(time);
    source.stop(time + length + .025);
  }

  function releaseVoice(voice) {
    const now = context.currentTime;
    const volume = voice.gain.gain;
    if (typeof volume.cancelAndHoldAtTime === "function") {
      volume.cancelAndHoldAtTime(now);
    } else {
      volume.cancelScheduledValues(now);
    }
    volume.setTargetAtTime(0, now, .003);
    try { voice.source.stop(now + .015); } catch {}
  }

  function tone(time, length, hz, level, {
    type = "sine", end = hz, attack = .004, pan = 0, send = 0, fm = 0, ratio = 2.71
  } = {}) {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(hz, time);
    if (end !== hz) oscillator.frequency.exponentialRampToValueAtTime(end, time + length * .65);
    const gain = context.createGain();
    envelope(gain.gain, time, level, length, attack);
    oscillator.connect(gain);
    const nodes = [oscillator, gain];
    if (fm) {
      const modulator = context.createOscillator();
      modulator.frequency.value = hz * ratio;
      const depth = context.createGain();
      envelope(depth.gain, time, fm, length * .65, attack);
      modulator.connect(depth).connect(oscillator.frequency);
      modulator.start(time);
      modulator.stop(time + length);
      nodes.push(modulator, depth);
    }
    playVoice(oscillator, nodes, gain, time, length, pan, send);
  }

  function texture(time, length, hz, level, {
    end = hz, q = 1, attack = .004, pan = 0, send = 0, type = "bandpass"
  } = {}) {
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(hz, time);
    if (end !== hz) filter.frequency.exponentialRampToValueAtTime(end, time + length);
    filter.Q.value = q;
    const gain = context.createGain();
    envelope(gain.gain, time, level, length, attack);
    source.connect(filter).connect(gain);
    playVoice(source, [source, filter, gain], gain, time, length, pan, send);
  }

  function heartbeat(time, strength, tense) {
    // A short midrange resonance follows the fundamental on each hit so the
    // pair stays audible on phone speakers.
    const separation = tense ? .115 : .148;
    const fundamental = tense ? 49 : 55;
    tone(time, .15, fundamental * 1.26, strength, { end: fundamental, attack: .009 });
    tone(time, .102, 218, strength * .53, { end: 158, type: "triangle", attack: .008 });
    texture(time, .075, 310, strength * .50, { end: 176, q: .60, attack: .008 });
    tone(time + separation, .114, fundamental * 1.39, strength * .83,
      { end: fundamental * 1.10, attack: .007 });
    tone(time + separation, .084, 271, strength * .39,
      { end: 184, type: "triangle", attack: .006 });
    texture(time + separation, .064, 382, strength * .39, { end: 208, q: .62 });
  }

  function beat(time, lock) {
    switch (mode) {
      case "repair":
        if (lock) {
          tone(time, .073, 620, .08, { end: 236, fm: 120 });
          texture(time, .056, 2420, .17, { end: 870, q: 2 });
        } else {
          texture(time, .072, 920, .10, { end: 2800, q: 2, pan: -.26 });
        }
        return;
      case "healing":
      case "graft":
        if (lock) heartbeat(time, mode === "graft" ? .24 : .20, mode === "graft");
        else texture(time, .10, 580, .038, { end: 272, q: .8, attack: .028, send: .10 });
        return;
      case "harvest":
        if (lock) {
          tone(time, .139, 136, .17, { end: 67, type: "triangle" });
          texture(time, .14, 1660, .20, { end: 275, q: 1.5 });
        } else {
          texture(time, .113, 330, .085, { end: 2400, attack: .093, q: 1.4, pan: -.2 });
        }
        return;
      case "research":
        tone(time, lock ? .18 : .083, lock ? 1318.51 : 659.25, lock ? .12 : .061,
          { fm: lock ? 135 : 45, ratio: 2, pan: lock ? .09 : -.23, send: .43 });
        return;
      case "propagation":
        tone(time, lock ? .20 : .10, lock ? 523.25 : 392, lock ? .12 : .065,
          { type: "triangle", attack: .011, pan: lock ? .18 : -.24, send: .56 });
        if (lock) texture(time, .15, 1680, .071, { end: 910, q: .6, attack: .017, send: .28 });
        return;
    }
    if (lock) {
      // The lock marker is a brief relay and a high harmonic with no sustained pitch.
      texture(time, .045, 2600, .11, { end: 1450, q: 1.3, pan: .12 });
      tone(time, .065, 1046.5, .062, { fm: 370, send: .12 });
    } else {
      tone(time, .074, 733, .036, { end: 871, fm: 210, pan: -.19, send: .2 });
      texture(time, .028, 4200, .027, { q: 1.7, pan: -.22 });
    }
  }

  function success(time, perfect, chain) {
    const { root, intervals, brightness, space } = profile;
    const step = intervals[Math.max(0, Math.min(intervals.length - 1, chain - 1))];
    const note = root * 2 ** (step / 12);
    const organic = mode === "healing" || mode === "graft";
    if (!organic) {
      tone(time, perfect ? .23 : .17, 102 + brightness * 29, perfect ? .31 : .20,
        { end: 70 - brightness * 18, attack: .004 });
    }
    texture(time, .095, 640 + brightness * (perfect ? 3200 : 1750), perfect ? .19 : .12,
      { end: 410 + brightness * 690, q: .63, send: space * .55, pan: -.22 });
    tone(time + .009, .36, note, perfect ? .23 : .17,
      { fm: (perfect ? 500 : 225) * brightness, ratio: 2.003, pan: -.15, send: space });
    tone(time + .028, .29, note * 2, perfect ? .12 : .065,
      { fm: 290 * brightness, ratio: 1.503, pan: .25, send: space * .80 });
    if (perfect && chain === 3) {
      tone(time + .09, .4, root, .19, { end: root * 2, attack: .016, send: space });
    }
    if (perfect) {
      tone(time + .046, .33, note * 1.5, .13,
        { fm: 255 * brightness, pan: .34, send: space });
      tone(time + .094, .27, note * 3, .061,
        { fm: 430 * brightness, pan: -.47, send: space });
      texture(time + .025, .15, 990 + brightness * 5000, .055,
        { end: 530 + brightness * 2750, q: 2, pan: .58, send: space });
    }
  }

  function discharge(time) {
    texture(time, .14, 560, .24, { end: 6800, q: 2, attack: .106, send: .4 });
    tone(time, .15, 82, .13, { end: 176, attack: .1, fm: 200 });
    const impact = time + .12;
    tone(impact, .67, 149, .49, { end: 43.65, attack: .008 });
    texture(impact, .41, 6800, .36, { end: 310, q: .75, send: .64 });
    texture(impact + .012, .29, 4200, .15, { end: 740, pan: -.74, send: .6 });
    texture(impact + .026, .25, 6600, .16, { end: 1340, pan: .74, send: .6 });
    const notes = [1, 1.5, 2, 2.4, 3, 4].map(ratio => profile.root * ratio);
    notes.forEach((hz, index) => {
      tone(impact + index * .049, .31, hz, .14 - index * .013, {
        fm: 420, ratio: 2.01, pan: (index % 2 ? 1 : -1) * .56, send: .83
      });
    });
    tone(impact + .26, .36, 146.832, .20, {
      type: "triangle", end: 146.83, attack: .023, fm: 95, send: .54
    });
    tone(impact + .34, .31, 1760, .074, { fm: 500, pan: .46, send: .8 });
  }

  function perfectSync(time) {
    // A short climb gives way to a single wide, pitched impact and ringing
    // chord. The ordinary discharge uses a slower arpeggio.
    const { root, brightness, space } = profile;
    texture(time, .166, 470, .37, { end: 4620, q: 1.1, attack: .153, send: .31 });
    for (const [index, ratio] of [1, 1.5, 2, 3].entries()) {
      tone(time + index * .031, .114, root * ratio, .15,
        { fm: 105 + brightness * 180, pan: index % 2 ? .35 : -.35, send: .26 });
    }
    const impact = time + .182;
    tone(impact, .69, 89, .58, { end: 43, attack: .007 });
    tone(impact, .21, 208, .30, { end: 74, type: "triangle", attack: .005 });
    texture(impact, .44, 6500, .34, { end: 650, q: .63, send: .7 });
    for (const [index, ratio] of [1, 1.5, 2, 2.5, 3, 4].entries()) {
      tone(impact + index * .006, .46 + .037 * index, root * ratio, .17 - index * .015, {
        type: index < 2 ? "triangle" : "sine", attack: .009,
        fm: brightness * (140 + index * 36), ratio: 2,
        pan: (index % 2 ? 1 : -1) * (.2 + index * .10), send: .34 + space * .59
      });
    }
    for (const [index, ratio] of [3, 4, 5, 6].entries()) {
      tone(impact + .16 + index * .049, .31, root * ratio, .065,
        { fm: brightness * 235, pan: index % 2 ? -.76 : .76, send: .65 });
    }
  }

  function cue(kind, chain = 0) {
    if (!context || paused || muted) return;
    const time = context.currentTime + .009;
    switch (kind) {
      case "start":
        tone(time, .20, profile.rotor * 2.3, .24, { end: profile.rotor * 1.26, fm: 215 * profile.brightness });
        texture(time, .086, 630 + 800 * profile.brightness, .15, { end: 540, q: 1.12, pan: -.14 });
        tone(time + .06, .31, profile.root, .13, { fm: 300 * profile.brightness, pan: -.3, send: profile.space });
        tone(time + .12, .35, profile.root * 1.5, .115, { fm: 215 * profile.brightness, pan: .34, send: profile.space });
        break;
      case "perfect":
      case "good":
        success(time, kind === "perfect", chain);
        break;
      case "miss":
        tone(time, .15, 151, .17, { type: "triangle", end: 69, pan: -.14 });
        texture(time, .09, 1800, .16, { end: 600, q: 1.7, pan: .18 });
        break;
      case "discharge":
        discharge(time);
        break;
      case "sync":
        perfectSync(time);
        break;
      case "ready":
      case "tick":
        beat(time, kind === "tick");
        break;
    }
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (!output) return;
    smooth(output.gain, muted || paused ? 0 : .71 * volume, context.currentTime, .009);
    if (muted) {
      for (const voice of active) releaseVoice(voice);
      connectReverb();
    }
  }

  function setVolume(value) {
    volume = Math.max(0, Math.min(1, value));
    if (output) smooth(output.gain, muted || paused ? 0 : .71 * volume, context.currentTime, .02);
  }

  function setMode(id) {
    mode = Object.hasOwn(modes, id) ? id : "cruise";
    profile = modes[mode];
    lastPhase = -1;
    anticipationPlayed = lockPlayed = running = false;
    lastBedUpdate = -Infinity;
    if (!context) return;
    for (const voice of active) releaseVoice(voice);
    connectReverb();
    const now = context.currentTime;
    smooth(bed.gain, .009, now, .025);
    smooth(lowRotor.frequency, profile.rotor, now, .035);
    smooth(brightRotor.frequency, 2 * profile.rotor, now, .035);
  }

  function setPaused(value) {
    paused = Boolean(value);
    clearTimeout(suspension);
    if (!output) return;
    smooth(output.gain, muted || paused ? 0 : .71 * volume, context.currentTime, .009);
    if (paused) {
      // Let the mix reach silence, then freeze the audio clock and the ambient voices.
      suspension = setTimeout(() => {
        if (paused && context.state === "running") context.suspend().catch(() => {});
      }, 72);
      // Clear scheduled hit tails and any predicted beat while pausing.
      for (const voice of active) releaseVoice(voice);
      connectReverb();
      anticipationPlayed = true;
      lockPlayed = lastPhase >= .5;
    } else {
      context.resume().catch(() => {});
    }
  }

  function update(state) {
    if (!context || paused || !output) return;
    const { phase, period, charge, chain } = state;
    const now = context.currentTime;
    if (!state.running || !running || phase < lastPhase) {
      anticipationPlayed = lockPlayed = false;
    }
    lastPhase = phase;
    running = !!state.running;

    const nextStyle = running ? "active" : "quiet";
    if (nextStyle !== style || now - lastBedUpdate > .065) {
      style = nextStyle;
      lastBedUpdate = now;
      const rotor = profile.rotor + charge * (mode === "graft" || mode === "cruise" ? 3 : 1);
      smooth(bed.gain, running ? profile.bed + charge * .024 : profile.bed * .25, now, .09);
      smooth(bedFilter.frequency, running ? profile.color + 350 * charge : profile.color * .7, now, .11);
      smooth(lowRotor.frequency, rotor, now, .12);
      smooth(brightRotor.frequency, rotor * 2 + Math.min(chain, 10) * .09, now, .12);
    }

    if (!running) return;
    const lock = (.5 - phase) * period;
    const before = lock - .115;
    if (!anticipationPlayed && before < .025) {
      anticipationPlayed = true;
      if (!muted && before > -.065) beat(now + Math.max(.004, before), false);
    }
    if (!lockPlayed && lock < .025) {
      lockPlayed = true;
      if (!muted && lock > -.065) beat(now + Math.max(.004, lock), true);
    }
  }

  function dispose() {
    clearTimeout(suspension);
    const closing = context;
    context = output = undefined;
    active.clear();
    if (closing && closing.state !== "closed") closing.close().catch(() => {});
  }

  return { unlock, setMode, setMuted, setVolume, setPaused, cue, update, dispose };
}
