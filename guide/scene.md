# Part: scene

## Contract
- `videos/<slug>/scene.js` is an **ES module**. It imports only from `cutout` (the kit) and `three`. Its default export is `film({ shots, words })`.
- `shots`: `[{ from, to, build() }]` in seconds of the chapter, in order, from 0 with no gaps; the last `to` is the voice's end plus 0.5 s. `build()` returns a new `World`; the world sees **shot-local time** (t − from). Worlds are built when first needed and at most 3 stay in memory, so `build()` must make everything it uses.
- `words`: the chapter's word list from `words.json` (`[{ i, w, start, end }]`), pasted into the scene as a constant. Captions come from it automatically: one word at a time with short words paired ("the roar", "a giant"), lowercase, punctuation kept, each shown 0.08 s before its first word starts and held until the next. A shot may set its own `caption` (a string) only when the words are wrong for it.
- Everything is a pure function of time: no `Math.random()`, no clocks. Use the kit's `rng(seed)` for scatter. Any page may draw any frame.

```js
import { buildDesert, buildRoom, Card, film, fitSun, keyedCamera, makePickup, PALETTE, World } from 'cutout';

const WORDS = [{ i: 0, w: 'So', start: 0.15, end: 0.38 } /* … the whole words.json list … */];
const ANA = { id: 'ana', body: PALETTE.outfitTeal, pattern: ['buttons', 'collar'], hat: 'cap', hatColor: PALETTE.hatRed, turn: 0.45 };

function truckShot() {
  const w = new World();
  const d = buildDesert(w, { clear: [[-0.4, 0.7, 0.8]] }); fitSun(d.sun, [0, -2], 16);
  const p = makePickup(); p.group.position.set(1.7, 0, -1.6); p.group.rotation.y = -0.8; w.scene.add(p.group); w.onUpdate((t) => p.update(t));
  w.addCard(new Card(ANA, { pose: 'point', expr: 'happy' }).at(-0.4, 0, 0.7)).swaps([{ t: 1.2, expr: 'surprised' }]);
  w.cameraFn = keyedCamera([
    { t: 0, pos: [0.2, 1.05, 5.4], look: [0.4, 1.2, -0.2] },
    { t: 0.6, pos: [0.25, 1.05, 5.3], look: [0.4, 1.2, -0.2], ease: 'linear' },   // drift hold
    { t: 1.15, pos: [-0.05, 1.0, 3.9], look: [0.2, 1.2, -0.2], fov: 52 },          // eased push
  ], { drift: [0.15, 0, -0.08] });
  return w;
}
function roomShot() {
  const w = new World({ grade: 'interior' }); buildRoom(w, { poolAt: [-0.2, -0.8] });
  w.addCard(new Card(ANA, { pose: 'shrug', expr: 'smug' }).at(-0.2, 0, -0.75));
  w.cameraFn = keyedCamera([{ t: 0, pos: [0.3, 1.5, 4.4], look: [-0.6, 1.2, -0.8] }, { t: 0.9, pos: [-0.6, 1.45, 3.6], look: [-0.3, 1.2, -0.8] }], { drift: [-0.15, 0, 0] });
  return w;
}

export default film({ words: WORDS, shots: [{ from: 0, to: 2.2, build: truckShot }, { from: 2.2, to: 4.4, build: roomShot } /* … to the voice's end + 0.5 s */] });
```

