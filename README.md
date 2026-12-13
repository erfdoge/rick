# 3D Cutout Shorts (three.js)

Vertical animated story Shorts: flat 2D card characters acting in a bright 3D world built in code, a camera that never
stops, word-by-word captions and your voice. Rendered with three.js in headless Chrome straight to an mp4. No Blender.

- **Output:** 1080×1920, 30 fps, H.264 with the voice in AAC.
- **Characters:** flat cards with code-drawn faces, poses and props in their hands, lit by the scene's sun.
- **Worlds:** sets and props from three.js primitives; effects for steam, smoke, sound rings, flames, falling debris and bubbles.
- **Example:** `videos/why-nasa-floods-every-shuttle/`, a 69-second Short in 16 shots: script, voice, word timings, storyboard, props and scene. "Make the example" below renders it.

## Requirements
- Node.js 20 or later, on macOS or Windows.
- About 400 MB of disk for the packages and Chrome's headless shell (downloaded by setup).
- A computer with a graphics chip that Chrome can use (any Apple Silicon Mac; a Windows PC with DirectX 11).
- For the voice: a Google account (Google AI Studio, free) or an ElevenLabs account.

## Install
```bash
cd 3d-cutout-shorts-threejs
npm install
npm run setup
```
`npm install` fetches three.js, ffmpeg and Chrome's downloader. `npm run setup` downloads Chrome's headless shell
(build 158.0.8127.107) into `.chrome/`, fetches ffmpeg if npm skipped it, then starts Chrome once and checks it draws on
the graphics chip. Setup takes about 30 seconds.

## Make the example
```bash
node tools/render.mjs videos/why-nasa-floods-every-shuttle --board    # one frame per shot -> out/board.jpg + checks
node tools/render.mjs videos/why-nasa-floods-every-shuttle --video    # the whole Short -> out/why-nasa-floods-every-shuttle.mp4
```

## Render time (M1 Pro, 10-core, 16 GB)
| Short | Frames | Motion blur | Workers | Time |
|---|---|---|---|---|
| Why NASA floods every shuttle (68.9 s) | 2,066 | Standard (4 sub-frames) | 2 | 52 s |
The board (16 frames) takes about 4 s.

If a render stops with "Chrome did not start the render page", run `npm run setup` again. `CHROME_LOG=1` in front of a
render command prints Chrome's own log.

## Make your own
Open this folder in Claude Code and ask for a Short ("make a 3D cutout Short about …"). `SKILL.md` takes it from a story
idea to the finished mp4: a true story with two sources, the script formula, the voice, a storyboard, the build, a
check of every shot against the storyboard, and the render.

## Folder
| Path | What it is |
|---|---|
| `SKILL.md` | the step-by-step workflow Claude follows |
| `kit/` | the renderer (`core.js`), cards (`card.js`), the lit look (`light.js`), sets, props, effects (`fx.js`), camera, captions, glTF models (`model.js`) |
| `guide/scene.md` | how a `scene.js` is written: cards, poses, faces, props, camera rules |
| `LIGHT.md` | every value of the lit look |
| `tools/render.mjs` | board, stills and video renders |
| `tools/words.mjs` | word timings from the voice (wav, mp3 or m4a) |
| `tools/model-info.mjs` | a downloaded model's credit, triangles and size |
| `videos/<slug>/` | one folder per Short: `script.txt`, `vo.wav`, `words.js`, `storyboard.md`, `props.js`, `scene.js` |
| `models/` | downloaded glTF models and their licences |
| `fonts/` | Montserrat 900 (SIL Open Font License) for captions |
