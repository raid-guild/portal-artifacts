#!/usr/bin/env node
// Render exactly the Web Audio score used in-game, then package listening copies.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ts = require('typescript');
const { chromium } = require('playwright');

const defaultOut = path.resolve(__dirname, '../../../../../exports/dune-relay-chapter-rhythms');
const outArg = process.argv.indexOf('--out');
if (outArg >= 0 && !process.argv[outArg + 1]) throw new Error('--out requires a directory');
const out = path.resolve(outArg >= 0 ? process.argv[outArg + 1] || '' : defaultOut);
if (!out || out === path.parse(out).root) throw new Error('Specify an export directory with --out');
const sourceArg = process.argv.indexOf('--source');
if (sourceArg >= 0 && !process.argv[sourceArg + 1]) throw new Error('--source requires a TypeScript file');
const sourceFile = path.resolve(sourceArg >= 0 ? process.argv[sourceArg + 1] : path.join(__dirname, '../src/game/music.ts'));
const trackArg = process.argv.indexOf('--track');
if (trackArg >= 0 && !process.argv[trackArg + 1]) throw new Error('--track requires a track ID or comma-separated IDs');
const requestedTrack = trackArg >= 0 ? process.argv[trackArg + 1] : undefined;
const mountArg = process.argv.indexOf('--mount-score');
const mountScore = mountArg < 0 ? undefined : process.argv[mountArg + 1];
if (mountArg >= 0 && !['mountain', 'heart'].includes(mountScore)) throw new Error('--mount-score requires mountain or heart');
if (mountScore && requestedTrack !== 'mountMoloch') throw new Error('--mount-score requires --track mountMoloch');
const stemArg = process.argv.indexOf('--stem');
if (stemArg >= 0 && !process.argv[stemArg + 1]) throw new Error('--stem requires full or drums');
const stem = stemArg >= 0 ? process.argv[stemArg + 1] : 'full';
if (stem !== 'full' && stem !== 'drums') throw new Error('--stem must be full or drums');
const source = ts.transpileModule(fs.readFileSync(sourceFile, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const tracks = [
  { id: 'oasis', chapter: 1, title: 'Water Finds a Way' },
  { id: 'caravan', chapter: 2, title: "The Walker's Road" },
  { id: 'gatehouse', chapter: 3, title: 'River and Counterweight' },
  { id: 'farmland', chapter: 4, title: 'Seeds After Rain' },
  { id: 'town', chapter: 5, title: 'Lanterns at the Market' },
  { id: 'castle', chapter: 6, title: 'The Ledger at Dusk' },
  { id: 'river', chapter: 7, title: 'Morning on the Current' },
  { id: 'collection', chapter: 8, title: 'Dew Above the Dunes' },
  { id: 'balloon', chapter: 9, title: "Between Two Towers" },
  { id: 'raida', chapter: 10, title: "The Answer in the Cloud" },
  { id: 'skyPoint', chapter: 11, title: "Signal on the Wing" },
  { id: 'observatory', chapter: 12, title: "The Star Escapement" },
  { id: 'waterfall', chapter: 13, title: "The Falls Carry Us" },
  { id: 'gatesOfMoloch', chapter: 14, title: "The Keeper’s Measure" },
  { id: 'mountMoloch', chapter: 15, title: "The Mountain Answers" },
];
const requestedIds = requestedTrack?.split(',');
if (requestedIds?.some(id => !tracks.some(track => track.id === id))) throw new Error(`Unknown track in ${requestedTrack}`);
const selectedTracks = requestedIds ? tracks.filter(track => requestedIds.includes(track.id)) : tracks;
function command(name, args, cwd) {
  const result = spawnSync(name, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.status !== 0) throw new Error(`${name} failed: ${result.stderr || result.stdout}`);
}

async function render(page, id) {
  return page.evaluate(async ({ compiled, id, stem, mountScore }) => {
    const exports = {};
    new Function('exports', compiled)(exports);
    const { musicTempo, MUSIC_STEPS_PER_CYCLE, notesForMusicStep, scheduleMusicVoice, percussionForMusicStep, scheduleMusicPercussion } = exports;
    const sampleRate = 44100;
    const bpm = musicTempo(id, mountScore ? "mountain" : undefined);
    const eighth = 30 / bpm;
    const cycleSeconds = MUSIC_STEPS_PER_CYCLE * eighth;
    let lastVoiceEnd = 0;
    const events = [];
    for (let step = 0; step < MUSIC_STEPS_PER_CYCLE; step++) {
      const at = step * eighth;
      const phase = mountScore === 'heart' ? step < 32 ? 'shell' : step < 96 ? 'circuits' : 'restore' : mountScore;
      if (stem === 'full') for (const note of notesForMusicStep(id, step, phase)) {
        events.push({ at, note });
        lastVoiceEnd = Math.max(lastVoiceEnd, at + note.duration + 0.02);
      }
      for (const hit of percussionForMusicStep?.(id, step, phase) ?? []) {
        events.push({ at, hit });
        lastVoiceEnd = Math.max(lastVoiceEnd, at + (hit.delay ?? 0) + hit.duration + 0.02);
      }
    }
    if (!events.length) throw new Error('Selected score has no events for this stem');
    if (mountScore && lastVoiceEnd >= cycleSeconds) throw new Error('Mount loop must end before its next downbeat');
    const duration = mountScore ? cycleSeconds : Math.max(cycleSeconds, lastVoiceEnd) + 0.25;
    const context = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
    const master = context.createGain();
    master.gain.setValueAtTime(mountScore ? 1 : 0, 0);
    if (!mountScore) master.gain.linearRampToValueAtTime(1, 0.35);
    master.connect(context.destination);
    for (const event of events) if (event.note) scheduleMusicVoice(context, master, event.note, event.at);
    else scheduleMusicPercussion(context, master, event.hit, event.at);
    const buffer = await context.startRendering();
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    let peak = 0;
    for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    // -2.5 dBFS PCM peak leaves margin for MP3 codec overshoot. Export only.
    const targetPeak = Math.pow(10, -2.5 / 20);
    const scale = peak > 0 ? targetPeak / peak : 1;
    const bytes = new Uint8Array(44 + left.length * 4);
    const view = new DataView(bytes.buffer);
    function str(offset, value) { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); }
    str(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); str(8, 'WAVE'); str(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true);
    view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 4, true);
    view.setUint16(32, 4, true); view.setUint16(34, 16, true); str(36, 'data');
    view.setUint32(40, left.length * 4, true);
    for (let i = 0; i < left.length; i++) {
      view.setInt16(44 + i * 4, Math.max(-32768, Math.min(32767, Math.round(left[i] * scale * 32767))), true);
      view.setInt16(46 + i * 4, Math.max(-32768, Math.min(32767, Math.round(right[i] * scale * 32767))), true);
    }
    const chunks = [];
    for (let i = 0; i < bytes.length; i += 32768) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
    const noteCount = events.filter(event => Boolean(event.note)).length;
    const percussionEvents = events.length - noteCount;
    return { wav: btoa(chunks.join('')), bpm, duration, cycleSeconds, sourcePeak: peak, exportGain: scale, noteCount, percussionEvents, totalEvents: events.length };
  }, { compiled: source, id, stem, mountScore });
}

