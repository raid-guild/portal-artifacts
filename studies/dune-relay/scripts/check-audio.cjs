const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const Module = require('node:module');
Module._extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename);

const { LEVEL_ORDER, LEVELS } = require('../src/game/levels.ts');
const { EMPTY_SAVE } = require('../src/game/save.ts');
const { getUnlockedSoundtracks, normalizeAudioPreferences, SOUNDTRACKS } = require('../src/game/soundtracks.ts');
const { musicTempo, arrangements, MUSIC_STEPS_PER_CYCLE, notesForMusicStep, percussionForMusicStep, scheduleMusicPercussion } = require('../src/game/music.ts');
assert.equal(MUSIC_STEPS_PER_CYCLE, 128, 'sixteen eight-step bars form one score cycle');
const expected = {
  oasis: { bpm: 83, first: [60, 67, 72, 36, 72] },
  caravan: { bpm: 97, first: [55, 62, 65, 31] },
  gatehouse: { bpm: 87, first: [62, 69, 74, 38, 74] },
  farmland: { bpm: 92, first: [60, 67, 72, 36, 72] },
  town: { bpm: 90, first: [62, 69, 74, 38, 74] },
  castle: { bpm: 85, first: [60, 67, 72, 36, 72] },
  river: { bpm: 94, first: [62, 69, 74, 38, 74] },
  collection: { bpm: 98, first: [62, 69, 74, 38, 74] },
};
for (const [id, { bpm, first }] of Object.entries(expected)) {
  assert.equal(arrangements[id].bpm, bpm, `${id} tempo`);
  assert.equal(SOUNDTRACKS.find(track => track.id === id).bpm, bpm, `${id} displayed tempo`);
  assert.deepEqual(notesForMusicStep(id, 0).map(note => note.midi), first, `${id} opening score pitches unchanged`);
  const eighth = 30 / bpm;
  const voiceEnds = [];
  let maxVoices = 0;
  for (let step = 0; step < MUSIC_STEPS_PER_CYCLE; step++) {
    const notes = notesForMusicStep(id, step);
    const drums = percussionForMusicStep(id, step);
    assert.deepEqual(notes, notesForMusicStep(id, step + MUSIC_STEPS_PER_CYCLE), `${id} repeats exactly after a cycle`);
    assert.deepEqual(drums, percussionForMusicStep(id, step + MUSIC_STEPS_PER_CYCLE), `${id} rhythm repeats exactly after a cycle`);
    if (step % 8 === 0) assert(drums.some(hit=>hit.kind==='kick'), `${id} has a downbeat`);
    const at = step * eighth;
    for (let i = voiceEnds.length - 1; i >= 0; i--) if (voiceEnds[i] <= at) voiceEnds.splice(i, 1);
    for (const note of notes) {
      assert.ok(Number.isInteger(note.midi) && note.midi >= 0 && note.midi <= 127);
      assert.ok(note.duration > 0 && Number.isFinite(note.duration));
      assert.ok(note.gain > 0 && note.gain < 1);
      voiceEnds.push(at + note.duration + 0.02);
    }
    for (const hit of drums) {
      assert.ok(hit.duration > 0 && hit.gain > 0 && hit.gain < 1);
      voiceEnds.push(at + hit.duration + 0.01);
    }
    maxVoices = Math.max(maxVoices, voiceEnds.length);
  }
  assert.ok(maxVoices < 32, `${id} score stays under the live voice cap at normal timing`);
}
const oasisBass = Array.from({length: MUSIC_STEPS_PER_CYCLE}, (_, step) => notesForMusicStep('oasis', step).filter(note => note.instrument === 'bass'));
assert(oasisBass.flat().length > 30, 'Oasis has a repeating bass groove');
assert.deepEqual(notesForMusicStep('oasis', 0).at(-1), { midi: 72, duration: (30 / 83) * 1.45, gain: 0.085, wave: 'triangle' }, 'Oasis opening melody preserved');
const expectedOriginalNonBassHashes = {
  caravan: '54fe1508a35d3a3d40ab6dfb002bbc1a377762ddaefffc0dd67b6187506b1745',
  gatehouse: '697daf465079b4764653794e78b8e6b528d5ffc632a7e875bceac5dd33f2e379',
  farmland: '279ab17292b001d435cf0f43262ecc76d369731d842f64c3617f6204bdfa2968',
  town: 'f395cb3ee624658ec5c1e9b7db27fa2ce341c3ac2efbaed6fb29a1bfb027528a',
  castle: 'cf0e6454203b83b47db5579d22a96e1f4dea70be24cf9f41dfaadff9a07ea38d',
  river: 'ea4486c52304b5de672a9872aa82c03de0df8971d29476b5b8f9e739a2c507bf',
  collection: 'fb3cda02fc36b6f352a6c1e2114a63bcc31a62c3039a4e2628bde8b1b25d6ca8',
};
for (const [id, expectedHash] of Object.entries(expectedOriginalNonBassHashes)) {
  const events = Array.from({length:MUSIC_STEPS_PER_CYCLE},(_,step)=>notesForMusicStep(id,step).filter(note=>note.instrument !== 'bass'));
  assert.equal(createHash('sha256').update(JSON.stringify(events)).digest('hex'), expectedHash, `${id} melody, chords, and accents preserved`);
  assert(Array.from({length:MUSIC_STEPS_PER_CYCLE},(_,step)=>notesForMusicStep(id,step)).flat().some(note=>note.instrument==='bass'), `${id} has bass`);
  assert(Array.from({length:MUSIC_STEPS_PER_CYCLE},(_,step)=>percussionForMusicStep(id,step)).flat().some(hit=>hit.kind==='kick'), `${id} has drums`);
}
const oasisEvents=Array.from({length:MUSIC_STEPS_PER_CYCLE},(_,step)=>notesForMusicStep('oasis',step));
const oasisDrums=Array.from({length:MUSIC_STEPS_PER_CYCLE},(_,step)=>percussionForMusicStep('oasis',step));
assert.equal(createHash('sha256').update(JSON.stringify(oasisEvents)).digest('hex'),'ab6a0d374e68014b0fc414b76f85ed8e7c9c4b09834b8ce46434c47f5b104187','approved Oasis notes unchanged');
assert.equal(createHash('sha256').update(JSON.stringify(oasisDrums)).digest('hex'),'6eddcdade785899a9ea6a24ccad123aae6c963ce5e9b45cdd46cd2389184f2b7','approved Oasis drums unchanged');
const distinctGrooves=new Set(Object.keys(expected).map(id=>createHash('sha256').update(JSON.stringify(Array.from({length:MUSIC_STEPS_PER_CYCLE},(_,step)=>percussionForMusicStep(id,step).map(hit=>hit.kind)))).digest('hex')));
assert.equal(distinctGrooves.size,8,'each chapter has a distinct percussion pattern');
assert.deepEqual(percussionForMusicStep('oasis', 0).map(hit => hit.kind), ['kick']);
assert.deepEqual(percussionForMusicStep('oasis', 2).map(hit => hit.kind), ['rim']);
assert.deepEqual(percussionForMusicStep('oasis', 3).map(hit => hit.kind), ['shaker']);
assert(percussionForMusicStep('oasis', 0)[0].gain > 0.2, 'kick has enough midrange attack to read over the melody');
assert(percussionForMusicStep('oasis', 2)[0].gain > 0.15, 'backbeat is prominent in the full mix');
assert(percussionForMusicStep('oasis', 3)[0].gain > 0.035, 'shaker supports the groove');
assert.deepEqual(getUnlockedSoundtracks(EMPTY_SAVE), ['oasis']);
assert.deepEqual(getUnlockedSoundtracks({ ...EMPTY_SAVE, completed: ['openWaterway'], oasisTransition: 'film' }), ['oasis'], 'completion before arrival does not unlock the next chapter');
assert.deepEqual(getUnlockedSoundtracks({ ...EMPTY_SAVE, oasisTransition: 'arrival' }), ['oasis', 'caravan']);
assert.deepEqual(getUnlockedSoundtracks({ ...EMPTY_SAVE, oasisTransition: 'ready', transition: { from: 'caravan', to: 'gatehouse', stage: 'film' } }), ['oasis', 'caravan'], 'Gatehouse waits for its arrival');
assert.deepEqual(getUnlockedSoundtracks({ ...EMPTY_SAVE, oasisTransition: 'ready', transition: { from: 'caravan', to: 'gatehouse', stage: 'arrival' } }), ['oasis', 'caravan', 'gatehouse']);
assert.deepEqual(getUnlockedSoundtracks({ ...EMPTY_SAVE, completed: ['openTheCrossing'] }), ['oasis', 'caravan', 'gatehouse']);
assert.deepEqual(normalizeAudioPreferences({ muted: true, sfx: 0.5, ambience: 0.3 }), { muted: true, sfx: 0.5, ambience: 0.3, music: 0.25, track: 'auto' });
assert.deepEqual(normalizeAudioPreferences({ muted: 'yes', sfx: Infinity, ambience: -2, music: 4, track: 'unknown' }), { muted: false, sfx: 0.7, ambience: 0, music: 1, track: 'auto' });

