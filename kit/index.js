// 3D cutout kit entry (imported by scenes as `cutout`): the whole public API, plus film() and captions(),
// the pieces a chapter's scene.js is built from. A scene module's default export is the factory film() returns:
//   async (canvas, { width, height, fps, blur, probe }) => ({ render(t), timing(), probeFrame() })
import * as THREE from 'three';
import { createCore, disposeWorld, FPS, framing, H, W, World } from './core.js';
import { setLook } from './light.js';

export * from './camera.js';
export * from './caption.js';
export * from './card.js';
export * from './core.js';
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
 * Returns caption(t) → text.
 */
export function captions(words, { sync = CAPTION_SYNC } = {}) {
  const list = (Array.isArray(words) ? words : words?.words || [])
    .filter((w) => w && typeof w.w === 'string' && w.w.trim() && Number.isFinite(w.start))
    .slice().sort((a, b) => a.start - b.start);
  const caps = captionGroups(list).map((g) => ({ text: g.map((k) => list[k].w.trim()).join(' ').toLowerCase(), on: list[g[0]].start + sync }));
  const last = list[list.length - 1], off = last ? (Number.isFinite(last.end) ? last.end : last.start + 0.5) + CAPTION_TAIL : 0;
  return (t) => {
    let lo = 0, hi = caps.length - 1, k = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (caps[m].on <= t) { k = m; lo = m + 1; } else hi = m - 1; }
    if (k < 0 || (k === caps.length - 1 && t >= off)) return '';
    return caps[k].text;
  };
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
 * Shots that cut on story words (fix round): list = [{ word, build, size?, caption? }] where `word` is the index in
 * `words` the shot starts on. Each cut lands `lead` s before its word starts; the first shot starts at 0 and the last
 * ends `tail` s after the last word. Swapping in a new voice (new word times) re-times every cut by itself.
 */
export function onWords(words, list, { lead = 0.08, tail = 0.5 } = {}) {
  const ws = (Array.isArray(words) ? words : words?.words || []).slice().sort((a, b) => a.start - b.start);
  const end = ws[ws.length - 1].end + tail;
  const from = list.map((s, k) => (k === 0 ? 0 : Math.max(0, ws[s.word].start - lead)));
  return list.map((s, k) => ({ ...s, from: +from[k].toFixed(3), to: +(k + 1 < list.length ? from[k + 1] : end).toFixed(3) }));
}
/** Shot-local seconds when word `i` starts, for a shot from `onWords` (face swaps and props on their words). */
export const wordAt = (words, shot, i) => +(((Array.isArray(words) ? words : words.words)[i].start - shot.from).toFixed(3));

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

/**
 * A chapter as a list of shots. shots: [{ from, to, build() → World, caption? }] in seconds of the chapter, in order,
 * covering 0…duration (the last `to` is the duration). Each shot's World sees shot-local time (t − from).
 * Worlds are built lazily on first use; at most KEEP_WORLDS stay built. Motion-blur sub-frames stay in the frame's shot.
 * Captions come from `words` (captions()) unless a shot sets `caption` (a string, or (tLocal, t) → string) or the film
 * sets `caption` (a function of chapter t, or false for none).
 * Returns the scene factory: async (canvas, { width, height, fps, blur, probe }) → { render(t), timing(), probeFrame() }.
 */
export function film({ shots, words = [], caption } = {}) {
  checkShots(shots);
  const capFn = typeof caption === 'function' ? caption : caption === false ? () => '' : captions(words);
  const duration = shots[shots.length - 1].to;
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
    worldFor(0);                           // build (and compile) the first shot while the page waits
    return {
      render(t) {
        const i = shotAt(t), s = shots[i], w = worldFor(i);
        const text = s.caption === undefined ? capFn(t) : typeof s.caption === 'function' ? s.caption(t - s.from, t) : String(s.caption ?? '');
        w.caption = () => text;
        return core.renderFrame(w, t - s.from, { blur });
      },
      /** The shot index and shot-local time at chapter time t (for checks and storyboards). */
      shotAt(t) { const i = shotAt(t); return { i, local: t - shots[i].from, shot: shots[i] }; },
      shots,
      core,
      timing() { return { duration }; },
      probeFrame() { return {}; },
      /** Dev and test aid (not used by the engine): framing problems and early moves over the whole film. */
      audit(opts) { return auditShots(shots, worldFor, opts); },
    };
  };
}
