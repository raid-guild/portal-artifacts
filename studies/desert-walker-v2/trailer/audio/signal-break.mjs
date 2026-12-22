import {readFileSync, writeFileSync} from 'node:fs';
import {composeScore} from './score.mjs';
import {drivingBeats, montageBeats} from './signal-break-beats.mjs';

const sampleRate = 48000;
const frames = 82 * sampleRate;
const tau = Math.PI * 2;
const orbitBytes = readFileSync(process.argv[2]);
const orbit = Float32Array.from(
  new Float32Array(orbitBytes.buffer, orbitBytes.byteOffset, orbitBytes.byteLength / 4),
);
if (orbit.length !== 45 * sampleRate * 2) {
  throw new Error('Orbital opener must be 45 seconds of stereo f32le at 48 kHz');
}
const synth = composeScore(sampleRate, frames, montageBeats);
const score = new Float32Array(frames * 2);
const hz = note => 440 * 2 ** ((note - 69) / 12);
const smooth = value => {
  const bounded = Math.max(0, Math.min(1, value));
  return bounded * bounded * (3 - 2 * bounded);
};
const musicBoost = 10 ** (2.5 / 20);
const darkMusicBoost = musicBoost * 10 ** (3.5 / 20);
const pulseDucking = new Float32Array(frames);
for (const {at, dub} of drivingBeats) {
  for (const [thump, depth] of [[at, .54], [dub, .49]]) {
    const start = Math.round((thump - .015) * sampleRate);
    const end = Math.round((thump + .11) * sampleRate);
    for (let frame = start; frame < end; frame++) {
      const relative = frame / sampleRate - thump;
      const reduction = depth * smooth((relative + .015) / .021) * smooth((.11 - relative) / .09);
      pulseDucking[frame] = Math.max(pulseDucking[frame], reduction);
    }
  }
}

function place(start, duration, pan, voice) {
  const first = Math.round(start * sampleRate);
  const left = Math.sqrt(1 - pan);
  const right = Math.sqrt(1 + pan);
  const count = Math.min(frames - first, Math.round(duration * sampleRate));
  for (let i = 0; i < count; i++) {
    const index = (first + i) * 2;
    const value = voice(i / sampleRate);
    score[index] += value * left;
    score[index + 1] += value * right;
  }
}

for (let frame = 0; frame < frames; frame++) {
  const t = frame / sampleRate;
  const index = frame * 2;
  if (t < 44.9) {
    const engineSpace = 1 - .17 * smooth((t - 18.35) / .55) * smooth((25.05 - t) / .9);
    const boost = 1 + (musicBoost - 1) * (engineSpace - .83) / .17;
    const gain = smooth(t / .5) * (1 - smooth((t - 44.59) / .31)) * 1.02 * engineSpace * boost;
    score[index] = orbit[index] * gain;
    score[index + 1] = orbit[index + 1] * gain;
  } else if (t >= 52 && t < 70.625) {
    const gain = (.93 + .3 * smooth((t - 52) / 17)) * smooth((t - 52) / .45) * darkMusicBoost;
    score[index] = synth[index] * gain;
    score[index + 1] = synth[index + 1] * gain;
  } else if (t >= 72) {
    const gain = t < 76
      ? (.85 + .28 * smooth((t - 72) / 3.7)) * (1 - smooth((t - 75.92) / .08)) * darkMusicBoost
      : .48 * smooth((t - 76.25) / 1.3);
    score[index] = synth[index] * gain;
    score[index + 1] = synth[index + 1] * gain;
  }
}

let seed = 1837;
function noise() {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return seed / 2147483648 - 1;
}

