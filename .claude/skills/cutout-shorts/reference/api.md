# The kit (`import { … } from 'cutout'`)

A Short is `videos/<slug>/scene.js`: an ES module that imports from `cutout` (the kit), `three`, its own `props.js` and
`words.js`, and whose default export is `film({ words, shots })`. Everything is a pure function of time: no
`Math.random()`, no clocks (use `rng(seed)`); any worker may draw any frame. Units: metres, seconds, radians. The camera
usually looks toward −z. Read `videos/why-nasa-floods-every-shuttle/scene.js` for all of this in use.

## Film and timing
- `onWords(WORDS, [{ word, build(shot), beat?, trans?, name?, size?, caption? }])` → shots that cut `0.08` s before word
  `word` starts; `beat` (a word index) becomes the shot-local time the board shows; the last shot ends 0.5 s after the
  last word. `build(shot)` gets the shot (with `from`, `to`) and returns a `World`; the world sees shot-local time.
- `film({ words: WORDS, shots, emphasize: [word indices] })`: pass `shots.map((s) => ({ ...s, build: () => s.build(s) }))`.
  Captions come from the words (popping in; numbers and `emphasize` words yellow). A shot may set `caption` (string or
  `(tLocal, t) => string`) when the words are wrong for it.
- `wordAt(WORDS, shot, i)` → shot-local seconds when word `i` starts (for swaps, props, shakes on their word).
- `wordsIn(WORDS, shot, i0, i1)` → `[[start, end], …]` of words `i0..i1`, for `card.talk()`.
- Transitions (`trans` on the incoming shot): `'cut'` (default), `'whip-left'`, `'whip-right'`, `'whip-up'`,
  `'whip-down'`, `'push'`, `'pull'`, `'dissolve'`, `'dip-white'`, `'dip-black'`, or `{ type, dir, dur, color }`.
  The window is centred on the cut (whip 0.34 s, push and pull 0.4 s, dissolve and dip 0.5 s): the shot before runs on
  past its end and this one starts at negative local time. Everything driven by `t` must tolerate a little negative `t`.

## World
`new World({ grade: 'exterior' | 'interior' | 'night' })` → `w.scene` (a three.js Scene), `w.camera`, and:
- `w.addCard(card)`, `w.onUpdate((t, w) => …)` (animate anything), `w.cameraFn = shotCam(...)` or `keyedCamera(...)`.
- `w.focus`: `'auto'` (default: the biggest face on screen), a distance in m, `[x, y, z]`, an Object3D or a card, or
  `(t) => any of those` (a rack focus). `w.dof = { aperture: 36, max: 22 }` (px·m and px; `false` for none).
- `w.finish = { vignette: 0.22, grain: 0.035 }` to change the finishing look for a shot.

## Camera
- `frameShot(targets, { size, yaw, x, angle, fov, height, headAt })` → `{ pos, look, fov }`: frames cards (and `[x, y, z]`
  points, which only steer the centre) at `size` `'close'` (head 36 % of the frame height), `'medium'` (22 %), `'full'`
  (14 %), `'wide'` (8 %) or a number; `yaw` orbits the camera round them (0 = camera on +z looking −z, + swings right);
  `x` where they sit across the frame; `angle` `'eye'`, `'low'`, `'high'`, `'top'`. It backs off until every head fits.
- `shotCam(A, B, { at, dur, ease, orbit, drift, wobble, shake, creep, exit, exitBy, end })` → the standard camera:
  settled on A, holds (drifting), one move to B starting at `at` over `dur`, then holds. Without B it just drifts on A.
  `creep` (0..0.5): share of the path covered slowly during the hold, the move picking up from that speed. `exit: 'in'`
  with `end` (the shot's length): after B keep accelerating past it by `exitBy` (0.1) of the path, into an outgoing whip.
- `keyedCamera([{ t, pos, look, fov?, ease?, orbit? }], { drift, wobble, seed, shake })` for longer paths (several moves).
- `EASE`: `smooth` (default), `inOut`, `linear`, `in`, `out`, `settle` (2 % overshoot), `snap` (slam).
- `shake: [{ t, amp, dur }]`: degrees and seconds; 0.5 a thud, 2 a blast.
- `FOV` `{ default: 65, wide: 75, tight: 40 }`; `hfov(vfov)` is the horizontal angle at 9:16.

## Cards (characters)
`new Card(look, { pose, expr, marks, name, contact })`, then `w.addCard(card).at(x, y, z)`. Cards are 1.75 m tall and
turn to face the lens; the head is 38 % of the card. Give two cards of one look different `name`s.
- **look**: `{ id, body: colour, pattern: [...], patternColor, vestColor, tie: colour, hat: 'cap' | 'hardhat', hatColor,
  hair: 'part' | 'tuft' | 'curls', turn: −1..1 (which way the face looks) }`; patterns `'stripes'`, `'pinstripe'`,
  `'vest'`, `'hivis'`, `'collar'`, `'tie'`, `'buttons'`, `'belt'`.
- **poses** (`POSES`): `stand`, `point`, `raise`, `shrug`, `stunned`, `hold`, `lift`, `push`, `pushL`, `cheer`, `hips`,
  `run`, `runL`, `walk`, `thumb`, `wave`, `lean`, `peek`.
- **faces** (`EXPRESSIONS`): `neutral`, `happy`, `shout`, `surprised`, `smug`, `angry`, `stunned`, `blink`.
- **marks**: `{ soot: true, singed: true }` (cartoon damage).
- `card.swaps([{ t, pose?, expr?, marks? }])`: changes at shot-local times, each with a squash-and-stretch pop
  (`card.pop = 0` for none).
- `card.talk(wordsIn(...))`: the mouth moves on those words. `card.blinks = false` stops the automatic blinks.
- `card.motion`: `rock` (radians) and `rockHz`, `bob` (m) and `bobHz`, `lean`, `hop: { t0, every, dur, h }`.
- `card.hold(prop, { hand: pose | [x, y], side: 'L' | 'R', scale, rot, z })` puts a prop (origin at its grip, long axis
  +y) in the hands with fists closed on it; `card.release()` lets go (add the returned prop to the scene to drop it).
- `card.behind = true` when the card is meant to stand half behind something (a desk, a counter).

## Sets
- `buildCoastSite(w, { clear: [[x, z, r]], haze, clouds, dunes })` → `{ sun, hemi, items }`: a flat working site by the
  sea (tiled plaza, roads, lawns, sheds, fuel spheres, light poles, a hangar, far towers, dunes, the sea all round);
  `clear` keeps its buildings off your own sets.
- `buildDesert(w, { clear, night, sunset, foreground, haze, clouds })` → `{ sun, hemi, items }`: desert town edge by
  day, at sunset or at night.
- `buildRoom(w, { poolAt })`: the hot-pink room with a lamp pool. `buildCab(w, { color, night, dice })` → `{ driver,
  passenger, windshield, pov, side, setSpeed }`: inside a pickup's cab (seat cards at `cab.driver`, camera keys
  `cab.windshield`, `cab.pov`, `cab.side`).
