#!/usr/bin/env node
// Offline listening export of the exact cue recipes and room used by GameAudio.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ts = require('typescript');
const { chromium } = require('playwright');

const arg = name => { const at = process.argv.indexOf(name); if (at < 0) return undefined; if (!process.argv[at + 1]) throw new Error(`${name} requires a value`); return process.argv[at + 1]; };
const out = path.resolve(arg('--out') ?? path.join(__dirname, '../../../../../exports/dune-relay-sfx'));
if (out === path.parse(out).root) throw new Error('Choose an export directory below the filesystem root');
const requestedCue = arg('--cue');
const source = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/game/sfx.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const defaultVolume = 0.7;
const masterTrim = 0.34;
const roomMix = 0.14;
const sampleRate = 44100;

function command(name, args, cwd) {
  const result = spawnSync(name, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.status !== 0) throw new Error(`${name}: ${result.stderr || result.stdout}`);
}

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const page = await browser.newPage();
    const catalog = await page.evaluate(compiled => {
      const exports = {}; new Function('exports', compiled)(exports);
      return exports.SOUND_CUE_CATALOG;
    }, source);
    const cues = requestedCue ? catalog.filter(item => item.id === requestedCue) : catalog;
    if (!cues.length) throw new Error(`Unknown cue: ${requestedCue}`);
    const recipeMeta = await page.evaluate(({ compiled, cues }) => {
      const exports = {}; new Function('exports', compiled)(exports);
      return cues.map(item => {
        const recipe = exports.soundRecipe(item.id);
        const body = Math.max(.1, ...recipe.parts.map(part => part.delay + part.duration));
        return { ...item, bodySeconds: body, slotSeconds: Math.max(.65, body + .45) };
      });
    }, { compiled: source, cues });

    // Every cue has identical gain staging. No per-file peak normalization hides relative loudness.
    async function render(events, seconds) {
      const result = await page.evaluate(async ({ compiled, events, seconds, sampleRate, defaultVolume, masterTrim, roomMix }) => {
        const exports = {}; new Function('exports', compiled)(exports);
        const context = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
        const master = context.createGain();
        master.gain.value = defaultVolume * masterTrim;
        const room = exports.createSfxRoom(context, context.destination);
        room.setMix(roomMix, 0);
        master.connect(room.input);
        for (const event of events) exports.scheduleSfxRecipe(context, master, exports.soundRecipe(event.id), event.at, 1);
        const buffer = await context.startRendering();
        room.dispose();
        const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
        let peak = 0;
        const bytes = new Uint8Array(44 + left.length * 4), view = new DataView(bytes.buffer);
        const str = (offset, value) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
        str(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); str(8, 'WAVE'); str(12, 'fmt ');
        view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true);
        view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 4, true);
        view.setUint16(32, 4, true); view.setUint16(34, 16, true); str(36, 'data'); view.setUint32(40, left.length * 4, true);
        for (let i = 0; i < left.length; i++) {
          const l = left[i], r = right[i]; peak = Math.max(peak, Math.abs(l), Math.abs(r));
          view.setInt16(44 + i * 4, Math.max(-32768, Math.min(32767, Math.round(l * 32767))), true);
          view.setInt16(46 + i * 4, Math.max(-32768, Math.min(32767, Math.round(r * 32767))), true);
        }
        const chunks = []; for (let i = 0; i < bytes.length; i += 32768) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
        return { wav: btoa(chunks.join('')), peak };
      }, { compiled: source, events, seconds, sampleRate, defaultVolume, masterTrim, roomMix });
      return { wav: Buffer.from(result.wav, 'base64'), peak: result.peak };
    }

    const manifest = {
      format: 'Dune Relay SFX listening export', source: 'src/game/sfx.ts', sampleRate, channels: 2,
      defaultVolume, masterTrim, roomMix, cueGain: 1,
      note: 'Exact shared Web Audio cue recipes and short room. Fixed game gain staging; no per-cue normalization. MP3 reel is for audition, WAV files for analysis.',
      cues: [], reel: { file: 'dune-relay-sfx-reel.mp3', durationSeconds: 0 },
    };
    let cursor = .15;
    const reelEvents = [];
    for (const cue of recipeMeta) {
      const file = `${cue.id}.wav`;
      const seconds = Math.max(.65, cue.bodySeconds + .22);
      const rendered = await render([{ id: cue.id, at: .06 }], seconds);
      fs.writeFileSync(path.join(out, file), rendered.wav);
      reelEvents.push({ id: cue.id, at: cursor });
      manifest.cues.push({ id: cue.id, label: cue.label, group: cue.group, file, reelStartSeconds: Number(cursor.toFixed(3)), durationSeconds: Number(seconds.toFixed(3)), bodySeconds: Number(cue.bodySeconds.toFixed(3)), peak: Number(rendered.peak.toFixed(5)), gain: defaultVolume * masterTrim });
      cursor += cue.slotSeconds;
      console.log(`Rendered ${cue.id}`);
    }
    const reelSeconds = cursor + .2;
    const reelWav = path.join(out, '.dune-relay-sfx-reel.wav');
    const reel = await render(reelEvents, reelSeconds);
    fs.writeFileSync(reelWav, reel.wav);
    command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', reelWav, '-codec:a', 'libmp3lame', '-b:a', '192k', path.join(out, manifest.reel.file)]);
    fs.unlinkSync(reelWav);
    manifest.reel.durationSeconds = Number(reelSeconds.toFixed(3));
    manifest.reel.peak = Number(reel.peak.toFixed(5));
    fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    command('python3', ['-m', 'zipfile', '-c', 'dune-relay-sfx.zip', ...manifest.cues.map(cue => cue.file), manifest.reel.file, 'manifest.json'], out);
    console.log(`Wrote ${manifest.cues.length} cue WAVs, reel MP3, manifest, and ZIP to ${out}`);
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
