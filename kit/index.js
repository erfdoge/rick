// 3D cutout kit entry (imported by scenes as `cutout`): the whole public API, plus film() and captions(),
// the pieces a chapter's scene.js is built from. A scene module's default export is the factory film() returns:
//   async (canvas, { width, height, fps, blur, probe }) => ({ render(t), timing(), probeFrame() })
import * as THREE from 'three';
import { createCore, disposeWorld, focusDistance, FPS, framing, H, W, World } from './core.js';
import { setLook } from './light.js';

export * from './camera.js';
export * from './caption.js';
export * from './card.js';
export * from './core.js';
export * from './crowd.js';
export * from './figure.js';
export * from './geom.js';
export * from './fx.js';
export * from './light.js';
export * from './ground.js';
export * from './model.js';
export * from './palette.js';
export * from './props.js';
export * from './sets.js';
export * from './site.js';
export * from './sky.js';
export * from './textures.js';

/** How many built shot worlds stay in memory; older ones are disposed (geometries, materials, shadow maps). */
export const KEEP_WORLDS = 3;
// Caption groups: an article or a quick short word joins the next word, a quick particle or object pronoun joins the
// one before ("the roar", "a giant", "squeaks it"); at most 3 words and 16 letters, never across punctuation.
const ARTICLES = new Set(['a', 'an', 'the', 'every', 'each', 'his', 'her', 'their', 'my', 'your', 'our', 'its', 'this', 'these', 'those', 'some', 'no']);
const FWD_SHORT = new Set(['he', 'she', 'they', 'we', 'i', 'you', 'at', 'to', 'of', 'on', 'into', 'for', 'by', 'from', 'in', 'as', 'is']);
const BACK_PARTICLES = new Set(['in', 'out', 'up', 'down', 'off', 'on']);
const BACK_OBJECTS = new Set(['them', 'him', 'me', 'us', 'it']);
const CAPTION_SYNC = -0.08, CAPTION_TAIL = 0.4;

/** Groups word indices into captions (see above). `words`: [{ w, start, end }] sorted by start. */
export function captionGroups(words, { maxWords = 3, maxChars = 16, minDur = 0.12 } = {}) {
  const norm = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, ''), endsPunct = (w) => /[.,!?;:]["”’)]*$/.test(w);
  const text = (g) => g.map((k) => words[k].w).join(' ');
  const groups = [];
  let pending = [];
  words.forEach((x, i) => {
    const n = norm(x.w), dur = (Number.isFinite(x.end) ? x.end : x.start + 0.3) - x.start, cur = [...pending, i];
    const prev = groups[groups.length - 1];
    if (!pending.length && prev && ((BACK_PARTICLES.has(n) && dur < 0.15) || (BACK_OBJECTS.has(n) && dur < 0.35))
      && prev.length < maxWords && !endsPunct(text(prev)) && text(prev).length + 1 + x.w.length <= maxChars) { prev.push(i); return; }
    const forward = !endsPunct(x.w) && (ARTICLES.has(n) || (FWD_SHORT.has(n) && dur < 0.2) || dur < minDur);
    if (forward && cur.length < maxWords && text(cur).length < maxChars && i + 1 < words.length) { pending = cur; return; }
    groups.push(cur); pending = [];
  });
  if (pending.length) groups.push(pending);
  return groups;
}

/**
 * Captions from the chapter's word list (words.json: [{ i, w, start, end }] or { words: [...] }, seconds from the
 * chapter's start). Short words ride with their neighbour (captionGroups), lowercase, punctuation kept. Each caption
 * shows from its first word's start − 0.08 s until the next caption, the last one until 0.4 s after its word ends.
 * Returns caption(t) → text; caption.at(t) → { text, age, emph } (seconds since it appeared, and which of its words are
 * emphasised: numbers, plus the word indices in `emphasize`).
 */