// Irregular carrier dropouts pull the listener through each transition.
for (const [at, length, pan, strength, pitch] of [
  [44.853, .075, -.35, .39, 930],
  [44.952, .117, .28, .47, 640],
  [45.113, .034, -.45, .37, 1330],
  [45.232, .116, .12, .34, 510],
  [75.605, .066, -.43, .35, 1120],
  [75.705, .132, .38, .47, 740],
  [75.867, .033, -.27, .35, 1240],
  [75.927, .061, .09, .42, 480],
]) {
  let filtered = 0;
  let low = 0;
  place(at, length, pan, t => {
    const raw = noise();
    filtered += .48 * (raw - filtered);
    low += .035 * (raw - low);
    const tone = Math.sin(tau * (pitch * t - (pitch * .32 / length) * t * t));
    const envelope = smooth(t / .003) * smooth((length - t) / .012);
    return strength * envelope * (.79 * (filtered - low) + .21 * tone);
  });
}

// The dark motif starts on the cut, then gives the established pulse room to take over.
const warningBass = [26, 26, 29, 26, 33, 26, 28, 26, 29, 26, 25, 26, 33, 26, 28, 26];
for (const [index, note] of warningBass.entries()) {
  const start = 44.9 + index * .625;
  const frequency = hz(note);
  const strength = index === 0 ? .265 : index % 4 === 0 ? .142 : .113;
  const pan = index % 2 ? -.12 : .12;
  place(start, .66, pan, t => {
    const phase = tau * frequency * t;
    const detuned = phase * 1.011 + .16;
    const envelope = smooth(t / .012) * Math.exp(-t * 2.8) * smooth((.66 - t) / .085);
    const body = Math.sin(phase) + .55 * Math.sin(2 * detuned);
    const bite = .31 * Math.sin(4 * phase) + .18 * Math.sin(6 * detuned);
    const boost = index === 0 ? musicBoost : darkMusicBoost;
    return boost * strength * envelope * Math.tanh(body + bite);
  });
}

// Octave layers enter gradually over the existing accelerating pulse.
for (const [start, length, note, volume, pan] of [
  [56, 8.1, 50, .035, -.48],
  [60.5, 6.6, 53, .049, .45],
  [64, 5.4, 57, .069, -.27],
  [66.83, 3.795, 62, .086, .23],
  [68, 2.625, 65, .082, -.39],
  [69, 1.625, 69, .071, .41],
]) {
  place(start, length, pan, t => {
    const phase = tau * hz(note) * t + .19 * Math.sin(tau * 4.1 * t);
    const envelope = smooth(t / Math.min(length * .64, 3.1)) * smooth((length - t) / .1);
    return darkMusicBoost * volume * envelope * (Math.sin(phase) + .42 * Math.sin(2 * phase));
  });
}

for (const [at, pan, strength] of [[60.5, .57, .25], [64, -.52, .24], [67, .55, .32]]) {
  let band = 0;
  let low = 0;
  place(at - .135, .33, pan, t => {
    const raw = noise();
    band += .22 * (raw - band);
    low += .025 * (raw - low);
    const envelope = smooth(t / .135) * smooth((.33 - t) / .195);
    return strength * envelope * (band - low);
  });
}

let riserNoise = 0;
place(72.05, 3.95, 0, t => {
  const duration = 3.95;
  const swell = smooth(t / duration);
  const pitch = tau * (hz(38) * t + 16 * t * t);
  riserNoise += .075 * (noise() - riserNoise);
  return swell * smooth((duration - t) / .04) *
    (.068 * Math.sin(pitch) + .046 * Math.sin(pitch * 2.008) + .15 * riserNoise);
});

for (let frame = 0; frame < frames; frame++) {
  const gain = 1 - pulseDucking[frame];
  score[2 * frame] *= gain;
  score[2 * frame + 1] *= gain;
}

// A centered low impact lands on the first title frame, then decays into the tail.
place(76, 2.9, 0, t => {
  const phase = tau * (42 * t + 3.2 * (1 - Math.exp(-t * 16)));
  const envelope = smooth(t / .014) * smooth((2.9 - t) / .36);
  return envelope * (.43 * Math.sin(phase) * Math.exp(-t * 2.55) +
    .12 * Math.sin(phase * 1.99) * Math.exp(-t * 5.5));
});

writeFileSync(process.argv[3], Buffer.from(score.buffer));