const fullOriginalHashes = {
  oasis: '18028977e12e35c7bd517bffee96201d9f754215fc01a92ee546ee054c964077',
  caravan: 'd0005e482a0b213edab28776a3272f1f4b6034871d405b89c91af923e2132746',
  gatehouse: 'd454f9051864d8ea0a6d660debffdf9fb952aed7b6fb1857e5e09bbf50f0bbd6',
  town: '89a620d197d394a187927b088e9c8b254cd731d0d06b08c431157696ae7841ed',
  castle: '762e725198f70169f2c143806844e55fff70c184c828d6fcfe17c397a81297e4',
  river: '3f6568ba95ef4ec9f6073f05b1744d54947b4f1f509a5a78e87d7b15461108be',
  collection: 'f36532e0832b560f53f7410567108aa7e6694b9329c6fd6d32879d953250d1da',
  farmland: '84dfc0456df9d72a68787083acb43243c453ae60f87c1eee1e3e54953713792f',
};
const newTracks = ['balloon', 'raida', 'skyPoint', 'observatory', 'waterfall', 'gatesOfMoloch', 'mountMoloch'];
const allTracks = [...Object.keys(expected), ...newTracks];
const exporter = path.join(__dirname, 'export-music.cjs');
const exportList = (...args) => JSON.parse(execFileSync(process.execPath, [exporter, '--list', ...args], { encoding: 'utf8' }));
assert.deepEqual(exportList().map(track => track.id), allTracks);
assert.deepEqual(exportList('--track', newTracks.join(',')), newTracks.map((id, i) => ({
  id, chapter: 9 + i, title: SOUNDTRACKS.find(track => track.id === id).title,
})));
assert.deepEqual(exportList('--track', 'skyPoint').map(track => track.id), ['skyPoint']);
assert.deepEqual(new Set(SOUNDTRACKS.map(track => track.id)), new Set(allTracks));
assert.equal(SOUNDTRACKS.length, allTracks.length);
const contours = new Set();
const rhythms = new Set();
for (const id of allTracks) {
  const score = Array.from({ length: 128 }, (_, step) => [notesForMusicStep(id, step), percussionForMusicStep(id, step)]);
  if (id in fullOriginalHashes) {
    assert.equal(createHash('sha256').update(JSON.stringify(score)).digest('hex'), fullOriginalHashes[id], `${id} full score unchanged`);
  }
  rhythms.add(JSON.stringify(score.map(([, hits]) => hits.map(hit => hit.kind))));
  const { bpm, melody, roots } = arrangements[id];
  assert.equal(SOUNDTRACKS.find(track => track.id === id).bpm, bpm);
  const origin = melody.find(note => note !== null);
  contours.add(JSON.stringify(melody.map(note => note === null ? null : note - origin)));
  assert.equal(roots.length, 16);
  if (!newTracks.includes(id)) continue;
  assert.equal(melody.length, 128);
  assert.deepEqual(normalizeAudioPreferences({ track: id }).track, id);
  const endTimes = [];
  const eighth = 30 / bpm;
  for (let step = -128; step < 256; step++) {
    const [notes, hits] = score[(step + 128) % 128];
    assert.deepEqual(notesForMusicStep(id, step), notes);
    assert.deepEqual(percussionForMusicStep(id, step), hits);
    const at = step * eighth;
    for (let i = endTimes.length - 1; i >= 0; i--) if (endTimes[i] <= at) endTimes.splice(i, 1);
    for (const note of notes) {
      assert(Number.isInteger(note.midi) && note.midi >= 0 && note.midi <= 127);
      const attack = note.attack ?? 0.012;
      assert(Number.isFinite(note.duration) && Number.isFinite(attack) && attack > 0 && attack < note.duration);
      assert(note.gain > 0 && note.gain < 1);
      endTimes.push(at + note.duration + 0.02);
    }
    for (const hit of hits) {
      assert(Number.isFinite(hit.duration) && hit.duration > (hit.kind === 'kick' ? 0.12 : 0.003));
      assert(hit.gain > 0 && hit.gain < 1);
      endTimes.push(at + hit.duration + 0.01);
    }
    assert(endTimes.length < 32, `${id} remains within voice budget including the loop seam`);
  }
}
assert.equal(contours.size, allTracks.length, 'each melody has its own rhythm and pitch contour');
assert.equal(rhythms.size, allTracks.length, 'each chapter has a distinct percussion pattern');
assert.deepEqual(Array.from({ length: 8 }, (_, step) => step).filter(beat =>
  percussionForMusicStep('gatesOfMoloch', beat + 120).some(hit => hit.kind === 'kick')), [0, 3, 6], 'Gates retains the 3–3–2 cadence at the loop seam');

