# Cinematic capture

The director uses the local standalone Walker build and drives its export camera through Playwright. The wide format is 2.39:1. The browser uses a temporary profile and loads test journeys from fixtures. Game settings and player saves are unaffected.

From the trailer directory, run `node capture/director.mjs stills` for JPEGs or `node capture/director.mjs motion dawn drive smoke` to render selected clips. The camera, scene fixture, weather, focal length, and gait cues live in `capture/shots.mjs`. On Linux with X11 and an accessible GPU, `CAPTURE_GPU=1` uses an offscreen Chrome window and defaults to capturing 24 game frames per second at 1280×536. The headless software path defaults to 12 game frames per second at 960×402. Both encode at 24 fps. Use `CAPTURE_FPS` and `CAPTURE_WIDTH` to override the capture settings when needed. `CAPTURE_OUTPUT` directs test runs away from the edit.

The default paths use the local Chrome binary, `ffmpeg` on PATH, the Walker study’s Playwright installation, and its packaged `dist-game/Walker-Game.html`. Use `CHROME_BIN` or `WALKER_GAME_DIR` to override those paths. On systems without GPU access, SwiftShader renders the game in software and scene loads can take a minute.

`fill-stills.py` fills missing slots with earlier gameplay captures for pacing previews. It requires Pillow and leaves existing shots in place.
