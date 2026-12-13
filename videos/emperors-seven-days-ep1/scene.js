// The Emperor's Seven Days, Episode 1: Who Makes the Decisions? 59 shots, each cut on a word (storyboard.md).
// Sets, cast and on-screen text come from series/emperor (shared by all seven episodes).
import { aimSun, animateFx, Card, crowd, crumble, film, frameShot, keyedCamera, onWords, paintedTexture, ringOf, shotCam, unblock, wordAt, wordsIn, World } from 'cutout';
import * as THREE from 'three';
import { BANKER, CHILD, EXPERTS, POLITICIAN, POLITICIAN_2, SEAT_HOLDERS, townsfolk, YOU, YOU_CROWNED } from '/series/emperor/cast.js';
import { L } from '/series/emperor/common.js';
import { ballotBox, buildDiorama, calendar, climbLine, lightRing, lotteryDrum, platform, pyramid } from '/series/emperor/diorama.js';
import { buildHall, SEATS, TABLE, THRONE } from '/series/emperor/hall.js';
import { drawCheck, drawClock, drawCounter, drawEndCard, drawHeadline, hms } from '/series/emperor/hud.js';
import { riverMapTex, tornHalves, worldMapTex } from '/series/emperor/maps.js';
import { buildSquare, buildVoid, buildWorkroom, crown3d } from '/series/emperor/rooms.js';
import { newsFrame } from '/series/emperor/news.js';
import { BORDER_Z, buildValley, cup, FACTORY, heightAt, riverW, riverX, TOWN, WATER } from '/series/emperor/valley.js';
import WORDS from './words.js';

// ---------------------------------------------------------------- helpers
const T = (i) => WORDS[i].start;                                   // chapter seconds of word i
const at = (i) => (s) => wordAt(WORDS, s, i);                      // shot-local seconds of word i
const K = (pos, look, fov = 60) => ({ pos, look, fov });
const sm = (u) => { const v = Math.max(0, Math.min(1, u)); return v * v * (3 - 2 * v); };
const ramp = (t, a, b) => sm((t - a) / (b - a));
const lerp3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
/** Keyframed values: [[t, v], ...] smoothly eased between keys. */
const curve = (keys) => (t) => { if (t <= keys[0][0]) return keys[0][1]; for (let i = 0; i < keys.length - 1; i++) { const [t0, v0] = keys[i], [t1, v1] = keys[i + 1]; if (t <= t1) return v0 + (v1 - v0) * sm((t - t0) / (t1 - t0)); } return keys[keys.length - 1][1]; };
function card(w, look, pos, { pose = 'stand', expr = 'neutral', marks, name, scale } = {}) {
  const c = w.addCard(new Card(look, { pose, expr, marks: marks || {}, name: name || look.id })).at(...pos);
  if (scale) c.group.scale.setScalar(scale);
  return c;
}
/** Move a card along waypoints [[t, [x, y, z]], ...] (walking: pose 'walk' while it moves, with a step bob). */
function walk(w, c, keys, { pose = 'walk', rest = null } = {}) {
  w.onUpdate((t) => {
    let p = keys[0][1], moving = false;
    for (let i = 0; i < keys.length - 1; i++) { const [t0, a] = keys[i], [t1, b] = keys[i + 1]; if (t >= t0 && t <= t1) { p = lerp3(a, b, sm((t - t0) / (t1 - t0))); moving = t1 - t0 > 0.2 && Math.hypot(b[0] - a[0], b[2] - a[2]) > 0.1; } else if (t > t1) p = b; }
    c.group.position.set(p[0], p[1] + (moving ? 0.025 * Math.abs(Math.sin(t * 9)) : 0), p[2]);
    c.poseOverride = moving ? (pose === 'walk' ? (Math.sin(t * 9) > 0 ? 'walk' : 'stand') : pose) : null;
    if (!moving && rest) c.base.pose = rest;
  });
}
const hallSeat = (i) => SEATS[i].holder;
/** The Hall with the seven standing at the table (no chairs), YOU at the foot of the table (back view by default). */
function hall({ you = 'back', crowned = true, lights = 1, glow = 1, holders = true, map = null, eyes = 1 } = {}) {
  const w = new World(); const h = buildHall(w, { throneGlow: glow, map });
  h.pools.forEach((p) => p.set(lights));
  const hs = holders ? SEATS.map((s, i) => { const c = card(w, SEAT_HOLDERS[i], s.holder, { pose: 'rest', expr: i % 2 ? 'sly' : 'smug' }); c.behind = true; c.eyeGlow = eyes; return c; }) : [];
  const me = you ? card(w, crowned ? YOU_CROWNED : YOU, [0, 0, 0.6], { marks: { back: you === 'back' }, expr: 'determined' }) : null;
  return { w, h, hs, me };
}
function valley(opts = {}) { const w = new World(); const V = buildValley(w, opts); return { w, V }; }
/** A held map sheet (the political map), origin at its bottom edge so hold() puts it in the hands. */
function mapSheet(tex = worldMapTex(), wd = 0.64, ht = 0.32) {
  const g = new THREE.Group();
  const front = new THREE.Mesh(new THREE.PlaneGeometry(wd, ht).translate(0, -ht / 2 + 0.05, 0), L('#ffffff', { map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.75 }));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(wd, ht).translate(0, -ht / 2 + 0.05, 0).rotateY(Math.PI), L('#dccca4', { emissive: '#5a4a30', emissiveIntensity: 0.5 }));
  front.castShadow = back.castShadow = true; g.add(front, back); return g;
}
/** A gold coin for the Banker's knuckles. */
function coin() { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.008, 28).rotateX(Math.PI / 2), new THREE.MeshPhongMaterial({ color: '#f2c230', emissive: '#6a4a08', emissiveIntensity: 0.6, shininess: 90, specular: '#fff4c0' })); g.add(m); g.userData.disc = m; return g; }
const crowdLooks = townsfolk(18);

