---
name: 3d-cutout-shorts
description: Make a vertical animated story Short (1080x1920, 30 fps) where flat 2D card characters act in a code-built 3D world under a camera that never stops, rendered with three.js in headless Chrome. Takes a story idea through a true story with two sources, a script to the formula, a voice, a storyboard, the build, a per-shot check and the render. Use when asked to make, continue or fix a 3D cutout Short.
---

# 3D cutout Shorts

Everything runs from this folder with Node. Each Short lives in `videos/<slug>/` (script, words, storyboard, props,
scene). When `videos/` already holds a finished Short, read its `scene.js` before writing one; `guide/scene.md` covers
the same ground when it doesn't.

Stop for the user's OK at the four stops marked **STOP**. Between stops, keep going without asking.

## 0. Set up (once per computer)
When the user asks to set the skill up, run from this folder:
```bash
npm install
npm run setup
```
Setup downloads Chrome's headless shell, checks it draws on the graphics chip and checks ffmpeg (about a minute). When it
prints "Setup done", tell the user in one line that the skill is ready and what to ask for next ("ask me for a 3D cutout
Short about a true story"). Needs Node.js 20 or later; if `node` is missing, point them to nodejs.org.

## 1. Story (true, two sources)
- Find true, little-known stories with this shape: someone does something clever or odd, people laugh at it, then it is
  proven right. A named rival or boss makes it a story.
- When the user asks for stories, search the web and give a **numbered list of 6–8**: one line each (who, the odd act,
  how it was proven right) and two independent sources each (an official page, a museum, a newspaper, a book). Then
  wait for the user to pick a number.
- For the picked story, every fact in the script needs **two independent sources**. Write them in
  `videos/<slug>/sources.md`, one line per fact with both links. Drop any fact with only one source.
- **STOP 1:** show the story in two sentences and its sources. The user says go.

## 2. Script (the formula)
55–70 seconds, about 150–180 words, one sentence per line, saved as `videos/<slug>/script.txt`:
1. **Hook (0–3 s):** the odd act and the stakes in one line ("A rookie engineer dumped a whole water tower under his rocket…").
2. **Mockery:** someone laughs at it, in their own quoted words.
3. **Stakes:** a rival and a rule that makes it a contest ("the boss will close whichever pad launches worse").
4. **Taunt:** one funny recurring object or line (the rubber duck).
5. **Test:** both sides tried, one fails visibly.
6. **The real fact:** "You see, …" with the true number or name.
7. **Simple picture:** one comparison a child gets ("like screaming underwater").
8. **Payoff:** the hero wins calmly, the mocker gets the cartoon damage, the taunt object comes back in the last line.
Rules: present tense for the action, no line over 20 words, every line names something to show, numbers as words a
narrator says. **STOP 2:** show the script. When the user approves it (or pastes their own version as approved), save that text to
`script.txt` exactly as given and use it word for word from then on.

## 3. Voice
- **Free:** open Google AI Studio's speech page (aistudio.google.com, "Generate speech"), paste the script, pick a voice,
  set the style line to "excited storyteller, fast, no pauses", generate, and download the WAV. Save it as
  `videos/<slug>/vo.wav`.
- **Paid:** ElevenLabs (elevenlabs.io): paste the script into Text to Speech, choose a voice, speed 1.1–1.2, download the
  MP3 and save it as `videos/<slug>/vo.mp3`.
- When the user says the voice is in, find `vo.wav`, `vo.mp3` or `vo.m4a` in the Short's folder and time the words
  (every cut lands on a word):
  ```bash
  node tools/words.mjs videos/<slug> --align
  ```
  This writes `words.json` and `words.js` and prints every word with its index and time. When whisper.cpp is on the
  computer, `whisper-cli -m <model> -ojf -f vo.wav` then `node tools/words.mjs videos/<slug> --whisper vo.wav.json` gives
  timings to the word.

## 4. Storyboard
Write `videos/<slug>/storyboard.md` as a table, one row per shot (14–18 shots for a minute): the word index it starts on,
the line, the place, who is in it and what they do, and the camera move. Rules:
- every shot cuts on a story word and shows a person acting that line with a verb pose (`guide/scene.md`, "Act on the word");
- places and angles change at every cut (eye, low, high, top; wide, full, medium, close);
- the camera never stops: a settled first frame, one eased move of 0.6–2 s, a slow drift on holds; 15–20 moves a minute;
- the taunt object and the cartoon damage are on screen when the line says them.
**STOP 3:** the user approves the storyboard. Then build (§5) and make the board (§6) without asking.

## 5. Build
- Props and sets for the story go in `videos/<slug>/props.js`, built from three.js primitives and the kit's helpers
  (`latticeTower`, `strut`, `makePoster`, `paintedTexture`, `roundedBox`, `merge`). Effects come from `kit/fx.js`:
  `puffCloud` (steam, smoke), `soundRings`, `soundBand` (a glowing band of sound round a ringing rocket), `flame`, `falling` (tiles, sparks), `bubbles`; call `animateFx(world)` once
  per shot.
- `videos/<slug>/scene.js` lists the shots with `onWords(WORDS, [...])` and exports `film(...)`. Characters are `Card`s
  (`guide/scene.md` lists looks, poses, faces and props in hands); cameras come from `frameShot` and `keyedCamera`.
- **A ready-made hero prop (a glTF model):** when the user gives you a downloaded `.glb` (from Sketchfab: filter
  "Downloadable", licence CC BY or CC0; or Poly Pizza, or another library) and names the shot, do all of this without
  asking:
  1. Move it into `models/` with a short name (`models/space-shuttle.glb`) and read it:
     `node tools/model-info.mjs models/space-shuttle.glb` prints the title, author, licence and link Sketchfab writes
     into the file, its triangles (keep under about 100k) and its bounds.
  2. Add it to `models/LICENSES.md`: title, author, link, licence, the shot it is in, and the credit line for the video
     description, e.g. `Space Shuttle by Zoe XR [CC-BY] via Poly Pizza (https://poly.pizza/m/6YCLC70Z14h)`. CC BY needs
     the credit; CC0 doesn't, credit it anyway. Tell the user the credit line in one line.
  3. Load it once at the top of `scene.js` with the kit's loader, scaled to metres (a card is 1.75 m tall) and turned to
     face the camera's side; `turn` is in radians about the vertical:
     ```js
     const SHUTTLE = await loadModel('/models/space-shuttle.glb', { height: 20, turn: Math.PI });
     ```
     In the shot's `build()`, `SHUTTLE()` gives a fresh copy standing on y = 0 that takes the kit's light and shadows;
     add it to the scene or in place of the code-built prop (`group.clear(); group.add(SHUTTLE())`). Anything placed on
     the model (flames, smoke) uses `copy.userData.toWorld([x, y, z])` to turn the model's own coordinates into metres.
  4. Check that shot with `--stills` (§6): the model faces the right way, sits on its stand and reads at a glance; turn,
     scale or thin the smoke in front of it until it does.

## 6. Check every shot against the storyboard
```bash
node tools/render.mjs videos/<slug> --board
```
This renders one frame in the middle of every shot into `out/board.jpg` and writes `out/board_checks.txt` (heads cut by
the frame edge, faces under the caption band, early camera moves). Open the sheet and compare each panel with its
storyboard row: the right place, the right person doing the right thing, the prop visible, the face clear of the
caption. Look closer at any shot with `--stills 12.5,13.0`. Fix `scene.js` and run the board again until every panel
matches its row.

**STOP 4:** show the user the board (`out/board.jpg`) and say in one line what each check found. Wait. When the user
asks for a change in plain words ("add a few fish swimming past the boss in the fish tank shot"), make it in `scene.js`
or `props.js`, run the board again and show it again. Render only when the user says so ("Render it").

## 7. Render (after the user's OK at STOP 4)
```bash
node tools/render.mjs videos/<slug> --video
```
Writes `videos/<slug>/out/<slug>.mp4` (1080x1920, 30 fps, H.264, the voice in AAC). Motion blur: `--blur off`,
`standard` (the default, 4 sub-frames) or `best` (8). `--from 20 --to 26` renders a part. Watch the whole video before
calling it done.