const mountainKicks = offset => Array.from({ length: 8 }, (_, beat) => beat)
  .filter(beat => percussionForMusicStep('mountMoloch', offset + beat).some(hit => hit.kind === 'kick'));
assert.deepEqual(mountainKicks(0), [0, 3, 5], 'Mount Moloch starts with a staggered industrial pulse');
assert.deepEqual(mountainKicks(64), [0, 4], 'the release makes room for a warmer phrase');
assert(notesForMusicStep('mountMoloch', 0).some(note => note.midi === 67 && note.wave === 'sine'));
assert(notesForMusicStep('mountMoloch', 64).some(note => note.midi === 68 && note.wave === 'sine'));
const mountain = musicTempo('mountMoloch', 'mountain');
assert.equal(mountain, 88);
assert.equal(musicTempo('mountMoloch'), 78, 'the cinematic Mount score retains its tempo');
assert.equal(musicTempo('gatesOfMoloch', 'restore'), arrangements.gatesOfMoloch.bpm);
for (const phase of ['mountain', 'shell', 'circuits', 'restore']) {
  for (let step = 0; step < MUSIC_STEPS_PER_CYCLE; step += 2) {
    const hits = percussionForMusicStep('mountMoloch', step, phase);
    assert.deepEqual(hits.map(({kind, duration, delay}) => [kind, duration, delay ?? 0]),
      [['lub', 0.15, 0], ['dub', 0.105, 0.17]]);
    assert(hits[0].gain > hits[1].gain);
  }
}
const mountHits = phase => percussionForMusicStep('mountMoloch', 64, phase);
assert(mountHits('circuits')[0].gain > mountHits('mountain')[0].gain);
assert(mountHits('restore')[0].gain < mountHits('mountain')[0].gain);
const mountNotes = (step, phase) => notesForMusicStep('mountMoloch', step, phase);
assert(mountNotes(0, 'shell').some(note => note.midi === 28));
assert(!mountNotes(0, 'restore').some(note => note.midi === 28));
assert(mountNotes(58, 'shell').some(note => note.midi === 53));
assert(!mountNotes(58, 'restore').some(note => note.midi === 53));
assert.deepEqual(mountHits('mountain'), percussionForMusicStep('mountMoloch', 64 + MUSIC_STEPS_PER_CYCLE, 'mountain'));
const transitionOrigins = ['collection', ...newTracks];
for (const [i, id] of newTracks.entries()) {
  const from = transitionOrigins[i];
  const level = LEVEL_ORDER.find(level => LEVELS[level].chapter === id);
  const previousLevels = LEVEL_ORDER.filter(level => LEVELS[level].chapter === from);
  const transition = { from, to: id };
  for (const stage of ['film', 'handoff', 'atlas']) {
    const save = { ...EMPTY_SAVE, region: from, completed: previousLevels, transition: { ...transition, stage } };
    assert(!getUnlockedSoundtracks(save).includes(id), `${id} waits through ${stage}`);
  }
  for (const save of [
    { ...EMPTY_SAVE, region: id },
    { ...EMPTY_SAVE, [id + 'Ready']: true },
    { ...EMPTY_SAVE, transition: { ...transition, stage: 'arrival' } },
    ...(level ? [{ ...EMPTY_SAVE, completed: [level] }] : []),
  ]) {
    const unlocked = getUnlockedSoundtracks(save);
    assert(unlocked.includes(id), `${id} unlocks when reached`);
    assert(!newTracks.slice(i + 1).some(future => unlocked.includes(future)), `${id} never unlocks a future track`);
  }
}

