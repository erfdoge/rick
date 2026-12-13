// "Why NASA floods every shuttle": 16 shots, each cut on a story word (storyboard.md), every shot a settled first frame,
// one eased move and a slow drift, someone acting the line. Sets and props: props.js. Effects: the kit's fx.js.
import {
  aimSun, animateFx, bubbles, Card, falling, film, fitSun, flame, frameShot, keyedCamera, loadModel, makePoster, onWords, PALETTE, puffCloud, soundBand, soundRings,
  wordAt, World,
} from 'cutout';
import * as THREE from 'three';
import { buildControlRoom, buildLounge, buildSite, FENCE_X, plaque, RIVAL, rubberDuck, TOWER } from './props.js';
import WORDS from './words.js';

const CAST = {
  hero: { id: 'hero', body: '#2f6fe0', pattern: ['hivis', 'collar'], hat: 'hardhat', hatColor: PALETTE.hatYellow, hair: 'tuft', turn: 0.4 },
  boss: { id: 'boss', body: '#34479a', pattern: ['pinstripe', 'tie'], tie: PALETTE.tieRed, hair: 'part', turn: -0.35 },
  rival: { id: 'rival', body: PALETTE.outfitPurple, pattern: ['pinstripe', 'tie'], tie: '#ff3fa4', hat: 'hardhat', hatColor: '#e0259a', turn: 0.4 },
  tech: { id: 'tech', body: PALETTE.outfitOrange, pattern: ['vest', 'tie'], tie: PALETTE.ink, hair: 'curls', turn: 0.3 },
};
// The downloaded shuttle (models/space-shuttle.glb, credit in models/LICENSES.md): 20 m tall, turned so the orbiter
// faces +z like the code-built stack, centred on the boosters' axis (model units).
const SHUTTLE = await loadModel('/models/space-shuttle.glb', { height: 20, turn: Math.PI, centre: [0.075, 0.81] });
/** Puts the downloaded shuttle on a pad in place of the code-built stack; fire(), shake() and lift() work the same. */
function modelStack(pad) {
  const st = pad.stack, m = SHUTTLE(), p = m.userData.toWorld;
  st.clear(); st.add(m);
  st.userData.engines = [p([0.97, -1.71, 0.81]), p([-0.82, -1.71, 0.81]), p([0.1, -1.21, -0.45])];   // boosters, main engines
}
const DECK = 1.2;                                   // pad deck height
const VALVE = [-13.2, DECK, 8.6];                   // where the hero stands at the valve

// ---------------------------------------------------------------- helpers
function card(w, id, pos, { pose = 'stand', expr = 'neutral', name, contact = true } = {}) {
  return w.addCard(new Card(CAST[id], { pose, expr, name: name || id, contact })).at(...pos);
}
/** Hold A (drifting), then ease to B at tm over dur, then keep drifting. Settled first frame (no move in the first 0.4 s). */
function camera(w, A, B, { tm = 1, dur = 1.2, drift = [0.05, 0, -0.05], wobble = 0.14, seed = 0, sun = {} } = {}) {
  if (w.siteSun && sun) aimSun(w.siteSun, A.pos, A.look, sun);   // outdoors: the sun beyond the subject, shadows toward the lens
  const nudge = (k, s) => ({ ...k, pos: k.pos.map((v, i) => v + drift[i] * s), look: k.look.map((v, i) => v + drift[i] * s) });
  w.cameraFn = keyedCamera(B ? [{ t: 0, ...A }, { t: tm, ...nudge(A, tm), ease: 'linear' }, { t: tm + dur, ...B }] : [{ t: 0, ...A }], { drift, seed, wobble });
}
const K = (pos, look, fov = 65) => ({ pos, look, fov });
const at = (i) => (shot) => wordAt(WORDS, shot, i);
/** Time keys → smooth 0..1 value (like puffCloud keys). */
const curve = (keys) => (t) => { let v = keys[0][1]; for (let i = 0; i < keys.length; i++) { const [tk, vk] = keys[i], nx = keys[i + 1]; if (t >= tk) { if (!nx) v = vk; else { const u = Math.min(1, (t - tk) / (nx[0] - tk)); v = vk + (nx[1] - vk) * u * u * (3 - 2 * u); } } } return v; };
function site(sunAt, sunR = 30) { const w = new World(); const s = buildSite(w); fitSun(s.sun, sunAt, sunR); w.siteSun = s.sun; return { w, s }; }
/** Engines on a pad's stack: flames on its boosters and main engines, an orange glow light on the deck; on(t) → 0..1. */
function fire(pad, on, { len = 7 } = {}) {
  const st = pad.stack, [b1, b2, main] = st.userData.engines;
  for (const [x, y, z] of [b1, b2]) { const f = flame({ len, r: 0.75, on, seed: x }); f.position.set(x, y, z); st.add(f); }
  const m = flame({ len: len * 0.6, r: 0.5, on, color: '#ff9b3d', seed: 7 }); m.position.set(main[0], main[1] - 0.2, main[2] + 0.3); st.add(m);
  const light = new THREE.PointLight('#ff9a3c', 0, 40, 1.6); light.position.set(0, 1.5, 6); st.add(light);
  st.userData.update = (t) => { light.intensity = 900 * on(t); };
}
/** The dry pad ringing (Blender's magenta grade on shots 8, 10 and 15): a red sound band round the rival's stack and a
 * magenta light on it from the camera's side; from t0. */
