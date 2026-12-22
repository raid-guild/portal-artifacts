import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { composeScore } from './score.mjs';
import { drivingBeats } from './signal-break-beats.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const trailer = resolve(here, '..');
const stems = resolve(process.argv[2]);
const sampleRate = 48000;
const duration = 82;
const frames = duration * sampleRate;
const tau = 2 * Math.PI;
const bed = new Float32Array(frames * 2);
const speech = new Float32Array(frames);
const clamp = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x));
const smooth = n => {
  const x = clamp(n);
  return x * x * (3 - 2 * x);
};
const samples = seconds => Math.round(seconds * sampleRate);
const foregroundWalker = process.env.CROSSING_FOREGROUND_WALKER === '1';
const drivingHeartbeat = process.env.CROSSING_DRIVING_HEARTBEAT === '1';
const heartbeatTrack = drivingHeartbeat ? new Float32Array(frames * 2) : null;
const mixHeartbeat = process.env.CROSSING_MUTE_HEARTBEAT !== '1';

let seed = 724510;
const random = () => {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 2147483648 - 1;
};

function sound(start, length, signal, pan = 0, track = bed) {
  const first = samples(start);
  const n = Math.min(frames - first, samples(length));
  const left = Math.sqrt(1 - pan);
  const right = Math.sqrt(1 + pan);
  for (let i = 0; i < n; i++) {
    const index = (first + i) * 2;
    const value = signal(i / sampleRate);
    track[index] += value * left;
    track[index + 1] += value * right;
  }
}

function readFloatSamples(path) {
  const input = readFileSync(path);
  return new Float32Array(input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength));
}

function readMono(name) {
  return readFloatSamples(join(stems, name + '.f32'));
}

const cues = [
  { file: 'landing', in: 3.36, out: 5.86, at: 5.71, text: 'Contract surveyor, this is Tyrell Control.' },
  { file: 'landing', in: 5.90, out: 9.78, at: 8.92, text: 'Your Survey Walker, model X19, has landed on AdaCol2.' },
  { file: 'landing', in: 9.95, out: 13.82, at: 25.09, text: 'Chart the line to Sirocco Oasis. Verify surface water.' },
  { file: 'landing', in: 13.82, out: 15.67, at: 36.12, text: 'Do not stray from your course.' },
  { file: 'landing', in: 15.83, out: 19.83, at: 40.92, text: 'Your original nondisclosure agreement covers everything you see.' },
  { file: 'relay', in: 0, out: 5.63, at: 45.43, text: 'Survey Control. Please disregard the smoke plume at bearing zero two five from the landing zone.' },
  { file: 'relay', in: 5.63, out: 9.47, at: 63.48, text: 'Straying off course may result in early retrieval and termination.' },
];

const recordings = {
  landing: readMono('landing'),
  relay: readMono('relay'),
};

for (const cue of cues) {
  const source = recordings[cue.file];
  const first = samples(cue.in);
  const length = samples(cue.out - cue.in);
  const position = samples(cue.at);
  let power = 0;
  let peak = 0;
  for (let i = 0; i < length; i++) {
    const sample = source[first + i] || 0;
    peak = Math.max(peak, Math.abs(sample));
    power += sample ** 2;
  }
  const gain = Math.min(.62 / peak, .14 / Math.sqrt(power / length));
  for (let i = 0; i < length; i++) {
    const edge = smooth(Math.min(i, length - i - 1) / samples(.027));
    speech[position + i] += (source[first + i] || 0) * gain * edge;
  }
}

function air(start, length, strength, pan, pulse = 0) {
  let low = 0, high = 0;
  sound(start, length, t => {
    const raw = random();
    low += .011 * (raw - low);
    high += .073 * (raw - high);
    const flutter = .56 + .21 * Math.sin(tau * t * .173 + pan) + .23 * Math.sin(tau * t * .37 - pan);
    const envelope = smooth(t / 1.1) * smooth((length - t) / 1.4);
    return envelope * strength * (low * (1 + pulse * flutter) + .48 * (high - low) * flutter);
  }, pan);
}

air(0, 45.45, .37, -.56, .32);
air(0, 45.5, .24, .64, .38);
air(37.4, 7.2, .65, .24, 1);
air(44.5, 10.5, .26, -.35, .08);
air(72, 10, .29, .54, .24);

function staticBurst(start, length, volume) {
  let middle = 0, slow = 0;
  sound(start, length, t => {
    const noise = random();
    middle += .35 * (noise - middle);
    slow += .045 * (noise - slow);
    const crackles = .23 + .77 * Math.pow(Math.sin(tau * t * 18.5), 8);
    return (middle - slow) * volume * crackles * Math.sin(Math.PI * t / length);
  });
}
staticBurst(4.79, .86, .19);
staticBurst(44.94, .67, .16);
staticBurst(50.95, .39, .12);
staticBurst(63.16, .39, .082);
staticBurst(67.25, .33, .072);

