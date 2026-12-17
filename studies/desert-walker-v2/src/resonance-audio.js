/* Resonance sound synthesis. The audio graph is created on the first gesture. */
export function createResonanceAudio() {
  const floor = 0.0001;
  const scale = [0, 2, 3, 7, 9, 12, 14, 15, 19];
  const active = new Set();
  let context, output, hits, bed, bedFilter, lowRotor, brightRotor, wet, motorNoise;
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
    const verb = context.createConvolver();
    verb.buffer = makeNoise();
    wet.connect(verb).connect(hits);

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
      try {
        oldest.gain.gain.cancelScheduledValues(context.currentTime);
        oldest.gain.gain.setTargetAtTime(floor, context.currentTime, .004);
        oldest.source.stop(context.currentTime + .02);
      } catch {}
    }
    active.add(voice);
    source.onended = () => {
      active.delete(voice);
      for (const node of nodes) node.disconnect();
    };
    source.start(time);
    source.stop(time + length + .025);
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

  function beat(time, lock) {
    if (lock) {
      // The lock marker is a brief relay and a high harmonic with no sustained pitch.
      texture(time, .045, 2600, .075, { end: 1450, q: 1.3, pan: .12 });
      tone(time, .065, 1046.5, .028, { fm: 370, send: .12 });
    } else {
      tone(time, .074, 733, .036, { end: 871, fm: 210, pan: -.19, send: .2 });
      texture(time, .028, 4200, .027, { q: 1.7, pan: -.22 });
    }
  }

  function success(time, perfect, chain) {
    const step = scale[Math.max(0, Math.min(scale.length - 1, (chain || 1) - 1))];
    const note = 293.665 * 2 ** (step / 12);
    tone(time, perfect ? .23 : .17, perfect ? 131 : 102, perfect ? .38 : .24,
      { end: perfect ? 51 : 65, attack: .003 });
    texture(time, .095, perfect ? 3850 : 1950, perfect ? .24 : .14,
      { end: 1100, q: .6, send: .32, pan: -.26 });
    tone(time + .009, .36, note, perfect ? .23 : .17,
      { fm: perfect ? 490 : 220, ratio: 2.003, pan: -.15, send: .58 });
    tone(time + .028, .29, note * 2, perfect ? .12 : .065,
      { fm: 290, ratio: 1.503, pan: .25, send: .4 });
    if (perfect) {
      tone(time + .046, .33, note * 1.5, .13,
        { fm: 255, pan: .34, send: .83 });
      tone(time + .094, .27, note * 3, .061,
        { fm: 430, pan: -.47, send: .77 });
      texture(time + .025, .15, 6420, .069, { end: 3190, q: 2, pan: .58, send: .56 });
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
    const notes = [293.665, 440, 587.33, 698.46, 880, 1174.66];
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

  function cue(kind, chain = 0) {
    if (!context || paused || muted) return;
    const time = context.currentTime + .009;
    switch (kind) {
      case "start":
        tone(time, .20, 103, .24, { end: 54, fm: 215 });
        texture(time, .086, 1420, .18, { end: 740, q: 1.12, pan: -.14 });
        tone(time + .06, .31, 293.665, .13, { fm: 300, pan: -.3, send: .53 });
        tone(time + .12, .35, 440, .115, { fm: 215, pan: .34, send: .66 });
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
      case "ready":
      case "tick":
        beat(time, kind === "tick");
        break;
    }
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (output) smooth(output.gain, muted || paused ? 0 : .71 * volume, context.currentTime, .009);
  }

  function setVolume(value) {
    volume = Math.max(0, Math.min(1, value));
    if (output) smooth(output.gain, muted || paused ? 0 : .71 * volume, context.currentTime, .02);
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
      for (const voice of active) {
        voice.gain.gain.cancelScheduledValues(context.currentTime);
        voice.gain.gain.setTargetAtTime(floor, context.currentTime, .01);
        try { voice.source.stop(context.currentTime + .056); } catch {}
      }
      anticipationPlayed = lastPhase >= .5 - .115;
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
      smooth(bed.gain, running ? .042 + charge * .025 : .012, now, .09);
      smooth(bedFilter.frequency, running ? 350 + 350 * charge : 260, now, .11);
      smooth(lowRotor.frequency, 43.65 + charge * 3, now, .12);
      smooth(brightRotor.frequency, (43.65 + charge * 3) * 2 + Math.min(chain, 10) * .09, now, .12);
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

  return { unlock, setMuted, setVolume, setPaused, cue, update, dispose };
}
