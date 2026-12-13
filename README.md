# Cutout Shorts studio

Give Claude a script and the narration audio (ElevenLabs or any voice). It designs what every line shows, builds it as
flat cutout characters acting in a 3D world, and renders a 1080×1920, 30 fps Short with cinematic camera moves,
transitions, depth of field and word-synced captions. No Blender, no editing.

## How a Short is made
1. **You:** paste or attach the script, attach the narration file(s), and say "make the video".
2. **Claude** times every word of the narration (local speech recognition plus a forced aligner, about 10 ms accuracy),
   then writes a **treatment**: what each beat shows, the cast, the places, how scenes flow. **You approve it.**
3. **Claude** storyboards and builds every shot, checks each one (framing, readable signs, faces clear of captions),
   and shows you a **board** of real rendered frames plus a quick **preview video**. **You approve it** (or ask for
   changes in plain words).
4. **Claude** renders the final mp4 and sends it to you.

## Where it runs
- **Claude Code on your computer** (Mac with Apple Silicon, or a Windows PC): clone this repo, open the folder in Claude
  Code, and ask. Rendering uses the graphics chip: a minute of video in one to two minutes.
- **Claude Code in the cloud** (claude.ai/code or the Claude app): start a session on this repository. Rendering runs on
  the processor: 15 to 80 minutes for the final minute of video depending on the scenes; previews are quicker.
Setup runs itself on first use (`npm install`, `npm run setup`: Chrome's headless shell, ffmpeg, ~530 MB of speech
models). Needs Node.js 20 or later.

## Commands (Claude runs these; listed for reference)
```bash
node tools/narration.mjs videos/<slug> narration.mp3          # word timings from the voice
node tools/render.mjs videos/<slug> --board                   # one frame per shot + checks
node tools/render.mjs videos/<slug> --preview                 # quick motion preview (540x960)
node tools/render.mjs videos/<slug> --video                   # the final Short
```
Try the reference Short: `node tools/render.mjs videos/why-nasa-floods-every-shuttle --board`.

## Folder
| Path | What it is |
|---|---|
| `.claude/skills/cutout-shorts/` | the skill: the workflow (`SKILL.md`), the craft rules, the kit's API, the look's values |
| `kit/` | the renderer: cards, sets, props, effects, camera, transitions, depth of field, captions |
| `tools/` | narration timing, rendering, setup, model info |
| `videos/<slug>/` | one Short: `script.txt`, the narration, `words.json`, `treatment.md`, `storyboard.md`, `props.js`, `scene.js` |
| `models/` | downloaded glTF models and their licences |
| `fonts/` | Montserrat 900 (SIL Open Font License) for captions |

## Credits
Space Shuttle model by Zoe XR [CC-BY] via Poly Pizza. Speech models: NVIDIA Parakeet TDT 0.6B v2 (CC-BY-4.0) and the
Montreal Forced Aligner English model (CC-BY-4.0), via sherpa-onnx.
