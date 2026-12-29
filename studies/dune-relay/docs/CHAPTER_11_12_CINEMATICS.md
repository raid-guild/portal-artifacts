# Chapter 11–12 cinematics

These four silent local fallback clips composite the approved watercolor plates with eased camera moves, drifting mist, and localized lighting. Rendering used Pillow and FFmpeg. Grok's documentation says existing credits are used after included usage is exhausted. The CLI showed a shared percentage but no allowance-only guard or per-shot quote, so no Grok generation requests were submitted.

| Runtime stem | Duration | Scene |
| --- | ---: | --- |
| `sky-point-arrival` | 5 s | Pushes from the decoded Chapter 10 finale frame and dissolves through warm cloud into Sky Point Castle. |
| `sky-point-mountain-signal` | 9 s | A narrow light sweep crosses the recorder and sighting scope. The full shutter banks and glass stay in frame as they light, then a late push brings the observatory glint closer. |
| `mountain-observatory-arrival` | 5 s | Opens on the preceding shot's final composite, passes through cold cloud, and settles into the approved observatory plate. |
| `observatory-waterfall-descent` | 9 s | Receiver lamps, cable fittings and the hoist light in succession in a wide view. The camera then closes in on the right-hand ravine and painted waterfall, keeping both tower tops visible above drifting mist. |

The plate-based treatment suggests mechanism motion with lighting. It does not articulate the shutters, turn the telescope, or reveal terrain beyond the original painting. Continuity anchors share the same source composition before H.264 encoding. The runtime MP4s use 736×416 H.264 Constrained Baseline, 24 fps, yuv420p and fast-start. The WebP posters come from each MP4's first decoded frame. Every MP4 has one video stream and zero audio streams.

## Provenance

- Sky Point Castle Library master `libfile_fde3_f-63461c9211108191990eb85a1a6cff99_2168bbf4df608191824a11de7051279a`. Used the existing chapter source PNG at `studies/dune-relay/docs/assets/sky-point-castle-source.png`, SHA-256 `2586827e16c18c26590e5e9c6e59fcc965580bedae2d62cf05fafe912b232c51`. The staged master preserves those bytes.
- Mountain Observatory Library master `libfile_fde3_f-7cb7e06f76a4819180dc1d457e8787e4_2168bbf4df608191824a11de7051279a`. Used the already materialized original with verified SHA-256 `d89c716312b601c2e6e996622f48cb09e992c67d9682e422bcfc675f246bcf27`.
- The opening anchor is the last decoded frame of the shipped `public/cinematics/raida-skyway-opens.mp4`. Source masters and the anchor are staged under `masters/`, separate from the runtime patch.
