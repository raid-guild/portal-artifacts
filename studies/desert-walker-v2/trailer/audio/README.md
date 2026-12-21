# Please Disregard the Smoke

An 82-second dark synth instrumental for The Long Crossing. A detuned two-oscillator melody states the D–F–E–A phrase over sparse guitar accents and bowed pads. The machinery introduces the rhythm before the analog bass and shorter notes take it over. The score drops completely at 45 seconds for Tyrell and clears again for the isolated heartbeat at 70.625 seconds. The opening phrase returns under the last desert shot.

The trailer mix combines original score synthesis with the existing Tyrell lines, diesel engine and procedural wind, servo, footstep and heartbeat sounds. The music is composed in `score.mjs`. The final mix and captions use `mix.mjs`.

From the Remotion project directory, rebuild with Node and FFmpeg.

```sh
CROSSING_SCORE_WAV=/tmp/long-crossing-score.wav bash audio/mix.sh
ffmpeg -i /tmp/long-crossing-score.wav -c:a libmp3lame -b:a 256k Please-Disregard-the-Smoke.mp3
```

The alternate uses the four original procedural stems from Orbital Light’s “An Answer in the Dark.” It has the same dialogue, effects and timing as the trailer. The same silences and release hold are cut into the instrumental. The two full mixes are matched to approximately −16 LUFS.

```sh
bash audio/orbital-alternate.sh /path/to/orbit-lab-teaser/audio Orbital-Alternate.mp3
```
