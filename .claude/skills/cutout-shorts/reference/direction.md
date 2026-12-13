# Direction: how a Short is made to look next level

One rulebook. Where a rule has a number, the kit's checks (`board_checks.txt`) test that same number.

## The shot
- **One idea per shot, on its word.** A shot starts on a story word (`onWords`, `word: index`) and shows that line: the
  noun it names is on screen as a thing when the word is said (a number becomes a sign, a gauge, a stack; a rule becomes
  a notice on a post), and a person acts the verb (`pose` and `expr`, swapped on the key word with `swaps`).
- **Length:** 1.5 to 4.5 s; a minute of narration is 15 to 22 shots. Split a long line into two shots joined by a
  transition rather than hold one frame (the reference splits "He just fills / the water tower back up" with a whip up).
- **Someone in every shot.** Exception: an insert of an object (a gauge, a sign) of at most 2 s, flagged as such in the
  storyboard.
- **Big, clear subjects.** Single people `close` or `medium`; pairs `medium` (stand them 0.75 m apart, staggered in depth);
  `full` for three or more. At most one shot in four wide (mark it `size: 'wide'`), and even a wide has a person in it.
  Exception: when the subject of the shot is a big thing (a rocket, a building, a storm), the thing fills the frame and
  the person may be small; mark it `size: 'wide'` and say so in the storyboard.
- **Change place or angle at every cut.** Mix angles (`eye`, `low` for power and threats, `high` for the small and the
  lonely, `top` to map a place) and sizes. Never two shots in a row with the same set and angle.
- **Depth in every frame:** something near, the subject, something far. Depth of field does the rest (below).

## The frame (9:16)
- Heads whole inside the frame (`head-cut`), bodies not sliced by the side edges (`body-cut`).
- **The caption band is 64 to 77 % of the frame height across the middle 70 %.** No face in it (`in-band`). When a face
  must sit low (the camera tilts up to a rocket), put the person at the side of the frame, outside the band's width.
- **Signs and text whole and readable** (`text-cut`), and above the band (`text-in-band`). Frame the sign and the person
  together with `frameShot([card, signPoint], { size: 0.1 })` and give it enough distance: the frame is only 0.56 × as
  wide as it is tall. Light signs from the front (`aimSun(..., { az: 2.5 })`).
- Nothing covers a face (`hidden`) or a chest (`body-hidden`) unless meant: `card.behind = true` for someone behind a desk
  or a counter; chain link and bubbles are see-through (`userData.seeThrough`).
- **Over the shoulder:** the back of the near head sits low, its centre at 82 to 90 % of the frame height (lens about
  0.8 m above the head, 2 to 2.6 m behind it), never in the band; the far subject sits above the band.
