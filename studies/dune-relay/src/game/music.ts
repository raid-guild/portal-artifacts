import type { SoundtrackId } from "./soundtracks";

export const MUSIC_STEPS_PER_CYCLE = 128;

export type MusicNote = { midi: number; duration: number; gain: number; wave: OscillatorType; instrument?: "bass"; attack?: number };
export type MusicPercussion = {
  kind: "kick" | "rim" | "shaker" | "lub" | "dub";
  duration: number;
  gain: number;
  delay?: number;
};
export type MountMusicPhase = "mountain" | "shell" | "circuits" | "restore";
export const MOUNT_BOSS_BPM = 88;
export type MusicVoice = { source: AudioScheduledSourceNode; nodes: AudioNode[] };

// Sixteen bars of eight eighth-note steps. The same score drives game playback and exports.
const originalArrangements: Record<Exclude<SoundtrackId, NewChapter>, Arrangement> = {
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

type LaterChapter = Exclude<keyof typeof originalArrangements, "oasis">;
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

type Arrangement = { bpm: number; roots: number[]; melody: (number | null)[]; wave: OscillatorType };
type NewChapter = "balloon" | "raida" | "skyPoint" | "observatory" | "waterfall" | "gatesOfMoloch" | "mountMoloch";
type ChapterScore = Omit<Arrangement, "melody"> & {
  // Each row is one bar. Lead events specify eighth-note onset, MIDI pitch, and length in eighths.
  lead: readonly (readonly (readonly [beat: number, midi: number, length: number])[])[];
  chords: readonly (readonly number[])[];
  padLength: number;
  leadGain: number;
  padGain: number;
  padAttack: number;
  leadAttack: number;
  groove: Groove;
  releaseGroove?: Groove;
};

const majorNinth = [0, 7, 16, 26];
const minorNinth = [0, 7, 15, 26];
const suspended = [0, 7, 14, 17];
const majorSeventh = [0, 7, 16, 23];
const minorSeventh = [0, 7, 15, 22];
const openSixth = [0, 7, 14, 21];
const closeMinor = [0, 7, 14, 15];

const chapterScores: Record<NewChapter, ChapterScore> = {
  // F Lydian. A stepwise call passes between the two towers with a wider reply.
  balloon: {
    bpm: 103, wave: "triangle",
    roots: [41, 43, 45, 48, 41, 43, 50, 48, 45, 43, 41, 48, 50, 43, 48, 41],
    chords: [majorNinth, openSixth, minorSeventh, suspended, majorNinth, openSixth, minorNinth, majorSeventh,
      minorSeventh, openSixth, majorNinth, suspended, minorNinth, majorNinth, suspended, openSixth],
    lead: [
      [[1, 77, 1.5], [3, 79, 1], [6, 83, 1.6]], [[0, 81, 2.5], [5, 74, 1.7]],
      [[2, 76, 1.6], [5, 84, 1], [7, 83, 1.3]], [[2, 79, 2.6]],
      [[1, 77, 1.5], [3, 79, 1], [6, 83, 1.6]], [[0, 86, 2.3], [5, 81, 1.7]],
      [[2, 77, 1.3], [4, 81, 1.5], [7, 76, 1.2]], [[2, 79, 3.7]],
      [[0, 84, 2.1], [4, 83, 1.1], [6, 76, 1.7]], [[2, 81, 1.5], [6, 86, 1.4]],
      [[1, 84, 1.2], [3, 79, 2.4]], [[4, 76, 2]],
      [[1, 77, 1.5], [3, 81, 1.2], [6, 86, 1.5]], [[1, 83, 2.7], [6, 79, 1.5]],
      [[2, 74, 1.3], [5, 76, 1.6]], [[0, 77, 4.7]],
    ],
    padLength: 6.6, leadGain: 0.077, padGain: 0.035, padAttack: 0.23, leadAttack: 0.037,
    groove: { bass: [0, 3, 7], kick: [0, 5], rim: [3, 7], shaker: [2, 4, 6], bassOffsets: [0, 12, 7],
      bassGain: 0.101, kickGain: 0.164, rimGain: 0.081, shakerGain: 0.034 },
  },
  // E minor with long answering tones and whole bars left to the pad.
  raida: {
    bpm: 74, wave: "sine",
    roots: [40, 40, 48, 45, 40, 43, 48, 47, 45, 45, 43, 40, 48, 45, 47, 40],
    chords: [minorNinth, closeMinor, majorSeventh, minorNinth, minorNinth, majorSeventh, majorNinth, suspended,
      minorSeventh, minorNinth, majorNinth, closeMinor, majorSeventh, minorNinth, suspended, minorSeventh],
    lead: [
      [[2, 78, 5.4]], [[3, 71, 3.3], [7, 74, 2.2]], [], [[2, 72, 5.6]],
      [[1, 76, 5.8]], [[1, 83, 3.1], [6, 78, 3.2]], [[4, 76, 3.4]], [],
      [[2, 81, 5.3]], [[3, 84, 3.7]], [[0, 79, 4.3], [6, 74, 3.3]], [[3, 71, 3.5]],
      [[2, 76, 4.3], [7, 79, 3.3]], [[4, 72, 3.6]], [[1, 78, 5.1]], [[1, 76, 6.2]],
    ],
    padLength: 9.1, leadGain: 0.089, padGain: 0.038, padAttack: 0.58, leadAttack: 0.26,
    groove: { bass: [0], kick: [0], rim: [], shaker: [5], bassOffsets: [0],
      bassGain: 0.087, kickGain: 0.072, rimGain: 0, shakerGain: 0.021 },
  },
  // Bright B-flat: anacrusis and broad horn notes across paired relay calls.
  skyPoint: {
    bpm: 112, wave: "sawtooth",
    roots: [46, 50, 51, 53, 46, 43, 51, 53, 43, 50, 51, 48, 46, 51, 53, 46],
    chords: [majorNinth, minorSeventh, majorNinth, suspended, openSixth, minorNinth, majorSeventh, majorNinth,
      minorNinth, minorSeventh, majorNinth, minorSeventh, majorNinth, openSixth, suspended, openSixth],
    lead: [
      [[0, 70, 2.2], [3, 77, 2.2], [6, 79, 1.1]], [[0, 81, 4.3], [6, 77, 1.6]],
      [[1, 79, 2.1], [4, 82, 3.2]], [[2, 84, 2.6], [6, 81, 1.7]],
      [[0, 82, 2.4], [3, 77, 1.9], [6, 74, 1.1]], [[0, 79, 5.1]],
      [[1, 77, 1.7], [3, 79, 2.5], [7, 82, 1.1]], [[1, 84, 4.8]],
      [[0, 86, 3.4], [5, 82, 2.2]], [[0, 81, 3.3], [5, 77, 1.8]],
      [[2, 79, 2.5], [6, 82, 2.2]], [[1, 84, 5.4], [7, 77, 1.1]],
      [[0, 82, 2.4], [3, 77, 2.1], [6, 79, 1.2]], [[0, 82, 4.5], [6, 86, 1.2]],
      [[1, 84, 2.8], [5, 81, 2.1]], [[0, 82, 5.5], [7, 77, 0.8]],
    ],
    padLength: 7.2, leadGain: 0.057, padGain: 0.034, padAttack: 0.24, leadAttack: 0.14,
    groove: { bass: [0, 2, 4, 7], kick: [0, 4, 7], rim: [2, 6], shaker: [1, 5], bassOffsets: [0, 7, 12, 7],
      bassGain: 0.106, kickGain: 0.175, rimGain: 0.098, shakerGain: 0.03 },
  },
  // C-sharp minor. Short bell ticks skip against the even escapement.
  observatory: {
    bpm: 88, wave: "sine",
    roots: [37, 37, 45, 44, 37, 42, 45, 44, 40, 42, 37, 44, 45, 42, 44, 37],
    chords: [closeMinor, minorNinth, majorSeventh, suspended, minorNinth, minorSeventh, majorNinth, [0, 7, 16, 22],
      majorNinth, closeMinor, minorSeventh, suspended, majorSeventh, minorNinth, [0, 7, 16, 22], closeMinor],
    lead: [
      [[0, 85, 0.8], [3, 80, 0.6], [5, 83, 0.8]], [[1, 76, 1.2], [4, 85, 0.7], [7, 80, 0.7]],
      [[0, 84, 0.7], [3, 81, 1.1], [6, 76, 0.8]], [[2, 78, 0.8], [5, 80, 1.2]],
      [[0, 85, 0.8], [3, 80, 0.6], [5, 83, 0.8]], [[1, 81, 1.1], [4, 78, 0.8], [7, 85, 0.8]],
      [[0, 88, 0.9], [3, 83, 0.7], [6, 81, 0.9]], [[2, 84, 0.8], [5, 80, 1.2]],
      [[0, 76, 0.9], [2, 83, 0.8], [5, 88, 1.4]], [[1, 90, 1], [4, 85, 0.8], [7, 81, 0.8]],
      [[0, 80, 1.3], [3, 78, 0.8], [6, 76, 0.7]], [[2, 75, 0.7], [5, 80, 1.3]],
      [[0, 81, 0.8], [3, 88, 0.8], [5, 85, 0.8]], [[1, 78, 1.2], [4, 81, 0.8], [7, 85, 0.7]],
      [[0, 84, 0.8], [3, 78, 0.7], [6, 80, 0.9]], [[2, 85, 2.2], [6, 73, 1.3]],
    ],
    padLength: 6, leadGain: 0.093, padGain: 0.036, padAttack: 0.32, leadAttack: 0.012,
    groove: { bass: [0, 4, 6], kick: [0], rim: [2, 4, 6], shaker: [3, 7], bassOffsets: [0, 7, 12],
      bassGain: 0.099, kickGain: 0.134, rimGain: 0.084, shakerGain: 0.027 },
  },
  // G major. Descending drops trade places with an ascending answer across the barline.
  waterfall: {
    bpm: 96, wave: "triangle",
    roots: [43, 47, 40, 48, 43, 45, 48, 50, 40, 47, 48, 43, 45, 48, 50, 43],
    chords: [majorNinth, minorSeventh, minorNinth, majorSeventh, openSixth, minorSeventh, majorNinth, suspended,
      minorNinth, minorSeventh, majorNinth, majorSeventh, minorNinth, majorSeventh, suspended, openSixth],
    lead: [
      [[0, 83, 1.2], [1, 81, 1.6], [3, 74, 1.4], [6, 71, 2.4]], [[2, 73, 1.1], [4, 74, 1.4], [7, 78, 1.3]],
      [[0, 79, 2.8], [4, 76, 1.4], [6, 71, 1.5]], [[1, 72, 1.1], [2, 76, 1.3], [4, 79, 2.9]],
      [[0, 83, 1.2], [1, 81, 1.6], [3, 74, 1.4], [6, 79, 2.2]], [[2, 76, 1.2], [4, 81, 1.3], [7, 84, 1.3]],
      [[0, 83, 2.2], [3, 79, 1.4], [5, 76, 2]], [[1, 74, 1.1], [2, 76, 1.3], [5, 81, 2.3]],
      [[0, 88, 1.2], [1, 83, 1.4], [3, 79, 1.5], [6, 78, 2.1]], [[2, 74, 1.2], [4, 78, 1.3], [7, 81, 1.3]],
      [[0, 84, 2.2], [3, 83, 1.4], [5, 79, 2.1]], [[1, 78, 1.1], [2, 79, 1.2], [4, 83, 2.8]],
      [[0, 84, 1.2], [1, 81, 1.6], [3, 76, 1.4], [6, 74, 2.2]], [[2, 72, 1.1], [4, 76, 1.5], [7, 79, 1.3]],
      [[0, 81, 2.7], [4, 78, 1.3], [6, 76, 1.5]], [[1, 74, 1.1], [2, 71, 1.3], [4, 79, 3.6]],
    ],
    padLength: 8.2, leadGain: 0.074, padGain: 0.034, padAttack: 0.34, leadAttack: 0.02,
    groove: { bass: [0, 2, 5], kick: [0, 5], rim: [4], shaker: [1, 2, 3, 5, 6, 7], bassOffsets: [0, 12, 7],
      bassGain: 0.094, kickGain: 0.145, rimGain: 0.079, shakerGain: 0.029 },
  },
  // A Dorian. The keeper's tread groups eight eighths as 3+3+2, opening to D major.
  gatesOfMoloch: {
    bpm: 82, wave: "triangle",
    roots: [45, 45, 43, 50, 45, 48, 43, 50, 42, 43, 45, 50, 48, 43, 50, 45],
    chords: [closeMinor, minorNinth, majorNinth, openSixth, closeMinor, majorSeventh, openSixth, majorNinth,
      [0, 6, 15, 22], majorNinth, minorNinth, majorNinth, majorSeventh, openSixth, majorNinth, minorSeventh],
    lead: [
      [[0, 69, 1.7], [3, 76, 1.6], [6, 72, 1.5]], [[1, 71, 1.2], [4, 69, 2.7]],
      [[0, 67, 1.7], [3, 74, 1.6], [6, 71, 1.5]], [[0, 66, 3.7], [6, 69, 1.6]],
      [[0, 69, 1.7], [3, 76, 1.6], [6, 72, 1.5]], [[1, 79, 1.5], [4, 76, 2.7]],
      [[0, 74, 1.7], [3, 71, 1.6], [6, 67, 1.5]], [[0, 78, 3.7], [6, 76, 1.6]],
      [[0, 72, 1.7], [3, 69, 1.6], [6, 66, 1.5]], [[1, 67, 1.2], [4, 71, 2.7]],
      [[0, 69, 1.7], [3, 76, 1.6], [6, 72, 1.5]], [[0, 74, 3.7], [6, 78, 1.6]],
      [[0, 79, 1.7], [3, 76, 1.6], [6, 72, 1.5]], [[1, 74, 1.2], [4, 71, 2.7]],
      [[0, 66, 1.7], [3, 69, 1.6], [6, 74, 1.5]], [[0, 72, 2.6], [3, 71, 1.5], [6, 69, 1.7]],
    ],
    padLength: 6.4, leadGain: 0.079, padGain: 0.038, padAttack: 0.24, leadAttack: 0.06,
    groove: { bass: [0, 3, 6], kick: [0, 3, 6], rim: [3, 6], shaker: [2, 5, 7], bassOffsets: [0, 7, 12],
      bassGain: 0.113, kickGain: 0.173, rimGain: 0.122, shakerGain: 0.024 },
  },
  // E minor opens into E major as the shutters release. The final open fifth
  // gives the warm phrase a landing without fighting the return to the minor pulse.
  mountMoloch: {
    bpm: 78, wave: "triangle",
    roots: [40, 40, 43, 38, 40, 41, 43, 47, 40, 45, 49, 47, 40, 45, 42, 40],
    chords: [closeMinor, [0, 7, 15, 17], majorSeventh, suspended, minorNinth, majorSeventh, majorNinth, [0, 7, 16, 22],
      majorNinth, openSixth, minorSeventh, suspended, majorSeventh, majorNinth, minorSeventh, [0, 7, 14, 24]],
    lead: [
      [[1, 64, 1.7], [4, 67, 1.4], [7, 66, 1]], [[2, 59, 2.3], [6, 64, 1.2]],
      [[0, 67, 2.1], [3, 62, 1.2], [6, 69, 1.5]], [[2, 69, 1.4], [5, 66, 2.7]],
      [[1, 64, 1.4], [4, 71, 1.8], [7, 67, 1]], [[2, 65, 1.6], [5, 69, 1.4], [7, 72, 1]],
      [[0, 67, 2.1], [3, 74, 1.4], [6, 71, 1.6]], [[1, 66, 1.1], [4, 75, 2.3], [7, 78, 1]],
      [[0, 80, 2.4], [3, 76, 1.5], [6, 83, 1.7]], [[1, 81, 1.5], [4, 76, 1.3], [6, 73, 1.8]],
      [[0, 76, 3], [4, 73, 1.2], [6, 80, 1.7]], [[2, 78, 1.3], [4, 83, 2.2], [7, 78, 1]],
      [[0, 76, 1.4], [2, 80, 2.5], [6, 85, 1.5]], [[1, 81, 1.4], [3, 76, 2.2], [6, 73, 1.6]],
      [[0, 78, 2.4], [3, 76, 1.2], [5, 73, 2.2]], [[0, 71, 2.2], [4, 76, 3.5]],
    ],
    padLength: 7.7, leadGain: 0.076, padGain: 0.036, padAttack: 0.28, leadAttack: 0.047,
    groove: { bass: [0, 3, 5, 7], kick: [0, 3, 5], rim: [2, 5, 7], shaker: [1, 4, 7], bassOffsets: [0, 7, 0, 12],
      bassGain: 0.118, kickGain: 0.176, rimGain: 0.111, shakerGain: 0.019 },
    releaseGroove: { bass: [0, 4, 6], kick: [0, 4], rim: [3, 6], shaker: [1, 5, 7], bassOffsets: [0, 12, 7],
      bassGain: 0.094, kickGain: 0.139, rimGain: 0.076, shakerGain: 0.025 },
  },

};

function isNewChapter(id: SoundtrackId): id is NewChapter {
  return Object.prototype.hasOwnProperty.call(chapterScores, id);
}

export const arrangements: Record<SoundtrackId, Arrangement> = {
  ...originalArrangements,
  ...Object.fromEntries(Object.entries(chapterScores).map(([id, score]) => [id, {
    bpm: score.bpm, roots: score.roots, wave: score.wave,
    melody: score.lead.flatMap(bar => Array.from({ length: 8 }, (_, beat) => bar.find(note => note[0] === beat)?.[1] ?? null)),
  }])) as Record<NewChapter, Arrangement>,
};

function chapterGroove(score: ChapterScore, bar: number): Groove {
  return bar >= 8 && score.releaseGroove ? score.releaseGroove : score.groove;
}

function chapterNotes(score: ChapterScore, bar: number, beat: number): MusicNote[] {
  const eighth = 30 / score.bpm;
  const root = score.roots[bar];
  const groove = chapterGroove(score, bar);
  const notes: MusicNote[] = [];
  if (beat === 0) {
    for (const offset of score.chords[bar]) {
      notes.push({ midi: root + 12 + offset, duration: eighth * score.padLength,
        gain: score.padGain, wave: "sine", attack: score.padAttack });
    }
  }
  const bass = groove.bass.indexOf(beat);
  if (bass >= 0) {
    notes.push({ midi: root - 12 + groove.bassOffsets[bass], duration: eighth * (beat === 0 ? 2.15 : 1.25),
      gain: groove.bassGain * (beat === 0 ? 1 : 0.81), wave: "triangle", instrument: "bass" });
  }
  for (const [onset, midi, length] of score.lead[bar]) {
    if (onset === beat) notes.push({ midi, duration: eighth * length, gain: score.leadGain, wave: score.wave, attack: score.leadAttack });
  }
  return notes;
}

function chapterPercussion(id: NewChapter, bar: number, beat: number, pulse: number): MusicPercussion[] {
  const groove = chapterGroove(chapterScores[id], bar);
  const events: MusicPercussion[] = [];
  const cadence = bar % 4 === 3;
  if (groove.kick.includes(beat) && (beat === 0 || !cadence || id === "gatesOfMoloch")) {
    events.push({ kind: "kick", duration: 0.22, gain: groove.kickGain * (beat === 0 ? 1 : 0.73) * pulse });
  }
  if (groove.rim.includes(beat)) {
    events.push({ kind: "rim", duration: 0.095, gain: groove.rimGain * (cadence ? 0.78 : 1) * pulse });
  }
  if (groove.shaker.includes(beat) && (!cadence || beat < 5 || id === "gatesOfMoloch")) {
    events.push({ kind: "shaker", duration: 0.08, gain: groove.shakerGain * pulse });
  }
  return events;
}

const mountRoots = [40, 40, 40, 40, 40, 40, 38, 41, 40, 41, 40, 35, 40, 40, 38, 40];
const mountReplies: ReadonlyArray<readonly [beat: number, midi: number][]> = [
  [], [[6, 55]], [[3, 52]], [[4, 47]], [[3, 55], [6, 52]], [[4, 59]], [[3, 53]],
  [[2, 53], [5, 47]], [[1, 55], [4, 59], [6, 52]], [[2, 53], [5, 55]],
  [[1, 52], [4, 47], [6, 55]], [[2, 53], [5, 47]], [[4, 55]], [], [[2, 47]], [],
];

function mountBossNotes(bar: number, beat: number, phase: MountMusicPhase): MusicNote[] {
  const opening = bar < 4;
  const climax = bar >= 8 && bar < 12;
  const ending = bar >= 12;
  const underPressure = phase === "shell" || phase === "circuits";
  const restoring = phase === "restore";
  const root = restoring && mountRoots[bar] === 41 ? 40 : mountRoots[bar];
  const notes: MusicNote[] = [];
  if (beat === 0 || beat === 4 || climax && beat === 6) {
    notes.push({ midi: root, wave: "triangle", instrument: "bass", gain: restoring ? 0.058 : 0.115,
      duration: beat === 0 ? 0.83 : 0.39 });
    if (underPressure) notes.push({ midi: root - 12, wave: "triangle", instrument: "bass", gain: 0.047, duration: 0.39 });
  }
  if (beat === 0) {
    for (const offset of restoring ? [0, 7, 12] : [0, 7]) {
      notes.push({ midi: root + 12 + offset, wave: restoring ? "sine" : "triangle",
        gain: restoring ? 0.037 : climax ? 0.034 : 0.022, attack: 0.22, duration: 2.26 });
    }
  }
  for (const [onset, pitch] of mountReplies[bar]) {
    if (onset !== beat) continue;
    const resolvedPitch = restoring && pitch === 53 ? 52 : pitch;
    notes.push({ midi: resolvedPitch, wave: restoring ? "sine" : "triangle", attack: 0.06,
      gain: climax ? 0.081 : restoring ? 0.044 : 0.059, duration: 0.38 });
    if (!restoring && !opening && !ending) notes.push({
      midi: resolvedPitch + 12, wave: "sine", attack: 0.043, gain: 0.022, duration: 0.22,
    });
  }
  if (!restoring && beat === 7 && (bar === 3 || bar === 7 || bar === 11)) {
    notes.push({ midi: 71, wave: "sine", attack: 0.005, gain: 0.042, duration: 0.31 });
    notes.push({ midi: 82, wave: "sine", attack: 0.008, gain: 0.021, duration: 0.17 });
  }
  return notes;
}

function mountBossPulse(bar: number, beat: number, phase: MountMusicPhase): MusicPercussion[] {
  const density = bar < 4 ? 0.86 : bar < 8 ? 0.98 : bar < 12 ? 1.1 : 0.84;
  const pressure = phase === "circuits" ? 1.16 : phase === "shell" ? 1.09 : phase === "restore" ? 0.63 : 1;
  const strength = density * pressure * (beat === 0 ? 1 : 0.86);
  const events: MusicPercussion[] = [];
  if (beat % 2 === 0) {
    events.push({ kind: "lub", duration: 0.15, gain: 0.32 * strength });
    events.push({ kind: "dub", delay: 0.17, duration: 0.105, gain: 0.172 * strength });
  }
  if (phase === "circuits" && (beat === 3 || beat === 7)) {
    events.push({ kind: "rim", gain: 0.046, duration: 0.077 });
  }
  return events;
}

export function musicTempo(id: SoundtrackId, mountPhase?: MountMusicPhase): number {
  return id === "mountMoloch" && mountPhase ? MOUNT_BOSS_BPM : arrangements[id].bpm;
}

export function notesForMusicStep(id: SoundtrackId, index: number, mountPhase?: MountMusicPhase): MusicNote[] {
  const arrangement = arrangements[id];
  const step = ((index % MUSIC_STEPS_PER_CYCLE) + MUSIC_STEPS_PER_CYCLE) % MUSIC_STEPS_PER_CYCLE;
  const eighth = 30 / arrangement.bpm;
  const bar = Math.floor(step / 8);
  const beat = step % 8;
  if (id === "mountMoloch" && mountPhase) return mountBossNotes(bar, beat, mountPhase);
  if (isNewChapter(id)) return chapterNotes(chapterScores[id], bar, beat);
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

export function percussionForMusicStep(id: SoundtrackId, index: number, mountPhase?: MountMusicPhase): MusicPercussion[] {
  const step = ((index % MUSIC_STEPS_PER_CYCLE) + MUSIC_STEPS_PER_CYCLE) % MUSIC_STEPS_PER_CYCLE;
  const bar = Math.floor(step / 8);
  const beat = step % 8;
  const pulse = 0.94 + ((bar * 3 + beat) % 5) * 0.025;
  if (id === "mountMoloch" && mountPhase) return mountBossPulse(bar, beat, mountPhase);
  if (isNewChapter(id)) return chapterPercussion(id, bar, beat, pulse);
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
  const attack = note.attack ?? (note.instrument === "bass" ? 0.012 : note.wave === "sawtooth" ? 0.08 : 0.018);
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
  at += event.delay ?? 0;
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0.0001, at);
  envelope.gain.linearRampToValueAtTime(event.gain, at + (event.kind === "kick" ? 0.006 : 0.003));
  envelope.gain.exponentialRampToValueAtTime(0.0001, at + event.duration);
  envelope.connect(destination);
  if (event.kind === "lub" || event.kind === "dub") {
    const oscillator = context.createOscillator();
    oscillator.type = "triangle";
    const lub = event.kind === "lub";
    oscillator.frequency.setValueAtTime(lub ? 117 : 102, at);
    oscillator.frequency.exponentialRampToValueAtTime(lub ? 48 : 59, at + (lub ? 0.096 : 0.072));
    oscillator.connect(envelope);
    oscillator.start(at);
    oscillator.stop(at + event.duration + 0.01);
    return { source: oscillator, nodes: [oscillator, envelope] };
  }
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
