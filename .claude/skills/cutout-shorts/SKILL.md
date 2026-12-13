---
name: cutout-shorts
description: Turn a script and its narration audio (an ElevenLabs file or any voice recording) into a finished vertical animated Short (1080x1920, 30 fps, for YouTube Shorts, TikTok or Reels) where flat 2D cutout characters act in a code-built 3D world with cinematic camera moves, transitions, depth of field and word-synced captions, rendered with three.js. Use when the user hands over a script plus narration file(s) and wants the video, or asks to make, continue, revise or re-render a Short in this studio.
---

# Cutout Shorts

The user brings a **script** (rough is fine) and its **narration** (one or more audio files, usually ElevenLabs MP3s).
The words are final: the voice is recorded. Your job is everything the viewer *sees*: what each line shows, how
detailed and alive it is, how the camera moves, and how one scene flows into the next. Aim for next level: every
shot deliberate, every move motivated, nothing static, nothing generic.

Two stops for the user's OK. Between them, keep going without asking:
- **STOP 1: the treatment** (what the video shows, beat by beat).
- **STOP 2: the storyboard** (a board of real rendered frames, plus a preview video for motion).
Then render the final video and deliver it.

Everything runs from the studio folder (the folder holding this repo's `package.json`). Each Short lives in
`videos/<slug>/`. Read these before building: `reference/direction.md` (the craft rules; follow them), `reference/api.md`
(the kit), and the reference Short `videos/why-nasa-floods-every-shuttle/` (`treatment.md`, `storyboard.md`, `scene.js`,
`props.js`): it shows every technique in use.

## 0. Setup (start of every session)
If `node_modules/` or `.setup.json` is missing, run `npm install` then `npm run setup` (about two minutes: Chrome's headless
shell, ffmpeg, and the speech models, ~530 MB, once per machine or cloud session). Setup says whether Chrome draws on a
graphics chip or on the processor. On the processor (cloud sessions) everything still works, only slower: tell the user
the render-time estimate it prints. Needs Node.js 20 or later.

## 1. Intake
1. Find the script (pasted text or a file) and the narration file(s): the paths are in the user's message (uploads
   usually sit under `~/.claude/uploads/`). Several files are joined in the order given: ask for the order only when
   the names don't make it obvious.
2. Pick a short slug from the topic (`why-nasa-floods-every-shuttle`). Save the script **exactly as given** to
   `videos/<slug>/script.txt`. When it mixes directions with the spoken lines (SHOWN:, ON SCREEN TEXT:, speaker names),
   also save just the spoken lines, in order, to `videos/<slug>/spoken.txt`: the timing tool prefers it.
3. Time the narration (copies the audio in, hears it, aligns every word):
   ```bash
   node tools/narration.mjs videos/<slug> <narration files in order...>
   ```
   It writes `words.json` / `words.js` and prints every word as `index:word@seconds`. **The narration is the truth**:
   captions and cuts follow what the voice says. Where the voice differs from the script, the tool lists it; keep the
   voice's words, and tell the user in one line at STOP 1 if anything differs meaningfully.
4. Read the script for meaning, not for edits. If a claim looks factually wrong, say so in one line at STOP 1 (the voice
   is recorded, so the fix would be theirs); do not change the words.

