#!/usr/bin/env bash
set -euo pipefail

audio_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
orbital_stems=${1:?Pass the Orbital Light audio directory}
output_path=${2:?Pass the output WAV path}
scratch=$(mktemp -d)
trap 'for file in "$scratch"/orbital.f32 "$scratch"/hybrid.f32 "$scratch"/mixed.wav; do if test -f "$file"; then unlink "$file"; fi; done; rmdir "$scratch"' EXIT

ffmpeg -loglevel error -t 45 -i "$orbital_stems/stem-atmosphere.wav" \
  -t 45 -i "$orbital_stems/stem-bass.wav" \
  -t 45 -i "$orbital_stems/stem-pulse.wav" \
  -t 45 -i "$orbital_stems/stem-signal.wav" \
  -filter_complex '
    [0:a]volume=1.07[a];[1:a]volume=1.0[b];[2:a]volume=.8[c];[3:a]volume=.78[d];
    [a][b][c][d]amix=inputs=4:normalize=0,aresample=48000,aformat=channel_layouts=stereo[orbital]
  ' -map '[orbital]' -f f32le "$scratch/orbital.f32"

node "$audio_dir/signal-break.mjs" "$scratch/orbital.f32" "$scratch/hybrid.f32"
CROSSING_DRIVING_HEARTBEAT=1 CROSSING_FOREGROUND_WALKER=1 CROSSING_SCORE_GAIN=1 CROSSING_SCORE_F32="$scratch/hybrid.f32" \
  bash "$audio_dir/mix.sh" "$scratch/mixed.wav"
ffmpeg -loglevel error -y -i "$scratch/mixed.wav" \
  -af 'volume=-0.75dB,alimiter=limit=0.88:attack=3:release=45:level=false:latency=true' \
  -c:a pcm_s16le "$output_path"
