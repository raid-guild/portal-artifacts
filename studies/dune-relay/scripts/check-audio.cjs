const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
Module._extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename);

const { EMPTY_SAVE } = require('../src/game/save.ts');
const { getUnlockedSoundtracks, normalizeAudioPreferences, SOUNDTRACKS } = require('../src/game/soundtracks.ts');
const { arrangements, MUSIC_STEPS_PER_CYCLE, notesForMusicStep, percussionForMusicStep, scheduleMusicPercussion } = require('../src/game/music.ts');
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

class Param {
  value = 1;
  setTargetAtTime(value) { this.value = value; }
  setValueAtTime(value) { this.value = value; }
  linearRampToValueAtTime(value) { this.value = value; }
  exponentialRampToValueAtTime(value) { this.value = value; }
  cancelScheduledValues() {}
}
class Node {
  connect(other) { return other; }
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
  createBufferSource() { return new Node(); }
  createBuffer(_channels, length) { buffers++; return { getChannelData: () => new Float32Array(length) }; }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
}
const listeners = new Map();
global.window = {};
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
  audio.setScene('gatehouse', 'auto', true);
  assert.equal(audio.scheduler, undefined, 'film stops music scheduling');
  assert.equal(audio.ambientSource, undefined, 'film stops ambience');
  audio.setScene('gatehouse', 'auto', false);
  assert.ok(audio.scheduler, 'music returns after film');
  assert.equal(audio.currentRun.gain.gain.value, 1, 'the current song is audible again after film');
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
