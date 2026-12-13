# The lit look: values

The kit has two looks, picked per render with `--look`: **lit** (default) and **flat** (the older paper look: emissive
cards that never take shadows, ACES tone curve). Every lit value lives in `kit/light.js` (`LIT`); this file records them.

## Cards (`LIT.card`, shader in `kit/light.js`)
| Value | Setting | What it does |
|---|---|---|
| key direction | the sun's side of the screen, depth replaced by `bias` 0.08 toward the lens | the key comes almost wholly from the side, so faces and bodies fall off from lit to shade across their width |
| key colour | sun colour eased 0.5 toward cream `#fff3dc`, × `sunBoost` 1.08 | warm paper on the lit side |
| shadow colour | `#c9d0ee` at `shadowLum` 0.4 of the key's brightness | cool lavender shade on the far side |
| dome | normal map from a 160 px quarter-circle profile (`dome`), smoothed by three 15 px box passes, `domeK` 1.0 | bodies and faces go lit → shade across their whole width |
| ramp | half-Lambert `dot(n, key) × 0.5 + 0.5`, then smoothstep 0.35 → 0.8 (`rampLo`, `rampHi`) | soft terminator; the middle of a face stays lit |
| contact patch | dark ellipse 0.8 × 0.45 m at 0.5 under the feet (`contactW`, `contactD`, `contactK`) | the card sits on the ground |
| bounce rim | `#ffbe80` × 0.3 on the far edge | warm edge light off the ground |
| cast shadow | a card in a fence's or a tower's shadow goes down to its own shade colour × `cast` 1.3 and never darker | a card standing in shadow still reads |
| gain | 1.04 | overall card brightness |
| self-shadow | the card's own sun-shadow test skips occluders nearer than `selfShadow` 0.7 m | cards never darken themselves |
Interiors use key `#fff1dc` / shadow `#e6d8e6`; night uses key `#c9d6ff` / shadow `#7f8fd6` at 0.8.
Maths runs in sRGB multipliers and is raised to 2.2 in the shader.

Each card lays its whole figure on the ground as a shadow: a hidden proxy carries the card's picture (`alphaTest` 0.5,
both sides) and turns to face the sun every frame.

## Sets (`LIT.daylight`)
Sun × 1.45; sky fill × 0.25 with the hemisphere set to deep blue `#2a4cff` over dark `#2a1c18`; a cool fill light `#7f9cff`
at 0.2 from the far side with no shadow. Shadows come out near-black navy.

## The sun behind the subject (`aimSun`, `kit/sets.js`)
`aimSun(sun, from, to, { az, el })` puts the sun beyond the subject as seen from the shot's first camera key, `az` 0.6 rad
to the right of the view line, `el` 0.55 rad high, so cast shadows run from the feet toward the lens and lean left. With
the sun behind, the cool fill moves to the camera's side, low and stronger (`LIT.daylight.aimFillK` 1.6, `aimFillEl`
0.12 rad), so faces toward the lens read blue-grey, not black. Use `az` about 2.5 to light a sign or smoke from the front.
Smoke-heavy shots can keep the site's default sun so the clouds stay white.

## The coast site (`kit/site.js`, `buildCoastSite`)
Tiled concrete plaza `#c7a793` (0.8 m slabs; lit and graded it reads `#d39a6b`), roads with a dashed yellow line, lawns,
sheds, fuel spheres, light poles, a hangar, far lattice towers, a sand ring `#e8a868` with low dunes, and the sea
(`#1d56d0`, emissive `#0a2a8a`) from 230 m out, so the horizon is sea all round. `clear` circles keep your own sets free.
Props sit on soft contact patches (`contactShadow(w, d)` in `kit/geom.js`).

## Smoke (`puffCloud`)
White `#f4f6fa` with a cool emissive floor `shade` `#aebfe6` at 0.55, so the shaded side reads cool white, not clay.

## Sound band (`soundBand`, `kit/fx.js`)
`soundBand({ at, r, h, color, k, t0, t1, hz, grow })`: a see-through red `#ff1428` band round a stack (opacity 0.85 at
its centre, soft top and bottom, horizontal streaks that drift) inside a wider glow at 0.28, throbbing at 7 Hz. The
example's ringing dry pad (shots 8, 10 and 15) uses r 6.2, h 1.8, 10.5 m up, k 1.2, with white ripples spreading over
the deck (`soundRings` 'spread', r 3 → 17 m) and a small magenta light `#b23cff` (160, range 30 m) on the stack.

## Grade and bloom (`LIT.grades`, applied in `kit/core.js`)
Standard view (no ACES), then exposure, log contrast round 18 % grey, colour gain/lift, saturation, then bloom on every
bright pixel plus the emissive glow.
| Grade | EV | contrast | sat | bloom threshold / strength | gain / lift |
|---|---|---|---|---|---|
| exterior ("day") | −0.3 | 1.22 | 1.12 | 0.75 / 0.6 | — |
| interior | 0.0 | 1.06 | 1.04 | 0.85 / 0.45 | — |
| night | +0.45 | 1.04 | 1.06 | 0.8 / 0.5 | ×(0.95, 0.98, 1.06) / +(0, 0.004, 0.016) |

Sky (`#0336c4` zenith, `#4f8fe6` horizon) and haze (`FogExp2`, `#9cc3f0`) come from `kit/palette.js` and each set.

## Depth of field and finish (`kit/core.js`)
Depth of field from the last sub-frame's depth: blur = `aperture` × |1/focus − 1/z| pixels (default aperture 36,
capped at 22 px), gathered at half resolution with 48 taps on a golden spiral; a tap counts only when its own blur
reaches back to the centre, so sharp things never smear over a soft background. Focus defaults to the biggest face on
screen. After the grade, the finish pass applies the transition blend (crossfade, whip blur along the pan, zoom blur
for push and pull, dip to a colour), a vignette (0.22) and film grain (0.035, less in highlights), then the caption.
