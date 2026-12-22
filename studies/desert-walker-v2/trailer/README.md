# The Long Crossing · Signal Break

[Download the final launch trailer](./The-Long-Crossing.mp4) · 82 seconds · 1280 × 720 · 24 fps · stereo · optional English captions

The opening uses four excerpts from Orbital Light’s “An Answer in the Dark”. At 45 seconds the sunset collapses into a scanline. Radio static gives way to the smoke advisory, a dark synth score and a double heartbeat that climbs from 96 to 134 BPM. Three short wipes lead into the discoveries. The title lands at 76 seconds.

The trailer lives outside the hosted game. Playing the game does not load the film, its footage or Remotion.

## Rebuild the final cut

Use Node 20+, FFmpeg, FFprobe and Chrome. From this directory run

```sh
npm ci
bash audio/signal-break.sh audio/orbital public/mix.wav
npm run media
TRAILER_OUTPUT="$PWD/picture.mp4" npm run render -- --muted --overwrite
ffmpeg -i picture.mp4 -i public/mix.wav -i audio/captions.srt \
  -map 0:v:0 -map 1:a:0 -map 2:s:0 -c:v copy -c:a aac -b:a 288k \
  -c:s mov_text -metadata:s:s:0 language=eng -metadata:s:s:0 title=English \
  -disposition:s:0 0 -metadata title="The Long Crossing — Signal Break" \
  -movflags +faststart -t 82 Signal-Break.mp4
```

Use `npm run studio` after building the audio. Set `TRAILER_CHROME` for a custom Chrome executable. The edit lives in `src/timeline.json` and `src/animatic.tsx`. The bundled 46-second stem excerpts cover the full opening. Only the earlier full-length Orbital alternate requires the original untrimmed files. See [audio notes](audio/README.md) for details.

## Capture

The included clips are ready to edit. To recapture from the game, install the parent study dependencies and run npm run build:game in the parent directory. See capture/README.md for the cinematic director. Use CAPTURE_GPU=1 node landmarks.mjs motion for the discovery sequence on Linux with X11. Use CAPTURE_OUTPUT with a separate absolute directory for experiments. The footfall and Resonance clips use previous game footage.
