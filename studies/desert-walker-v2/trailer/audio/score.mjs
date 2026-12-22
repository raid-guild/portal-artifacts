/** Original score for the 82-second trailer. All sources are synthesized. */
const tau = Math.PI * 2;
const hz = note => 440 * 2 ** ((note - 69) / 12);
const clamp = x => Math.min(1, Math.max(0, x));
const ease = x => { const y = clamp(x); return y * y * (3 - 2 * y); };

export function composeScore(rate, frames, montageBeats) {
  const out = new Float32Array(frames * 2);
  let seed = 103195;
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };

  function line(start, length, pan, gain, voice) {
    const first = Math.round(start * rate);
    const count = Math.min(frames - first, Math.round(length * rate));
    const left = gain * Math.sqrt((1 - pan) / 2);
    const right = gain * Math.sqrt((1 + pan) / 2);
    for (let i = 0; i < count; i++) {
      const sample = voice(i / rate, i);
      const frame = (first + i) * 2;
      out[frame] += sample * left;
      out[frame + 1] += sample * right;
    }
  }

  function guitar(at, note, length, gain, pan, bend, overdrive = 0) {
    // Pick-position filtering removes high string modes. A fractional delay
    // moves the pitch continuously through each pull and vibrato.
    const period = rate / hz(note);
    const buffer = new Float64Array(4096);
    let excitation = 0;
    let loop = 0;
    let body = 0;
    let speaker = 0;
    const pick = Math.floor(period * (.29 + noise() * .055));
    for (let i = 0; i < Math.ceil(period * 1.012); i++) {
      excitation += .68 * (noise() - excitation);
      buffer[(4096 + i - Math.ceil(period * 1.012)) % 4096] = excitation;
    }

    line(at, length, pan, gain, (t, i) => {
      const ring = 4096;
      const position = i % ring;
      const pitch = bend * Math.exp(-t * 4.5) + 7.5 * Math.sin(tau * 4.05 * t) * ease((t - .22) / .38);
      const offset = period * 2 ** (-pitch / 1200);
      const from = (position + ring - offset) % ring;
      const base = Math.floor(from);
      const raw = buffer[base] + (buffer[(base + 1) % ring] - buffer[base]) * (from - base);
      const opposite = buffer[(base + ring - pick) % ring];
      loop += (.78 - .10 * ease(t / 2)) * (raw - loop);
      buffer[position] = loop * .9994;
      body += .027 * (raw - body);
      const string = 1.20 * (raw - .49 * opposite) + .16 * body;
      const picked = .05 * noise() * Math.exp(-t * 180);
      const saturated = Math.tanh((string + picked) * (1.2 + 4.8 * overdrive));
      speaker += (.35 - .17 * overdrive) * (saturated - speaker);
      return speaker * ease(t / .007) * ease((length - t) / .38) * Math.exp(-t * .19);
    });
  }

  function echoedGuitar(at, note, length, gain, pan, bend = -14, grit = 0) {
    guitar(at, note, length, gain, pan, bend, grit);
    guitar(at + .247, note, Math.max(.22, length - .247), gain * .23, -pan, bend - 3.2, grit);
    if (length > 1) guitar(at + .518, note, length - .518, gain * .13, pan * .65, bend + 4, grit);
  }

  function bow(at, end, note, gain, pan, attack, grit = 0) {
    const f = hz(note);
    let grain = 0;
    const length = end - at;
    line(at, length, pan, gain, t => {
      const ph = tau * f * t + .3 * Math.sin(tau * 4.24 * t + note) * ease((t - .6) / 2);
      const twin = tau * f * 1.0017 * t - .35 * Math.sin(tau * 3.9 * t);
      grain += .019 * (noise() - grain);
      const pressure = .86 + .105 * Math.sin(t * 1.59 + note) + .045 * Math.sin(t * 5.71);
      const pitch = .61 * Math.sin(ph) + .26 * Math.sin(2 * twin) + .17 * Math.sin(3 * ph)
        + .11 * Math.sin(4 * twin) + .048 * Math.sin(6 * twin);
      const shape = ease(t / attack) * ease((length - t) / Math.min(1.8, length * .21));
      return shape * pressure * Math.tanh((1 + 2.6 * grit) * pitch + (.3 + grit * .87) * grain);
    });
  }

  function synth(at, length, note, gain, pan, drive, attack = .045) {
    // A drifting dual oscillator through a resonant four-pole low-pass.
    const f = hz(note);
    const partials = Math.min(16, Math.floor(4000 / f));
    const poles = [0, 0, 0, 0];
    let phase = noise() * tau;
    let drift = phase + .57;
    line(at, length, pan, gain, t => {
      phase += tau * f * (1 + .003 * Math.sin(t * 4.2)) / rate;
      drift += tau * f * (1.004 + .0012 * Math.sin(t * 3.68)) / rate;
      const edge = Math.exp(-t * 5.6);
      let osc = .68 * Math.sin(phase);
      for (let n = 1; n <= partials; n++) {
        osc += ((n % 2 ? .37 : .16) * Math.sin(phase * n) + .19 * Math.sin(drift * n)) / n;
      }
      const cutoff = 220 + drive * 1100 + edge * (540 + drive * 1550);
      const coefficient = 1 - Math.exp(-tau * cutoff / rate);
      let input = Math.tanh(osc * (1.11 + drive * .7) - (.49 + drive * .17) * poles[3]);
      for (let pole = 0; pole < 4; pole++) {
        poles[pole] += coefficient * (input - poles[pole]);
        input = poles[pole];
      }
      const envelope = ease(t / attack) * ease((length - t) / Math.min(.28, length / 3));
      return envelope * (.68 + edge * .32) * poles[3];
    });
  }

  function pulse(at, pan, strength, metal = false) {
    let band = 0;
    line(at, metal ? .33 : .47, pan, strength, t => {
      band += .23 * (noise() - band);
      const fall = Math.exp(-t * (metal ? 24 : 10.5));
      if (metal) return fall * ease(t / .004) * (.48 * band + .21 * Math.sin(tau * 157 * t) + .12 * Math.sin(tau * 519 * t));
      const phase = tau * (41 * t + .8 * (1 - Math.exp(-t * 32)));
      return ease(t / .012) * (.64 * Math.sin(phase) * fall + .2 * band * Math.exp(-t * 23));
    });
  }

  // D, F, E, A. The small fall in the middle becomes the warning signal.
  const opening = [
    [1.22, 50, 3.1, .20, -.23], [2.79, 53, 2.5, .17, -.10],
    [4.05, 52, 2.1, .15, .03], [5.28, 45, 3.8, .10, .17],
    [10.87, 57, 3.15, .14, -.24], [13.10, 53, 2.1, .19, -.13],
    [15.12, 52, 2.45, .15, -.17], [16.83, 50, 3.1, .18, .20],
    [21.10, 45, 3.11, .17, -.31], [22.32, 50, 2.4, .21, .08],
    [23.57, 53, 2.6, .21, -.20], [24.88, 52, 3.55, .18, .20],
    [28.6, 57, 3.2, .20, -.09], [30.32, 53, 2.4, .21, .14],
    [31.65, 52, 2.4, .18, -.13], [33.2, 48, 2.60, .21, .21],
    [34.84, 50, 3.22, .17, -.11], [38.55, 57, 2.6, .14, -.19],
    [39.53, 63, 2.7, .105, .19], [40.91, 60, 3.96, .10, -.08],
  ];
  for (const [at, note, length, gain, pan] of opening) {
    synth(at, length, note, gain * 1.37, pan, .16, .17);
    synth(at + .296, length - .296, note, gain * .32, -pan - .27, .07, .22);
    if (at < 6 || (at > 28 && at < 34)) echoedGuitar(at, note, length, gain * .28, pan);
  }

  // Long tones fill in only after the first string phrase has room to decay.
  const chords = [
    [3.3, 21.1, 38, .112, -.25, 5], [7.3, 21.1, 45, .071, .43, 5.6],
    [12.4, 21.1, 57, .037, -.42, 3.5], [18.4, 34, 34, .115, -.26, 3.5],
    [20, 33.2, 46, .075, .45, 4.3], [23.1, 34, 53, .067, -.41, 2.9],
    [29.5, 44.95, 43, .111, .12, 4], [31.2, 44.99, 50, .081, -.44, 3.64],
    [33.6, 44.85, 55, .046, .57, 4], [37.5, 44.95, 63, .046, -.29, 4.5],
  ];
  for (const note of chords) bow(...note);
  for (let i = 0; i < 17; i++) {
    const at = 22.09 + i * 1.333;
    synth(at, .47, i < 8 ? 34 : 31, .17 + i * .002, .02, .17);
    if (i > 5) {
      synth(at + .33, .32, i % 2 === 0 ? 62 : 57, .076 + i * .0037, -.39, .24, .022);
      synth(at + .66, .32, i % 2 === 0 ? 65 : 64, .070 + i * .0032, .36, .27, .022);
    }
    pulse(at, i % 2 === 0 ? .12 : -.12, .165 + i * .0025);
    pulse(at + (i % 3 === 0 ? .385 : .665), i % 2 === 0 ? -.32 : .31, .045 + i * .002, true);
  }

  // A fully clear floor during the smoke advisory and steering decision.
  bow(52, 70.612, 26, .157, -.12, 4);
  bow(53.3, 70.616, 39, .083, .49, 4.5, .4);
  bow(56.4, 70.617, 50, .082, -.54, 3.75, .59);
  bow(60.55, 70.619, 63, .060, .41, 5, .7);
  bow(64.95, 70.622, 69, .076, -.49, 4.15, .95);
  bow(67.22, 70.624, 76, .048, .49, 1.8, 1);
  for (const note of [
    [55.4, 50, 2.3, .18, -.26, -23, .25], [57.32, 53, 2.55, .22, -.10, -28, .41],
    [58.56, 52, 1.98, .217, .18, -16, .49], [59.68, 45, 1.8, .19, .27, -39, .42],
    [61.24, 50, 1.68, .21, -.32, -36, .55], [62.75, 53, 1.50, .25, .21, -46, .66],
    [64.04, 52, 1.32, .24, -.22, -21, .70], [65.45, 57, 1.32, .25, .27, -33, .84],
    [66.7, 62, .92, .24, -.27, -26, .88], [67.63, 65, .8, .25, .24, -17, .94],
    [68.41, 64, .77, .22, -.17, -32, 1], [69.08, 69, 1.35, .29, .16, -48, 1],
  ]) {
    const [at, midi, length, gain, pan, bend, grit] = note;
    synth(at, length, midi, gain * 1.08, pan, grit, .055);
    synth(at + .174, length - .174, midi + 12, gain * .35, -pan - .21, grit * .86, .034);
    if (grit < .7) echoedGuitar(at, midi, length, gain * .23, pan, bend, grit);
  }

  for (let t = montageBeats?.[0] ?? 54.95, i = 0; t < 70.31; i++) {
    const energy = (t - 54.95) / 15.36;
    synth(t, .39 - energy * .14, i % 4 === 3 ? 27 : 26, .18 + energy * .145, .015, .22 + energy * .52, .018);
    if (energy > .21) {
      synth(t + .137, .245, i % 3 === 2 ? 63 : 62, .086 + energy * .045, -.48, .16 + energy * .66, .012);
      synth(t + .221, .205, i % 3 === 1 ? 69 : 65, .077 + energy * .061, .53, .21 + energy * .57, .012);
    }
    if (!montageBeats) {
      pulse(t, i % 2 ? -.16 : .20, .11 + energy * .20);
      if (i % 2 || energy > .74) pulse(t + .133, i % 2 ? -.42 : .39, .096 + energy * .065, true);
    }
    t = montageBeats ? montageBeats[i + 1] ?? 70.31 : t + 1.29 - .91 * energy;
  }

  // The standalone score remains silent here. The picture mix carries the heart.
  bow(72.005, 81.995, 38, .099, -.22, 2.8);
  bow(72.15, 81.996, 45, .079, .49, 2.8);
  bow(72.6, 81.994, 52, .053, -.51, 3.1);
  bow(73.13, 81.991, 57, .044, .35, 3.5);
  for (const note of [
    [72.25, 50, 3.7, .22, -.20], [73.87, 53, 3.6, .20, .03],
    [75.64, 52, 3.5, .19, -.11], [76.07, 45, 4.8, .16, .25],
    [78.05, 50, 3.95, .12, -.16],
  ]) {
    const [at, midi, length, gain, pan] = note;
    synth(at, length, midi, gain * 1.1, pan, .13, .25);
    echoedGuitar(at, midi, length, gain * .33, pan);
  }
  // The score has exact cut points even as voice tails cross their markers.
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const level = t < 45 ? ease((45 - t) / .16)
      : t < 52 ? 0 : t < 70.625 ? ease((70.625 - t) / .085) : t < 72 ? 0 : ease((82 - t) / .32);
    out[2 * i] *= level;
    out[2 * i + 1] *= level;
  }
  return out;
}