class Param {
  value = 1;
  setTargetAtTime(value) { this.value = value; }
  setValueAtTime(value) { this.value = value; }
  linearRampToValueAtTime(value) { this.value = value; }
  exponentialRampToValueAtTime(value) { this.value = value; }
  cancelScheduledValues() {}
}
class Node {
  connect(other) { this.connectedTo = other; return other; }
  disconnect() {}
  start() {}
  stop() { this.stopped = true; }
}
let contexts = 0;
let buffers = 0;
class AudioContextFake {
  constructor() { contexts++; this.currentTime = 0; this.sampleRate = 8000; this.state = 'suspended'; this.destination = new Node(); }
  createGain() { const node = new Node(); node.gain = new Param(); return node; }
  createOscillator() { const node = new Node(); node.frequency = new Param(); return node; }
  createBiquadFilter() { const node = new Node(); node.frequency = new Param(); node.Q = new Param(); return node; }
  createDelay() { const node = new Node(); node.delayTime = new Param(); return node; }
  createWaveShaper() { return new Node(); }
  createBufferSource() { return new Node(); }
  createBuffer(_channels, length) { buffers++; return { getChannelData: () => new Float32Array(length) }; }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
}
const listeners = new Map();
global.window = { addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) };
global.document = { hidden: false, addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) };
global.AudioContext = AudioContextFake;
const { GameAudio } = require('../src/game/audio.ts');
const { SOUND_CUE_CATALOG, soundRecipe, scheduleSfxRecipe } = require('../src/game/sfx.ts');
assert.equal(new Set(SOUND_CUE_CATALOG.map(cue=>cue.id)).size,SOUND_CUE_CATALOG.length,'one soundboard entry per cue');
for (const {id} of SOUND_CUE_CATALOG) {
  const recipe=soundRecipe(id,Infinity);
  assert(recipe.parts.length>0&&recipe.parts.length<=16,`${id} finite recipe`);
  for(const part of recipe.parts) assert(part.delay>=0&&part.duration>0&&part.duration<=1.5&&Number.isFinite(part.gain),`${id} bounded part`);
}
assert.deepEqual(soundRecipe('cascade',Infinity),soundRecipe('cascade',8),'variation clamps at eight');
assert.notDeepEqual(soundRecipe('jet').parts,soundRecipe('flywheel').parts,'power effects have distinct scores');