- **Nothing between the lens and a face:** no candle, post, reed or foreground head crosses a close-up. Run `unblock` on
  dressed tables and plants; keep the lens 1.5 m clear of crowd members (filter them out of the lens's space).
- Frame with `frameShot`, never by hand: it projects every head and backs off until they fit. Rule of thirds: `x` 0.38
  or 0.62 for singles, 0.5 for pairs.

## The camera
- **Always alive, never jerky.** Every shot: lands settled, holds with a slow drift, makes **one** motivated move of 0.6
  to 2.0 s timed to a word, then drifts. `shotCam(A, B, { at, dur })` does exactly this. The drift runs through the move
  (no jolt where a hold meets a move); the handheld wobble is always on.
- **No hold longer than about 1.5 s sits still.** Drift alone reads as still on a wide (it is metres away). Give a long
  hold `creep: 0.1 to 0.3` (the camera eases a share of the way toward its move during the hold, and the move picks up
  from that speed), or a second gentle key with `keyedCamera`.
- **Leave into a whip already moving:** a shot that exits on a whip or a push ends with an accelerating segment
  (`shotCam(..., { exit: 'in', end: shot.to - shot.from })`, or a last `keyedCamera` key with `ease: 'in'`).
- **The first 0.4 s after a cut is settled** (`early-move`), unless the shot comes in on a whip or a push, which carry
  the motion across the cut themselves.
- **Every move means something.** Push in: realisation, emphasis, a punchline. Pull out or crane up: reveal, scale,
  aftermath. Orbit (`orbit: true`): drama, someone ranting, a turn in the story. Tilt up: height, a launch, awe. Low
  push: a threat growing. `ease: 'snap'` for a comic slam zoom on a reaction, `'settle'` to land with a tiny overshoot,
  `'smooth'` (the default) for everything else.
- **Impact shake** only on impacts: a slam, an explosion, a roar. `shake: [{ t: wordAt(...), amp: 0.5 to 2, dur: 0.4 to 1 }]`.
- Lens 65° by default; 50 to 55° for close emotional shots and the end of pushes; 60 to 75° for wides. Outside, keep the
  lens low (0.9 to 1.2 m, or `angle: 'low'`) so the ground leads into the frame.
- Never sweep the lens through near objects (`clearLens` removes ground dressing near the path).

## Flow between shots
- **Cut** by default: on the word, with a new size or angle. A cut within one place should change the size at least
  one step (wide → medium → close) or the angle by 30° or more.
- **Transitions only where the place or the time changes**, about one cut in three, each with a job:
  - `whip-left` / `whip-right`: a change of place at the same energy (pad → control room). Whip the way the camera was
    already drifting.
  - `whip-up` / `whip-down`: follow something up (a tank filling, a rocket) or drop to the ground.
  - `push`: punch in on a line or a reaction across a cut (calm → shouting close-up). `pull`: the reverse, a reveal.
  - `dissolve`: time passing ("every morning", "that night", "launch day").
  - `dip-white`: into imagination, a flashback or an analogy ("it's like screaming underwater"), or a blast.
    `dip-black`: an ending, or darkness.
- **Match the frame across a cut:** keep the subject on the same third, or move it with the motion. Keep screen
  direction: if the hero walks or whips left, the next shot continues left.
- **Pace follows the voice:** faster cuts on lists and action, a longer held shot on the punchline or the key fact.

## Light, depth and finish
- Outside, put the sun behind the subject (`aimSun(sun, A.pos, A.look)`, `az` 0.6): rim light, shadows running toward
  the lens, faces in a soft cool fill. Front light (`az` 2.5) for signs and smoke.
- **Depth of field is on in every world**, focused on the most prominent face. Set `w.focus` when the subject is a thing:
  `w.focus = signMesh` (or a point `[x, y, z]`), and rack focus with a function: `w.focus = (t) => (t < 1.2 ? sign : card)`.
  Bigger blur for miniature-looking wides: `w.dof = { aperture: 80, max: 22 }`; `w.dof = false` for none.
- Bloom, grade, vignette and grain are automatic. Night and interiors have their own grades (`new World({ grade })`).

## People
- **Act on the word:** a verb pose for every line (`cheer` joy, `run`/`walk` moving, `hips`/`lean` attitude, `thumb`
  approval, `wave` calling, `peek` sneaking, `point`/`shrug` talking, `push`/`lift`/`hold` handling things), swapped on
  the line's key word. Every swap pops with a squash and stretch by itself.
- **Mouths move when a character's own words are heard:** `card.talk(wordsIn(WORDS, shot, i0, i1))` for quoted lines.
  Blinks are automatic.
- **Energy:** `card.motion.rock` / `rockHz` (nervous, angry), `hop` (gloating, celebrating), `bob` (floating).
- Props in hands with `card.hold(prop, { hand })`: fists close over the grip. Cartoon damage with `marks: { soot, singed }`.
- Faces read white from any side; never darken a face to light a scene.

## Captions
Automatic, word by word, popping in on each word. Numbers are yellow by themselves; add 4 to 8 key words with
`film({ emphasize: [word indices] })` (the payoff object, the twist, the key fact). Never cover them with a face or a sign.

## The checks
`--board` writes `board_checks.txt`: per shot, each problem and how much of the shot it covers. Fix real problems; a
flag may stand only when intended, noted in the storyboard. A problem over a few percent of a shot during a fast move
(a head clipping for one sample mid-whip) can stand.

## Physical sense (every shot)
- People stand ON something: floor, step, platform top. **No chairs and no sitting**: flat cards cannot sit convincingly
  from every angle (the user rejected every attempt), so people stand at tables (`rest` pose: hands on the top), stand on
  platforms, stand in rooms. A throne or chair may appear as an object nobody sits in. **Nobody goes through anything**
  (`clips` in the checks: the board casts rays across every figure's body and names what it passes through). Keep people
  0.75 m clear of tables and big props, step them up onto platforms (stop at the edge, rise, then walk in), and set
  `card.maxTilt` low for a person standing just in front of something under a steep, high camera.
- Props sit in hands at hand height: a sheet or map hangs from the hands below the chin, never over a face; a cup at the
  chest; a lectern stops at the chest (about 0.8 m tall for these figures).
- Movement is possible: a walk covers at most about 1.4 m/s; a person who must arrive by a word starts near enough.
- Facing matches action: people look at what they react to; walking away from the lens shows a back view.
- Real things look real: maps use the real coastlines and borders, flags and landmarks are not invented.
- Light matches the place: paper and faces readable in night scenes (a little emissive on paper), no white glare off
  water from above (low specular), dust soft and see-through, never solid balls.