function ringing(w, t0 = 0, { k = 1 } = {}) {
  w.scene.add(soundBand({ at: rp(0, 10.5, 0.6), r: 6.2, h: 1.8, t0, k: 1.2 * k }));
  // white ripples spreading over the deck, as in Blender
  w.scene.add(soundRings({ at: rp(0, DECK + 0.12, 0), t0, t1: 99, every: 0.3, r0: 3, r1: 17, life: 1.3, mode: 'spread', vy: 0, color: '#fff4f0', k: 2.2 }));
  const m = new THREE.PointLight('#b23cff', 0, 30, 2); m.position.set(...rp(-3, 14, 9)); w.scene.add(m);
  m.userData.update = (t) => { m.intensity = t < t0 ? 0 : 160 * k * Math.min(1, (t - t0) / 0.3); };
}
/** Shake a stack (rattling on the dry pad): amount(t) → 0..1. */
function shake(pad, amount) {
  const st = pad.stack, x0 = st.position.x, z0 = st.position.z, prev = st.userData.update;
  st.userData.update = (t) => { prev?.(t); const k = amount(t); st.position.x = x0 + 0.18 * k * Math.sin(t * 61); st.position.z = z0 + 0.12 * k * Math.sin(t * 47 + 1); st.rotation.z = 0.012 * k * Math.sin(t * 53 + 2); };
}
/** Lift a stack off its pad: height(t) in metres above the platform. */
function lift(pad, height) {
  const st = pad.stack, y0 = st.position.y, prev = st.userData.update;
  st.userData.update = (t) => { prev?.(t); st.position.y = y0 + height(t); };
}
const RP = RIVAL;                                   // rival pad centre
const rp = (x, y, z) => [RP[0] + x, y, RP[2] + z];

