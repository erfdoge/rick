// "Why NASA floods every shuttle": 16 shots, each cut on a story word (storyboard.md). The reference scene for the kit:
// shotCam moves (settled landing, one eased move, drift), transitions only where the place or the time changes (whips
// between places, dissolves for time passing, a push to punch in, a white dip into the daydream), focus pulled onto signs,
// mouths moving on quoted lines, impact shake on the roars. Sets and props: props.js. Effects: the kit's fx.js.
import {
  aimSun, animateFx, bubbles, Card, falling, film, fitSun, flame, frameShot, glow, keyedCamera, loadModel, makePoster, onWords, PALETTE, puffCloud,
  shotCam, soundBand, soundRings, wordAt, wordsIn, World,
} from 'cutout';
import * as THREE from 'three';
import { buildControlRoom, buildLounge, buildSite, FENCE_X, RIVAL, rubberDuck, TOWER } from './props.js';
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
const RP = RIVAL, rp = (x, y, z) => [RP[0] + x, y, RP[2] + z];

// ---------------------------------------------------------------- helpers
function card(w, id, pos, { pose = 'stand', expr = 'neutral', name, contact = true } = {}) {
  return w.addCard(new Card(CAST[id], { pose, expr, name: name || id, contact })).at(...pos);
}
/** The shot's camera: shotCam from A to B (see the kit), with the sun put beyond the subject outdoors. */
function cam(w, A, B, opts = {}) {
  if (w.siteSun && opts.sun !== false) aimSun(w.siteSun, A.pos, A.look, opts.sun || {});
  w.cameraFn = shotCam(A, B, opts);
}
const K = (pos, look, fov = 65) => ({ pos, look, fov });
const at = (i) => (shot) => wordAt(WORDS, shot, i);
/** Time keys → smooth 0..1 value. */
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
/** The dry pad ringing: a red sound band round the rival's stack, white ripples over the deck, a magenta light; from t0. */
function ringing(w, t0 = 0, { k = 1 } = {}) {
  w.scene.add(soundBand({ at: rp(0, 10.5, 0.6), r: 6.2, h: 1.8, t0, k: 1.2 * k }));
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
/** The mesh carrying a sign's words (makePoster marks it), for focus and checks. */
const words = (o) => { let r = null; o.traverse((x) => { if (x.userData.readable) r = x; }); return r; };
const tiles = (w, from, t0, o = {}) => w.scene.add(falling({ from, t0, every: 0.05, n: 60, spread: 5, ...o }));

// ---------------------------------------------------------------- shots
const SHOTS = onWords(WORDS, [
  { word: 0, beat: 10, size: 'wide', name: 'valve and reveal', build(s) {          // A rookie engineer dumped a whole water tower under his rocket…
    const { w, s: S } = site([-8, 2], 34);
    const h = card(w, 'hero', VALVE, { pose: 'push', expr: 'happy' });
    h.motion.rock = 0.05; h.motion.rockHz = 1.4;
    const tw = at(5)(s), tf = at(17)(s);
    const lvl = curve([[0, 0], [tw, 0], [tw + 2.2, 1]]);
    w.onUpdate((t) => { S.hero.level(lvl(t)); S.valve.rotation.z = -Math.min(t, tw + 2) * 2.4; S.hero.waterTex.offset.set(t * 0.03, t * 0.05); });
    h.swaps([{ t: at(10)(s), pose: 'point', expr: 'smug' }, { t: tf, pose: 'cheer', expr: 'happy' }]);
    // medium on the hero at the valve, then a long crane up and back that reveals the tower, the flooded basin and the stack
    // …then keeps going: a slow push toward the stack that accelerates into the whip out
    const A = frameShot([h], { size: 'medium', yaw: -0.35, x: 0.42 }), B = K([-24, 30, 60], [-14, 15, 6], 68), C = K([-21, 25, 47], [-12, 14, 4], 64);
    aimSun(w.siteSun, A.pos, A.look, { az: 2.8 });
    w.cameraFn = keyedCamera([{ t: 0, ...A }, { t: 1.1, ...A }, { t: 4.4, ...B }, { t: s.to - s.from, ...C, ease: 'in' }], { drift: [0.05, 0.02, -0.04], wobble: 0.14 });
    return w; } },
  { word: 26, beat: 32, trans: 'whip-left', name: 'jaw drop', build(s) {   // In the control room, his boss's jaw hits the desk.
    const w = new World(); buildControlRoom(w);
    const b = card(w, 'boss', [0, 0, 0.35], { pose: 'stand', expr: 'neutral' });
    b.behind = true;                                  // behind his desk, on purpose
    b.swaps([{ t: at(32)(s) - 0.05, pose: 'stunned', expr: 'stunned' }]);
    cam(w, K([0.9, 2.3, 5.4], [0, 1.45, 0.3], 55), K([0.25, 1.9, 3.1], [0, 1.36, 0.3], 47), { at: at(32)(s) - 0.35, dur: 0.55, ease: 'snap', drift: [-0.05, 0, -0.03], shake: [{ t: at(33)(s), amp: 0.5, dur: 0.4 }] });
    return w; } },
  { word: 36, beat: 39, trans: 'push', name: 'boss shouts', build(s) {   // "300,000 gallons? You're watering a rocket like a houseplant!"
    const w = new World(); buildControlRoom(w);
    const b = card(w, 'boss', [0, 0, 0.35], { pose: 'raise', expr: 'shout' });
    b.motion.rock = 0.06; b.motion.rockHz = 2.2; b.behind = true;
    b.talk(wordsIn(WORDS, s, 36, 44));
    b.swaps([{ t: at(38)(s), pose: 'point', expr: 'angry' }, { t: at(43)(s), pose: 'shrug', expr: 'shout' }]);
    // a slow arc round his face
    cam(w, frameShot([b], { size: 'close', yaw: 0.3, x: 0.5 }), frameShot([b], { size: 'close', yaw: -0.2, x: 0.5, fov: 50 }), { at: at(38)(s), dur: 2.2, orbit: true, drift: [0, 0, -0.02] });
    return w; } },
  { word: 45, beat: 47, trans: 'whip-right', name: 'refill', build(s) {   // He just fills…
    const { w, s: S } = site([-16, 8], 30);
    const h = card(w, 'hero', VALVE, { pose: 'push', expr: 'smug' });
    w.onUpdate((t) => { S.valve.rotation.z = t * 2.4; });
    cam(w, frameShot([h], { size: 'medium', yaw: 0.45, x: 0.6, angle: 'low' }), frameShot([h], { size: 0.27, yaw: 0.35, x: 0.58, angle: 'low' }), { at: 0.15, dur: 0.6, drift: [0.03, 0.02, 0] });
    return w; } },
  { word: 49, beat: 51, trans: 'whip-up', name: 'tank gauge', build(s) {   // …the water tower back up.  (an insert: the tank, no one in it)
    const { w } = site([TOWER[0], TOWER[2]], 20);
    // a level gauge on the tank's side toward the lens: a blue bar that climbs on "back up"
    const toCam = new THREE.Vector3(15, 0, -5).normalize(), g = new THREE.Group();
    g.position.set(TOWER[0] + toCam.x * 5.06, 26.6, TOWER[2] + toCam.z * 5.06); g.rotation.y = Math.atan2(toCam.x, toCam.z); w.scene.add(g);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.7, 5.2, 0.08).translate(0, 2.6, 0), new THREE.MeshLambertMaterial({ color: '#1a1d26' })));
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.9, 0.1).translate(0, 2.45, 0.03), glow(new THREE.MeshLambertMaterial({ color: '#2aa3f2', emissive: '#0b5fb0', emissiveIntensity: 0.8 }), 0.6));
    bar.position.y = 0.15; g.add(bar);
    const level = curve([[0, 0.15], [at(50)(s), 0.15], [at(52)(s) + 0.2, 1]]);
    w.onUpdate((t) => { bar.scale.y = Math.max(0.02, level(t)); });
    w.focus = [TOWER[0], 28, TOWER[2]];
    const P = [TOWER[0] + toCam.x * 15, 2.0, TOWER[2] + toCam.z * 15];
    cam(w, K(P, [TOWER[0], 24.5, TOWER[2]], 58), K([P[0] - 1.2, 3.2, P[2] + 0.4], [TOWER[0], 28.5, TOWER[2]], 50), { at: 0.2, dur: 1.1, drift: [0, 0.03, 0], sun: { az: 2.6 } });
    return w; } },
  { word: 53, beat: 60, size: 'wide', name: 'the rival next door', build(s) {   // You see, his rival runs the bone-dry pad next door,
    const { w } = site([32, -6], 60);
    const r = card(w, 'rival', [FENCE_X + 3, 0, 14], { pose: 'hips', expr: 'smug' });
    r.swaps([{ t: at(59)(s), pose: 'thumb', expr: 'smug' }]);
    // high over both pads, then a long crane down onto the rival by the fence
    cam(w, K([18, 18, 50], [36, 4, -8], 60), frameShot([r], { size: 'full', yaw: -0.55, x: 0.5 }), { at: 0.7, dur: 1.5, drift: [0.06, 0, -0.04] });
    return w; } },
  { word: 63, beat: 70, name: 'worse pad closes', build(s) {   // and the boss will close whichever pad launches worse.
    const { w } = site([FENCE_X - 4, 10], 18);
    const sign = makePoster({ lines: [['WORSE PAD', PALETTE.ink, 80], ['CLOSES', PALETTE.ink, 80], ['FIRED!', '#c81e1e', 120]], bg: '#f2f0ea', w: 1.6, h: 1.5 });
    sign.position.set(FENCE_X - 3.4, 0, 9.0); sign.rotation.y = 0.25; w.scene.add(sign);
    const b = card(w, 'boss', [FENCE_X - 2.0, 0, 9.7], { pose: 'point', expr: 'angry' });
    b.swaps([{ t: at(70)(s), pose: 'raise', expr: 'shout' }]);
    // the sign whole in frame, focus on it while he points, then onto him when he shouts
    const board = [FENCE_X - 3.4, 2.0, 9.0];
    w.focus = (t) => (t < at(69)(s) ? words(sign) : b);
    cam(w, frameShot([b, board], { size: 0.12, yaw: 0.1, x: 0.52 }), frameShot([b, board], { size: 0.112, yaw: -0.1, x: 0.5 }), { at: at(67)(s), dur: 1.2, creep: 0.3, drift: [0.02, 0, -0.03] });
    return w; } },
  { word: 72, beat: 84, trans: 'dissolve', name: 'the duck', build(s) {   // Every morning, his rival squeaks a rubber duck over the fence, "Nice bathtub! Want a duck for your rocket?"
    const { w } = site([FENCE_X, 4], 16);
    const r = card(w, 'rival', [FENCE_X + 0.7, 0, 4.0], { pose: 'lift', expr: 'smug' });
    const h = card(w, 'hero', [FENCE_X - 1.1, 0, 4.9], { pose: 'hips', expr: 'neutral' });
    r.hold(rubberDuck(), { hand: 'lift', side: 'R', scale: 1.2 });
    r.motion.hop = { t0: at(76)(s), every: 0.5, dur: 0.18, h: 0.04 };
    r.talk(wordsIn(WORDS, s, 83, 90));
    h.swaps([{ t: at(84)(s), expr: 'angry' }]);
    r.swaps([{ t: at(83)(s), expr: 'happy' }, { t: at(88)(s), expr: 'smug' }]);
    cam(w, frameShot([h, r], { size: 0.12, yaw: -0.35, x: 0.5 }), frameShot([r], { size: 'close', yaw: -0.3, x: 0.55 }), { at: at(83)(s) - 0.35, dur: 0.9, creep: 0.12, drift: [0.02, 0, -0.03] });
    return w; } },
  { word: 91, beat: 101, trans: 'whip-left', size: 'wide', name: 'test fire', build(s) {   // When both shuttles test-fire their engines, the rival's dry pad rings like a giant bell, while his wet pad barely hums.
    const { w, s: S } = site([30, -8], 60);
    const t0 = at(94)(s), tHum = at(106)(s);
    const on = curve([[0, 0], [t0, 0], [t0 + 0.4, 1], [99, 1]]);
    fire(S.hero, on, { len: 5 }); fire(S.rival, on, { len: 5 });
    w.scene.add(soundRings({ at: rp(0, 4, 0), t0: t0 + 0.2, t1: 99, every: 0.28, r0: 2, r1: 22, life: 1.2, mode: 'bounce', vy: -5, floor: DECK + 0.2, color: '#ffffff' }));
    w.scene.add(soundRings({ at: [0, 4, 0], t0: t0 + 0.2, t1: 99, every: 0.5, r0: 2, r1: 12, life: 0.9, mode: 'fizzle', vy: -2, floor: DECK }));
    w.scene.add(puffCloud({ at: [0, DECK, 1], r: 9, h: 3, n: 40, size: 2.2, keys: [[0, 0], [t0 + 0.2, 0], [t0 + 1.5, 0.45]] }));
    shake(S.rival, curve([[0, 0], [t0, 0], [t0 + 0.6, 0.5]]));
    ringing(w, t0 + 0.2);
    const r = card(w, 'rival', rp(-12, DECK, 16), { pose: 'cheer', expr: 'happy' });
    r.swaps([{ t: at(101)(s), pose: 'stunned', expr: 'stunned' }]);
    animateFx(w);
    // on the dry pad, then an arc across to the calm wet pad on "while"
    cam(w, K(rp(-14, 3.6, 30), rp(0, 8, -2), 60), K([16, 9, 46], [0, 7, -2], 60), { at: tHum - 0.5, dur: 1.2, orbit: false, drift: [0.06, 0, -0.06], shake: [{ t: t0 + 0.15, amp: 0.7, dur: 0.8 }] });
    return w; } },
  { word: 112, beat: 118, trans: 'dissolve', name: 'launch morning', build(s) {   // Then, on launch morning, both shuttles light their engines at the same second.
    const w = new World(); buildControlRoom(w);
    const b = card(w, 'boss', [0.3, 0, -3.6], { pose: 'hips', expr: 'neutral' });
    const t1 = card(w, 'tech', [-2.4, 0, -4.2], { pose: 'stand', expr: 'neutral' });
    b.behind = true;                                  // at the window, behind the console
    b.swaps([{ t: at(118)(s), pose: 'raise', expr: 'surprised' }]);
    t1.swaps([{ t: at(118)(s) + 0.1, pose: 'cheer', expr: 'happy' }]);
    cam(w, frameShot([b, t1], { size: 0.12, yaw: 0.3, x: 0.5 }), frameShot([b, t1], { size: 0.2, yaw: 0.1, x: 0.5 }), { at: at(116)(s) - 0.3, dur: 1.4, drift: [0, 0, -0.05], shake: [{ t: at(118)(s) + 0.2, amp: 0.35, dur: 0.6 }] });
    return w; } },
  { word: 125, beat: 140, trans: 'whip-right', size: 'wide', name: 'the roar slams', build(s) {   // On the dry pad, the roar slams into bare steel and bounces straight back up, rattling the rival's shuttle until its heat tiles chatter.
    const { w, s: S } = site([RP[0], RP[2]], 34);
    fire(S.rival, () => 1, { len: 7 });
    w.scene.add(soundRings({ at: rp(0, 3.4, 0), t0: 0, t1: 99, every: 0.22, r0: 2, r1: 18, life: 1.0, mode: 'bounce', vy: -7, floor: DECK + 0.2, color: '#ffe9e0', k: 2 }));
    w.scene.add(puffCloud({ at: rp(0, DECK, 3), r: 12, h: 4, n: 50, size: 2.4, color: '#eef1f6', keys: [[0, 0.4], [6, 0.7]] }));
    shake(S.rival, curve([[0, 0.6], [at(140)(s), 0.6], [at(140)(s) + 0.4, 1]]));
    ringing(w, 0);
    const tc = at(146)(s);
    tiles(w, () => { const p = S.rival.stack.getWorldPosition(new THREE.Vector3()); return [p.x, p.y + 9, p.z + 3.3]; }, tc, { n: 50 });
    const r = card(w, 'rival', rp(-9, DECK, 12), { pose: 'stunned', expr: 'stunned' });
    r.motion.rock = 0.08; r.motion.rockHz = 4;
    animateFx(w);
    cam(w, K(rp(-14, 2.4, 22), rp(-4, 4, 0), 60), K(rp(-6, 3, 15), rp(0, 13, 2), 58), { at: at(131)(s) - 0.2, dur: 1.6, drift: [0.04, 0.02, -0.04], sun: false,
      shake: [{ t: at(131)(s), amp: 1.2, dur: 0.9 }, { t: at(140)(s), amp: 0.8, dur: 0.7 }] });
    return w; } },
  { word: 149, beat: 163, trans: 'whip-left', size: 'wide', name: 'the deluge', build(s) {   // But on his pad, water pours down from his 290-foot tower, and the roar drowns in a giant white cloud.
    const { w, s: S } = site([-8, 4], 40);
    fire(S.hero, () => 1, { len: 7 });
    const tc = at(163)(s);
    w.scene.add(puffCloud({ at: [0, DECK, 1], r: 14, h: 9, n: 80, size: 3, keys: [[0, 0.15], [tc - 0.5, 0.25], [tc + 1.6, 1]] }));
    w.scene.add(soundRings({ at: [0, 4, 0], t0: 0, t1: 99, every: 0.45, r0: 2, r1: 12, life: 0.8, mode: 'fizzle', vy: -2, floor: DECK }));
    const fall = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.1, 24, 14, 1, true).translate(TOWER[0] + 2, 13.6, TOWER[2] - 2), new THREE.MeshLambertMaterial({ color: '#e8f6ff', emissive: '#9ad8ff', emissiveIntensity: 0.4, transparent: true, opacity: 0.85 }));
    w.scene.add(fall);
    const h = card(w, 'hero', [-15.5, DECK, 13], { pose: 'point', expr: 'happy' });
    h.swaps([{ t: tc, pose: 'cheer', expr: 'happy' }]);
    animateFx(w);
    cam(w, K([-30, 26, 44], [-18, 20, 8], 60), K([-34, 7, 42], [-4, 8, 0], 62), { at: at(156)(s), dur: 2.0, drift: [0.08, 0.02, -0.08] });
    return w; } },
  { word: 169, beat: 173, trans: 'push', size: 'wide', name: 'the real fact', build(s) {   // You see, NASA really flooded the pad for every shuttle launch.
    const { w } = site([-14, 14], 24);
    const p = makePoster({ lines: [['SOUND SUPPRESSION', PALETTE.ink, 70], ['300,000 GAL', PALETTE.ink, 96], ['290 FT TOWER', PALETTE.ink, 70]], bg: '#d8a23a', w: 2.0, h: 1.25, key: 'plaque-fact' });
    p.position.set(-17.5, 0, 20.5); p.rotation.y = 0.25; w.scene.add(p);
    w.scene.add(puffCloud({ at: [0, DECK, 1], r: 15, h: 10, n: 80, size: 3.2, keys: [[0, 1]] }));
    const h = card(w, 'hero', [-15.7, 0, 21.0], { pose: 'thumb', expr: 'smug' });
    animateFx(w);
    w.focus = words(p);
    const board = [-17.5, 1.8, 20.5];
    cam(w, frameShot([h, board], { size: 0.082, yaw: 0.2, x: 0.5 }), frameShot([h, board], { size: 0.094, yaw: 0.28, x: 0.5 }), { at: 0.7, dur: 1.8, sun: { az: 2.5 } });   // plaque lit from the front
    return w; } },
  { word: 180, beat: 186, trans: 'dip-white', name: 'screaming underwater', build(s) {   // It's like screaming underwater: you can scream all you like, but no one can hear you.
    const w = new World(); buildLounge(w);
    const b = card(w, 'boss', [-0.2, 1.15, -0.1], { pose: 'raise', expr: 'shout', contact: false });
    b.motion.rock = 0.04; b.motion.bob = 0.06; b.motion.bobHz = 0.7;
    b.talk(wordsIn(WORDS, s, 182, 189));
    const r = card(w, 'rival', [-0.75, 0, 2.6], { pose: 'lift', expr: 'smug' });
    r.hold(rubberDuck(), { hand: 'lift', side: 'R', scale: 1.2 });
    r.swaps([{ t: at(191)(s), expr: 'happy' }]);
    w.scene.add(bubbles({ box: [-1.9, 1.9, 1.2, 3.1, -0.6, 0.6], n: 50, size: 0.06, speed: 0.8 }));
    animateFx(w);
    w.focus = b;
    cam(w, K([0.3, 1.3, 6.4], [-0.35, 1.72, 0], 60), K([-0.05, 2.1, 3.9], [-0.2, 2.3, 0], 52), { at: at(186)(s) - 0.3, dur: 1.2, drift: [0, 0, -0.04] });
    return w; } },
  { word: 196, beat: 201, size: 'wide', name: 'quiet and smooth', build(s) {   // So when he launches, it's quiet and smooth.
    const { w, s: S } = site([-4, 6], 40);
    modelStack(S.hero);                                 // the downloaded glTF shuttle (models/LICENSES.md)
    fire(S.hero, () => 1, { len: 8 });
    lift(S.hero, (t) => 1.6 * t * t + 1.4 * t);
    w.scene.add(puffCloud({ at: [0, DECK, 1], r: 15, h: 5, n: 70, size: 2.8, keys: [[0, 0.8], [2, 1]] }));
    const h = card(w, 'hero', [-24.5, 0, 27.35], { pose: 'cheer', expr: 'happy' });   // low and to the side: clear of the caption as the lens tilts up
    animateFx(w);
    w.focus = 30;
    cam(w, K([-25.6, 0.35, 31.2], [-8, 9, 0], 62), K([-26.0, 0.4, 31.6], [-6, 11, 0], 62), { at: 0.5, dur: 1.7, drift: [0.03, 0, -0.03], sun: false });
    return w; } },
  { word: 204, beat: 211, trans: 'whip-right', size: 'wide', name: 'destroys itself', build(s) {   // But without that water, the shuttle literally destroys itself with its own roar!
    const { w, s: S } = site([RP[0], RP[2]], 30);
    fire(S.rival, () => 1, { len: 8 });
    shake(S.rival, () => 1);
    ringing(w, 0, { k: 1.15 });
    w.scene.add(soundRings({ at: rp(0, 3.4, 0), t0: 0, t1: 99, every: 0.2, r0: 2, r1: 16, life: 0.9, mode: 'bounce', vy: -8, floor: DECK + 0.2, color: '#ffd0c0', k: 2.4 }));
    w.scene.add(puffCloud({ at: rp(0, DECK, 3), r: 12, h: 6, n: 60, size: 2.6, color: '#e2e6ee', shade: '#9aa6c2', keys: [[0, 0.6], [4, 0.9]] }));
    tiles(w, () => { const p = S.rival.stack.getWorldPosition(new THREE.Vector3()); return [p.x, p.y + 8, p.z + 3.3]; }, 0, { every: 0.04, n: 70, spread: 6 });
    const r = card(w, 'rival', rp(-6.2, 0, 27.6), { pose: 'stunned', expr: 'stunned' });
    r.motion.rock = 0.1; r.motion.rockHz = 5;
    animateFx(w);
    w.focus = r;
    cam(w, frameShot([r], { size: 'medium', yaw: 0.15, x: 0.32, angle: 'low' }), frameShot([r], { size: 0.27, yaw: 0.1, x: 0.34, angle: 'low' }), { at: at(210)(s) - 0.3, dur: 0.9, drift: [0.03, 0, -0.03], wobble: 0.4, sun: false,
      shake: [{ t: at(211)(s), amp: 1.6, dur: 1.0 }] });
    return w; } },
  { word: 217, beat: 238, name: 'the payoff', build(s) {   // So next door, the rival's shuttle rattles into the sky, smoking and shedding tiles that rain down on the rival, rubber duck still in hand.
    const { w, s: S } = site([RP[0], RP[2]], 34);
    fire(S.rival, () => 1, { len: 8 });
    shake(S.rival, () => 0.8);
    lift(S.rival, (t) => 1.1 * t * t + 0.6 * t);
    w.scene.add(puffCloud({ at: rp(0, DECK, 3), r: 12, h: 8, n: 60, size: 2.8, color: '#e2e6ee', shade: '#9aa6c2', keys: [[0, 0.8], [6, 1]] }));
    const R0 = rp(-8, 0, 23);
    const r = card(w, 'rival', R0, { pose: 'lift', expr: 'stunned' });
    r.hold(rubberDuck(), { hand: 'lift', side: 'R', scale: 1.2 });
    const tr = at(232)(s);
    tiles(w, [R0[0] + 0.4, 12, R0[2] - 0.6], tr - 1.1, { every: 0.05, n: 60, spread: 3.2, seed: 12 });
    r.swaps([{ t: at(237)(s), expr: 'smug' }]);
    r.motion.hop = { t0: at(238)(s), every: 9, dur: 0.22, h: 0.06 };
    animateFx(w);
    // low behind the rival: tilt up after the shuttle leaving, then back down onto him as the tiles rain
    const A = frameShot([r], { size: 'full', yaw: -0.25, x: 0.42, angle: 'low' });
    const up = K(rp(-11, 1.9, 31), rp(-3, 16, 0), 62);
    const down = frameShot([r], { size: 'medium', yaw: -0.15, x: 0.5 });
    w.cameraFn = keyedCamera([{ t: 0, ...A }, { t: 0.6, ...A }, { t: 2.4, ...up }, { t: tr - 0.6, ...up }, { t: tr + 0.6, ...down }], { drift: [0.02, 0, -0.02], wobble: 0.14 });
    return w; } },
]);

export default film({ words: WORDS, emphasize: [79, 87, 99, 108, 201, 211, 238], shots: SHOTS.map((s) => ({ ...s, build: () => s.build(s) })) });
