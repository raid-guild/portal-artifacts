#!/usr/bin/env bash
set -euo pipefail

audio_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
orbit_audio=${1:?Pass the directory containing the four Orbital Light stems}
export_path=${2:?Pass the output MP3 path}
scratch=$(mktemp -d)
trap 'for item in "$scratch"/score.f32 "$scratch"/mix.wav; do if test -f "$item"; then unlink "$item"; fi; done; rmdir "$scratch"' EXIT

# Assemble three segments from the same instrumental. Leave the warning and
# blackout to the existing dialogue, wind and heartbeat.
ffmpeg -loglevel error \
  -i "$orbit_audio/stem-atmosphere.wav" \
  -i "$orbit_audio/stem-bass.wav" \
  -i "$orbit_audio/stem-pulse.wav" \
  -i "$orbit_audio/stem-signal.wav" \
  -filter_complex '
    [0:a]volume=1.07[a];[1:a]volume=1.0[b];[2:a]volume=.8[c];[3:a]volume=.78[d];
    [a][b][c][d]amix=inputs=4:normalize=0,aresample=48000,asplit=3[opening][climb][coda];
    [opening]atrim=start=0:end=45,asetpts=N/SR/TB,afade=in:d=0.6,afade=out:st=43.7:d=1.3[first];
    anullsrc=r=48000:cl=stereo,atrim=duration=7[warning];
    [climb]atrim=start=53.375:end=72,asetpts=N/SR/TB,afade=in:d=2.4,afade=out:st=18.25:d=0.375[second];
    anullsrc=r=48000:cl=stereo,atrim=duration=1.375[black];
    [coda]atrim=start=128:end=138,asetpts=N/SR/TB,afade=in:d=1.2,afade=out:st=8.6:d=1.4[last];
    [first][warning][second][black][last]concat=n=5:v=0:a=1,
    apad=whole_len=3936000,atrim=end_sample=3936000[score]
  ' -map '[score]' -c:a pcm_f32le -f f32le "$scratch/score.f32"

CROSSING_SCORE_GAIN=.86 CROSSING_SCORE_F32="$scratch/score.f32" bash "$audio_dir/mix.sh" "$scratch/mix.wav"
ffmpeg -loglevel error -y -i "$scratch/mix.wav" -af volume=-1.3dB -c:a libmp3lame -b:a 256k \
  -metadata title="The Long Crossing – Orbital Light alternate" "$export_path"