export function captions(words, { sync = CAPTION_SYNC, emphasize = [] } = {}) {
  const list = (Array.isArray(words) ? words : words?.words || [])
    .filter((w) => w && typeof w.w === 'string' && w.w.trim() && Number.isFinite(w.start))
    .slice().sort((a, b) => a.start - b.start);
  const strong = new Set(emphasize);
  const caps = captionGroups(list).map((g) => ({ text: g.map((k) => list[k].w.trim()).join(' ').toLowerCase(), on: list[g[0]].start + sync,
    emph: g.map((k, j) => (/\d/.test(list[k].w) || strong.has(list[k].i ?? k) ? j : -1)).filter((j) => j >= 0) }));
  const last = list[list.length - 1], off = last ? (Number.isFinite(last.end) ? last.end : last.start + 0.5) + CAPTION_TAIL : 0;
  const find = (t) => {
    let lo = 0, hi = caps.length - 1, k = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (caps[m].on <= t) { k = m; lo = m + 1; } else hi = m - 1; }
    return k < 0 || (k === caps.length - 1 && t >= off) ? null : caps[k];
  };
  const fn = (t) => find(t)?.text ?? '';
  fn.at = (t) => { const c = find(t); return c ? { text: c.text, age: t - c.on, emph: c.emph } : { text: '', age: 9, emph: [] }; };
  return fn;
}

function checkShots(shots) {
  if (!Array.isArray(shots) || !shots.length) throw new Error('film(): shots must be a non-empty list of { from, to, build }');
  shots.forEach((s, i) => {
    const n = `film(): shot ${i + 1}`;
    if (!s || typeof s.build !== 'function') throw new Error(`${n} has no build() function`);
    if (!Number.isFinite(s.from) || !Number.isFinite(s.to) || !(s.to > s.from)) throw new Error(`${n} needs numbers from < to (got ${s.from}…${s.to})`);
    const want = i ? shots[i - 1].to : 0;
    if (Math.abs(s.from - want) > 1e-3) throw new Error(`${n} starts at ${s.from}, expected ${want} (shots must be in order with no gaps, from 0)`);
  });
}

/**
 * Shots that cut on story words: list = [{ word, build, beat?, trans?, size?, name?, caption? }] where `word` is the index
 * in `words` the shot starts on and `beat` the index of the word the shot is about (the board shows that moment). Each cut
 * lands `lead` s before its word starts; the first shot starts at 0 and the last ends `tail` s after the last word.
 * Swapping in a new voice (new word times) re-times every cut by itself.
 */
export function onWords(words, list, { lead = 0.08, tail = 0.5 } = {}) {
  const ws = (Array.isArray(words) ? words : words?.words || []).slice().sort((a, b) => a.start - b.start);
  const end = ws[ws.length - 1].end + tail;
  const from = list.map((s, k) => (k === 0 ? 0 : Math.max(0, ws[s.word].start - lead)));
  return list.map((s, k) => ({ ...s, from: +from[k].toFixed(3), to: +(k + 1 < list.length ? from[k + 1] : end).toFixed(3),
    ...(Number.isInteger(s.beat) ? { beat: +(ws[s.beat].start - from[k]).toFixed(3), beatWord: s.beat } : {}) }));
}
/** Shot-local seconds when word `i` starts, for a shot from `onWords` (face swaps and props on their words). */
export const wordAt = (words, shot, i) => +(((Array.isArray(words) ? words : words.words)[i].start - shot.from).toFixed(3));
/** Shot-local [start, end] of words i0..i1 (inclusive): what card.talk() takes, so a mouth moves on the voice's words. */
export const wordsIn = (words, shot, i0, i1) => (Array.isArray(words) ? words : words.words).slice(i0, i1 + 1).map((w) => [+(w.start - shot.from).toFixed(3), +(w.end - shot.from).toFixed(3)]);

/**
 * Framing audit over a film's shots (sampled every `step` s): framing() problems, plus 'early-move' when the camera
 * turns more than 4° or travels more than 0.25 m in the first 0.4 s after a cut (a cut must land on a settled frame).
 * A shot marked `size: 'wide'` may have small heads. Returns [{ shot, t, name, issue }].
 */
