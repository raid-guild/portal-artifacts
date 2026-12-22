#!/usr/bin/env bash
set -euo pipefail

audio_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
game_audio="$audio_dir/../../src"
stems=$(mktemp -d)
trap 'unlink "$stems/landing.f32" 2>/dev/null || true; unlink "$stems/relay.f32" 2>/dev/null || true; unlink "$stems/truck.f32" 2>/dev/null || true; rmdir "$stems"' EXIT
radio_filter='highpass=f=150,lowpass=f=4200,equalizer=f=2100:t=q:w=1:g=2,acompressor=threshold=0.16:ratio=3:attack=6:release=85'
ffmpeg -loglevel error -i "$game_audio/landing-call.mp3" -af "$radio_filter" -ac 1 -ar 48000 -f f32le "$stems/landing.f32"
ffmpeg -loglevel error -i "$game_audio/survey-relay.mp3" -af "$radio_filter" -ac 1 -ar 48000 -f f32le "$stems/relay.f32"
ffmpeg -loglevel error -i "$game_audio/truck.wav" -af 'asetrate=20600,aresample=48000,highpass=f=36,lowpass=f=1150' -ac 1 -ar 48000 -f f32le "$stems/truck.f32"
node "$audio_dir/mix.mjs" "$stems" "$@"