// ---------------------------------------------------------------- shots
const SHOTS = onWords(WORDS, [
  // ===== 1. Hook
  { word: 0, beat: 12, name: 'the crown falls', build(s) {
    const w = new World(); buildVoid(w);
    const cr = crown3d(); w.scene.add(cr);
    const len = s.to - s.from;
    w.onUpdate((t) => { const u = t / len; cr.position.set(0.15 * Math.sin(t * 0.7), 6.2 - u * 4.2, 0); cr.rotation.set(0.35 * Math.sin(t * 0.9), t * 0.55, 0.25 * Math.cos(t * 0.8)); });
    w.focus = cr; w.dof = { aperture: 26, max: 18 };
    w.cameraFn = keyedCamera([{ t: 0, ...K([0, 4.6, 4.2], [0, 6.0, 0], 46) }, { t: len, ...K([0, 2.4, 3.5], [0, 2.3, 0], 44), ease: 'smooth' }], { wobble: 0.08 });
    return w; } },
  { word: 14, beat: 16, name: 'chosen', build(s) {
    const w = new World(); buildVoid(w);
    const cr = crown3d(); w.scene.add(cr);
    const len = s.to - s.from;
    w.onUpdate((t) => { const u = sm(t / len); cr.position.set(0.05, 2.2 - u * 1.7, 1.1 * u); cr.rotation.set(0.25 - u * 0.25, 0.6 + t * 0.5, 0.15 * (1 - u)); cr.userData.halo.material.opacity = 0.55 + 0.3 * u; });
    w.focus = cr; w.dof = { aperture: 30, max: 20 };
    w.cameraFn = shotCam(K([0, 0.7, 2.6], [0, 1.9, 0], 48), K([0, 0.6, 2.2], [0, 1.2, 0.6], 44), { at: 0.4, dur: len - 0.6, drift: [0, 0, 0] });
    return w; } },
  // ===== 2. The table
  { word: 19, beat: 21, trans: 'push', name: 'the crown lands', build(s) {
    const { w, h, hs, me } = hall({ crowned: false, lights: 0, eyes: 0.6 });
    const crowned = card(w, YOU_CROWNED, [0, 0, 0.6], { marks: { back: true } }); crowned.group.visible = false;
    const cr = crown3d(); cr.scale.setScalar(1.6); w.scene.add(cr);
    const land = 0.75;
    w.onUpdate((t) => {
      const u = Math.min(1, t / land); cr.position.set(0, 1.86 + (1 - sm(u)) * 1.6, 0.62); cr.rotation.y = 0.8 * (1 - u); cr.visible = t < land;
      me.group.visible = t < land; crowned.group.visible = t >= land;
      h.pools.forEach((p, i) => p.set(ramp(t, 1.0 + i * 0.28, 1.12 + i * 0.28)));
    });
    w.focus = (t) => (t < land + 0.3 ? cr : 6);
    w.cameraFn = shotCam(K([0.45, 2.15, 3.0], [0, 2.0, -6], 54), K([0.35, 2.05, 2.45], [0, 1.95, -8], 52), { at: 0.9, dur: 1.4 });
    return w; } },
  { word: 24, beat: 32, name: 'seven seated', build(s) {
    const { w, hs } = hall({ you: null, eyes: 0 });
    hs.forEach((c, i) => { const t0 = 0.25 + i * 0.32; w.onUpdate((t) => { c.eyeGlow = ramp(t, t0, t0 + 0.25); }); });
    w.cameraFn = shotCam(K([2.4, 1.75, -0.9], [-0.4, 1.15, -7], 56), K([-2.3, 1.85, -1.1], [0.4, 1.15, -7.5], 56), { at: 0.4, dur: (s.to - s.from) - 0.6, orbit: true, ease: 'inOut' });
    return w; } },
  ...['Government.', 'Money.', 'Medicine.', 'Food.', 'Energy.', 'Technology.', 'War.'].map((_, i) => ({ word: 42 + i, beat: 42 + i, name: SEAT_HOLDERS[i].seat, build(s) {
    const { w, h, hs } = hall({ you: null });
    const c = hs[i], sd = SEATS[i], side = sd.side;
    c.base.expr = ['grin', 'sly', 'smug', 'grin', 'sly', 'smug', 'angry'][i];
    // he leans in toward the light: forward over the table edge a little
    w.onUpdate((t) => { const k = ramp(t, 0.05, 0.35); c.group.position.set(side * (1.25 - 0.06 * k), 0, sd.z); c.motion.lean = -side * 0.08 * k; h.plaques[i].userData.flash(Math.max(0, 1 - Math.abs(t - 0.25) / 0.6)); });
    w.focus = c;
    const yaw = -side * 0.75, hat = SEAT_HOLDERS[i].hat === 'tophat', hgt = i % 2 === 0 ? 1.1 : 1.55;
    const A = frameShot([c], { size: hat ? 0.22 : 0.26, yaw: yaw + side * 0.12, height: hgt, fov: 46, headAt: hat ? 0.47 : 0.42 });
    const B = frameShot([c], { size: hat ? 0.28 : 0.33, yaw, height: hgt + 0.04, fov: 40, headAt: hat ? 0.47 : 0.41 });
    w.cameraFn = shotCam(A, B, { at: 0.02, dur: 0.45, ease: 'snap', drift: [0, 0, -0.04] });
    unblock(w, h.candles, c, s.to - s.from + 0.5);
    return w; } })),
  // ===== 3. The Eighth Chair
  { word: 49, beat: 55, name: 'the eighth chair', build(s) {
    const { w, h } = hall({ you: null });
    w.focus = h.throne;
    w.cameraFn = shotCam(K([0, 1.7, -0.2], [0, 2.3, -15], 50), K([0, 1.75, -8.4], [0, 3.0, THRONE.z], 50), { at: 0.3, dur: (s.to - s.from) - 0.5, ease: 'inOut' });
    return w; } },
  { word: 59, beat: 63, name: 'control the world', build(s) {
    const { w, h } = hall({ you: null });
    const tc = at(63)(s);
    w.onUpdate((t) => h.throne.userData.setGlow(1 + 0.6 * Math.max(0, 1 - Math.abs(t - tc - 0.3) / 0.8)));
    w.focus = h.throne;
    w.cameraFn = shotCam(K([3.4, 1.6, -11.6], [0, 2.9, THRONE.z], 52), K([-3.4, 1.7, -11.8], [0, 2.9, THRONE.z], 52), { at: 0.2, dur: (s.to - s.from) - 0.4, orbit: true, ease: 'inOut' });
    return w; } },
  { word: 67, beat: 69, name: 'they turn to you', build(s) {
    const { w, hs } = hall({ you: null });
    const tt = at(68)(s);
    hs.forEach((c, i) => { const sd = SEATS[i]; c.base.marks = { turn: -sd.side * 0.75 }; c.swaps([{ t: tt + i * 0.06, marks: { turn: 0 }, expr: 'sly' }]); w.onUpdate((t) => { c.eyeGlow = 1 + 0.8 * Math.max(0, 1 - Math.abs(t - tt - 0.3) / 0.5); }); });
    w.cameraFn = shotCam(K([0, 1.6, 3.9], [0, 1.2, -8], 52), K([0, 1.6, 3.1], [0, 1.2, -8], 50), { at: 0.5, dur: 1.8 });
    return w; } },
  { word: 75, beat: 77, name: 'waiting for you to sit', build(s) {
    const { w, me } = hall({ you: 'front' });
    me.base.expr = 'nervous';
    w.focus = me;
    w.cameraFn = shotCam(frameShot([me], { size: 'medium', yaw: Math.PI, x: 0.5 }), frameShot([me], { size: 0.3, yaw: Math.PI, x: 0.5, fov: 50 }), { at: 0.2, dur: (s.to - s.from) - 0.3 });
    return w; } },
  // ===== 4. The choice
  { word: 82, beat: 84, name: 'a different path', build(s) {
    const { w, me } = hall({ you: 'back' });
    me.swaps([{ t: at(84)(s), marks: { back: false }, expr: 'determined' }]);
    w.focus = me;
    w.cameraFn = shotCam(K([0.3, 2.1, 3.05], [0, 1.95, -6], 52), K([0.25, 2.05, 2.75], [0, 1.9, -6], 50), { at: 0.3, dur: 1.2 });
    return w; } },
  { word: 86, beat: 87, name: 'grins drop', build(s) {
    const { w, hs } = hall({ you: null });
    hs.forEach((c, i) => { c.base.expr = 'grin'; c.swaps([{ t: 0.25 + i * 0.03, expr: i % 2 ? 'unimpressed' : 'angry' }]); });
    w.cameraFn = shotCam(K([0, 2.35, 3.8], [0, 1.15, -8], 52), null, { drift: [0, 0, -0.08] });
    return w; } },
  // ===== 5. Seven questions (the Workroom)
  ...(() => {
    const E = EXPERTS, order = [YOU_CROWNED, E.doctor, E.engineer, E.teacher, E.elder, E.hydrologist, E.economist, E.farmer, E.peacekeeper];
    const work = (exprs = {}, poses = {}) => { const w = new World(); const R = buildWorkroom(w); const cs = order.map((l, k) => { const [x, z] = R.seats[k]; return card(w, l, [x, 0, z], { expr: exprs[k] || 'neutral', pose: poses[k] || 'stand' }); }); return { w, R, cs }; };
    return [
      { word: 88, beat: 91, trans: 'whip-left', name: 'the smartest people', build(s) {
        const { w, cs } = work({ 0: 'determined', 1: 'smile', 4: 'smile' }, { 1: 'wave', 5: 'wave' });
        w.cameraFn = shotCam(K([0, 4.6, 6.4], [0, 0.9, 0], 52), K([0.4, 3.4, 4.9], [0, 1.1, 0], 52), { at: 0.2, dur: (s.to - s.from) - 0.4, ease: 'inOut' });
        return w; } },
      { word: 94, beat: 97, name: 'arguing', build(s) {
        const { w, cs } = work({ 1: 'shout', 2: 'angry' }, { 1: 'point', 2: 'shrug' });
        cs[1].talk(wordsIn(WORDS, s, 94, 97)); cs[2].swaps([{ t: at(96)(s), pose: 'point', expr: 'shout' }]);
        w.focus = cs[1];
        w.cameraFn = shotCam(frameShot([cs[1], cs[2]], { size: 'medium', yaw: 0.4, x: 0.5 }), frameShot([cs[1], cs[2]], { size: 0.24, yaw: 0.2, x: 0.5 }), { at: 0.2, dur: (s.to - s.from) - 0.3, orbit: true });
        return w; } },
      { word: 98, beat: 99, name: 'sketching', build(s) {
        const { w, cs } = work({ 3: 'happy', 4: 'smile', 5: 'surprised' }, { 3: 'point', 4: 'stand', 5: 'cheer' });
        w.focus = cs[4];
        w.cameraFn = shotCam(frameShot([cs[3], cs[4], cs[5]], { size: 'full', yaw: 2.2, x: 0.5 }), frameShot([cs[3], cs[4], cs[5]], { size: 0.17, yaw: 2.0, x: 0.5 }), { at: 0.15, dur: (s.to - s.from) - 0.25 });
        return w; } },
      { word: 103, beat: 105, trans: 'dissolve', name: 'long debate', build(s) {
        const { w, cs } = work({ 6: 'shout', 7: 'unimpressed', 8: 'sad' }, { 6: 'raise', 7: 'shrug', 8: 'hips' });
        cs[6].talk(wordsIn(WORDS, s, 103, 105));
        w.focus = cs[7];
        w.cameraFn = shotCam(frameShot([cs[6], cs[7], cs[8]], { size: 'full', yaw: -2.3, x: 0.5, angle: 'low' }), frameShot([cs[6], cs[7], cs[8]], { size: 0.16, yaw: -2.1, x: 0.5, angle: 'low' }), { at: 0.1, dur: (s.to - s.from) - 0.2 });
        return w; } },
      { word: 106, beat: 109, name: 'the board lights up', build(s) {
        const w = new World(); const R = buildWorkroom(w);
        const me = card(w, YOU_CROWNED, [5.4, 0, 0.3], { pose: 'pointL', expr: 'determined', marks: { turn: -0.5 } });
        card(w, EXPERTS.doctor, [4.6, 0, -1.7], { expr: 'smile', marks: { turn: 0.6 } }); card(w, EXPERTS.elder, [3.8, 0, -1.1], { expr: 'surprised', marks: { turn: 0.6 } });
        w.onUpdate((t) => { for (let i = 0; i < 7; i++) R.board.light(i, ramp(t, at(109)(s) + i * 0.32, at(109)(s) + i * 0.32 + 0.2)); });
        w.focus = R.board.mesh;
        w.cameraFn = shotCam(frameShot([me], { size: 'full', yaw: -1.2, x: 0.72, fov: 52 }), frameShot([me], { size: 0.17, yaw: -1.05, x: 0.7, fov: 50 }), { at: 0.2, dur: (s.to - s.from) - 0.3 });
        return w; } },
      { word: 115, beat: 117, trans: 'push', name: "today's question", build(s) {
        const w = new World(); const R = buildWorkroom(w);
        card(w, YOU_CROWNED, [5.4, 0, 0.3], { pose: 'point', expr: 'determined', marks: { turn: 0.6 } });
        for (let i = 0; i < 7; i++) R.board.light(i, 1);
        w.onUpdate((t) => R.board.light(0, 1 + 0.6 * ramp(t, at(117)(s) - 0.2, at(117)(s) + 0.3)));
        w.focus = [6.9, 3.65, -1.6];
        w.cameraFn = shotCam(K([4.4, 3.2, -0.9], [6.9, 3.6, -1.7], 46), K([5.95, 3.62, -1.35], [6.95, 3.65, -1.75], 40), { at: 0.1, dur: (s.to - s.from) - 0.2, ease: 'inOut' });
        return w; } },
    ];
  })(),
  // ===== 6. The problem
  { word: 121, beat: 126, trans: 'dissolve', name: 'a world cut by borders', build(s) {
    const { w, h } = hall({ you: null, holders: false, map: worldMapTex() });
    h.candles.forEach((c) => { if (Math.hypot(c.position.x, c.position.z + 5) < 1.4) c.visible = false; });
    w.focus = [0, TABLE.top, -5]; w.dof = { aperture: 14, max: 14 };
    w.cameraFn = shotCam(K([0, 2.3, -4.55], [0, TABLE.top, -5.0], 48), K([0.05, 1.55, -4.85], [0.05, TABLE.top, -5.03], 46), { at: 0.1, dur: (s.to - s.from) - 0.2, ease: 'inOut', wobble: 0.05 });
    return w; } },
  { word: 131, beat: 133, trans: 'push', name: 'rivers ignore lines', build(s) {
    const { w, V } = valley({ clear: 0 });
    const bz = BORDER_Z;
    w.cameraFn = shotCam(K([riverX(-50) + 36, 46, -50], [riverX(bz), 0, bz], 58), K([riverX(8) + 18, 16, 8], [riverX(bz), 0, bz - 4], 58), { at: 0.15, dur: (s.to - s.from) - 0.3, ease: 'inOut' });
    return w; } },
  { word: 136, beat: 137, name: 'the factory', build(s) {
    const { w, V } = valley({ clear: 0 });
    const z = FACTORY.z, bx = riverX(z) + riverW(z) / 2 + 2.5;
    const A = K([bx, 2.2, z + 12], [riverX(z) - 5, 2.6, z + 1], 56), B = K([bx - 0.6, 1.9, z + 9.5], [riverX(z) - 3, 2.0, z + 2.5], 52);
    w.cameraFn = shotCam(A, B, { at: 0.15, dur: (s.to - s.from) - 0.25 });
    return w; } },
  { word: 142, beat: 143, name: 'the child, brown water', build(s) {
    const { w, V } = valley({ clear: 0 });
    const c = card(w, CHILD, V.childAt, { pose: 'hold', expr: 'sad' }); c.group.scale.setScalar(0.68);
    const cp = cup(); cp.userData.setClear(0); c.hold(cp, { hand: 'hold', scale: 1.5 });
    const [x, y, z] = V.childAt;
    w.focus = c;
    w.cameraFn = shotCam(K([x + 2.6, y + 0.95, z + 2.8], [x - 0.6, y + 0.7, z - 0.4], 50), K([x + 2.1, y + 0.9, z + 2.2], [x - 0.4, y + 0.72, z - 0.3], 46), { at: 0.1, dur: (s.to - s.from) - 0.2 });
    return w; } },
  { word: 147, beat: 148, name: 'nobody is responsible', build(s) {
    const { w } = valley({ clear: 0 });
    const bz = BORDER_Z;
    w.cameraFn = shotCam(K([riverX(bz + 26), 13, bz + 26], [riverX(bz), 0, bz], 56), K([riverX(bz + 50), 34, bz + 50], [riverX(bz), 0, bz - 6], 58), { at: 0.1, dur: (s.to - s.from) - 0.2, ease: 'inOut' });
    return w; } },
  // ===== 7. The temptation
  { word: 151, beat: 153, trans: 'whip-right', name: 'he rises and saunters over', build(s) {
    const { w, hs, me } = hall({ you: 'back' });
    const p = hs[0]; p.base.expr = 'grin'; p.behind = false;
    p.talk(wordsIn(WORDS, s, 151, 158));
    walk(w, p, [[0, hallSeat(0)], [0.5, [-1.55, 0, -3.0]], [1.2, [-1.55, 0, -2.0]], [2.8, [-1.25, 0, -0.6]], [3.8, [-0.62, 0, 0.55]]], { rest: 'stand' });
    p.swaps([{ t: 0.35, pose: 'stand' }, { t: 3.85, pose: 'hips' }]);
    w.focus = p;
    w.cameraFn = keyedCamera([{ t: 0, ...K([1.3, 1.55, -0.4], [-1.4, 1.25, -3.0], 52) }, { t: 0.6, ...K([1.3, 1.55, -0.4], [-1.4, 1.25, -3.0], 52) }, { t: 3.9, ...K([1.7, 1.55, 3.0], [-0.3, 1.3, 0.4], 50) }], { drift: [0.02, 0, 0.01] });
    return w; } },
  { word: 159, beat: 161, name: 'hand on your shoulder', build(s) {
    const { w, me, hs } = hall({ you: 'front' });
    hs[0].group.visible = false;
    me.base.expr = 'unimpressed'; me.group.position.set(-0.1, 0, 0.62);
    const p = card(w, POLITICIAN, [0.46, 0, 0.5], { pose: 'point', expr: 'grin' });
    p.talk(wordsIn(WORDS, s, 159, 169));
    w.focus = p;
    w.cameraFn = shotCam(frameShot([me, p], { size: 'medium', yaw: Math.PI, x: 0.5 }), frameShot([me, p], { size: 0.24, yaw: Math.PI + 0.2, x: 0.5 }), { at: 0.2, dur: (s.to - s.from) - 0.3, orbit: true });
    return w; } },
  { word: 170, beat: 170, name: 'sit down', build(s) {
    const { w, me, hs, h } = hall({ you: 'back' });
    hs[0].group.visible = false;
    me.group.position.set(0.38, 0, 0.7);
    const p = card(w, POLITICIAN, [-0.42, 0, 0.55], { pose: 'point', expr: 'grin', marks: { back: true } });
    w.focus = h.throne;
    w.cameraFn = shotCam(K([0.05, 2.45, 3.8], [0, 2.4, -14], 52), K([0.05, 2.25, 3.3], [0, 2.45, -14], 50), { at: 0.4, dur: (s.to - s.from) - 0.5 });
    return w; } },
  // ===== 8. The fear campaign
  { word: 177, beat: 183, name: 'you lift his hand off', build(s) {
    const { w, me, hs } = hall({ you: 'front' });
    hs[0].group.visible = false;
    me.base.pose = 'stand'; me.base.expr = 'unimpressed'; me.group.position.set(-0.1, 0, 0.6);
    me.swaps([{ t: 0.35, pose: 'push', expr: 'determined' }, { t: 1.1, pose: 'stand' }]);
    const p = card(w, POLITICIAN, [0.46, 0, 0.5], { pose: 'point', expr: 'grin' });
    p.swaps([{ t: 0.5, pose: 'stand', expr: 'surprised' }]);
    w.focus = me;
    w.cameraFn = shotCam(frameShot([me], { size: 0.3, yaw: Math.PI - 0.15, x: 0.42 }), frameShot([me], { size: 0.34, yaw: Math.PI - 0.1, x: 0.44 }), { at: 0.3, dur: (s.to - s.from) - 0.4 });
    return w; } },
  { word: 186, beat: 189, name: 'his grin dies', build(s) {
    const { w, me, hs } = hall({ you: null });
    hs[0].group.visible = false;
    const p = card(w, POLITICIAN, [0.52, 0, 0.66], { pose: 'stand', expr: 'grin' });
    p.swaps([{ t: at(189)(s) - 0.05, expr: 'angry' }]);
    w.onUpdate((t) => { p.eyeGlow = 1 + 1.2 * ramp(t, at(189)(s), at(189)(s) + 0.2); });
    w.focus = p;
    w.cameraFn = shotCam(frameShot([p], { size: 0.32, yaw: Math.PI, x: 0.5 }), frameShot([p], { size: 0.62, yaw: Math.PI, x: 0.5, fov: 44 }), { at: at(189)(s) - 0.15, dur: 0.4, ease: 'snap', shake: [{ t: at(189)(s) + 0.25, amp: 0.5, dur: 0.4 }] });
    return w; } },
  // the Square: the crowd, the stage, the screens
  ...(() => {
    const crowdAt = (n = 56, seed = 1) => { const out = []; let k = 0; for (let r = 0; r < 7; r++) for (let c = 0; c < 8 && k < n; c++, k++) out.push([(c - 3.5) * 0.95 + (r % 2) * 0.45 + ((k * 37) % 7 - 3) * 0.04, 0, -5.2 + r * 0.95 + ((k * 13) % 5 - 2) * 0.05]); return out; };
    const square = () => { const w = new World(); const S = buildSquare(w); w.scene.updateMatrixWorld(true);
      const wall = S.screens.meshes[4].parent, q = wall.rotation.y;
      S.wallNormal = new THREE.Vector3(Math.sin(q), 0, Math.cos(q));
      S.wallPoint = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(wall.matrixWorld);
      S.screenAt = (i) => (i < 0 ? S.wallPoint(0, 3.75, 0.1) : S.screens.meshes[i].getWorldPosition(new THREE.Vector3()));
      return { w, S }; };
    // the TV wall: nine politicians on nine live broadcasts, all talking; alert: the time (shot seconds) every screen
    // cuts to the same red BREAKING NEWS alert
    const NEWS_CAST = [POLITICIAN, POLITICIAN_2,
      { ...POLITICIAN_2, id: 'pol-3', eyes: undefined, hair: 'bald', beard: undefined, body: '#30323a', tie: '#1f5fb0', glasses: 'square', extras: ['pocketSquare'] },
      { ...POLITICIAN_2, id: 'pol-4', eyes: undefined, hair: 'bun', hairColor: '#3a2416', beard: undefined, body: '#7a1f2b', tie: '#f2f2f2', extras: [] },
      { ...POLITICIAN_2, id: 'pol-5', eyes: undefined, hair: 'curly', hairColor: '#2a1d16', beard: 'beard', body: '#1f3a2a', tie: '#c9952c', extras: [] }];
    const TICKER = 'FUEL SHORTAGES REPORTED  •  CURFEW EXPECTED TONIGHT  •  OFFICIALS URGE CALM  •  BANKS LIMIT WITHDRAWALS';
    const SCREENS = [[0, 'shout', 'breaking', 'blue', 'CHAOS IN THE STREETS'], [3, 'worried', 'live', 'night', 'STAY INDOORS UNTIL FURTHER NOTICE'], [1, 'angry', 'breaking', 'red', 'THEY WANT TO TAKE YOUR VOTE'],
      [2, 'shout', 'alert', 'blue', 'MARKETS IN FREEFALL'], [0, 'shout', 'breaking', 'red', 'ONLY WE CAN KEEP YOU SAFE'], [4, 'worried', 'live', 'blue', 'EXPERTS WARN OF TOTAL COLLAPSE'],
      [3, 'shout', 'breaking', 'blue', 'PANIC SPREADS NATIONWIDE'], [2, 'angry', 'live', 'night', 'EMERGENCY POWERS NEEDED NOW'], [1, 'shout', 'alert', 'red', 'TRUST YOUR LEADERS']];
    const newsWall = (w, S, { from = 0, alert = null } = {}) => {
      const frames = SCREENS.map(([who, expr, kicker, bg, headline], i) => [false, true].map((talk) => newsFrame(NEWS_CAST[who], { expr, kicker, bg, headline, talk, ticker: TICKER, channel: ['NEWS 24', 'NATION', 'CHANNEL 7'][i % 3], seed: i + 1 })));
      const red = [false, true].map((talk) => newsFrame(POLITICIAN, { expr: 'shout', talk, bg: 'red', full: true, headline: 'BREAKING NEWS', channel: 'NEWS 24', seed: 3 }));
      const glow = new THREE.PointLight('#a9c8ff', 10, 16, 1.4); glow.position.copy(S.screenAt(-1)).addScaledVector(S.wallNormal, 2.5); w.scene.add(glow);
      w.onUpdate((t) => {
        const on = alert !== null && t >= alert;
        S.screens.meshes.forEach((m, i) => {
          const talk = Math.sin((t + i * 0.37) * 13 + i) > -0.2 && ((t * 0.9 + i * 0.29) % 2.2) < 1.7;    // talking in bursts, each on its own rhythm
          const f = on ? red : frames[i]; m.material.map = f[talk ? 1 : 0];
          const flick = ((t * 7.3 + i * 3.1) % 5) < 0.08 ? 0.55 : 1;                                        // a rare dropout flicker
          m.material.color.setScalar(1.05 * flick);
        });
        glow.color.set(on ? '#ff5a4a' : '#a9c8ff'); glow.intensity = (on ? 16 : 10) * (0.85 + 0.15 * Math.sin(t * 17));
      });
      return frames;
    };
    // nothing of the square's dressing (poles, speakers, lamps) between the lens and the TVs
    const clearLens = (w, S, len) => { w.focus = S.screenAt(-1).toArray(); w.dof = { aperture: 14, max: 9 }; const b = new THREE.Box3(), v = new THREE.Vector3(); const props = w.scene.children.filter((o) => (o.isMesh || o.isGroup) && o.name !== 'crowd' && !S.screens.meshes.some((m) => m.parent === o) && b.setFromObject(o).getSize(v).length() < 6); unblock(w, props, S.screenAt(-1).toArray(), len, { near: 0.85, width: 1.4 }); };
    // the crowd watching the wall: backs to us, looking up at the screens
    const watchers = (w, S) => {
      const list = []; let k = 0;
      for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++, k++) { const lx = -2.9 + c * 0.95 + (r % 2) * 0.45 + ((k * 37) % 7 - 3) * 0.04, lz = 3.4 + r * 0.95; if (lx > 2.2) continue; const p = S.wallPoint(lx, 0, lz); list.push({ look: crowdLooks[k % crowdLooks.length], at: [p.x, 0, p.z], expr: 'worried', back: true }); }
      return people(w, list);
    };
    const people = (w, list) => { const c = crowd(list); w.scene.add(c.group); w.onUpdate((t, ww) => c.update(t, ww.camera)); return c; };
    return [
      { word: 191, beat: 197, trans: 'whip-left', name: 'screens everywhere', build(s) {
        // open tight on one TV, a politician shouting under BREAKING NEWS; pull back to the whole wall of them, all
        // talking at once, and the frightened crowd watching from below
        const { w, S } = square(), len = s.to - s.from;
        const tvs = newsWall(w, S, { from: s.from });
        watchers(w, S);
        const n = S.wallNormal, P = S.screenAt(4), C = S.screenAt(-1);
        const A = K([P.x + n.x * 3.7, P.y - 0.1, P.z + n.z * 3.7], [P.x, P.y - 0.05, P.z], 46), B = K([C.x + n.x * 11.5, 2.9, C.z + n.z * 11.5], [C.x, 3.45, C.z], 52);
        w.cameraFn = shotCam(A, B, { at: 0.55, dur: len - 0.75, ease: 'inOut', shake: [{ t: at(197)(s), amp: 0.12, dur: 0.25 }] });
        clearLens(w, S, len);
        return w; } },
      { word: 201, beat: 201, name: 'fear', build(s) {
        // every screen cuts to the same red alert at once; the lens slams toward the wall
        const { w, S } = square();
        newsWall(w, S, { from: s.from, alert: 0 });
        watchers(w, S);
        const n = S.wallNormal, C = S.screenAt(-1);
        w.cameraFn = shotCam(K([C.x + n.x * 8.5, 2.4, C.z + n.z * 8.5], [C.x, 3.7, C.z], 52), K([C.x + n.x * 6.2, 2.9, C.z + n.z * 6.2], [C.x, 3.75, C.z], 46), { at: 0.02, dur: 0.35, ease: 'snap', shake: [{ t: 0.08, amp: 0.3, dur: 0.45 }] });
        clearLens(w, S, s.to - s.from);
        return w; } },
      { word: 202, beat: 204, name: 'without us', build(s) {
        const { w, S } = square();
        people(w, crowdAt(48).filter(([x, , z]) => Math.abs(x - 0.15 * (z + 8)) > 1.05 && z < -0.2).map((p, k) => ({ look: crowdLooks[k % crowdLooks.length], at: p, expr: k % 2 ? 'nervous' : 'worried', back: true })));
        const p2 = card(w, POLITICIAN_2, [0, 1.1, -8.4], { pose: 'raise', expr: 'shout' }); p2.behind = true;
        p2.talk(wordsIn(WORDS, s, 202, 207)); p2.motion.rock = 0.05; p2.motion.rockHz = 2;
        p2.swaps([{ t: at(205)(s), pose: 'point' }]);
        w.focus = p2;
        w.cameraFn = shotCam(K([0.75, 1.5, 0.9], [0, 2.3, -8.4], 30), K([0.6, 1.55, 0.1], [0, 2.4, -8.4], 24), { at: 0.2, dur: (s.to - s.from) - 0.3 });
        return w; } },
      { word: 208, beat: 210, name: 'frightened people', build(s) {
        const { w } = square();
        people(w, crowdAt(56).map((p, k) => ({ look: crowdLooks[k % crowdLooks.length], at: p, expr: ['nervous', 'worried', 'sad', 'nervous'][k % 4], pose: k % 5 === 0 ? 'peek' : 'stand' })));
        w.cameraFn = shotCam(K([-3.0, 1.28, 2.9], [0.4, 1.02, -3.5], 48), K([2.8, 1.28, 3.0], [-0.4, 1.02, -3.5], 48), { at: 0.1, dur: (s.to - s.from) - 0.2, ease: 'inOut' });
        return w; } },
      { word: 219, beat: 222, name: 'they turn on you', build(s) {
        const { w } = square();
        const tt = at(220)(s);
        people(w, crowdAt(56).map((p, k) => ({ look: crowdLooks[k % crowdLooks.length], at: p, expr: 'worried', swaps: [{ t: tt + (k % 7) * 0.05, pose: k % 3 ? 'point' : 'raise', expr: k % 2 ? 'shout' : 'angry' }], hop: { t0: tt + 0.2, every: 0.7 + (k % 4) * 0.1, dur: 0.2, h: 0.05 } })));
        const me = card(w, YOU_CROWNED, [0.2, 0, 3.6], { marks: { back: true } });
        w.cameraFn = shotCam(K([0.85, 2.3, 6.0], [0, 1.6, -2], 52), K([0.65, 2.25, 5.6], [0, 1.55, -2], 50), { at: 0.3, dur: (s.to - s.from) - 0.4 });
        return w; } },
      // ===== 9. The decree
      { word: 226, beat: 233, name: 'you walk into the crowd', build(s) {
        const { w } = square();
        const len = s.to - s.from;
        const me = card(w, YOU_CROWNED, [0, 0, 4.2], { pose: 'hold', expr: 'determined' });
        me.hold(mapSheet(), { hand: 'hold', scale: 1 });
        walk(w, me, [[0, [0, 0, 4.2]], [0.3, [0, 0, 4.2]], [len - 0.2, [0, 0, -0.6]]], { pose: 'hold', rest: 'hold' });
        // the crowd parts in front of you, quieting from shouts to surprise
        const pts = []; for (let r = 0; r < 10; r++) for (let c = 0; c < 8; c++) { const k = r * 8 + c, p = [(c - 3.5) * 0.95 + (r % 2) * 0.45 + ((k * 37) % 7 - 3) * 0.04, 0, -5.2 + r * 0.95 + ((k * 13) % 5 - 2) * 0.05]; if (Math.abs(p[0]) > 0.62 && !(p[2] < -1.3 && Math.abs(p[0] - 0.5) < 1.7)) pts.push(p); }
        people(w, pts.map((p, k) => ({ look: crowdLooks[k % crowdLooks.length], at: p, path: (t) => { const youZ = 4.2 - Math.max(0, (t - 0.3) / (len - 0.5)) * 4.8, d = p[2] - youZ, near = Math.max(0, 1 - Math.abs(d) / 1.6) * (Math.abs(p[0]) < 1.3 ? 1 : 0); return [p[0] + Math.sign(p[0] || 1) * 0.28 * near, 0, p[2]]; }, pose: 'point', expr: 'shout', swaps: [{ t: at(229)(s) + (k % 5) * 0.08, pose: 'stand', expr: 'surprised' }] })));
        w.focus = me;
        w.cameraFn = keyedCamera([{ t: 0, ...K([0.5, 1.6, -3.4], [0, 1.15, 4.0], 50) }, { t: len, ...K([0.45, 1.6, -4.0], [0, 1.1, 0], 48), ease: 'linear' }], { drift: [0, 0, 0] });
        return w; } },
      { word: 234, beat: 236, name: 'you offer her an edge', build(s) {
        const { w } = square();
        const pts = crowdAt(56).filter(([x, , z]) => !(Math.abs(x) < 1.6 && z > -3.0 && z < 1.5));
        people(w, pts.map((p, k) => ({ look: crowdLooks[k % crowdLooks.length], at: [p[0] + Math.sign(p[0] || 1) * 0.6, 0, p[2]], expr: 'surprised' })));
        const me = card(w, YOU_CROWNED, [-0.42, 0, -0.6], { pose: 'hold', expr: 'smile', marks: { turn: 0.5 } });
        const ch = card(w, CHILD, [0.45, 0, -0.75], { pose: 'hold', expr: 'surprised', marks: { turn: -0.5 } }); ch.group.scale.setScalar(0.68);
        const cp = cup(); cp.userData.setClear(0); ch.hold(cp, { hand: 'hold', scale: 1.5 });
        me.hold(mapSheet(), { hand: 'hold', scale: 1 });
        w.focus = me;
        w.cameraFn = shotCam(frameShot([me, ch], { size: 'full', yaw: 0.25, x: 0.5 }), frameShot([me, ch], { size: 0.17, yaw: 0.15, x: 0.5 }), { at: 0.2, dur: (s.to - s.from) - 0.3 });
        return w; } },
      { word: 238, beat: 240, name: 'tear it in half', build(s) {
        const { w, S } = square();
        const pts = crowdAt(56).filter(([x, , z]) => !(Math.abs(x) < 1.6 && z > -3.0 && z < 1.5));
        people(w, pts.map((p, k) => ({ look: crowdLooks[k % crowdLooks.length], at: [p[0] + Math.sign(p[0] || 1) * 0.6, 0, p[2]], expr: 'surprised', swaps: [{ t: at(241)(s) + (k % 6) * 0.06, expr: 'happy' }] })));
        const me = card(w, YOU_CROWNED, [-0.42, 0, -0.6], { pose: 'hold', expr: 'determined', marks: { turn: 0.5 } });
        const ch = card(w, CHILD, [0.45, 0, -0.75], { pose: 'hold', expr: 'determined', marks: { turn: -0.5 } }); ch.group.scale.setScalar(0.68);
        // the map between your hands and hers; on "do" it tears in two, the halves pulled apart
        const tex = worldMapTex(), tear = at(240)(s);
        // the map tears along a ragged zig-zag; the halves pull apart, one in your hand, one in hers
        const halves = tornHalves(0.64, 0.32, { seed: 8 }).map((geo) => { const m = new THREE.Mesh(geo, L('#ffffff', { map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.75, side: THREE.DoubleSide })); m.castShadow = true; w.scene.add(m); return m; });
        w.onUpdate((t) => { const k = ramp(t, tear, tear + 0.45); halves.forEach((m, i) => { const sd = i ? 1 : -1; m.position.set(0.03 + sd * 0.2 * k, 0.68 - (i ? 0.06 : 0) * k, -0.4); m.rotation.set(0, sd * 0.35 * k, sd * 0.22 * k); }); });
        // underneath: the glowing map of rivers spreading across the cobbles
        S.glowMap.material.map = riverMapTex(); S.glowMap.material.needsUpdate = true;
        w.onUpdate((t) => { const k = ramp(t, tear + 0.1, tear + 1.6); S.glowMap.visible = k > 0.01; S.glowMap.scale.set(0.3 + 9 * k, 1, 0.3 + 9 * k); S.glowMap.position.set(0, 0.012, -0.7); });
        w.focus = me;
        w.cameraFn = shotCam(frameShot([me, ch], { size: 0.17, yaw: 0.15, x: 0.5 }), K([1.4, 2.6, 2.6], [0, 0.4, -0.8], 52), { at: tear + 0.2, dur: 1.4 });
        return w; } },
      { word: 247, beat: 249, name: 'Watershed Democracy', build(s) {
        const { w, S } = square();
        const pts = crowdAt(56).filter(([x, , z]) => !(Math.abs(x) < 1.6 && z > -3.0 && z < 1.5));
        people(w, pts.map((p, k) => ({ look: crowdLooks[k % crowdLooks.length], at: [p[0] + Math.sign(p[0] || 1) * 0.6, 0, p[2]], expr: k % 3 ? 'happy' : 'surprised', pose: k % 4 ? 'stand' : 'cheer' })));
        card(w, YOU_CROWNED, [-0.42, 0, -0.6], { expr: 'smile' });
        const ch = card(w, CHILD, [0.45, 0, -0.75], { expr: 'happy', pose: 'cheer' }); ch.group.scale.setScalar(0.68);
        S.glowMap.material.map = riverMapTex(); S.glowMap.material.needsUpdate = true; S.glowMap.visible = true; S.glowMap.scale.set(9.3, 1, 9.3); S.glowMap.position.set(0, 0.012, -0.7);
        w.cameraFn = shotCam(K([0, 4.5, 6.5], [0, 0, -1.2], 56), K([0, 13, 9], [0, 0, -1.8], 56), { at: 0.2, dur: (s.to - s.from) - 0.3, ease: 'inOut' });
        return w; } },
    ];
  })(),
  // ===== 10. How it works (the Diorama)
  ...(() => {
    const dio = () => { const w = new World(); buildDiorama(w); return w; };
    const people = (w, list, opts) => { const c = crowd(list, opts); w.scene.add(c.group); w.onUpdate((t, ww) => c.update(t, ww.camera)); return c; };
    const circle = (cx = 0, cz = 0, n = 150, r0 = 3.4, expr = 'smile') => { const out = []; const rings = [[r0, 0.42], [r0 + 0.8, 0.31], [r0 + 1.6, 0.27]]; let k = 0; for (const [r, f] of rings) { const m = Math.round(n * f); ringOf(m, r, [cx, cz], 0, k * 0.3).forEach((p) => out.push({ look: crowdLooks[k++ % crowdLooks.length], at: p, expr })); } return out.slice(0, n); };
    return [
      { word: 251, beat: 254, trans: 'dip-white', name: 'a circle of 150', build(s) {
        const w = dio(); people(w, circle());
        const ring = lightRing(6.2); w.scene.add(ring); w.onUpdate((t) => ring.userData.set(ramp(t, at(254)(s), at(254)(s) + 0.6)));
        w.cameraFn = shotCam(K([0, 16, 15], [0, 0, 0], 52), K([0, 6.5, 10.5], [0, 0.6, 0], 52), { at: 0.1, dur: (s.to - s.from) - 0.2, ease: 'inOut' });
        return w; } },
      { word: 259, beat: 262, name: 'know every name', build(s) {
        const w = dio(); people(w, circle().map((p, k) => ({ ...p, expr: k % 3 ? 'smile' : 'happy', pose: k % 4 === 1 ? 'wave' : 'stand' })));
        const ring = lightRing(6.2); ring.userData.set(1); w.scene.add(ring);
        w.cameraFn = shotCam(K([-0.2, 1.5, 0.5], [-2.5, 1.22, -2.4], 48), K([0.2, 1.5, 0.5], [2.5, 1.22, -2.4], 48), { at: 0.1, dur: (s.to - s.from) - 0.2, orbit: false, ease: 'inOut' });
        return w; } },
      { word: 265, beat: 269, name: 'a man and a woman', build(s) {
        const w = dio(); people(w, circle());
        const ring = lightRing(6.2); ring.userData.set(1); w.scene.add(ring);
        const pf = platform(1.1, 0.45); w.scene.add(pf);
        const man = card(w, crowdLooks[0], [-0.45, 0, 3.4], { expr: 'smile' }), woman = card(w, { ...crowdLooks[3], id: 'woman', outfit: 'dress', body: '#c8553d', hair: 'long', hairColor: '#4a2a1a' }, [0.45, 0, 3.4], { expr: 'smile' });
        const t0 = at(269)(s);
        for (const [c, x] of [[man, -0.38], [woman, 0.38]]) { walk(w, c, [[0, [x, 0, 3.4]], [t0, [x, 0, 3.4]], [t0 + 0.95, [x, 0, 1.4]], [t0 + 1.1, [x, 0.5, 1.28]], [t0 + 1.22, [x, 0.45, 1.0]], [t0 + 1.45, [x, 0.45, 0.25]]], { rest: 'stand' }); }
        const spots = [lightRing(0.6, '#ffe39a'), lightRing(0.6, '#ffe39a')]; spots.forEach((r) => w.scene.add(r));
        w.onUpdate((t) => { spots.forEach((r, i) => { const c = i ? woman : man; r.position.set(c.group.position.x, c.group.position.y + 0.02, c.group.position.z); r.userData.set(ramp(t, t0 - 0.3, t0)); }); });
        w.focus = man;
        w.cameraFn = shotCam(K([0.3, 1.6, -2.7], [0, 1.15, 2.0], 50), K([0.2, 1.75, -2.9], [0, 1.5, 1.0], 48), { at: t0, dur: 1.3 });
        return w; } },
      { word: 276, beat: 280, name: 'a council of 150', build(s) {
        const w = dio();
        const council = []; ringOf(75, 8.4, [0, 0]).forEach((p, k) => { council.push({ look: crowdLooks[(k * 2) % crowdLooks.length], at: p, expr: 'smile' }); const a = Math.atan2(p[2], p[0]); council.push({ look: crowdLooks[(k * 2 + 1) % crowdLooks.length], at: [p[0] + Math.cos(a + Math.PI / 2) * 0.32, 0, p[2] + Math.sin(a + Math.PI / 2) * 0.32], expr: 'smile' }); });
        people(w, council);
        const ring = lightRing(9.6); ring.userData.set(1); w.scene.add(ring);
        const pf = platform(1.4, 1.0); w.scene.add(pf);
        const a = card(w, crowdLooks[5], [-0.4, 0, 6.6], { expr: 'happy' }), b = card(w, { ...crowdLooks[8], id: 'woman2', outfit: 'dress', body: '#2f7f6f', hair: 'bun' }, [0.4, 0, 6.6], { expr: 'happy' });
        const t0 = at(285)(s), up = (t) => 0.1 + 0.9 * ramp(t, t0 - 0.2, t0 + 0.9);
        // they walk onto the low platform, which then rises with them standing on it
        for (const [c, x] of [[a, -0.38], [b, 0.38]]) walk(w, c, [[0, [x, 0, 6.6]], [0.6, [x, 0, 6.6]], [2.45, [x, 0, 1.6]], [2.56, [x, 0.14, 1.5]], [2.8, [x, 0.1, 0.4]]], { rest: 'stand' });
        w.onUpdate((t) => { const h = up(t); pf.scale.set(1, h, 1); if (t > 2.8) for (const c of [a, b]) c.group.position.y = h; if (t > t0 + 0.9) for (const c of [a, b]) c.base.pose = 'cheer'; });
        const len = s.to - s.from;
        w.cameraFn = shotCam(K([0.2, 2.6, -4.6], [0, 1.0, 3.0], 52), K([0, 23, -20], [0, 0, 1.0], 56), { at: 2.3, dur: len - 2.4, ease: 'inOut' });
        return w; } },
      { word: 291, beat: 293, name: 'elections end', build(s) {
        const w = dio();
        const boxes = [-0.85, 0, 0.85].map((x, k) => { const b = ballotBox(); b.position.set(x, 0, k === 1 ? -0.25 : 0); w.scene.add(b); return b; });
        people(w, [-1.28, -0.43, 0.43, 1.28].map((x, k) => ({ look: crowdLooks[k + 2], at: [x, 0, -1.1], expr: 'surprised' })));
        w.onUpdate((t) => boxes.forEach((b, k) => b.userData.vanish(ramp(t, at(293)(s) + k * 0.1, at(293)(s) + k * 0.1 + 0.3))));
        w.cameraFn = shotCam(K([0, 1.9, 6.4], [0, 0.95, 0], 52), K([0, 1.8, 5.6], [0, 0.95, 0], 50), { at: 0.2, dur: (s.to - s.from) - 0.3 });
        return w; } },
      { word: 295, beat: 299, name: 'lottery, ninety days', build(s) {
        const w = dio();
        const drum = lotteryDrum(); drum.position.set(-0.45, 0, 0.1); w.scene.add(drum);
        const cal = calendar(at(300)(s) - 0.3, at(302)(s) + 0.3); cal.position.set(0.85, 0, -0.35); cal.rotation.y = -0.25; w.scene.add(cal);
        const turner = card(w, crowdLooks[6], [-1.05, 0, -0.55], { pose: 'push', expr: 'happy', marks: { turn: 0.5 } });
        w.onUpdate((t) => { drum.userData.spin(t, 1.3); cal.userData.update(t); });
        w.cameraFn = shotCam(K([-1.2, 1.55, 5.8], [-0.1, 1.0, 0], 52), K([0.9, 1.5, 5.6], [-0.1, 1.0, 0], 50), { at: 0.1, dur: (s.to - s.from) - 0.2, orbit: true });
        return w; } },
      { word: 303, beat: 307, name: 'new faces', build(s) {
        const w = dio();
        const pf = platform(2.4, 0.45); pf.scale.set(1, 1, 0.5); w.scene.add(pf);
        const seats = [-0.9, 0, 0.9];
        // each seat's sitter rotates out (shrinks away) and a new face pops in: nobody keeps the seat
        seats.forEach((x, k) => {
          const old = card(w, crowdLooks[(k * 3 + 1) % crowdLooks.length], [x, 0.45, -0.15], { pose: 'stand', expr: 'smile' });
          const nu = card(w, crowdLooks[(k * 3 + 8) % crowdLooks.length], [x, 0.45, -0.15], { pose: 'stand', expr: 'happy' });
          const tk = 0.55 + k * 0.32;
          w.onUpdate((t) => { const o = 1 - ramp(t, tk, tk + 0.18), u = ramp(t, tk + 0.16, tk + 0.38); old.group.scale.setScalar(Math.max(0.001, o)); nu.group.scale.setScalar(Math.max(0.001, u * (1 + 0.25 * Math.sin(u * Math.PI)))); });
        });
        w.cameraFn = shotCam(K([0, 1.85, 5.0], [0, 1.2, -0.3], 54), K([0, 1.8, 4.5], [0, 1.2, -0.3], 54), { at: 0.2, dur: (s.to - s.from) - 0.3 });
        return w; } },
      { word: 309, beat: 313, name: 'no mafia', build(s) {
        const w = dio();
        const pf = platform(2.4, 0.45); pf.scale.set(1, 1, 0.5); w.scene.add(pf);
        card(w, crowdLooks[8], [-0.9, 0.45, -0.15], { pose: 'stand', expr: 'smile' }); card(w, crowdLooks[7], [0.9, 0.45, -0.15], { pose: 'stand', expr: 'smile' });
        const MAFIA = { style: 'detailed', id: 'mafia', outfit: 'suit', body: '#22222a', pattern: ['pinstripe'], tie: '#c8102e', hat: 'tophat', hatColor: '#1a1a1e', hatBand: '#c8102e', glasses: 'square', glassesColor: '#111', beard: 'mustache', legs: '#1a1a1e' };
        const m = card(w, MAFIA, [0.62, 0.45, 0.25], { pose: 'walk', expr: 'sly' });
        const tSpin = at(313)(s);
        // he walks in from the right, steps up onto the platform, turns to sit in the empty middle seat
        walk(w, m, [[0, [0.62, 0.45, 0.25]], [Math.max(0.3, tSpin - 0.45), [0, 0.45, -0.15]]], { rest: 'hips' });
        m.swaps([{ t: tSpin - 0.35, pose: 'hips' }, { t: tSpin, pose: 'stunned', expr: 'stunned' }]);
        w.onUpdate((t) => { if (t > tSpin) { const u = t - tSpin; m.group.position.set(-u * 5, 0.45 + u * 1.2 - 3 * u * u, -0.15 + u * 2); m.pivot.rotation.z = u * 14; } else m.pivot.rotation.z = 0; });
        w.cameraFn = shotCam(K([0, 1.85, 5.2], [0, 1.2, -0.2], 54), K([0, 1.8, 4.6], [0, 1.2, -0.2], 52), { at: tSpin - 0.15, dur: 0.35, ease: 'snap' });
        return w; } },
      { word: 314, beat: 319, name: 'six levels', build(s) {
        const w = dio();
        const np = pyramid(6, 4.2, 0.42); np.position.set(-2.6, 0, 0); w.scene.add(np);
        const pts = [[-2.6, 0.06, 2.6], [-2.6, 0.42, 1.9]]; for (let i = 0; i < 6; i++) { const [x, y, z] = np.userData.stepTop(i); pts.push([-2.6 + x, y + 0.03, z + (1.7 - i * 0.32)]); }
        const line = climbLine(pts); w.scene.add(line);
        const person = card(w, crowdLooks[9], [-2.6, 0, 2.8], { expr: 'happy' });
        // the old pyramid: tiers of politicians standing on stone steps, which collapse
        const op = pyramid(5, 3.8, 0.5, { old: true }); op.position.set(2.8, 0, -0.4); w.scene.add(op);
        const pols = []; for (let i = 0; i < 5; i++) { const wd = 3.8 * (1 - i / 5.6) - 0.6, n = Math.max(1, 5 - i); for (let k = 0; k < n; k++) pols.push({ look: POLITICIAN, at: [2.8 - wd / 2 + (n === 1 ? wd / 2 : (k * wd) / (n - 1)), (i + 1) * 0.5, -0.4 + 1.6 - i * 0.36], expr: 'smug', scale: 0.55 }); }
        const oc = people(w, pols, { shadows: true });
        const tc = at(323)(s);
        const cr = crumble({ target: op, t0: tc, n: 140, size: 0.14, color: '#5a5260' }); w.scene.add(cr);
        w.onUpdate((t) => { line.userData.grow(ramp(t, at(315)(s), at(321)(s))); oc.group.visible = t < tc + 0.05; cr.userData.update(t, w.camera); });
        const len = s.to - s.from;
        w.cameraFn = keyedCamera([{ t: 0, ...K([-2.3, 2.5, 8.6], [-2.6, 1.35, 0], 52) }, { t: at(319)(s), ...K([-2.2, 2.4, 8.1], [-2.6, 1.4, 0], 52), ease: 'linear' }, { t: tc - 0.05, ...K([2.6, 2.5, 8.0], [2.8, 1.45, -0.4], 52), ease: 'inOut' }, { t: len, ...K([2.6, 2.45, 7.6], [2.8, 1.4, -0.4], 52), ease: 'linear' }], { wobble: 0.08 });
        return w; } },
      { word: 324, beat: 330, name: 'small groups', build(s) {
        const w = dio();
        const groups = [[-5, -3], [0, -4], [5, -3], [-6, 2.5], [0, 1.5], [6, 2.5], [-3, 7], [3, 7]];
        groups.forEach(([cx, cz], g) => { people(w, ringOf(16, 1.3, [cx, cz]).map((p, k) => ({ look: crowdLooks[(g * 5 + k) % crowdLooks.length], at: p, expr: 'smile', scale: 0.85 }))); const r = lightRing(1.7); r.position.set(cx, 0, cz); r.userData.set(1); w.scene.add(r); });
        w.cameraFn = shotCam(K([0, 22, 6], [0, 0, 1.5], 56), K([0, 15, 4], [0, 0, 1.0], 56), { at: 0.2, dur: (s.to - s.from) - 0.3, ease: 'inOut' });
        return w; } },
      { word: 333, beat: 338, name: 'who know their face', build(s) {
        const w = dio();
        const a = card(w, crowdLooks[4], [-0.4, 0, 0], { expr: 'happy', pose: 'wave', marks: { turn: 0.6 } }), b = card(w, { ...crowdLooks[11], id: 'woman3', outfit: 'dress', body: '#8c5a9e', hair: 'ponytail' }, [0.4, 0, -0.05], { expr: 'smile', marks: { turn: -0.6 } });
        b.swaps([{ t: at(338)(s), expr: 'happy', pose: 'wave' }]);
        people(w, ringOf(16, 1.6, [0, 0]).filter(([, , z]) => z < -0.2).map((p, k) => ({ look: crowdLooks[k % crowdLooks.length], at: p, expr: 'smile' })));
        w.focus = a;
        w.cameraFn = shotCam(frameShot([a, b], { size: 'medium', yaw: 0, x: 0.5 }), frameShot([a, b], { size: 0.25, yaw: 0.1, x: 0.5 }), { at: 0.2, dur: (s.to - s.from) - 0.3 });
        return w; } },
    ];
  })(),
  // ===== 11. The payoff
  { word: 341, beat: 342, trans: 'dip-white', name: 'the wetland blooms', build(s) {
    const { w, V } = valley({ clear: 0.2, wetland: 0 });
    const len = s.to - s.from, tz = TOWN.z;
    const [vx, vy, vz] = V.pipe.valveAt.toArray();
    // one neighbour turns the valve wheel from beside the pipe (clear of it); two stand back watching
    const ns = [[0, 1.05, 'push'], [-1.05, 1.6, 'stand'], [1.05, 1.5, 'stand']]   // the open side of the pipe, clear of the tanks
     .map(([dx, dz, pose], k) => card(w, crowdLooks[k + 3], [vx + dx, heightAt(vx + dx, vz + dz), vz + dz], { pose, expr: 'determined' }));
    ns.forEach((c) => { c.maxTilt = 0.12; });
    w.onUpdate((t) => { V.wetland.bloom(ramp(t, 0.2, len)); V.river.setClear(ramp(t, 0.3, len - 0.3) * 0.8 + 0.2); V.pipe.setFlow(1 - ramp(t, at(345)(s), at(345)(s) + 0.6)); V.pipe.valve.rotation.y = -ramp(t, 0.2, at(345)(s) + 0.4) * 6; V.pipe.setSmoke(t < at(345)(s) ? 1 : 0); });
    w.cameraFn = shotCam(K([riverX(tz) + 30, 26, tz + 26], [riverX(tz), 0, tz - 6], 58), K([riverX(tz) + 16, 9, tz + 15], [riverX(tz), 0.4, tz - 2], 56), { at: 0.1, dur: len - 0.2, ease: 'inOut' });
    return w; } },
  { word: 349, beat: 353, name: 'clear water', build(s) {
    const { w, V } = valley({ clear: 1, wetland: 1, factoryOn: false });
    const c = card(w, CHILD, V.childAt, { pose: 'hold', expr: 'happy' }); c.group.scale.setScalar(0.68);
    const cp = cup(); cp.userData.setClear(1); c.hold(cp, { hand: 'hold', scale: 1.5 });
    V.floating({ t0: 0, z0: TOWN.z - 7, v: 1.5 });
    const [x, y, z] = V.childAt;
    w.focus = c;
    w.cameraFn = shotCam(K([x + 2.6, y + 0.95, z + 2.8], [x - 0.8, y + 0.6, z - 0.6], 50), K([x + 2.2, y + 0.9, z + 2.3], [x - 0.6, y + 0.62, z - 0.5], 46), { at: 0.1, dur: (s.to - s.from) - 0.2 });
    unblock(w, V.wetland.groups, c, s.to - s.from, { near: 0.9, width: 2 });
    return w; } },
  // ===== 12. Cliffhanger
  { word: 357, beat: 357, trans: 'whip-right', name: 'turned to stone', build(s) {
    const { w, h, hs } = hall({ you: null, glow: 1 });
    const p = hs[0], t0 = 0.72;
    // after the whip settles: grey creeps over him, he cracks, then breaks apart along his own outline
    p.base.expr = 'surprised'; p.pop = 0; p.swaps([{ t: 0.22, marks: { stone: 0.35 }, expr: 'stunned' }, { t: 0.36, marks: { stone: 0.7 } }, { t: 0.5, marks: { stone: 1 } }]);
    const c1 = crumble({ target: p, t0, n: 150, size: 0.05, dustColor: '#6f6a62' });   // only his body turns to stone, cracks and falls
    w.scene.add(c1); w.onUpdate((t, ww) => c1.userData.update(t, ww.camera));
    hs[1].base.expr = 'sly';
    w.focus = hs[0];
    w.cameraFn = shotCam(K([1.0, 1.75, -0.6], [-1.4, 1.1, -3.2], 50), K([0.9, 1.7, -1.0], [-1.4, 1.1, -3.2], 48), { at: 0.1, dur: (s.to - s.from) - 0.2, shake: [{ t: t0, amp: 0.6, dur: 0.5 }] });
    return w; } },
  { word: 358, beat: 362, name: 'the banker', build(s) {
    const { w, h, hs } = hall({ you: null });
    hs[0].group.visible = false;
    const b = hs[1]; b.base.pose = 'restRaise'; b.base.expr = 'sly';
    b.talk(wordsIn(WORDS, s, 358, 364));
    const cn = coin(); b.hold(cn, { hand: 'restRaise', side: 'R', fists: false });
    const base = cn.position.clone();
    w.onUpdate((t) => { const u = (t * 1.6) % 1; cn.position.set(base.x + (u - 0.5) * 0.1, base.y + 0.02 * Math.sin(u * Math.PI), base.z); cn.userData.disc.rotation.z = -t * 9; });
    w.onUpdate((t) => { const k = ramp(t, 0.0, 0.4); b.group.position.set(1.25 - 0.06 * k, 0, SEATS[1].z); b.motion.lean = 0.07 * k; });
    w.focus = b;
    w.cameraFn = shotCam(frameShot([b], { size: 0.2, yaw: -0.7, height: 1.2, fov: 44, headAt: 0.46 }), frameShot([b], { size: 0.23, yaw: -0.62, height: 1.22, fov: 40, headAt: 0.45 }), { at: 0.15, dur: (s.to - s.from) - 0.2 });
    unblock(w, h.candles, b, s.to - s.from + 0.3);
    return w; } },
  { word: 365, beat: 367, name: 'six days left', build(s) {
    const { w, h, hs } = hall({ you: null, glow: 1 });
    hs[0].group.visible = false;
    hs.forEach((c, i) => { if (i) { c.base.expr = 'unimpressed'; c.eyeGlow = 1.3; } });
    const tg = at(366)(s);
    w.onUpdate((t) => h.throne.userData.setGlow(1 + 0.18 * ramp(t, tg, tg + 0.6) + 0.25 * Math.max(0, 1 - Math.abs(t - tg - 0.3) / 0.3)));
    w.focus = h.throne;
    w.cameraFn = shotCam(K([0, 2.05, 4.0], [0, 1.6, -10], 52), K([0, 2.1, 3.1], [0, 1.95, -12], 50), { at: 0.1, dur: (s.to - s.from) - 0.2 });
    return w; } },
], { tail: 0.45 });

