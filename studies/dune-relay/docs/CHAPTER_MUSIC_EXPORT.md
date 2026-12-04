# Chapter music exports

Each chapter has a 16-bar Web Audio score that repeats through its ten levels. `src/game/music.ts` holds the score and instruments; `audio.ts` schedules the same events in game. The exporter renders those same events through `OfflineAudioContext`, with no recorded soundtrack dependency in the app. All eight chapters retain their existing melody, chord progression, and tempo. Bass and percussion provide a distinct pulse for each place:

| Chapter | Score | Rhythm |
| --- | --- | --- |
| 1 · Oasis | Water Finds a Way · 83 BPM | Warm bass, steady soft kick and hand-drum backbeat. |
| 2 · Open Desert | The Walker's Road · 97 BPM | Walking 3+3+2 caravan beat with root and fifth bass. |
| 3 · Bridge Gatehouse | River and Counterweight · 87 BPM | Measured mechanical kick, backbeat and ticking shaker. |
| 4 · Farmland | Seeds After Rain · 92 BPM | Buoyant work-song bass and lighter phrase endings. |
| 5 · Town on the Hill | Lanterns at the Market · 90 BPM | Busy syncopated bass and shaker accents. |
| 6 · Castle Island | The Ledger at Dusk · 85 BPM | Weighty half-time kick and sparse percussion. |
| 7 · River Journey | Morning on the Current · 94 BPM | Rolling bass, flowing offbeats. |
| 8 · Water Collection Station | Dew Above the Dunes · 98 BPM | Rising bass with crisp machinery accents. |

With Node, Chrome, Playwright, Python 3 and FFmpeg available, render all eight listening copies or focus on a chapter:

```bash
npm run music:export -- --out /absolute/path/to/exports
npm run music:export -- --track river --out /absolute/path/to/river
npm run music:export -- --stem drums --out /absolute/path/to/drums-only
npm run music:export -- --track collection --stem drums --out /absolute/path/to/collection-drums
```

`--source /absolute/path/to/old/music.ts` renders an earlier source through the same exporter for comparison. The exporter writes stereo MP3s, a ZIP, and a manifest with the chapter, BPM, duration, pitched note count, percussion event count, and total event count. Drums-only stems report zero pitched notes. The optional drums stem contains the kick, backbeat and shaker only; the full mix is the in-game score. These are music-only files with no effects or ambience. A short entrance fade and release tail smooth standalone playback. Only exported listening copies receive peak normalization to −2.5 dBFS before MP3 encoding; game volume settings are unchanged. Store exports outside the served game assets.