const flutter = soundRecipe('scarabFlutter');
assert(flutter.parts.filter(part => part.kind === 'noise').length >= 4, 'flutter has repeated soft wingbeats');
assert(flutter.parts.some(part => part.kind === 'tone' && part.end > part.start), 'flutter includes a short rising chirp');
const flutterLength = Math.max(...flutter.parts.map(part => part.delay + part.duration));
assert(flutterLength < 0.25 && flutter.cooldown > flutterLength, 'the cue stays short and swarm calls cannot layer continuously');
assert(flutter.parts.every(part => part.gain < 0.05), 'the wingbeat is quieter than a power impact');
assert.notDeepEqual(soundRecipe('scarabFlutter', 3).parts, flutter.parts, 'different takeoffs can vary in pitch');
const relayBuzz = soundRecipe('relayBuzz');
const buzzLength = Math.max(...relayBuzz.parts.map(part => part.delay + part.duration));
assert(relayBuzz.parts.some(part => part.kind === 'noise') && relayBuzz.parts.some(part => part.wave === 'sawtooth'));
assert(buzzLength < 0.3 && relayBuzz.cooldown > buzzLength, 'relay sparks share a short, throttled cue');


(async () => {
  const audio = new GameAudio();
  audio.setScene('oasis', 'auto', false);
  audio.setLevels(false, 0.7, 0.22, 0.25);
  assert.equal(contexts, 0, 'no context or timer before user gesture');
  assert.equal(audio.scheduler, undefined);
  await audio.unlock();
  assert.equal(contexts, 1);
  assert.equal(audio.currentRun.id, 'oasis');
  assert.ok(audio.scheduler, 'music scheduler starts after gesture');
  const buffersBeforeDrums = buffers;
  const drumsContext = new AudioContextFake();
  const drumsDestination = drumsContext.createGain();
  const rim = scheduleMusicPercussion(drumsContext, drumsDestination, {kind:'rim',duration:0.07,gain:0.03}, 0);
  const shaker = scheduleMusicPercussion(drumsContext, drumsDestination, {kind:'shaker',duration:0.08,gain:0.01}, 0.1);
  assert.equal(rim.nodes.length, 3);
  assert.equal(shaker.source.buffer, rim.source.buffer, 'percussion shares one deterministic noise buffer per context');
  assert.equal(buffers, buffersBeforeDrums + 1, 'one music noise buffer allocated per context');
  const sfxContext=new AudioContextFake();
  const sfxDestination=sfxContext.createGain();
  const sfxBufferStart=buffers;
  const firstSfx=scheduleSfxRecipe(sfxContext,sfxDestination,soundRecipe('jet'),0);
  const secondSfx=scheduleSfxRecipe(sfxContext,sfxDestination,soundRecipe('saltBreak'),0.2);
  assert.equal(buffers,sfxBufferStart+1,'SFX noise shares one deterministic buffer per context');
  assert(firstSfx.length>=3&&secondSfx.length>=2,'layered cues schedule complete groups');
  const run = audio.currentRun;
  const nextAt = run.nextAt;
  await audio.unlock();
  assert.equal(run.nextAt, nextAt, 'repeat gesture unlock does not restart the song clock');
  audio.setScene('oasis', 'auto', false);
  assert.equal(audio.currentRun, run, 'map and board in same chapter retain music position');
  audio.setScene('gatehouse', 'oasis', false);
  assert.equal(audio.currentRun, run, 'manual old music survives region change');
  assert.ok(audio.machinery, 'Gatehouse ambience switches to river and machine');
  audio.setScene('gatehouse', 'auto', false);
  assert.equal(audio.currentRun.id, 'gatehouse');
  assert.notEqual(audio.currentRun, run, 'chapter change crossfades');
  for (const id of newTracks) {
    audio.setScene(id, 'auto', false);
    assert.equal(audio.currentRun.id, id, 'Follow chapter selects the exact regional score');
  }
  const boss = audio.currentRun;
  assert.equal(boss.targetGain, 3);
  assert.equal(boss.gain.connectedTo, audio.bossMusic);
  const limiter = audio.bossLimiter;
  assert.equal(audio.bossMusic.connectedTo, limiter);
  assert.equal(limiter.oversample, '2x');
  assert.equal(limiter.curve.length, 4097);
  assert.equal(limiter.curve[2048], 0);
  assert.equal(limiter.curve[2048 + 512], 0.25);
  assert(limiter.curve.at(-1) <= 0.5);
  for (const [volume, expected] of [[0, 0], [0.25, 0.384], [0.5, 0.576], [0.75, 0.768], [1, 0.96]]) {
    audio.setLevels(false, 0.7, 0.22, volume);
    assert(Math.abs(audio.bossMusic.gain.value - expected) < 1e-12);
    assert.equal(audio.music.gain.value, volume * 0.48);
    assert.equal(audio.currentRun, boss, 'slider preserves the current music run');
  }
  audio.setLevels(false, 0.7, 0.22, 0.25);
  audio.setScene('mountMoloch', 'mountMoloch', false);
  assert.equal(audio.currentRun, boss, 'pinning Mount retains the live boss run');
  audio.setScene('mountMoloch', 'mountMoloch', true, true);
  assert.equal(audio.currentRun.gain.connectedTo, audio.music, 'cinematics use the original mix path');
  audio.setScene('oasis', 'raida', false);
  const manualRun = audio.currentRun;
  audio.setScene('waterfall', 'raida', false);
  assert.equal(audio.currentRun, manualRun, 'manual new score persists across region change');
  audio.setScene('gatehouse', 'auto', false);
  assert.equal(audio.currentRun.id, 'gatehouse');
  assert.ok(audio.musicVoices.size <= 32, 'music polyphony bounded');
  audio.play('jet');
  assert.ok(audio.sfxGroups.size > 0);
  const initialGroup=[...audio.sfxGroups][0];
  assert.equal(initialGroup.voices.length,soundRecipe('jet').parts.length,'whole Jet group admitted');
  audio.play('jet');
  assert.equal(audio.sfxGroups.size,1,'per-cue cooldown suppresses repeated hits');
  audio.stopTransientSounds();
  for(let i=0;i<24;i++)audio.play('ui');
  assert.equal(audio.voices,24,'low priority cues fill but do not exceed cap');
  audio.play('flywheel');
  assert.equal(audio.sfxGroups.size,25-soundRecipe('flywheel').parts.length,'high priority group evicts only enough whole low priority groups');
  assert([...audio.sfxGroups].some(group=>group.voices.length===soundRecipe('flywheel').parts.length),'Flywheel admitted as a whole group');
  assert(audio.voices<=24,'SFX voice cap respected');
  const activeCount=()=>[...audio.sfxGroups].reduce((sum,group)=>sum+group.active.size,0);
  audio.stopTransientSounds();
  audio.play('swap');
  const partial=[...audio.sfxGroups][0];
  partial.voices[0].source.onended();
  partial.voices[1].source.onended();
  assert.equal(partial.active.size,1,'natural ends decrement the live voice count');
  for(let i=0;i<23;i++)audio.play('ui');
  assert.equal(activeCount(),24);
  audio.play('prism');
  assert(!audio.sfxGroups.has(partial),'older partly ended group can be evicted');
  assert.equal(audio.voices,activeCount(),'eviction subtracts only remaining voices');
  assert.equal(activeCount(),24,'priority admission keeps the physical source cap');
  for(const voice of partial.voices)voice.source.onended();
  assert.equal(audio.voices,activeCount(),'late and double end callbacks cannot undercount');
  const nextLow=[...audio.sfxGroups].find(group=>group.priority===1);
  nextLow.voices[0].source.onended();
  audio.play('ui');
  assert.equal(audio.voices,activeCount(),'further admission follows the actual live count');
  assert(activeCount()<=24);
  audio.stopTransientSounds();
  for(let i=0;i<3;i++){audio.context.currentTime+=.1;audio.play('cascade');}
  for(let i=0;i<12;i++)audio.play('ui');
  const medium=[...audio.sfxGroups].filter(group=>group.priority===2);
  assert.equal(activeCount(),24);
  audio.play('prism');
  assert(medium.every(group=>audio.sfxGroups.has(group)),'highest eligible priority survives while lower priority groups are available');
  assert.equal(audio.voices,activeCount());
  assert(activeCount()<=24);
  audio.setSfxTuning({roomMix:10,cueGain:10});
  assert.equal(audio.roomMix,.35);assert.equal(audio.cueGain,1.5);
  audio.stopTransientSounds();
  assert.equal(audio.sfxGroups.size, 0);
  assert(initialGroup.voices.every(voice=>voice.source.stopped),'stopping transient sounds cancels scheduled tails');
  assert.ok(audio.scheduler, 'stopping SFX does not stop the music');
  const takeoffTime = audio.context.currentTime;
  audio.play('scarabFlutter');
  assert.equal(audio.sfxGroups.size, 1, 'the first takeoff plays through the normal effects bus');
  audio.context.currentTime = takeoffTime + 0.12;
  for (let insect = 0; insect < 10; insect++) audio.play('scarabFlutter');
  assert.equal(audio.sfxGroups.size, 1, 'closely grouped takeoffs share the flutter cooldown');
  audio.context.currentTime = takeoffTime + 0.31;
  audio.play('scarabFlutter');
  assert.equal(audio.sfxGroups.size, 2, 'a later takeoff plays after the cooldown');
  assert(audio.voices <= 24);
  audio.setLevels(true, 0.7, 0.22, 0.25);
  audio.play('scarabFlutter');
  assert.equal(audio.sfxGroups.size, 0, 'mute cancels the flutter and suppresses future calls');
  audio.setLevels(false, 0, 0.22, 0);
  assert.equal(audio.sfx.gain.value, 0, 'the existing effects volume can silence the cue');
  audio.setLevels(false, 0.7, 0.22, 0.25);

  const releaseTime = audio.context.currentTime;
  audio.play('relayBuzz');
  audio.context.currentTime = releaseTime + 0.12;
  audio.play('relayBuzz', 2);
  assert.equal(audio.sfxGroups.size, 1, 'nearby relay releases share the mixer cooldown');
  audio.context.currentTime = releaseTime + 0.33;
  audio.play('relayBuzz');
  assert.equal(audio.sfxGroups.size, 2, 'a later release can buzz again');
  audio.setLevels(false, 0, 0.22, 0.25);
  assert.equal(audio.sfx.gain.value, 0, 'effects-only mute silences the buzz');
  assert.ok(audio.scheduler, 'effects-only mute keeps music running');
  audio.setLevels(true, 0.7, 0.22, 0.25);
  audio.play('relayBuzz');
  assert.equal(audio.sfxGroups.size, 0, 'master mute cancels relay effects');
  audio.setLevels(false, 0.7, 0.22, 0.25);

  audio.setScene('gatehouse', 'auto', true);
  assert.equal(audio.scheduler, undefined, 'film stops music scheduling');
  assert.equal(audio.ambientSource, undefined, 'film stops ambience');
  audio.setScene('gatehouse', 'auto', false);
  assert.ok(audio.scheduler, 'music returns after film');
  assert.equal(audio.currentRun.gain.gain.value, 1, 'the current song is audible again after film');
  // Both a direct Skip and a naturally completed film return to the same scene API.
  for (const exit of ['skip', 'natural']) {
    audio.setScene('collection', 'auto', false);
    const outgoingRun = audio.currentRun;
    audio.setScene('collection', 'auto', true);
    assert.equal(audio.scheduler, undefined, `${exit}: no scheduler during outgoing film`);
    assert.equal(audio.musicVoices.size, 0, `${exit}: pending score voices are cancelled`);
    if (exit === 'natural') {
      audio.setScene('collection', 'auto', true);
      assert.equal(audio.scheduler, undefined, 'remaining on the film overlay stays silent');
    }
    audio.setScene('balloon', 'auto', false);
    const arrivalRun = audio.currentRun;
    const arrivalScheduler = audio.scheduler;
    assert.equal(arrivalRun.id, 'balloon');
    assert.ok(audio.fadingRuns.has(outgoingRun), `${exit}: the arriving score crossfades`);
    assert.ok(arrivalScheduler);
    const step = arrivalRun.step;
    const nextAt = arrivalRun.nextAt;
    audio.setScene('balloon', 'auto', false);
    assert.equal(audio.currentRun, arrivalRun, `${exit}: entering the destination board preserves the score`);
    assert.equal(audio.scheduler, arrivalScheduler, `${exit}: no second scheduler`);
    assert.equal(arrivalRun.step, step);
    assert.equal(arrivalRun.nextAt, nextAt);
  }
  audio.setScene('skyPoint', 'auto', false);
  const castleRun = audio.currentRun;
  const castleScheduler = audio.scheduler;
  audio.play('jet');
  audio.setScene('skyPoint', 'auto', true, true);
  assert.equal(audio.currentRun, castleRun, 'silent film retains the outgoing arrangement');
  assert.equal(audio.scheduler, castleScheduler, 'silent film keeps the one running scheduler');
  assert.ok(Math.abs(audio.music.gain.value - .042) < 1e-10, '25% music is ducked during a silent film');
  assert.equal(audio.sfx.gain.value, 0);
  assert.equal(audio.ambience.gain.value, 0);
  assert.equal(audio.ambientSource, undefined);
  assert.equal(audio.sfxGroups.size, 0);
  assert.ok(audio.musicVoices.size > 0, 'the quiet score continues scheduling voices');
  audio.setLevels(true, .7, .22, .25);
  assert.equal(audio.music.gain.value, 0);
  assert.equal(audio.scheduler, undefined);
  audio.setLevels(false, .7, .22, 0);
  assert.equal(audio.music.gain.value, 0);
  audio.setLevels(false, .7, .22, .25);
  audio.setScene('observatory', 'skyPoint', false);
  assert.equal(audio.currentRun, castleRun, 'pinned soundtrack persists after arrival');
  audio.setScene('observatory', 'auto', false);
  assert.equal(audio.currentRun.id, 'observatory');
  assert.equal(audio.music.gain.value, .12);
  audio.context.state = 'interrupted';
  const nativeResume = audio.context.resume.bind(audio.context);
  audio.context.resume = () => Promise.reject(new Error('automatic resume denied'));
  listeners.get('pageshow')();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(audio.context.state, 'interrupted');
  audio.context.resume = nativeResume;
  const scheduler = audio.scheduler;
  listeners.get('pointerup')();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(audio.context.state, 'running');
  assert.equal(audio.scheduler, scheduler, 'trusted retry reuses scheduler');
  document.hidden = true; listeners.get('visibilitychange')();
  assert.equal(audio.scheduler, undefined, 'hidden tab stops scheduler');
  document.hidden = false; listeners.get('visibilitychange')();
  await Promise.resolve();
  assert.ok(audio.scheduler, 'visible tab resumes one scheduler');
  audio.setLevels(true, 0.7, 0.22, 0.25);
  assert.equal(audio.scheduler, undefined, 'mute stops scheduler');
  audio.setLevels(false, 0.7, 0.22, 0);
  assert.equal(audio.scheduler, undefined, 'zero music level stops scheduler');
  audio.dispose();
  assert.equal(audio.scheduler, undefined);
  assert.equal(listeners.size, 0);
  assert.equal(audio.musicVoices.size, 0);
  assert.equal(audio.sfxGroups.size, 0);
  console.log('Audio unlock, scene, lifecycle, and preference checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
