import type { SoundtrackId } from "./soundtracks";

export const MUSIC_STEPS_PER_CYCLE = 128;

export type MusicNote = { midi: number; duration: number; gain: number; wave: OscillatorType; instrument?: "bass" };
export type MusicPercussion = { kind: "kick" | "rim" | "shaker"; duration: number; gain: number };
export type MusicVoice = { source: AudioScheduledSourceNode; nodes: AudioNode[] };

// Sixteen bars of eight eighth-note steps. The same score drives game playback and exports.
export const arrangements: Record<SoundtrackId, { bpm: number; roots: number[]; melody: (number | null)[]; wave: OscillatorType }> = {
  oasis: { bpm: 83, roots: [48, 53, 45, 55, 48, 57, 53, 55, 48, 53, 45, 55, 57, 53, 55, 48],
    melody: [72, null, 76, null, 79, null, 76, null, 74, null, 72, null, 69, null, null, null, 72, null, 76, 79, null, 81, 79, null, 76, null, 74, null, 72, null, null, null], wave: "triangle" },
  caravan: { bpm: 97, roots: [43, 46, 41, 43, 43, 48, 46, 41, 43, 46, 41, 43, 48, 46, 41, 43],
    melody: [null, null, 67, null, null, 70, null, null, 72, null, 70, null, null, null, null, null, null, null, 67, null, 70, null, 74, null, null, 72, null, 70, null, null, null, null], wave: "sawtooth" },
  gatehouse: { bpm: 87, roots: [50, 55, 47, 52, 50, 57, 55, 47, 50, 55, 47, 52, 57, 55, 47, 50],
    melody: [74, null, 78, null, 81, null, 78, null, 76, null, 74, null, 71, null, null, null, 74, null, 78, 81, null, 83, null, 81, 78, null, 76, null, 74, null, null, null], wave: "sine" },
  town: { bpm: 90, roots: [50, 55, 53, 57, 50, 58, 55, 53, 50, 55, 53, 57, 58, 55, 53, 50], melody: [74, null, 77, null, 79, 81, 79, null, 77, null, 74, null, 72, null, null, null, 74, null, 77, 79, null, 81, null, 79, 77, null, 74, null, 72, null, null, null], wave: "triangle" },
  castle: { bpm: 85, roots: [48, 55, 53, 50, 48, 57, 55, 53, 50, 55, 53, 48, 46, 53, 50, 48], melody: [72, null, 74, null, 77, null, 74, null, 72, null, 69, null, 67, null, 69, null, 72, null, 74, null, 79, null, 77, null, 74, null, 72, null, 69, null, 67, null], wave: "triangle" },
  river: { bpm: 94, roots: [50, 57, 53, 55, 50, 58, 55, 53, 50, 57, 53, 55, 58, 55, 53, 50], melody: [74, null, 77, null, 81, null, 79, null, 77, null, 74, null, 72, null, null, null, 74, null, 77, 79, null, 81, null, 79, 77, null, 74, null, 72, null, null, null], wave: "sine" },
  collection: { bpm: 98, roots: [50, 57, 53, 55, 50, 57, 58, 55, 53, 57, 55, 50, 53, 58, 55, 50], melody: [74, null, 79, null, 81, null, 79, 76, 77, null, 81, null, 84, null, 81, null, 79, null, 76, 74, null, 77, 79, null, 81, null, 79, 76, null, 74, null, null], wave: "sine" },
  farmland: { bpm: 92, roots: [48, 55, 52, 57, 50, 57, 53, 55, 48, 55, 52, 57, 53, 55, 50, 48],
    melody: [72, null, 76, 79, null, 76, 74, null, 69, null, 72, null, 74, 76, null, null, 72, 76, null, 79, 81, null, 79, 76, 74, null, 72, 69, 72, null, null, null], wave: "triangle" },
};

type LaterChapter = Exclude<SoundtrackId, "oasis">;
type Groove = { bass: readonly number[]; kick: readonly number[]; rim: readonly number[]; shaker: readonly number[]; bassOffsets: readonly number[]; bassGain: number; kickGain: number; rimGain: number; shakerGain: number };