// the end card: the clear river at sunset, after the voice
const END = 4.2, endFrom = SHOTS[SHOTS.length - 1].to;
SHOTS.push({ from: endFrom, to: +(endFrom + END).toFixed(3), trans: 'dissolve', name: 'end card', build() {
  // a calm, bright river: clear water winding through green hills past the wetland, no factory, a slow glide downstream
  const { w, V } = valley({ clear: 1, wetland: 1, factoryOn: false, border: false });
  V.factory.visible = false; V.bankReeds.visible = false;
  const tz = TOWN.z;
  const A = [riverX(tz + 4) + 2, 14, tz + 4], B = [riverX(tz - 2) + 1.5, 12.5, tz - 2];
  aimSun(V.sun, A, [riverX(tz - 30), 0, tz - 30], { az: 2.0, el: 0.8 });
  w.cameraFn = shotCam(K(A, [riverX(tz - 30), 0.2, tz - 30], 54), K(B, [riverX(tz - 34), 0.2, tz - 34], 54), { at: 0, dur: END, ease: 'linear' });
  unblock(w, V.wetland.groups, [riverX(tz - 6), 0.5, tz - 6], END, { near: 0.5, width: 2 });
  return w; } });

// ---------------------------------------------------------------- on-screen text
const D1 = 24 * 3600;
function hud(x, t) {
  let any = false;
  // the opening clock: fades in and starts counting down
  if (t < T(19) - 0.1) any = drawClock(x, { time: hms(D1 - Math.max(0, t - 0.6)), alpha: ramp(t, 0.4, 1.2), t }) || any;
  // the seven questions: 16:51:27
  if (t >= T(106) - 0.1 && t < T(121) - 0.1) any = drawClock(x, { time: hms(16 * 3600 + 51 * 60 + 27 - (t - T(106))), alpha: ramp(t, T(106), T(106) + 0.4), t }) || any;
  // the fear campaign: the clock stutters at 07:18:52, headlines flash
  if (t >= T(191) - 0.1 && t < T(202) - 0.1) {
    const g = 0.35 + 0.65 * Math.max(0, Math.sin(t * 7)) ** 4;
    any = drawClock(x, { time: hms(7 * 3600 + 18 * 60 + 52 - Math.floor((t - T(191)) * (Math.sin(t * 3) > 0 ? 1 : 0))), glitch: g, t }) || any;
      }
  // the decree: 00:08:41, red, ticking
  if (t >= T(226) - 0.1 && t < T(247) - 0.1) any = drawClock(x, { time: hms(8 * 60 + 41 - (t - T(226))), red: true, alpha: ramp(t, T(226), T(226) + 0.3), scale: 1 + 0.04 * Math.max(0, Math.sin((t - T(226)) * Math.PI * 2)) ** 8, t }) || any;
  // Watershed Democracy
  if (t >= T(249) - 0.1 && t < T(251) - 0.1) any = drawCounter(x, 'WATERSHED', 'DEMOCRACY', { y: 470, alpha: ramp(t, T(249) - 0.1, T(249) + 0.2), pop: 0.9 + 0.1 * ramp(t, T(249) - 0.1, T(249) + 0.25) }) || any;
  // six levels: the counter climbs with the line
  if (t >= T(314) - 0.1 && t < T(324) - 0.1) {
    const steps = [[315, '150'], [317, '11,250'], [319, '843,750'], [320, '63 MILLION'], [321, '4.7 BILLION'], [323, 'EVERYONE']];
    let cur = null; for (const [i, v] of steps) if (t >= T(i) - 0.05) cur = [i, v];
    if (cur) any = drawCounter(x, cur[1], cur[1] === 'EVERYONE' ? 'ON EARTH' : 'PEOPLE REACHED', { y: 330, pop: 1 + 0.12 * Math.max(0, 1 - (t - T(cur[0])) / 0.18) }) || any;
  }
  // the day ends: 00:00:00 and the checkmark
  if (t >= T(357) + 0.35 && t < endFrom) { any = drawClock(x, { time: '00:00:00', alpha: ramp(t, T(357) + 0.35, T(357) + 0.6), t }) || any; any = drawCheck(x, { cy: 1575, r: 80, k: ramp(t, T(357) + 0.8, T(357) + 1.3) * (1 - ramp(t, T(365) - 0.2, T(365) + 0.2)) }) || any; }
  if (t >= endFrom + 0.3) any = drawEndCard(x, { alpha: ramp(t, endFrom + 0.3, endFrom + 1.0) }) || any;
  return any;
}

export default film({
  words: WORDS,
  emphasize: [12, 41, 55, 81, 87, 117, 118, 119, 120, 137, 143, 150, 201, 233, 249, 250, 254, 299, 313, 323, 340, 342, 364, 367],
  hud: (x, t) => hud(x, t),
  shots: SHOTS.map((s) => ({ ...s, build: () => s.build(s) })),
});
