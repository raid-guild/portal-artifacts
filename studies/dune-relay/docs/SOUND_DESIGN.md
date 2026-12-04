# Dune Relay sound design

The live game and the playtest soundboard use the same `src/game/sfx.ts` cue catalog and Web Audio recipes. The effects combine short pitched elements, filtered noise for texture, and a quiet two-tap room reflection. The goal is audible character and impact while retaining a clear foreground over chapter music.

## Audition

Open `/dune-relay/soundboard/?playtest=1` in a local playtest build, then press **Enable audio**. This gesture unlocks Web Audio on mobile. The soundboard is unavailable in the public build. It does not load or write campaign, coin, inventory, or cloud data.

Buttons audition individual cues. The **In-game moments** buttons play cancellable create/fire, grant/landing, salt crack/break, awning close/open, and rising cascade sequences. Use the four controls to check volume, room amount, cue gain, and cascade depth. **With music** lets you hear masking against any chapter track; it starts off. **Stop sounds** cancels pending steps and active tails. Every adjustment is temporary and resets on page exit.

## Listening export

From `studies/dune-relay`:

```sh
node scripts/export-sfx.cjs --out /tmp/dune-relay-sfx
node scripts/export-sfx.cjs --cue jet --out /tmp/dune-relay-jet
```

The exporter renders every cue in `OfflineAudioContext` with `soundRecipe`, `scheduleSfxRecipe`, and `createSfxRoom`. It uses game default SFX volume `0.7`, master trim `0.34`, room mix `0.14`, and cue gain `1`. It writes individual stereo WAV files, a listening reel MP3, a JSON manifest with reel timestamps, and a ZIP. There is **no per-cue normalization**, so relative cue loudness is meaningful. The reel is a review aid; runtime scheduling still controls cooldowns and simultaneous sounds.

## Cue map

| Moment | Audio intention |
| --- | --- |
| Power creation | Rising fill that identifies Jet, Flywheel, or Prism before activation. |
| Water Jet | Air and water sweep, with a low mechanical tail. |
| Flywheel | Gear spin followed by a broad low impact. |
| Prism | Bright pitched shards and sparkling high noise. |
| Companion grant | A distinctive throw and separate landing. |
| Cascade | Progressive pitch and texture as the chain deepens. |
| Salt, seedpods, crates | Crunch, crack, opening, and delivery sounds tied to the obstacle. |
| River current and condensation | Watery motion and a lighter wet spread. |
| Awning and goal banner | Audible scene closure/opening and board milestones. |

`GameAudio` owns the context, volume controls, voice limits, and cleanup. Soundboard playback should continue to go through that class so it stays representative of the game.