export function auditShots(shots, worldFor, { step = 0.2 } = {}) {
  const out = [];
  shots.forEach((s, i) => {
    const w = worldFor(i), len = s.to - s.from;
    let people = 0, samples = 0;
    for (let u = 0.02; u < len; u += step) {
      w.update(u); samples++;
      for (const p of framing(w)) {
        if (p.issue === 'no-person') { people--; continue; }
        if (!(p.issue === 'small' && s.size === 'wide')) out.push({ shot: i + 1, t: +(s.from + u).toFixed(2), name: p.name, issue: p.issue, ...(p.detail ? { detail: p.detail } : {}) });
      }
    }
    if (samples && -people === samples) out.push({ shot: i + 1, t: +s.from.toFixed(2), name: '*', issue: 'no-person' });
    if (i > 0 && len > 0.5) {
      w.update(0); const p0 = w.camera.position.clone(), d0 = w.camera.getWorldDirection(new THREE.Vector3());
      w.update(0.4); const p1 = w.camera.position.clone(), d1 = w.camera.getWorldDirection(new THREE.Vector3());
      const deg = (d0.angleTo(d1) * 180) / Math.PI, m = p0.distanceTo(p1);
      if (deg > 4 || m > 0.25) out.push({ shot: i + 1, t: +s.from.toFixed(2), name: '*', issue: 'early-move', detail: `${deg.toFixed(1)}°, ${m.toFixed(2)} m` });
    }
  });
  return out;
}

/**
 * Keep the lens clear (fix round 3): ground dressing (rocks, tufts, planks, anything with userData.dressing) within
 * `r` m of where the camera goes during the shot is removed, so nothing smears or blurs across the near frame.
 * film() runs it on every shot after build(); a shot that wants a deliberate foreground frame sets userData.keep.
 */
export function clearLens(world, len, { r = 2.5, step = 0.25 } = {}) {
  const path = [];
  world.scene.updateMatrixWorld();
  for (let u = 0; u <= len + 1e-6; u += step) { world.update(Math.min(u, len)); path.push(world.camera.getWorldPosition(new THREE.Vector3())); }
  const near = (p, pad = 0) => path.some((c) => c.distanceTo(p) < r + pad);
  const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  world.scene.traverse((o) => {
    if (!(o.userData.dressing || /^fg-/.test(o.name)) || o.userData.keep) return;
    if (o.isInstancedMesh) {
      let hit = false;
      for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, m4); v.setFromMatrixPosition(m4).applyMatrix4(o.matrixWorld); if (near(v, 0.4)) { o.setMatrixAt(k, zero); hit = true; } }
      if (hit) { o.instanceMatrix.needsUpdate = true; o.computeBoundingSphere?.(); }
    } else if (o.isMesh && o.name !== 'fg-tracks') {
      o.geometry.computeBoundingSphere(); v.copy(o.geometry.boundingSphere.center).applyMatrix4(o.matrixWorld);
      if (near(v, o.geometry.boundingSphere.radius)) o.visible = false;
    }
  });
}

// ---------------------------------------------------------------- transitions
/** Default length (s) of each transition, centred on the cut. */
export const TRANSITIONS = { cut: 0, whip: 0.34, push: 0.4, pull: 0.4, dissolve: 0.5, dip: 0.5 };
/**
 * A shot's way in, from the shot before: 'cut' (default), 'whip' / 'whip-left' / 'whip-right' / 'whip-up' / 'whip-down'
 * (a fast pan that blurs out of the last shot and into this one), 'push' (fly forward through the cut), 'pull' (fly
 * back through it), 'dissolve', 'dip' / 'dip-white' / 'dip-black' (through a flash of colour). Or { type, dir, dur, color }.
 */
export function parseTrans(tr) {
  if (!tr || tr === 'cut') return null;
  const o = typeof tr === 'string' ? (() => { const [type, dir] = tr.split('-'); return { type, dir }; })() : { ...tr };
  if (!(o.type in TRANSITIONS)) throw new Error(`unknown transition '${o.type}' (use ${Object.keys(TRANSITIONS).join(', ')})`);
  if (o.type === 'cut') return null;
  o.dur = o.dur ?? TRANSITIONS[o.type];
  if (o.type === 'whip') o.dir = o.dir || 'left';
  if (o.type === 'dip') o.color = o.color || (o.dir === 'black' ? [0, 0, 0] : [1, 1, 1]);
  return o;
}
const TAU = Math.PI * 2;
const swell = (p) => p - Math.sin(TAU * p) / TAU;                  // 0→1 with speed 0 at both ends, fastest at the cut
const swellV = (p) => 1 - Math.cos(TAU * p);                       // its speed (peak 2)
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const _up = new THREE.Vector3(0, 1, 0), _fwd = new THREE.Vector3();
const WHIP_ANGLE = 0.62, MOVE_SHARE = 0.55, BAND = 0.09;

/**
 * Camera offsets and the finish-pass blur for a transition at progress p (0..1 across its window). side 'A' = the shot
 * being left, 'B' = the shot arriving. Returns (t, camera) => … to set as world.camMod, given progress of shot-local t.
 */