const truck = readMono('truck');
sound(18.85, truck.length / sampleRate, t => {
  const fade = smooth(t / .24) * smooth((truck.length / sampleRate - t) / 1.35);
  return (foregroundWalker ? .86 : .43) * fade * (truck[samples(t)] || 0);
}, -.19);

function foot(start, gain, pan, brightness = 1) {
  const level = foregroundWalker && start < 44.9 ? gain * 1.86 : gain;
  let sifted = 0, slower = 0;
  sound(start, .59, t => {
    const grit = random();
    sifted += .28 * (grit - sifted);
    slower += .055 * (grit - slower);
    const weight = Math.sin(tau * (47 * t + 3.6 * (1 - Math.exp(-t * 17)))) * Math.exp(-t * 17);
    const rattle = Math.sin(tau * 190 * t) + .36 * Math.sin(tau * 313 * t);
    const gravel = Math.exp(-t * 9.5) * (sifted - .5 * slower);
    return level * smooth(t / .009) * (.57 * weight + brightness * (.36 * gravel + .17 * rattle * Math.exp(-t * 29)));
  }, pan);
}

function servo(start, length, gain, pan, lift) {
  let slow = 0;
  sound(start, length, t => {
    const grit = random();
    slow += .1 * (grit - slow);
    const phase = tau * (65 * t + lift * t * t / length);
    const shape = smooth(t / .08) * smooth((length - t) / .17);
    return shape * gain * (.17 * Math.sin(phase) + .23 * Math.sin(3 * phase) + .4 * slow);
  }, pan);
}
servo(17.96, .46, .11, -.28, -23);
foot(18.62, .105, -.33, 1.35);
foot(22.08, .52, .10, .9);
foot(23.35, .22, -.47);
foot(24.24, .23, .41);
for (let i = 0; i < 14; i++) {
  const quieterInterior = i < 7;
  foot(25.05 + i * 1.34, quieterInterior ? .13 : .172, (i % 2 === 0 ? 1 : -1) * .46, .69);
}
servo(34.91, .98, .11, .49, 123);
servo(52.01, 1.05, .175, -.35, -18);
foot(52.88, .17, .16, 1.05);

// Accent the accelerating montage with wind and footfalls.
air(66, 4.62, .68, -.56, 1.5);
air(67.2, 3.42, .56, .57, .7);
for (const [i, time] of [55, 58, 60.5, 62.5, 64, 65.5, 67, 68, 69, 69.625, 70.125].entries()) {
  const emphasis = i > 8 ? .34 : .18 + i * .016;
  foot(time, drivingHeartbeat ? emphasis * .68 : emphasis, i % 2 ? .49 : -.47, 1.05);
}

function heartbeat(start, volume, hz, presence = 0) {
  sound(start, .26, t => {
    const attack = smooth(t / .016);
    const thump = Math.exp(-t * 24) * (
      Math.sin(tau * (hz * t + 1.8 * (1 - Math.exp(-t * 20)))) +
      .18 * Math.sin(tau * 113 * t) * Math.exp(-t * 17)
    );
    const knock = Math.exp(-t * 34) * (
      .32 * Math.sin(tau * (166 * t + .7 * (1 - Math.exp(-t * 34)))) +
      .21 * Math.sin(tau * 239 * t)
    );
    return volume * attack * (thump + presence * knock);
  });
}

// The overtone cluster carries the shape of the thump on speakers that lose its fundamental.
function chestHit(start, level, second = false) {
  const length = second ? .145 : .172;
  const pitch = second ? 50 : 42;
  const overtones = second
    ? [[3, .25, -.2], [4, .38, 1], [5, .27, 2.5], [6, .28, 3.7], [7, .23, 5.4], [8, .12, 7.4]]
    : [[3, .26, -.2], [4, .28, 1], [5, .35, 2.5], [6, .30, 3.7], [7, .26, 5.4], [8, .17, 7.4], [9, .11, 9.7]];
  let noiseState = (samples(start) | 1) >>> 0;
  let mid = 0;
  let low = 0;
  sound(start, length, t => {
    noiseState = (Math.imul(1664525, noiseState) + 1013904223) >>> 0;
    const noise = noiseState / 2147483648 - 1;
    mid += .027 * (noise - mid);
    low += .008 * (noise - low);
    const lift = smooth(t / (second ? .010 : .013));
    const tail = smooth((length - t) / .043);
    const phase = tau * (pitch * t + .23 * (1 - Math.exp(-t * 32)));
    const body = 1.05 * Math.sin(phase) * Math.exp(-t * (second ? 14 : 11));
    const weight = .23 * Math.sin(2 * phase) * Math.exp(-t * 17);
    let chest = 0;
    for (const [harmonic, amplitude, offset] of overtones) {
      chest += amplitude * Math.sin(harmonic * phase + offset) * Math.exp(-t * (12 + 1.3 * harmonic));
    }
    const roundedChest = .95 * Math.tanh(chest / .67);
    const texture = .38 * (mid - low) * Math.exp(-t * 33);
    return level * lift * tail * (body + weight + roundedChest + texture);
  }, 0, heartbeatTrack);
}

