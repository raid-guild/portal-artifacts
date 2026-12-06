# Chapters 9–10 art and cutscene references

Generated with the built-in ImageGen tool on December 6, 2026. No API/CLI fallback was used. The character design is original game art based on the creator's spectral-AI description of Queen Raida; it is not an existing Field Guide portrait.

| Asset | Runtime file | Native pixels |
| --- | --- | --- |
| Chapter 9 twin-tower landing terrace | `../public/balloon-landing-zone.webp` | 1672 × 941 |
| Chapter 10 cloud-palace courtyard | `../public/raida-cloud-domain.webp` | 1672 × 941 |
| Queen Raida hovering NPC | `../public/sprites/raida-npc.png` | 1024 × 1536, RGBA |
| Queen Raida dialogue portrait | `../public/sprites/raida-avatar.png` | 1254 × 1254, RGBA |

Both backgrounds are clean environment plates: no characters, text, markers, or UI. Their lower foreground is open for walking and ten separate story destinations. Chapter 9 shows the hilltop twin towers, peach airship, desert oasis, and distant cloud castles. Chapter 10 shows ivory cloud architecture and violet spectral relays. The existing illustrated ink-and-watercolor collection deck and kingdom map informed the composition and style.

WebP copies use quality 92 at native dimensions, without upscaling. The transparent character pixels and alpha are preserved. Raida is a hovering NPC, so this asset is one full-body image rather than a walking sheet. Her portrait was generated from that identity. The Artificer's existing assets serve Chapter 9.

## Cutscene handoff

Full-resolution PNG originals and transparent character PNGs are saved in the shared workspace under:

`exports/dune-relay-chapters-09-10-art-2026-12-06/`

- `chapter-09-balloon-landing-zone.png`
- `chapter-10-queen-raida-cloud-domain.png`
- `queen-raida-full-body.png`
- `queen-raida-portrait.png`

These originals are for the creator's separate cutscene session. Runtime code uses the committed assets above, not the exports folder or the generator's default location. No Chapter 9 or 10 video has been supplied yet; do not register an empty film or show a film-replay control before an actual movie exists.

## Prompt provenance

The complete final prompt set, tool, date, dimensions, and portrait reference role are recorded in [CHAPTER_9_10_IMAGE_PROMPTS.json](CHAPTER_9_10_IMAGE_PROMPTS.json). The built-in originals remain preserved in the generator's output directory as well as the workspace copies.
