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

## Signal Break launch mix

The opening uses the Orbital Light stems with space for the diesel startup
and heavier footfalls. Chopped radio static and a detuned bass pulse arrive
at 44.9 seconds. The bass continues under Tyrell's warning and carries into
the next synth build, with short air effects at 60.5, 64 and 67 seconds.
The score rises by 2.5 dB between the early transmissions, with space around
the engine start. The dark synth gets another 3.5 dB of gain after the smoke
reveal. A heavy double heartbeat enters on the first synth beat after the
smoke reveal at 45.525 seconds. The 42 Hz first beat and shorter 50 Hz second
beat each get their own brief pocket in the music. Both beats layer their
deep fundamental with a rounded cluster of low harmonics so the double
thump stays audible on compact speakers. The rhythm starts at
96 beats per minute and reaches 134 during the montage. The exposed heartbeat
over black leads into the final rise and a brief return of the static. The
bass impact lands on the title at 76 seconds.

```sh
bash audio/signal-break.sh audio/orbital Signal-Break-v6.wav
```

The script builds an 82-second stereo WAV at 48 kHz. Dialogue, game effects and
captions come from the existing trailer mix.
Set `CROSSING_HEARTBEAT_WAV` to export the isolated heartbeat or
`CROSSING_MUTE_HEARTBEAT=1` to compare the mix with the heartbeat muted.