(async () => {
  if (process.argv.includes('--list')) {
    console.log(JSON.stringify(selectedTracks, null, 2));
    return;
  }
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const manifest = { format: 'Dune Relay chapter music listening exports', sampleRate: 44100, channels: 2,
    note: 'One full 16-bar score cycle per chapter. Export-only normalization to -2.5 dBFS PCM peak; game playback levels are unchanged. Music only, no effects or ambience.', source: sourceFile, stem, tracks: [] };
  try {
    for (const track of selectedTracks) {
      console.log(`Rendering chapter ${track.chapter}: ${track.title}`);
      const result = await render(page, track.id);
      const fileStem = `${track.chapter}-${track.id}${mountScore ? '-' + mountScore : ''}${stem === 'drums' ? '-drums' : ''}`;
      const wav = path.join(out, `${fileStem}.wav`);
      const mp3 = path.join(out, `${fileStem}.mp3`);
      fs.writeFileSync(wav, Buffer.from(result.wav, 'base64'));
      command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '192k', mp3]);
      fs.unlinkSync(wav);
      manifest.tracks.push({ chapter: track.chapter, levels: `${track.chapter}.1–${track.chapter}.10`, title: track.title, id: track.id, bpm: result.bpm,
        file: path.basename(mp3), durationSeconds: Math.round(result.duration * 1000) / 1000,
        cycleSeconds: Math.round(result.cycleSeconds * 1000) / 1000, notes: result.noteCount, percussionEvents: result.percussionEvents, totalEvents: result.totalEvents,
        sourcePeak: Math.round(result.sourcePeak * 1000) / 1000, exportGain: Math.round(result.exportGain * 1000) / 1000 });
    }
  } finally { await browser.close(); }
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  command('python3', ['-m', 'zipfile', '-c', 'dune-relay-chapter-music.zip', ...manifest.tracks.map(track => track.file), 'manifest.json'], out);
  console.log(`Wrote ${selectedTracks.length} MP3(s), manifest, and ZIP to ${out}`);
})().catch(error => { console.error(error); process.exitCode = 1; });