// Step positions are eighth notes in a bar. These share the Oasis instruments,
// but use different accents so each location has its own walking rhythm.
const grooves: Record<LaterChapter, Groove> = {
  caravan: { bass: [0, 3, 6], kick: [0, 3, 6], rim: [2, 5], shaker: [1, 4, 7], bassOffsets: [0, 7, 0], bassGain: 0.12, kickGain: 0.23, rimGain: 0.14, shakerGain: 0.034 },
  gatehouse: { bass: [0, 4], kick: [0, 4], rim: [2, 6], shaker: [1, 4, 7], bassOffsets: [0, 7], bassGain: 0.117, kickGain: 0.245, rimGain: 0.17, shakerGain: 0.026 },
  farmland: { bass: [0, 2, 4, 6], kick: [0, 4], rim: [2, 6], shaker: [1, 3, 5, 7], bassOffsets: [0, 7, 0, 7], bassGain: 0.112, kickGain: 0.23, rimGain: 0.145, shakerGain: 0.034 },
  town: { bass: [0, 3, 4, 7], kick: [0, 3, 4], rim: [2, 6], shaker: [1, 2, 3, 5, 6, 7], bassOffsets: [0, 7, 0, 12], bassGain: 0.108, kickGain: 0.225, rimGain: 0.16, shakerGain: 0.031 },
  castle: { bass: [0, 4, 7], kick: [0, 5], rim: [4], shaker: [1, 3, 7], bassOffsets: [0, 7, 12], bassGain: 0.13, kickGain: 0.29, rimGain: 0.23, shakerGain: 0.027 },
  river: { bass: [0, 3, 5, 7], kick: [0, 3], rim: [4, 6], shaker: [1, 3, 5, 7], bassOffsets: [0, 7, 0, 12], bassGain: 0.115, kickGain: 0.235, rimGain: 0.15, shakerGain: 0.033 },
  collection: { bass: [0, 2, 5, 7], kick: [0, 4], rim: [2, 6], shaker: [1, 3, 5, 7], bassOffsets: [0, 7, 12, 12], bassGain: 0.112, kickGain: 0.235, rimGain: 0.17, shakerGain: 0.036 },
};

export function notesForMusicStep(id: SoundtrackId, index: number): MusicNote[] {
  const arrangement = arrangements[id];
  const step = ((index % MUSIC_STEPS_PER_CYCLE) + MUSIC_STEPS_PER_CYCLE) % MUSIC_STEPS_PER_CYCLE;
  const eighth = 30 / arrangement.bpm;
  const bar = Math.floor(step / 8);
  const beat = step % 8;
  const root = arrangement.roots[bar];
  const notes: MusicNote[] = [];
  if (beat === 0) {
    const chord = id === "caravan" ? [0, 7, 10] : [0, 7, 12];
    for (const offset of chord) notes.push({ midi: root + 12 + offset, duration: eighth * 6.7, gain: 0.05, wave: "sine" });
  }
  if (id === "oasis") {
    const phraseEnd = bar % 4 === 3;
    if (beat === 0 || beat === 3 && !phraseEnd || beat === 4 && !phraseEnd || beat === 7 && bar % 2 === 1 && !phraseEnd) {
      const offset = beat === 3 ? 7 : beat === 7 ? 12 : 0;
      notes.push({ midi: root - 12 + offset, duration: eighth * (beat === 0 ? 2.1 : 1.25), gain: beat === 0 ? 0.115 : 0.087, wave: "triangle", instrument: "bass" });
    }
  } else {
    const groove = grooves[id];
    const bassPosition = groove.bass.indexOf(beat);
    if (bassPosition >= 0 && (bar % 4 !== 3 || beat === 0 || id === "castle" && beat === 4)) {
      let offset = groove.bassOffsets[bassPosition];
      if (id === "caravan" && beat === 6 && bar % 2 === 1 || id === "river" && beat === 7 && bar % 2 === 0) offset = 12;
      if (id === "gatehouse" && bar % 4 === 3 && beat === 4) offset = 12;
      notes.push({ midi: root - 12 + offset, duration: eighth * (beat === 0 ? id === "castle" ? 3 : 1.8 : id === "castle" ? 1.65 : 1.1),
        gain: groove.bassGain * (beat === 0 ? 1 : beat === 7 ? 0.72 : 0.84), wave: "triangle", instrument: "bass" });
    }
  }
  const melody = arrangement.melody[step % arrangement.melody.length];
  if (melody !== null && (bar % 4 !== 3 || beat < 4)) {
    const lift = bar >= 8 && bar < 12 ? 2 : bar >= 12 ? -2 : 0;
    notes.push({ midi: melody + lift, duration: eighth * (id === "gatehouse" ? 1.8 : 1.45), gain: id === "caravan" ? 0.045 : 0.085, wave: arrangement.wave });
  }
  if (beat === 4 && (bar % 2 === 0 || id === "gatehouse" || id === "collection")) {
    notes.push({ midi: id === "gatehouse" ? 62 : id === "collection" ? 67 : 55, duration: 0.09, gain: 0.035, wave: "triangle" });
  }
  return notes;
}