## 2. Treatment → STOP 1
Write `videos/<slug>/treatment.md` (format: the reference Short's) and show it in chat, compact:
- **Logline** in one sentence, and the **payoff image** the whole video builds to.
- **World**: the places (2 to 4 sets), the time of day, the colour story (one hero colour, one rival colour).
- **Cast**: each character's look (body colour, pattern, hat/hair) and role; the recurring object or gag that pays off
  at the end.
- **Beats**: one line per beat (a sentence or two of narration): what we see, who does what, the visual metaphor for
  any abstract idea (a number becomes a sign, a gauge, a pile; "nobody heard" becomes a muffled scream behind glass).
- **Flow**: how the places connect (which cuts are whips, dissolves, pushes), and the camera's arc over the video.
Then **STOP 1**: "Here's the treatment. OK to storyboard and build it?" Revise until the user says yes.

## 3. Build and storyboard → STOP 2
1. **Storyboard**: write `videos/<slug>/storyboard.md`, one row per shot (a minute of narration is 15 to 22 shots):
   the word index it starts on, its beat word, the line, the place, who does what, the camera move, the transition in.
   Rules are in `reference/direction.md`; the main ones: cut on story words, someone acting the line in every shot,
   change place or angle at every cut, transitions only where the place or time changes.
2. **Build**: sets and props in `videos/<slug>/props.js` (from three.js primitives and the kit's helpers; reuse the
   reference Short's builders when they fit), shots in `videos/<slug>/scene.js` with `onWords(WORDS, [...])` and
   `export default film(...)`. Every shot gets a `name` and a `beat` (word index) so the board labels and shows the right moment.
3. **Check every shot** and fix until it is right:
   ```bash
   node tools/render.mjs videos/<slug> --board        # one frame per shot at its beat -> out/board.jpg, checks -> out/board_checks.txt
   node tools/render.mjs videos/<slug> --board full   # landing, beat and end of every shot -> out/board_full.jpg
   node tools/render.mjs videos/<slug> --stills 12.5,13.0
   ```
   Open the board image and compare every panel with its storyboard row: the right place, the right person doing the
   right thing, the subject big and clear, signs whole and readable, faces clear of the caption. Read
   `board_checks.txt` and fix every real problem (a head cut by the frame, a face under the caption, a sign cut off,
   a face hidden by a wall). A flag may stand only when it is intended (a figure deliberately behind a desk: set
   `card.behind = true`; an insert shot of an object with no one in it): note why in the storyboard.
4. **Preview** the motion (every other frame, half size, quick):
   ```bash
   node tools/render.mjs videos/<slug> --preview      # -> out/<slug>_preview.mp4
   ```
   Watch it as frames: `ffmpeg -i out/<slug>_preview.mp4 -vf "fps=4,scale=180:-1,tile=8x5" -frames:v 1 out/flow.jpg`
   covers ten seconds per sheet (use `-ss` to step through). Check that every move eases, transitions read, nothing
   jumps at a cut, and the story reads with the sound off.
5. **STOP 2**: send the user `out/board.jpg` and `out/<slug>_preview.mp4` (with the file-sending tool if you have one,
   otherwise give the paths), plus the storyboard table, and say in one line what the checks found. "Here's the
   storyboard and a quick preview. OK to render the final?" When they ask for changes in plain words ("make the boss
   bigger in shot 3", "add fish swimming past"), change `scene.js` / `props.js`, re-run the board (and the preview if
   motion changed) and show it again.

## 4. Final render and delivery (after the OK at STOP 2)
```bash
node tools/render.mjs videos/<slug> --video                # -> out/<slug>.mp4, motion blur 'standard'
```
On a graphics chip a minute renders in one to two minutes (`--blur best` for the smoothest motion). On the processor it
takes 15 to 80 minutes depending on the sets: run it in the background and tell the user the estimate the tool prints.
`--from 20 --to 26` renders a part (to check one move or re-render one shot). The narration is levelled to −14 LUFS
and every whip and push gets a soft whoosh under it (`--sfx off` for none).
Then check the result before calling it done: `ffprobe` shows video and audio both at the full length; a tiled sheet
of frames at every cut (the shot list's `from` times) shows no black or broken frame; the last shot holds to the end.
Deliver the mp4 (send it, or give its path) with a one-line summary. If a downloaded model is in it, give the credit
line from `models/LICENSES.md` for the video description.

## 5. Save the work
Commit the Short's folder (everything but `out/`, which git ignores) with a clear message, and push when the repo has a
remote, so the next session can revise it. In a cloud session anything unpushed is lost when it ends.

## Revisions later
"Change shot 7", "re-render with the new voice": open the Short's folder, read its `storyboard.md` and `scene.js`, make
the change, board, preview if motion changed, render. A new voice file: re-run `tools/narration.mjs` with it; cuts tied
to word indices re-time themselves (check the board: a changed word count shifts indices).

## Ready-made models (glTF)
When the user gives a downloaded `.glb` (Sketchfab "Downloadable" with CC BY or CC0, Poly Pizza, or similar) for a
hero prop: move it to `videos/<slug>/models/<name>.glb` (or `models/` to share it between Shorts), run
`node tools/model-info.mjs <file>` (title, author, licence, triangles: keep under ~100k, bounds), add an entry to
`models/LICENSES.md` with the credit line, load it once at the top of `scene.js` with
`const X = await loadModel('/models/<name>.glb', { height, turn })`, and check its shot on the board.
