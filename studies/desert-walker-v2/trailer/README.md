# The Long Crossing · Please Disregard the Smoke

The 82-second launch edit runs at 24 fps. It uses 26 moving shots, the in-game radio recordings and an original dark synth score. This directory is separate from the published game. No Remotion dependency or trailer footage is downloaded when someone plays.

## Render

Use Node 20+, FFmpeg, FFprobe and Chrome. From this directory run

```sh
npm ci
bash audio/mix.sh
npm run media
npm run render -- --overwrite
```

The output is The-Long-Crossing-Cinematic.mp4. Set TRAILER_CHROME for a custom browser executable. For previews use npm run studio. The composition retains the original LongCrossingAnimatic identifier. Production enforces the shot durations and widescreen framing. The studio can also use JPEG references during assembly.

The edit is in src/timeline.json. The music drops at 45 seconds, the pilot turns at 52 and the discovery sequence accelerates from 55 to 70.625. The final heartbeat leads into the sunset and title. See audio/README.md for score-only export and optional alternate music. English captions are in audio/captions.srt.

## Capture

The included clips are ready to edit. To recapture from the game, install the parent study dependencies and run npm run build:game in the parent directory. See capture/README.md for the cinematic director. Use CAPTURE_GPU=1 node landmarks.mjs motion for the discovery sequence on Linux with X11. Use CAPTURE_OUTPUT with a separate absolute directory for experiments. The footfall and Resonance clips use previous game footage.