export function percussionForMusicStep(id: SoundtrackId, index: number): MusicPercussion[] {
  const step = ((index % MUSIC_STEPS_PER_CYCLE) + MUSIC_STEPS_PER_CYCLE) % MUSIC_STEPS_PER_CYCLE;
  const bar = Math.floor(step / 8);
  const beat = step % 8;
  const pulse = 0.94 + ((bar * 3 + beat) % 5) * 0.025;
  const events: MusicPercussion[] = [];
  if (id === "oasis") {
    if (beat === 0 || beat === 4 && bar % 4 !== 3) events.push({ kind: "kick", duration: 0.24, gain: (beat === 0 ? 0.28 : 0.22) * pulse });
    if (beat === 2 || beat === 6) events.push({ kind: "rim", duration: 0.115, gain: (beat === 2 ? 0.18 : 0.21) * pulse });
    if (beat % 2 === 1 && (bar % 4 !== 3 || beat < 5)) events.push({ kind: "shaker", duration: 0.09, gain: 0.045 * pulse });
    if (bar % 4 === 3 && beat === 7) events.push({ kind: "rim", duration: 0.085, gain: 0.15 });
    return events;
  }
  const groove = grooves[id];
  const phraseEnd = bar % 4 === 3;
  const lighter = phraseEnd && (id === "farmland" || id === "collection") ? 0.7 : 1;
  if (groove.kick.includes(beat) && (!phraseEnd || beat === 0 || id === "castle")) {
    events.push({ kind: "kick", duration: 0.24, gain: groove.kickGain * (beat === 0 ? 1 : 0.78) * pulse * lighter });
  }
  if (id === "collection" && beat === 7 && bar % 4 === 2) events.push({ kind: "kick", duration: 0.19, gain: groove.kickGain * 0.47 * pulse });
  if (groove.rim.includes(beat)) {
    events.push({ kind: "rim", duration: 0.115, gain: groove.rimGain * (beat === 4 && id === "castle" ? 1 : beat % 4 === 2 ? 0.85 : 1) * pulse * lighter });
  }
  if (groove.shaker.includes(beat) && (!phraseEnd || beat < 5 || id === "town")) {
    events.push({ kind: "shaker", duration: 0.09, gain: groove.shakerGain * (id === "town" && beat % 2 === 0 ? 0.65 : 1) * pulse * lighter });
  }
  if (id === "gatehouse" && phraseEnd && beat === 7 || id === "collection" && phraseEnd && beat === 7) {
    events.push({ kind: "rim", duration: 0.085, gain: groove.rimGain * 0.67 });
  }
  return events;
}

export function scheduleMusicVoice(context: BaseAudioContext, destination: AudioNode, note: MusicNote, at: number): MusicVoice {
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.type = note.wave;
  oscillator.frequency.setValueAtTime(440 * Math.pow(2, (note.midi - 69) / 12), at);
  const attack = note.instrument === "bass" ? 0.012 : note.wave === "sawtooth" ? 0.08 : 0.018;
  envelope.gain.setValueAtTime(0.0001, at);
  envelope.gain.linearRampToValueAtTime(note.gain, at + attack);
  envelope.gain.exponentialRampToValueAtTime(0.0001, at + note.duration);
  const nodes: AudioNode[] = [oscillator, envelope];
  if (note.instrument === "bass") {
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(490, at);
    oscillator.connect(filter).connect(envelope);
    nodes.push(filter);
  } else oscillator.connect(envelope);
  envelope.connect(destination);
  oscillator.start(at);
  oscillator.stop(at + note.duration + 0.02);
  return { source: oscillator, nodes };
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();
function musicNoise(context: BaseAudioContext): AudioBuffer {
  const cached = noiseBuffers.get(context);
  if (cached) return cached;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * 0.16), context.sampleRate);
  const samples = buffer.getChannelData(0);
  let seed = 0x518bb31;
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    samples[i] = seed / 0x80000000 - 1;
  }
  noiseBuffers.set(context, buffer);
  return buffer;
}

export function scheduleMusicPercussion(context: BaseAudioContext, destination: AudioNode, event: MusicPercussion, at: number): MusicVoice {
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0.0001, at);
  envelope.gain.linearRampToValueAtTime(event.gain, at + (event.kind === "kick" ? 0.006 : 0.003));
  envelope.gain.exponentialRampToValueAtTime(0.0001, at + event.duration);
  envelope.connect(destination);
  if (event.kind === "kick") {
    const oscillator = context.createOscillator();
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(165, at);
    oscillator.frequency.exponentialRampToValueAtTime(64, at + 0.12);
    oscillator.connect(envelope);
    oscillator.start(at);
    oscillator.stop(at + event.duration + 0.01);
    return { source: oscillator, nodes: [oscillator, envelope] };
  }
  const source = context.createBufferSource();
  source.buffer = musicNoise(context);
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(event.kind === "rim" ? 1050 : 4400, at);
  filter.Q.setValueAtTime(event.kind === "rim" ? 0.7 : 0.7, at);
  source.connect(filter).connect(envelope);
  source.start(at);
  source.stop(at + event.duration + 0.01);
  return { source, nodes: [source, filter, envelope] };
}
