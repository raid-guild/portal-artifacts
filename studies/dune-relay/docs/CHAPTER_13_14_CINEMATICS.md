# Chapter 13–14 cinematics

| Runtime stem | Frames | Duration | Action |
| --- | ---: | ---: | --- |
| waterfall-arrival | 120 | 5.000000 s | The Chapter 12 cascade dissolves through cool mist into the approved Waterfall terrace. |
| waterfall-gates-route | 385 | 16.041667 s | The sluices release water, then the camera lifts and reveals the volcanic route. |
| gates-of-moloch-arrival | 120 | 5.000000 s | The last view of the volcanic ridge dissolves through warm haze into the approved Gates courtyard. |
| gates-lava-pool-passage | 241 | 10.041667 s | The main doors open and the camera advances along the stone route above the lava. |

The two finales are the user's uploaded Grok Imagine clips. FFmpeg selects their principal video streams and preserves every frame and the native 736×384 picture, with 16 pixels of padding top and bottom. The source audio and attached cover artwork are omitted. The arrival bridges were composited locally from actual decoded finale endpoints and approved art, with eased camera motion and restrained drifting mist. Their end frames retain the approved plate compositions, with ordinary lossy color and detail differences after encoding. Arrival-to-finale cuts retain the same landmarks and have a small framing change due to the upload aspect ratio.

The runtime files are 736×416 H.264 Constrained Baseline, yuv420p, square pixels, at 24 fps, with a fixed 48-frame GOP and fast-start. They contain one video stream each. Lossless WebP posters match their first decoded frames pixel for pixel.

## Sources and SHA-256

- `ch13-14-media-inspection/waterfall-ending.mp4`, Library `libfile_76a4d04657788191a324222fe1f0318c`, SHA-256 `f4452aacd95ae66c0cac76cc17de0df48d630b2cf4239098b2d225ee25820d16`.
- `ch13-14-media-inspection/grok-video-bd03b30b-3bb2-416b-a73a-c3f46f8a4fb2.mp4`, Library `libfile_10f28384de64819183eb2c182c7619ca`, SHA-256 `39d497a9863de61ea90dc90aa747b4cd06e45b3ac2a92d27db754d4a4c521bcd`.
- Approved `ch13-14-art/waterfall-story-background.png`, SHA-256 `54bd0a45e86897136c48967a51e4bf9f18ddb5ff9ca3f06b75e1cd311c9eb724`.
- Approved `ch13-14-art/gates-of-moloch-story-background.png`, SHA-256 `90a7bab83cf731a8146ffe70c3f7de600c0d1e1515e0b829cc0e30bed041268b`.
- The Chapter 12 anchor is the final decoded frame of the baseline `public/cinematics/observatory-waterfall-descent.mp4`, SHA-256 `9d1b616b2d1cab5cb1b3e0a7e00f65b9ce726465957ebbd13485f6d87d91730d`.

Full decoding, stream counts, frame counts, GOP positions, atom order, and posters were verified. The four cinematic samples per film were visually checked. The original uploads and plate masters are retained separately in cloud staging.