## Kit calls (all from `cutout`)
- **World**: `new World({ grade: 'exterior' | 'interior' })`; `w.scene` (three.js), `w.addCard(card)`, `w.onUpdate((t, w) => …)`, `w.cameraFn`.
- **Sets**: `buildCoastSite(w, { clear })` (a flat working site by the sea: tiled concrete plaza, roads, lawns, sheds, fuel spheres, light poles, a hangar, far lattice towers, low dunes and the sea on the horizon; the default for launch sites, factories, ports, airfields and bases; `clear: [[x, z, r]]` keeps its buildings off your own sets) → `{ sun, hemi, items }`; `contactShadow(w, d)` is a soft dark patch to put under any prop you add (cards get one by themselves). `buildDesert(w, { clear })` (sky, clouds, haze, sand, dunes, the town edge, foreground rocks, grass tufts, tyre tracks and planks; `clear: [[x, z, r]]` keeps the foreground off your cards' feet) then `fitSun(sun, [x, z], r)` around the shot, then `aimSun(sun, camPos, camLook, { az: 0.6, el: 0.55 })` with the shot's first camera key to put the sun beyond the subject so shadows run from the feet toward the lens (the Blender look; `az` turns it off the view line, + = right of frame; use `az` ≈ 2.5 to light a sign or smoke from the front); `buildRoom(w, { poolAt })` (the hot-pink room with the lamp pool and window stripes); `buildCab(w, { color, night, dice })` (inside a pickup's cab in the desert: dash, moving gauges, steering wheel, bench seat, open windows, the hood out front) → `{ driver, passenger, windshield, pov, side, setSpeed }`: seat cards with `card.at(...cab.driver)`, use `cab.windshield` / `cab.pov` / `cab.side` as camera keys. Characters stand near the origin outside, near `poolAt` inside; the camera looks toward −z.
- **Cards**: `new Card(look, { pose, expr, marks, name })`, `.at(x, y, z)`, `.swaps([{ t, expr?, pose? }])` (shot-local seconds, no in-betweens), `card.motion` (`rock`, `lean`, `hop: { t0, every, dur, h }`). Looks: `{ id, body, pattern: ['buttons'|'collar'|'tie'|'pinstripe'|'stripes'|'vest'|'belt'], tie, hat: 'cap'|'hardhat', hatColor, hair: 'part'|'tuft'|'curls', turn }`. Poses: `stand`, `point`, `raise`, `shrug`, `stunned`, `hold`, `lift`, `push`, `pushL`, `cheer`, `hips`, `run`, `runL`, `walk`, `thumb`, `wave`, `lean`, `peek` (all in `POSES`). Faces: `neutral`, `happy`, `shout`, `surprised`, `smug`, `angry`, `stunned`, `blink`. Marks: `{ soot, singed }` (cartoon damage). Give two cards of one look different `name`s.
- **Props**: `makePickup({ damaged, color, bedColor })` (`PICKUP.LEN` 4.8 m: space a row of trucks at least `PICKUP.LEN + 1` apart) → `{ group, update(t) }` (damaged: cracks, soot, smoke, debris, an impact star). Build anything else from three.js primitives with `lambert`, `roundedBox`, `merge`, `place` and the `PALETTE` tokens; repeats as `InstancedMesh`.
- **Camera**: `keyedCamera(keys, { drift, wobble, seed })` with keys `{ t, pos, look, fov?, ease? }` (shot-local). Lens `FOV.default` 65°, `FOV.wide` 75°, `FOV.tight` 40°.

## Camera rhythm (measured)
- Always moving: drift 4–12 % of the frame width a second plus the handheld wobble between moves.
- 15–20 moves a minute, each 0.4–0.7 s, eased in-out; holds of 1.3–2.5 s, never under about 1.1 s; never two moves back to back.
- Pushes and arcs 25–65 % of the frame width a second; whips 100–320 %. Cuts hide place changes (push into something that fills the frame, match on an object); rare 4–6 frame dissolves.
- Camera height about 0.9–1.2 m outside so the lower third carries the foreground; heads close to the lens.

## Look values (from the spec)
- Cards are 1.75 m tall; the head is 38 % of the card.
- Faces never in the caption band (64–77 % of the frame height). The caption sits at 70 %.
- Light budgets per shot: draw calls ≤ 120, triangles ≤ 250 k, the sun plus one shadow-casting light. The sets already use most of a shot's budget: add a few props, not a new world.

## Framing, cuts and story action (fix round, 3 Dec 2026)
- **Frame with `frameShot(cards, { size, yaw, x, height, headAt, fov })`**, never by hand. Sizes (head height ÷ frame height): `close` 0.36, `medium` 0.22, `full` 0.14, `wide` 0.08. It checks every card's head and hat through a real projection and backs off until all fit. Pass a moving card's start and end as stand-ins (`{ group: { position } }`).
- **Mostly close and medium.** Heads fill 15–36 % of the frame height; at most one wide in four shots (mark it `size: 'wide'`).
- **Cut on story words** with `onWords(WORDS, [{ word, build }])`; `wordAt()` gives shot-local word times for face swaps and prop beats. A new voice re-times every cut by itself.
- **Every cut lands settled:** no camera move in the first 0.45 s of a shot, then one eased move of 0.5–0.9 s, then a slow drift (about 0.03 m/s). Moves arc and push around the subject; never sweep past foreground closer than 2.5 m.
- **Someone does the story's action in every shot.** Put props in hands with `card.hold(prop, { hand })` and poses `hold`, `lift`, `push`, `pushL`; kit props `makeRoller`, `makeBucket`, `makeGlass`, `makeNote`, `makePickup({ color, bedColor })`. Animate a prop on its word in `w.onUpdate`.
- Night: `buildDesert(w, { night: true })` (cobalt sky, moonlight, a warm street lamp).
- **Before showing frames:** `film(...)`'s `audit()` (the dev harness prints it) must report no `head-cut`, `body-cut`, `in-band` or `early-move`.

## Fix round 3 (3 Dec 2026): the critic's faults 10–17 as rules
- **Props sit in hands.** `card.hold(prop, { hand })` closes ink fists over the prop's grip: two-hand poles (`push`, `pushL`) aim from the rear hand through the front hand; `hold` takes it at the chest (a note by its edges: props name their grips in `userData.grips`); `lift` tilts the prop away from the head. `card.release()` lets go (add the returned prop to `w.scene` to drop it).
- **Subjects big and central.** Single cards `close` or `medium` with `x` 0.45–0.55; pairs `medium`; `full` only for three or more; wides at most one in four shots and still with a person in them.
- **A person in every shot.** A wide or an establishing shot still shows someone (a small figure walking, a face at a window). The audit reports `no-person`.
- **Nothing covers a face or a body.** Keep cards clear of wheels, bumpers and walls from the lens; the audit's `hidden` (face) and `body-hidden` (chest) catch it. Set `card.behind = true` only when a card is meant to stand half behind something (beyond a hood, behind a counter).
- **Space props by their real size.** Trucks in a row: at least `PICKUP.LEN + 1` m apart along the row.
- **Act on the word.** Use a verb pose for every line: `cheer` for joy, `run`/`walk` when moving, `hips` or `lean` for attitude, `thumb` for approval, `wave` to call someone, `peek` for sneaking, `point` and `shrug` for talk. Swap the pose on the line's key word with `swaps`.
- **Change place and angle.** Mix `frameShot`'s `angle`: `'eye'`, `'low'` (heroes, threats, a towering truck), `'high'` (a crowd, a lonely figure), `'top'` (maps a place; cards lean back so they read). Use `buildCab` for driving, arriving and watching scenes (`cab.windshield`, `cab.pov`, `cab.side`). No two shots in a row with the same set and angle.
- **The lens stays clear.** `film()` removes rocks, tufts and planks within 2.5 m of the camera's path in every shot, so near dressing never smears; frame with real props instead.

## Fix round 4 (3 Dec 2026): from rewriting the Pink Truck
- **Paper people stay white.** Cards cast shadows but never take them, and a card turned away from the sun (seen through a windshield, from a POV, at night) glows up to match a sunlit one (`Card.paperLight`, run by `World.update`). Never darken a face to "light" a scene.
- **Sunset:** `buildDesert(w, { sunset: true })` (violet-pink sky, a low warm sun from the front). Use it for "by sunset", "that evening", endings. Day, sunset and night give a story three looks of the same town.
- **Earl's house:** the town shack is a home: its porch step is at about `[-6.0, 0.21, -7.4]`, the door at `[-6.1, 0, -7.0]`, the driveway pad at `[-6.5, 0, -5.6]`; face it with `yaw: 0.25`. Pass `fence: false` to a desert helper (`items.fence.visible = false`) whenever the lens looks into the yard, or the rails cut across the cards.
- **Groups stand close.** `frameShot` backs off until every head fits across the 9:16 frame, so two cards 1.1 m apart can never be bigger than a full shot. Stand pairs about 0.75 m apart and stagger them in depth (z ± 0.1); a group of three about 0.7 m apart.
- **Cab set-ups:** windshield shots sit just above the hood (`pos [-0.35, Y0 + 1.6, -1.9]`, `fov` 50–54), so the hood is a sliver, not half the frame; POV shots look down enough (`look` y about 1.0) to put the wheel and gauges in the lower third, with the person beyond the hood within 0.5 m of its nose and `card.behind = true`; side shots aim the look 0.2 m below the head so the face sits above the caption band.
- **Props change hands on the word, in any frame order.** Keep a prop's state in a small table of `[t, apply]` steps where each step sets the whole state (on the floor or in the hands); a dropped glass falls in the card's own space (`HANDS.hold`), and its fists hide when it leaves the hand.
- **Fill the frame with the person, not the ground.** `frameShot` puts heads 40–44 % down by default; only override `headAt` upward for a reason.
- **Put the story beat on screen as a thing.** A missing truck is a MISSING poster or an empty pad with an oil stain; "the town copied him" is a street of pink trucks; "ran out" is a SOLD OUT sign over empty shelves; a sheriff's car has a star on the door. `makePoster({ lines: [[text, colour, px]], w, h, post, star })`.
- **One colour story for the hero prop.** Track its state across shots (red → half pink → pink) and never show the finished state before the action.