function transCam(tr, side, progressOf, world) {
  return (tl, cam) => {
    const p = progressOf(tl), u = swell(p);
    if (tr.type === 'whip') {
      const off = side === 'A' ? 2 * WHIP_ANGLE * u : 2 * WHIP_ANGLE * (u - 1);
      const s = tr.dir === 'right' || tr.dir === 'down' ? -1 : 1;
      if (tr.dir === 'up' || tr.dir === 'down') cam.rotateX(s * off); else cam.rotateOnWorldAxis(_up, s * off);
    } else if (tr.type === 'push' || tr.type === 'pull') {
      cam.updateMatrixWorld();
      const d = Math.min(40, focusDistance(world, tl)) * MOVE_SHARE, s = tr.type === 'push' ? 1 : -1;
      const off = side === 'A' ? 2 * u : 2 * (u - 1);              // in units of d: A flies 0→1, B arrives −1→0
      cam.getWorldDirection(_fwd); cam.position.addScaledVector(_fwd, s * d * off);
      const fov0 = cam.fov, f = fov0 * (1 - s * 0.16 * off);
      if (Math.abs(f - fov0) > 1e-3) { cam.userData.baseFov ??= fov0; cam.fov = f; cam.updateProjectionMatrix(); }   // World.update puts the lens back
    }
  };
}

/**
 * A chapter as a list of shots. shots: [{ from, to, build() → World, caption?, trans?, beat?, name?, size? }] in seconds of
 * the chapter, in order, covering 0…duration (the last `to` is the duration). Each shot's World sees shot-local time
 * (t − from). `trans` is how the shot comes in from the one before (parseTrans); its window is centred on the cut, so the
 * shot before runs on past its end and this one starts before its start (negative local time) while both show.
 * Worlds are built lazily on first use; at most KEEP_WORLDS stay built. Motion-blur sub-frames stay in the frame's shot.
 * Captions come from `words` (captions(), with `emphasize` word indices in yellow) unless a shot sets `caption` (a string,
 * or (tLocal, t) → string) or the film sets `caption` (a function of chapter t, or false for none).
 * `hud` (ctx, t, { shot, index, local }) → true when it drew: a full-frame 2D layer under the caption (a clock, a
 * headline, an end card); a shot may carry its own hud(ctx, tLocal, t) too.
 * Returns the scene factory: async (canvas, { width, height, fps, blur, probe }) → { render(t), timing(), probeFrame() }.
 */