- Light: `fitSun(sun, [x, z], r)` fits the sun's shadow box round the action; `aimSun(sun, camPos, camLook, { az, el })`
  puts the sun beyond the subject as seen from the camera (`az` 0.6 rim light; 2.5 front light).
- `makePoster({ lines: [[text, colour, px]], bg, w, h, post, star })`: a notice, sign or plaque whose words the checks
  keep whole and readable. Origin on the ground under its post; faces +z.
- Site pieces: `hangar`, `shed`, `fuelSphere`, `lightPole`, `latticeTower({ w, h, levels, color })`.

## Props and effects
- `makePickup({ damaged, color, bedColor })` → `{ group, update(t) }` (`PICKUP.LEN` 4.8 m); `makeBucket`, `makeRoller`,
  `makeGlass`, `makeNote`.
- Effects (call `animateFx(w)` once per world after adding them): `puffCloud({ at, r, h, n, size, color, shade, keys:
  [[t, 0..1]] })` (steam, smoke), `soundRings({ at, t0, t1, every, r0, r1, mode: 'spread' | 'bounce' | 'fizzle' })`,
  `soundBand({ at, r, h, color, t0 })` (a glowing band of sound), `flame({ len, r, on: (t) => 0..1 })`,
  `falling({ from: [x, y, z] | () => [x, y, z], t0, every, n, spread, size, color })` (debris, tiles),
  `bubbles({ box, n, size, speed })`.
- Geometry: `roundedBox(w, h, d, r)`, `merge([geometries])`, `place(geo, [x, y, z], [rx, ry, rz], s)`, `strut(p, q, r)`,
  `lambert(colour, opts)`, `contactShadow(w, d)` (a soft dark patch under a prop), `glow(material, k)` (blooms).
  Repeats as `InstancedMesh`. Colours from `PALETTE` (`ink`, `head`, `hatYellow`, `hatRed`, `outfitTeal`, `outfitPurple`,
  `outfitOrange`, `tieRed`, `truckRed`, `sea`, `sand`, `concrete`, `sky…`, and more in `kit/palette.js`).
- Textures: `paintedTexture(key, w, h, (ctx, w, h) => draw)` (canvas-painted, cached by key), `rng(seed)`.
- Models: `const M = await loadModel('/models/<file>.glb', { height, turn, centre })` once at the top of `scene.js`;
  `M()` gives a fresh copy standing on y = 0 that takes the kit's light; `copy.userData.toWorld([x, y, z])` maps the
  model's own coordinates to metres. Models load from `videos/<slug>/models/` first, then the shared `models/`.

## Budgets
Per shot: draw calls ≤ 120, triangles ≤ 250 k, one shadow-casting sun (plus at most one more light that casts). The sets
already use most of it: add a few props, not a new world. Worlds are built when first needed and at most three stay in
memory, so `build()` makes everything it uses.

## Tools
- `node tools/narration.mjs videos/<slug> [files…]`: narration in, `words.json` / `words.js` out (see SKILL.md).
- `node tools/render.mjs videos/<slug> --board [full] | --stills t1,t2 | --preview | --video [--from a --to b]
  [--blur off|standard|best] [--workers N] [--sfx off]`; `--serve` opens one frame in a browser.
- `node tools/model-info.mjs <file.glb>`: a model's credit, triangles and size.
- `npm run setup`: Chrome, ffmpeg, the speech models and a graphics check (safe to re-run).