// ---------------------------------------------------------------- shots
const SHOTS = onWords(WORDS, [
  { word: 0, build(s) {             // A rookie engineer dumped a whole water tower under his rocket ... to stop sound waves tearing it apart
    const { w, s: S } = site([-8, 2], 34);
    const h = card(w, 'hero', VALVE, { pose: 'push', expr: 'happy' });
    h.motion.rock = 0.05; h.motion.rockHz = 1.4;
    const tw = at(5)(s), tf = at(17)(s);
    S.hero.level(0);
    const lvl = curve([[0, 0], [tw, 0], [tw + 2.2, 1]]);
    w.onUpdate((t) => { S.hero.level(lvl(t)); S.valve.rotation.z = -Math.min(t, tw + 2) * 2.4; S.hero.waterTex.offset.set(t * 0.03, t * 0.05); });
    h.swaps([{ t: at(10)(s), pose: 'point', expr: 'smug' }, { t: tf, pose: 'cheer', expr: 'happy' }]);
    const A = frameShot([h], { size: 'medium', yaw: -0.35, x: 0.42 });
    // part 6: the wide is Blender's high view of the pad: tower left in the middle distance, stack right, sea high in frame;
    // the sun in front (az 2.8) so the hero at the valve and the stack in the wide are both lit, as in Blender
    camera(w, A, K([-24, 30, 60], [-14, 15, 6], 68), { tm: 1.2, dur: 3.2, drift: [0.25, 0.05, -0.2], sun: { az: 2.8 } });
    return w; } },
  { word: 26, trans: 'whip', build(s) {            // In the control room, his boss's jaw hits the desk.
    const w = new World(); buildControlRoom(w);
    const b = card(w, 'boss', [0, 0, 0.35], { pose: 'stand', expr: 'neutral' });
    b.swaps([{ t: at(32)(s) - 0.1, pose: 'stunned', expr: 'stunned' }]);
    camera(w, K([0.9, 2.3, 5.4], [0, 1.45, 0.3], 55), K([0.2, 2.0, 2.9], [0, 1.6, 0.3], 45), { tm: at(32)(s) - 0.4, dur: 0.6, drift: [-0.06, 0, -0.04] });
    return w; } },
  { word: 36, trans: 'push', build(s) {            // "300,000 gallons? You're watering a rocket like a house plant!"
    const w = new World(); buildControlRoom(w);
    const b = card(w, 'boss', [0, 0, 0.35], { pose: 'raise', expr: 'shout' });
    b.motion.rock = 0.06; b.motion.rockHz = 2.2;
    b.swaps([{ t: at(38)(s), pose: 'point', expr: 'angry' }, { t: at(44)(s), pose: 'shrug', expr: 'shout' }]);
    camera(w, frameShot([b], { size: 'close', yaw: 0.25, x: 0.5 }), frameShot([b], { size: 'close', yaw: -0.15, x: 0.5, fov: 50 }), { tm: at(38)(s), dur: 1.6, drift: [0, 0, -0.03] });
    return w; } },
  { word: 46, trans: 'dissolve', build(s) {            // He just fills the water tower back up.
    const { w, s: S } = site([-16, 8], 30);
    const h = card(w, 'hero', VALVE, { pose: 'push', expr: 'smug' });
    w.onUpdate((t) => { S.valve.rotation.z = t * 2.4; });
    const A = frameShot([h], { size: 'medium', yaw: 0.45, x: 0.6, angle: 'low' });
    camera(w, A, K([-9.0, 4.6, 7.0], [-16, 3.8, 9.8], 58), { tm: at(50)(s) - 0.3, dur: 1.0, drift: [0.05, 0.02, 0] });
    return w; } },
  { word: 54, size: 'wide', trans: 'dip', build(s) {   // You see, his rival runs the bone dry pad next door,
    const { w } = site([32, -6], 60);
    const r = card(w, 'rival', [FENCE_X + 3, 0, 14], { pose: 'hips', expr: 'smug' });
    r.swaps([{ t: at(60)(s), pose: 'thumb', expr: 'smug' }]);
    camera(w, K([18, 18, 50], [36, 4, -8], 60), K([42, 6, 30], [44, 3, 0], 56), { tm: 0.9, dur: 2.2, drift: [0.15, 0, -0.1] });
    return w; } },
  { word: 65, build(s) {            // and the boss will close whichever pad launches worse.
    const { w } = site([FENCE_X - 4, 10], 18);
    const sign = makePoster({ lines: [['WORSE PAD', PALETTE.ink, 80], ['CLOSES', PALETTE.ink, 80], ['FIRED!', '#c81e1e', 120]], bg: '#f2f0ea', w: 1.6, h: 1.5 });
    sign.position.set(FENCE_X - 3.2, 0, 9.2); sign.rotation.y = 0.2; w.scene.add(sign);
    const b = card(w, 'boss', [FENCE_X - 1.9, 0, 9.6], { pose: 'point', expr: 'angry' });
    b.swaps([{ t: at(72)(s), pose: 'raise', expr: 'shout' }]);
    camera(w, frameShot([b, [FENCE_X - 3.2, 1.2, 9.2]], { size: 'full', yaw: 0.15, x: 0.5 }), frameShot([b], { size: 'medium', yaw: 0.0, x: 0.42 }), { tm: at(70)(s) - 0.2, dur: 1.1 });
    return w; } },
  { word: 74, build(s) {            // Every morning, his rival squeaks a rubber duck over the fence, "Nice bathtub! Want a duck for your rocket?"
    const { w } = site([FENCE_X, 4], 16);
    const r = card(w, 'rival', [FENCE_X + 0.7, 0, 4.0], { pose: 'lift', expr: 'smug' });
    const h = card(w, 'hero', [FENCE_X - 1.1, 0, 4.9], { pose: 'hips', expr: 'neutral' });
    r.hold(rubberDuck(), { hand: 'lift', side: 'R', scale: 1.2 });
    r.motion.hop = { t0: 0, every: 0.5, dur: 0.18, h: 0.04 };
    h.swaps([{ t: at(85)(s), expr: 'angry' }]);
    r.swaps([{ t: at(85)(s), expr: 'happy' }, { t: at(89)(s), expr: 'smug' }]);
    camera(w, frameShot([h, r], { size: 'full', yaw: -0.35, x: 0.5 }), frameShot([r], { size: 'close', yaw: -0.3, x: 0.55 }), { tm: at(85)(s) - 0.3, dur: 0.9, drift: [0.02, 0, -0.03] });
    return w; } },
  { word: 93, build(s) {            // When both shuttles test-fire their engines, the rival's dry pad rings like a giant bell, while his wet pad barely hums.
    const { w, s: S } = site([30, -8], 60);
    const t0 = at(96)(s), tHum = at(109)(s);
    const on = curve([[0, 0], [t0, 0], [t0 + 0.4, 1], [99, 1]]);
    fire(S.hero, on, { len: 5 }); fire(S.rival, on, { len: 5 });
    w.scene.add(soundRings({ at: rp(0, 4, 0), t0: t0 + 0.2, t1: 99, every: 0.28, r0: 2, r1: 22, life: 1.2, mode: 'bounce', vy: -5, floor: DECK + 0.2, color: '#ffffff' }));
    w.scene.add(soundRings({ at: [0, 4, 0], t0: t0 + 0.2, t1: 99, every: 0.5, r0: 2, r1: 12, life: 0.9, mode: 'fizzle', vy: -2, floor: DECK }));
    w.scene.add(puffCloud({ at: [0, DECK, 1], r: 9, h: 3, n: 40, size: 2.2, keys: [[0, 0], [t0 + 0.2, 0], [t0 + 1.5, 0.45]] }));
    shake(S.rival, curve([[0, 0], [t0, 0], [t0 + 0.6, 0.5]]));
    ringing(w, t0 + 0.2);
    const r = card(w, 'rival', rp(-12, DECK, 16), { pose: 'cheer', expr: 'happy' });
    r.swaps([{ t: at(104)(s), pose: 'stunned', expr: 'stunned' }]);
    animateFx(w);
    camera(w, K(rp(-14, 3.6, 30), rp(0, 8, -2), 60), K([16, 9, 46], [0, 7, -2], 60), { tm: tHum - 0.5, dur: 1.0, drift: [0.06, 0, -0.06] });
    return w; } },
  { word: 115, build(s) {           // Then, on launch morning, both shuttles light their engines at the same second.
    const w = new World(); buildControlRoom(w);
    const b = card(w, 'boss', [0.3, 0, -3.6], { pose: 'hips', expr: 'neutral' });
    const t1 = card(w, 'tech', [-2.4, 0, -4.2], { pose: 'stand', expr: 'neutral' });
    b.swaps([{ t: at(121)(s), pose: 'raise', expr: 'surprised' }]);
    t1.swaps([{ t: at(121)(s) + 0.1, pose: 'cheer', expr: 'happy' }]);
    camera(w, K([1.2, 1.9, 2.6], [-0.4, 1.7, -4.6], 60), K([0.5, 1.75, -0.6], [-0.2, 1.65, -4.6], 52), { tm: at(119)(s) - 0.3, dur: 1.4, drift: [0, 0, -0.05] });
    return w; } },
  { word: 128, build(s) {           // On the dry pad, the roar slams into bare steel and bounces straight back up, rattling the rival's shuttle until its heat tiles chatter.
    const { w, s: S } = site([RP[0], RP[2]], 34);
    fire(S.rival, () => 1, { len: 7 });
    w.scene.add(soundRings({ at: rp(0, 3.4, 0), t0: 0, t1: 99, every: 0.22, r0: 2, r1: 18, life: 1.0, mode: 'bounce', vy: -7, floor: DECK + 0.2, color: '#ffe9e0', k: 2 }));
    w.scene.add(puffCloud({ at: rp(0, DECK, 3), r: 12, h: 4, n: 50, size: 2.4, color: '#eef1f6', keys: [[0, 0.4], [6, 0.7]] }));
    shake(S.rival, curve([[0, 0.6], [at(143)(s), 0.6], [at(143)(s) + 0.4, 1]]));
    ringing(w, 0);
    const tc = at(149)(s);
    w.scene.add(falling({ from: () => { const p = S.rival.stack.getWorldPosition(new THREE.Vector3()); return [p.x, p.y + 9, p.z + 3.3]; }, t0: tc, every: 0.05, n: 50, spread: 5 }));
    const r = card(w, 'rival', rp(-9, DECK, 12), { pose: 'stunned', expr: 'stunned' });
    r.motion.rock = 0.08; r.motion.rockHz = 4;
    animateFx(w);
    camera(w, K(rp(-14, 2.4, 22), rp(-4, 4, 0), 60), K(rp(-6, 3, 15), rp(0, 13, 2), 58), { tm: at(143)(s) - 0.3, dur: 1.4, drift: [0.04, 0.02, -0.04], sun: false });   // smoke lit from the front, as in Blender
    return w; } },
  { word: 152, build(s) {           // But on his pad, water pours down from his 290-foot tower, and the roar drowns in a giant white cloud.
    const { w, s: S } = site([-8, 4], 40);
    fire(S.hero, () => 1, { len: 7 });
    const tc = at(165)(s);
    w.scene.add(puffCloud({ at: [0, DECK, 1], r: 14, h: 9, n: 80, size: 3, keys: [[0, 0.15], [tc - 0.5, 0.25], [tc + 1.6, 1]] }));
    w.scene.add(soundRings({ at: [0, 4, 0], t0: 0, t1: 99, every: 0.45, r0: 2, r1: 12, life: 0.8, mode: 'fizzle', vy: -2, floor: DECK }));
    // the deluge: a white falling sheet from the tower's down-pipe
    const fall = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.1, 24, 14, 1, true).translate(TOWER[0] + 2, 13.6, TOWER[2] - 2), new THREE.MeshLambertMaterial({ color: '#e8f6ff', emissive: '#9ad8ff', emissiveIntensity: 0.4, transparent: true, opacity: 0.85 }));
    w.scene.add(fall);
    const h = card(w, 'hero', [-15.5, DECK, 13], { pose: 'point', expr: 'happy' });
    h.swaps([{ t: tc, pose: 'cheer', expr: 'happy' }]);
    animateFx(w);
    camera(w, K([-30, 26, 44], [-18, 20, 8], 60), K([-34, 7, 42], [-4, 8, 0], 62), { tm: at(160)(s), dur: 1.8, drift: [0.08, 0.02, -0.08] });
    return w; } },
  { word: 172, build(s) {           // You see, NASA really flooded the pad for every shuttle launch.
    const { w } = site([-14, 14], 24);
    const p = plaque([['SOUND SUPPRESSION', PALETTE.ink, 70], ['300,000 GAL', PALETTE.ink, 96], ['290 FT TOWER', PALETTE.ink, 70]]);
    p.position.set(-17.5, 0, 20.5); p.rotation.y = 0.25; w.scene.add(p);
    w.scene.add(puffCloud({ at: [0, DECK, 1], r: 15, h: 10, n: 80, size: 3.2, keys: [[0, 1]] }));
    const h = card(w, 'hero', [-15.9, 0, 20.8], { pose: 'thumb', expr: 'smug' });
    animateFx(w);
    camera(w, frameShot([h, [-17.5, 1.9, 20.5]], { size: 'full', yaw: 0.2, x: 0.5 }), frameShot([h, [-17.5, 2.1, 20.5]], { size: 'medium', yaw: 0.25, x: 0.45 }), { tm: 0.8, dur: 1.6, sun: { az: 2.5 } });   // plaque lit from the front, as in Blender
    return w; } },
  { word: 183, build(s) {           // It's like screaming underwater: you can scream all you like, but no one can hear you.
    const w = new World(); const L = buildLounge(w);
    const b = card(w, 'boss', [-0.2, 1.15, -0.1], { pose: 'raise', expr: 'shout', contact: false });
    b.motion.rock = 0.04; b.motion.bob = 0.06; b.motion.bobHz = 0.7;
    const r = card(w, 'rival', [2.0, 0, 1.4], { pose: 'lift', expr: 'smug' });
    r.hold(rubberDuck(), { hand: 'lift', side: 'R', scale: 1.2 });
    w.scene.add(bubbles({ box: [-1.9, 1.9, 1.2, 3.1, -0.6, 0.6], n: 50, size: 0.06, speed: 0.8 }));
    animateFx(w);
    camera(w, K([1.4, 2.2, 8.2], [0.6, 2.0, 0], 58), K([0.7, 2.2, 6.0], [0.3, 2.1, 0], 54), { tm: at(193)(s) - 0.3, dur: 1.0, drift: [0, 0, -0.04] });
    return w; } },
  { word: 199, build(s) {           // So when he launches, it's quiet and smooth.
    const { w, s: S } = site([-4, 6], 40);
    modelStack(S.hero);                                 // the downloaded glTF shuttle (models/LICENSES.md)
    fire(S.hero, () => 1, { len: 8 });
    lift(S.hero, (t) => 1.6 * t * t + 1.4 * t);
    w.scene.add(puffCloud({ at: [0, DECK, 1], r: 15, h: 5, n: 70, size: 2.8, keys: [[0, 0.8], [2, 1]] }));
    const h = card(w, 'hero', [-21, 0, 26], { pose: 'cheer', expr: 'happy' });
    animateFx(w);
    camera(w, K([-27, 1.9, 33], [-6, 9, 0], 62), K([-28, 2.2, 34], [-2, 20, 0], 62), { tm: 0.6, dur: 1.6, drift: [0.03, 0, -0.03], sun: false });
    return w; } },
  { word: 207, build(s) {           // But without that water, the shuttle literally destroys itself with its own roar!
    const { w, s: S } = site([RP[0], RP[2]], 30);
    fire(S.rival, () => 1, { len: 8 });
    shake(S.rival, () => 1);
    ringing(w, 0, { k: 1.15 });
    w.scene.add(soundRings({ at: rp(0, 3.4, 0), t0: 0, t1: 99, every: 0.2, r0: 2, r1: 16, life: 0.9, mode: 'bounce', vy: -8, floor: DECK + 0.2, color: '#ffd0c0', k: 2.4 }));
    w.scene.add(puffCloud({ at: rp(0, DECK, 3), r: 12, h: 6, n: 60, size: 2.6, color: '#e2e6ee', shade: '#9aa6c2', keys: [[0, 0.6], [4, 0.9]] }));
    w.scene.add(falling({ from: () => { const p = S.rival.stack.getWorldPosition(new THREE.Vector3()); return [p.x, p.y + 8, p.z + 3.3]; }, t0: 0, every: 0.04, n: 70, spread: 6 }));
    const r = card(w, 'rival', rp(-9, 0, 24), { pose: 'stunned', expr: 'stunned' });
    r.motion.rock = 0.1; r.motion.rockHz = 5;
    animateFx(w);
    camera(w, K(rp(-8, 4, 36), rp(0, 12, 0), 60), K(rp(-6, 3.4, 30), rp(0, 10, 2), 56), { tm: at(213)(s) - 0.3, dur: 0.9, drift: [0.03, 0, -0.03], wobble: 0.5, sun: false });
    return w; } },
  { word: 220, build(s) {           // So next door, the rival's shuttle rattles into the sky, smoking and shedding tiles that rain down on the rival, rubber duck still in hand.
    const { w, s: S } = site([RP[0], RP[2]], 34);
    fire(S.rival, () => 1, { len: 8 });
    shake(S.rival, () => 0.8);
    lift(S.rival, (t) => 1.1 * t * t + 0.6 * t);
    w.scene.add(puffCloud({ at: rp(0, DECK, 3), r: 12, h: 8, n: 60, size: 2.8, color: '#e2e6ee', shade: '#9aa6c2', keys: [[0, 0.8], [6, 1]] }));
    const r = card(w, 'rival', rp(-8, 0, 23), { pose: 'lift', expr: 'stunned' });
    r.hold(rubberDuck(), { hand: 'lift', side: 'R', scale: 1.2 });
    const tr = at(234)(s);
    w.scene.add(falling({ from: rp(-8, 14, 23), t0: tr - 1.2, every: 0.05, n: 60, spread: 4, seed: 12 }));
    animateFx(w);
    camera(w, frameShot([r], { size: 'full', yaw: -0.25, x: 0.42, angle: 'low' }), K(rp(-11, 1.9, 31), rp(-3, 16, 0), 62), { tm: 0.8, dur: 2.0, drift: [0.02, 0, -0.02], sun: false });
    return w; } },
]);

export default film({ words: WORDS, emphasize: [36, 37], shots: SHOTS.map((s) => ({ ...s, build: () => s.build(s) })) });
