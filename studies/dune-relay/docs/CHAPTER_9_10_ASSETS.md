# Chapters 9–10 art and cutscene references

Generated with the built-in ImageGen tool on December 6, 2026. No API/CLI fallback was used. The character design is original game art based on the creator's spectral-AI description of Queen Raida; it is not an existing Field Guide portrait.

| Asset | Runtime file | Native pixels |
| --- | --- | --- |
| Chapter 9 twin-tower landing terrace | `../public/balloon-landing-zone.webp` | 1672 × 941 |
| Chapter 10 cloud-palace courtyard | `../public/raida-cloud-domain.webp` | 1672 × 941 |
| Queen Raida hovering NPC | `../public/sprites/raida-npc.webp` | 1024 × 1536, RGBA |
| Queen Raida dialogue portrait | `../public/sprites/raida-avatar.webp` | 1254 × 1254, RGBA |

Both backgrounds are clean environment plates: no characters, text, markers, or UI. Their lower foreground is open for walking and ten separate story destinations. Chapter 9 shows the hilltop twin towers, peach airship, desert oasis, and distant cloud castles. Chapter 10 shows ivory cloud architecture and violet spectral relays. The existing illustrated ink-and-watercolor collection deck and kingdom map informed the composition and style.

Background WebP copies use quality 92 at native dimensions, without upscaling. Character WebP copies use quality 95 at native dimensions; their generated alpha channels are preserved exactly. Full-resolution PNG originals remain in the cutscene export bundle. Raida is a hovering NPC, so this asset is one full-body image rather than a walking sheet. Her portrait was generated from that identity. The Artificer's existing assets serve Chapter 9. The creator supplied the chapter finale videos; runtime copies were optimized with FFmpeg.

## Cutscene handoff

Full-resolution PNG originals and transparent character PNGs are saved in the shared workspace under:

`exports/dune-relay-chapters-09-10-art-2026-12-06/`

- `chapter-09-balloon-landing-zone.png`
- `chapter-10-queen-raida-cloud-domain.png`
- `queen-raida-full-body.png`
- `queen-raida-portrait.png`

These originals are for the creator's separate cutscene session. Runtime code uses the committed assets above, not the exports folder or the generator's default location. The supplied finale clips now have runtime copies and posters as listed below. Keep their original framing and sequence when replacing them.

## Prompt provenance

The complete final prompt set, tool, date, dimensions, and portrait reference role are recorded in [CHAPTER_9_10_IMAGE_PROMPTS.json](CHAPTER_9_10_IMAGE_PROMPTS.json). The built-in originals remain preserved in the generator's output directory as well as the workspace copies.

## Supplied finale videos

| Chapter | Creator source | Runtime movie | Runtime poster | Encoded format | Duration | Movie bytes |
| --- | --- | --- | --- | --- | ---: | ---: |
| 9 | `grok_video_2026-12-06-11-00-28.mp4` | `../public/cinematics/balloon-cloud-ascent.mp4` | `../public/cinematics/balloon-cloud-ascent-poster.webp` | 736 × 416, H.264 Constrained Baseline, 24 fps | 16.000 s | 2,241,455 |
| 10 | `grok_video_2026-12-06-11-03-14.mp4` | `../public/cinematics/raida-skyway-opens.mp4` | `../public/cinematics/raida-skyway-opens-poster.webp` | 736 × 416, H.264 Constrained Baseline, 24 fps | 10.042 s | 1,628,853 |

Creator originals remain in the supplied Downloads paths (1248 × 704, 24 fps). Runtime copies use yuv420p, CRF 23, constrained bitrate, two-second keyframe spacing, no audio stream, and faststart metadata before media data. Posters use their first frames. No source frames were removed. Chapter 9 shows the landing-zone balloon ascending toward the cloud castles; Chapter 10 opens the skyway toward Sky Point Castle. The films play after each chapter's winning reveal, with Skip/recovery continuing to the same story handoff. The last-level replay picker offers the corresponding film without campaign rewards.