export function film({ shots, words = [], caption, emphasize = [], hud = null } = {}) {
  checkShots(shots);
  const auto = captions(words, { emphasize });
  const capFn = typeof caption === 'function' ? caption : caption === false ? () => '' : auto;
  const duration = shots[shots.length - 1].to;
  const trans = shots.map((s, i) => {
    const tr = i ? parseTrans(s.trans) : null;
    if (tr) tr.half = Math.min(tr.dur / 2, 0.45 * (s.to - s.from), 0.45 * (shots[i - 1].to - shots[i - 1].from));
    return tr;
  });
  return async function scene(canvas, opts = {}) {
    const { width = W, height = H, fps = FPS, blur = 'off', present = true } = opts;
    if (opts.look) setLook(opts.look);
    if (width !== W || height !== H) throw new Error(`the kit renders ${W}x${H} only (asked for ${width}x${height})`);
    if (fps !== FPS) throw new Error(`the kit renders at ${FPS} fps only (asked for ${fps})`);
    const core = createCore({ canvas, present });
    const built = new Map();               // shot index → World, oldest first
    const worldFor = (i) => {
      if (built.has(i)) { const w = built.get(i); built.delete(i); built.set(i, w); return w; }
      const w = shots[i].build();
      if (!(w instanceof World)) throw new Error(`film(): shot ${i + 1} build() must return a World`);
      clearLens(w, shots[i].to - shots[i].from);
      built.set(i, w);
      while (built.size > KEEP_WORLDS) { const [k, old] = built.entries().next().value; built.delete(k); disposeWorld(old); }
      return w;
    };
    const shotAt = (t) => { let lo = 0, hi = shots.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (t < shots[m].to) hi = m; else lo = m + 1; } return lo; };
    const captionFor = (s, t, w) => {
      if (s.caption !== undefined) { w.captionPop = null; const text = typeof s.caption === 'function' ? s.caption(t - s.from, t) : String(s.caption ?? ''); return text; }
      if (capFn === auto) { const c = auto.at(t); w.captionPop = { age: c.age, emph: c.emph }; return c.text; }
      w.captionPop = null; return capFn(t);
    };
    // the HUD: film({ hud: (ctx, t, { shot, index, local }) => drawn? }) and/or a shot's own hud(ctx, tLocal, t)
    const hudFor = (t, i) => {
      const s = shots[i];
      if (!hud && !s.hud) return null;
      return (ctx) => { let any = false; if (hud) any = !!hud(ctx, t, { shot: s, index: i, local: t - s.from }) || any; if (s.hud) any = !!s.hud(ctx, t - s.from, t) || any; return any; };
    };
    worldFor(0);                           // build (and compile) the first shot while the page waits
    return {
      render(t) {
        const i = shotAt(t);
        // a transition window around a cut: into shot i (just after its start) or into shot i + 1 (just before it)
        let A = -1, B = -1;
        if (i > 0 && trans[i] && t < shots[i].from + trans[i].half) { A = i - 1; B = i; }
        else if (i + 1 < shots.length && trans[i + 1] && t >= shots[i + 1].from - trans[i + 1].half) { A = i; B = i + 1; }
        if (A < 0) {
          const s = shots[i], w = worldFor(i);
          w.camMod = null;
          const text = captionFor(s, t, w); w.caption = () => text;
          return core.renderFrame(w, t - s.from, { blur, hud: hudFor(t, i) });
        }
        const tr = trans[B], c = shots[B].from, p = (t - (c - tr.half)) / (2 * tr.half);
        const wa = worldFor(A), wb = worldFor(B), sa = shots[A], sb = shots[B];
        const progA = (tl) => (tl + sa.from - (c - tr.half)) / (2 * tr.half), progB = (tl) => (tl + sb.from - (c - tr.half)) / (2 * tr.half);
        wa.camMod = transCam(tr, 'A', progA, wa); wb.camMod = transCam(tr, 'B', progB, wb);
        let main = p < 0.5 ? wa : wb, other = null, k = 0, mixBlur = null, radial = 0, dip = null;
        if (tr.type === 'dissolve') { main = wa; other = wb; k = smooth(0, 1, p); }
        else if (tr.type === 'dip') { dip = { color: tr.color, k: p < 0.5 ? smooth(0, 0.5, p) : 1 - smooth(0.5, 1, p) }; }
        else {                             // whip, push, pull: one world at a time, crossfaded under the peak blur
          if (p > 0.5 - BAND && p < 0.5 + BAND) { main = wa; other = wb; k = smooth(0.5 - BAND, 0.5 + BAND, p); }
          const speed = swellV(p) / (2 * tr.half);                // progress per second, × the move's size below
          if (tr.type === 'whip') {
            const hf = (2 * Math.atan(Math.tan((main.camera.fov * Math.PI) / 360) * (W / H)));
            const vf = (main.camera.fov * Math.PI) / 180;
            const perFrame = (2 * WHIP_ANGLE * speed) / FPS;        // radians the lens turns in one frame
            const len = Math.min(0.6, 1.25 * perFrame / (tr.dir === 'up' || tr.dir === 'down' ? vf : hf));
            mixBlur = tr.dir === 'up' || tr.dir === 'down' ? [0, len] : [len, 0];
          } else radial = Math.min(0.35, (0.55 * speed) / FPS * 2);
        }
        const s = main === wa ? sa : sb;
        const text = captionFor(s, t, main); main.caption = () => text;
        return core.renderFrame(main, t - s.from, { blur, hud: hudFor(t, main === wa ? A : B), mix: { world: other, t: other ? t - (other === wa ? sa : sb).from : 0, k, blur: mixBlur, radial, dip } });
      },
      /** The shot index and shot-local time at chapter time t (for checks and storyboards). */
      shotAt(t) { const i = shotAt(t); return { i, local: t - shots[i].from, shot: shots[i] }; },
      shots,
      core,
      timing() { return { duration }; },
      probeFrame() { return {}; },
      /** Dev and test aid (not used by the engine): framing problems and early moves over the whole film. */
      audit(opts) { for (const w of built.values()) w.camMod = null; return auditShots(shots, (i) => { const w = worldFor(i); w.camMod = null; return w; }, opts); },
    };
  };
}
