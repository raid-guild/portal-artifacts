import {spawnSync} from 'node:child_process';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const timelinePath = resolve(root, 'src/timeline.json');
const mediaPath = resolve(root, 'src/media.json');
const {fps, end, shots} = JSON.parse(readFileSync(timelinePath, 'utf8'));

function probe(path, type, expectedFrames) {
  const result = spawnSync('ffprobe', ['-v', 'error', '-select_streams', type, '-show_entries',
    'stream=duration,width,height,avg_frame_rate,nb_frames:format=duration', '-of', 'json', path], {encoding: 'utf8'});
  if (result.error) throw result.error;
  if (result.status !== 0) return 0;
  const {streams, format} = JSON.parse(result.stdout);
  const stream = streams?.[0];
  if (expectedFrames && stream) {
    const [num, den] = stream.avg_frame_rate.split('/').map(Number);
    if (num / den !== fps || Number(stream.nb_frames) !== expectedFrames ||
        Math.abs(stream.width / stream.height - 1280 / 536) > .01) {
      throw new Error(`${path} must have ${expectedFrames} frames at ${fps} fps and a 2.39:1 picture.`);
    }
  }
  return stream ? Number(stream.duration ?? format?.duration ?? 0) : 0;
}

export function prepareMedia({draft = false} = {}) {
  const errors = [];
  const manifest = {shots: {}, audio: null};
  for (const [i, {id, at}] of shots.entries()) {
    if (id === 'title' || id === 'black') continue;
    const duration = (shots[i + 1]?.at ?? end) - at;
    const video = `shots/${id}.mp4`;
    const still = `shots/${id}.jpg`;
    const videoPath = resolve(root, 'public', video);
    if (existsSync(videoPath) && probe(videoPath, 'v:0', draft ? undefined : Math.round(duration * fps)) + 0.002 >= duration) {
      manifest.shots[id] = {kind: 'video', file: video};
    } else if (draft && existsSync(resolve(root, 'public', still))) {
      if (existsSync(videoPath)) console.warn(`Using ${still} because ${video} is shorter than ${Math.round(duration * fps)} frames.`);
      manifest.shots[id] = {kind: 'still', file: still};
    } else {
      errors.push(`${id} needs a ${duration}s MP4. Use --draft for reference stills.`);
    }
  }

  const mix = resolve(root, 'public/mix.wav');
  if (existsSync(mix) && probe(mix, 'a:0') + 0.002 >= end) {
    manifest.audio = 'mix.wav';
  } else {
    errors.push(`mix.wav must contain at least ${end} seconds of audio.`);
  }
  if (errors.length) {
    const report = errors.join('\n');
    if (!draft) throw new Error(report);
    console.warn(report);
  }

  writeFileSync(mediaPath, JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  prepareMedia({draft: process.argv.includes('--draft')});
}
