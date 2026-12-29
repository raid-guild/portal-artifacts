# Chapters 11 and 12 environment and character art

Approved PNG originals and ImageGen masters are in the accompanying `sources/` directory. See [prompt and provenance records](CHAPTER_11_12_IMAGE_PROMPTS.json) for exact Library IDs, hashes and image references.

- `public/sky-point-castle.webp` uses the existing approved Chapter 11 runtime plate.
- `public/mountain-observatory.webp` is the approved Chapter 12 plate at native 1672 × 941 pixels, WebP quality 92.
- `public/sprites/restorer-avatar.webp` uses the approved full 1213 × 1297 portrait, WebP quality 95 with exact alpha.
- `public/sprites/restorer.png` is the 1024 × 512 map sheet. Four 256 × 256 cells per row, right then left. Each row starts with idle and follows with stride, passing and opposite stride. Use frames 1–3 and 5–7 at 7 fps. The normalized cells share a foot line and `restorer-frames.json` records alpha bounds at threshold 8.
- Use Raida's established floating NPC and portrait assets. The active player continues using the selected party member's walking sheet.

The coordinated stride source supplies frames 1 and 3. The matching left-facing contact frames 5 and 7 mirror those source poses. The original walking sheet supplies idle and passing poses.