if (drivingHeartbeat) {
  for (const [index, {at, dub}] of drivingBeats.entries()) {
    const drive = smooth((at - 45.525) / 23);
    const accent = index === 0 ? .09 : index % 4 === 0 ? .035 : 0;
    const level = .62 + .15 * drive + accent;
    chestHit(at, level);
    chestHit(dub, level * .88, true);
  }
  chestHit(70.785, .78);
  chestHit(71.002, .68, true);
  chestHit(71.64, .59);
  chestHit(71.843, .49, true);
} else {
  heartbeat(70.785, .44, 48);
  heartbeat(71.002, .27, 54);
  heartbeat(71.64, .24, 48);
  heartbeat(71.843, .13, 54);
}

function timestamp(seconds) {
  const milliseconds = Math.round(seconds * 1000);
  const clock = new Date(milliseconds).toISOString().slice(11, 23);
  return clock.replace('.', ',');
}
const srt = cues.map((cue, i) => [
  i + 1,
  timestamp(cue.at) + ' --> ' + timestamp(cue.at + cue.out - cue.in),
  cue.text,
].join('\n')).join('\n\n') + '\n';

// Smooth speech ducking and a soft peak ceiling preserve the consonants on small speakers.
const cueWindows = cues.map(cue => [cue.at, cue.at + cue.out - cue.in]);
const alternatePath = process.env.CROSSING_SCORE_F32;
const composed = alternatePath ? null : composeScore(sampleRate, frames);
const music = alternatePath ? readFloatSamples(alternatePath) : composed;
if (music.length !== frames * 2) throw new Error('The score must be exactly 82 seconds at 48 kHz, stereo F32LE');
const gain = Number(process.env.CROSSING_SCORE_GAIN ?? (alternatePath ? 1 : .85));
if (!Number.isFinite(gain) || gain < 0) throw new Error('Score gain must be finite and non-negative');

function wave() {
  const bytes = Buffer.alloc(44 + frames * 4);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(2, 22);
  bytes.writeUInt32LE(sampleRate, 24);
  bytes.writeUInt32LE(sampleRate * 4, 28);
  bytes.writeUInt16LE(4, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(frames * 4, 40);
  return bytes;
}

const scorePath = process.env.CROSSING_SCORE_WAV;
if (scorePath) {
  const isolated = wave();
  for (let i = 0; i < music.length; i++) {
    isolated.writeInt16LE(Math.round(32767 * Math.tanh(music[i] * 1.9)), 44 + i * 2);
  }
  writeFileSync(scorePath, isolated);
}

const heartbeatPath = process.env.CROSSING_HEARTBEAT_WAV;
if (heartbeatPath && heartbeatTrack) {
  const isolated = wave();
  for (let i = 0; i < heartbeatTrack.length; i++) {
    isolated.writeInt16LE(Math.round(32767 * Math.tanh(heartbeatTrack[i] * 1.31)), 44 + i * 2);
  }
  writeFileSync(heartbeatPath, isolated);
}

let max = 0;
const pcm = wave();

let duck = 1;
let musicDuck = 1;
for (let frame = 0; frame < frames; frame++) {
  if (frame % 32 === 0) {
    const t = frame / sampleRate;
    const activity = cueWindows.reduce((strongest, [from, to]) =>
      Math.max(strongest, smooth((t - from + .17) / .17) * smooth((to + .42 - t) / .42)), 0);
    duck = 1 - .45 * activity;
    musicDuck = drivingHeartbeat ? 1 - (t >= 44.9 ? .65 : .58) * activity : duck;
  }
  for (let channel = 0; channel < 2; channel++) {
    const i = frame * 2 + channel;
    const raw = speech[frame] + bed[i] * (.5 + .5 * duck) + gain * music[i] * musicDuck +
      (mixHeartbeat ? heartbeatTrack?.[i] ?? 0 : 0);
    const sample = Math.tanh(raw * 1.31);
    max = Math.max(max, Math.abs(sample));
    pcm.writeInt16LE(Math.round(sample * 32767), 44 + (frame * 2 + channel) * 2);
  }
}

const output = resolve(process.argv[3] ?? join(trailer, 'public/mix.wav'));
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, pcm);
writeFileSync(join(here, 'captions.srt'), srt);
console.log(`Rendered ${duration}s stereo at ${sampleRate} Hz and a ${(20 * Math.log10(max)).toFixed(1)} dBFS peak.`);
