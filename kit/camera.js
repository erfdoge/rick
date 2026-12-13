// Keyed camera: eased moves between keys, a slow drift through the whole shot, a small handheld wobble always on.
// Lens: 65° default vertical FOV, 75° wides, down to 40° at the end of a push.
import * as THREE from 'three';

export const FOV = { default: 65, wide: 75, tight: 40 };
/** Easing curves for camera moves (0..1 → 0..1). 'smooth' (the default) starts and lands with no jolt at all. */
export const EASE = {
  smooth: (u) => u * u * u * (u * (u * 6 - 15) + 10),            // quintic: zero speed and acceleration at both ends
  inOut: (u) => u * u * (3 - 2 * u),                               // cubic
  linear: (u) => u,
  in: (u) => u * u * u,                                            // accelerate out of a hold (into a whip or a cut)
  out: (u) => 1 - (1 - u) ** 3,                                    // arrive fast, land soft (out of a whip)
  settle: (u) => { const c1 = 0.9, c3 = c1 + 1; return 1 + c3 * (u - 1) ** 3 + c1 * (u - 1) ** 2; },   // lands with a 2 % overshoot
  snap: (u) => (u < 0.5 ? 0.5 * 2 ** (20 * u - 10) : 1 - 0.5 * 2 ** (-20 * u + 10)),                      // punchy: a slam zoom
};
const V = (a) => new THREE.Vector3(...a);

/**
 * keys: [{ t, pos:[x,y,z], look:[x,y,z], fov?, ease?, orbit? }] sorted by t (shot-local seconds).
 * The segment into a key uses that key's ease (a name in EASE, or a function 0..1 → 0..1; default 'smooth'). orbit: true swings that segment round the look point
 * at a steady distance (an arc), instead of a straight line. Between moves the camera holds its key.
 * drift: m/s (world vector) added through the whole shot, holds and moves alike, so the camera never stops and never
 * jolts where a hold meets a move. wobble: handheld sway in degrees (0 for none). shake: impacts, [{ t, amp, dur }]
 * (degrees, seconds): a jolt that dies away (a slam, a launch, an explosion); amp 0.6 is a thud, 2 a blast.
 * Returns (t, camera) => applies the pose; fn.pose(t) → { pos, look, fov }.
 */
export function keyedCamera(keys, { drift = [0, 0, 0], wobble = 0.14, seed = 0, shake = [] } = {}) {
  const K = keys.map((k) => ({ t: k.t, pos: V(k.pos), look: V(k.look), fov: k.fov ?? FOV.default, ease: typeof k.ease === 'function' ? k.ease : EASE[k.ease || 'smooth'] || EASE.smooth, orbit: !!k.orbit }));
  const dv = V(drift);
  const pos = new THREE.Vector3(), look = new THREE.Vector3(), dA = new THREE.Vector3(), dB = new THREE.Vector3();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  function pose(t) {
    let fov;
    if (t <= K[0].t) { pos.copy(K[0].pos); look.copy(K[0].look); fov = K[0].fov; }
    else if (t >= K[K.length - 1].t) { const L = K[K.length - 1]; pos.copy(L.pos); look.copy(L.look); fov = L.fov; }
    else {
      let i = 0; while (K[i + 1].t < t) i++;
      const a = K[i], b = K[i + 1], u = b.ease((t - a.t) / (b.t - a.t));
      look.lerpVectors(a.look, b.look, u);
      if (b.orbit) {
        // round the (moving) look point: angle, distance and height each eased
        const ra = Math.hypot(a.pos.x - a.look.x, a.pos.z - a.look.z), rb = Math.hypot(b.pos.x - b.look.x, b.pos.z - b.look.z);
        const aa = Math.atan2(a.pos.z - a.look.z, a.pos.x - a.look.x); let ab = Math.atan2(b.pos.z - b.look.z, b.pos.x - b.look.x);
        while (ab - aa > Math.PI) ab -= 2 * Math.PI; while (ab - aa < -Math.PI) ab += 2 * Math.PI;
        const ang = aa + (ab - aa) * u, r = ra + (rb - ra) * u, h = (a.pos.y - a.look.y) + ((b.pos.y - b.look.y) - (a.pos.y - a.look.y)) * u;
        pos.set(look.x + Math.cos(ang) * r, look.y + h, look.z + Math.sin(ang) * r);
      } else {
        pos.lerpVectors(a.pos, b.pos, u);
        // turn the view direction on the sphere (so whips sweep, not cut across), lerp the focus distance
        dA.subVectors(a.look, a.pos); dB.subVectors(b.look, b.pos);
        const la = dA.length(), lb = dB.length();
        dA.normalize(); dB.normalize();
        qa.setFromUnitVectors(dA, dB); qb.identity().slerp(qa, u);
        look.copy(dA).applyQuaternion(qb).multiplyScalar(la + (lb - la) * u).add(pos);
      }
      fov = a.fov + (b.fov - a.fov) * u;
    }
    pos.addScaledVector(dv, t); look.addScaledVector(dv, t);
    return fov;
  }
  const w = (t, f, p) => Math.sin(t * f * Math.PI * 2 + p);
  const deg = Math.PI / 180;
  const fn = (t, camera) => {
    const fov = pose(t);
    camera.position.copy(pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    if (wobble) {
      const s = seed;
      camera.rotateY(wobble * deg * (0.6 * w(t, 0.43, s + 1) + 0.4 * w(t, 1.07, s + 2)));
      camera.rotateX(wobble * deg * (0.6 * w(t, 0.51, s + 3) + 0.4 * w(t, 1.31, s + 4)));
      camera.rotateZ(wobble * 0.5 * deg * w(t, 0.37, s + 5));
    }
    for (const j of shake) {
      const u = t - j.t, dur = j.dur ?? 0.6;
      if (u < 0 || u > dur) continue;
      const k = (j.amp ?? 0.8) * deg * Math.exp(-5 * u / dur) * Math.min(1, u / 0.02);
      camera.rotateY(k * (0.7 * w(u, 13.1, 1) + 0.3 * w(u, 21.7, 2)));
      camera.rotateX(k * (0.7 * w(u, 11.3, 3) + 0.3 * w(u, 19.1, 4)));
      camera.rotateZ(k * 0.4 * w(u, 9.7, 5));
    }
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  };
  fn.pose = (t) => { const fov = pose(t); return { pos: pos.clone(), look: look.clone(), fov }; };
  return fn;
}

/** An ease that leaves at slope m0 (so a move can pick up a creep's speed) and lands with zero speed (cubic Hermite). */
export const easeFrom = (m0) => (u) => m0 * (u - 2 * u * u + u * u * u) + (3 * u * u - 2 * u * u * u);

/**
 * The standard shot camera: lands on A, holds (drifting), makes one eased move to B starting at `at` (shot-local s) over
 * `dur` s, then holds B (drifting). A and B are { pos, look, fov } (frameShot() gives them). With no B it just drifts on A.
 * Options: ease ('smooth'), orbit (arc round the subject), drift (m/s), wobble (deg), seed, shake;
 * creep (0..0.5): the share of the A→B path covered slowly and steadily during the hold, so a long hold never sits still;
 * the move then picks up from that speed with no stop between;
 * exit ('in'): after B, keep going past it, accelerating, as far again as `exitBy` (0.1) of the A→B path: use it when the
 * shot leaves on a whip or a push, so the camera is already moving into the transition.
 */
export function shotCam(A, B, { at = 0.9, dur = 1.2, ease = 'smooth', orbit = false, drift = [0.04, 0, -0.04], wobble = 0.14, seed = 0, shake = [], creep = 0, exit = null, exitBy = 0.1, end = 8 } = {}) {
  if (!B) return keyedCamera([{ t: 0, ...A }], { drift, wobble, seed, shake });
  const lerp = (k, u) => ({ pos: k.A.pos.map((v, i) => v + (k.B.pos[i] - v) * u), look: k.A.look.map((v, i) => v + (k.B.look[i] - v) * u), fov: (k.A.fov ?? FOV.default) + ((k.B.fov ?? FOV.default) - (k.A.fov ?? FOV.default)) * u });
  const keys = [{ t: 0, ...A }];
  let moveEase = ease;
  if (creep > 0) {
    keys.push({ t: at, ...lerp({ A, B }, creep), ease: 'linear', orbit });
    moveEase = easeFrom(((creep / Math.max(0.05, at)) * dur) / (1 - creep));
  } else keys.push({ t: at, ...A });
  keys.push({ t: at + dur, ...B, ease: moveEase, orbit });
  if (exit) keys.push({ t: at + dur + Math.max(0.5, end - at - dur), ...lerp({ A, B }, 1 + exitBy), ease: 'in', orbit });
  return keyedCamera(keys, { drift, wobble, seed, shake });
}

/** Horizontal FOV (degrees) for a vertical FOV at 9:16. */
export const hfov = (vfov, aspect = 1080 / 1920) => (2 * Math.atan(Math.tan((vfov * Math.PI) / 360) * aspect) * 180) / Math.PI;

// ---------------------------------------------------------------- framing (fix round, 3 Dec 2026)
// Card geometry (card.js): 1.75 m tall, 0.875 m wide; head centre 1.35 m up, head 0.665 m across.
const HEAD_Y = 1.349, HEAD_D = 0.665;
/** Head height as a share of the frame height, per named shot size (reference shorts: 12–30 %). */
export const SHOT_SIZE = { close: 0.36, medium: 0.22, full: 0.14, wide: 0.08 };

/**
 * One camera key `{ pos, look, fov }` that frames cards at a named size with every head inside the frame and above
 * the caption band. `targets`: cards (with `.group.position`) or [x, y, z] floor points. Options:
 *  size: 'close' | 'medium' | 'full' | 'wide' or a number (head height ÷ frame height);
 *  yaw: orbit angle in radians around the targets (0 = camera on +z looking toward −z; + swings to the right);
 *  height: camera height in metres (default: low, 0.25 m under head height for close and medium, 1.0 m for full);
 *  headAt: where the head centres sit, 0 = top of frame (default by size: 0.40 close, 0.44 medium and wider, so the person
 *          fills the lower frame instead of bare ground; the face still clears the caption band at 0.64–0.77);
 *  x: where the group's centre sits across the frame, 0 = left, 0.5 = middle (rule of thirds: 0.38 or 0.62);
 *  fov: vertical lens (default 65; 75 for wides; 40–52 for tight pushes);
 *  angle: 'eye' (default), 'low' (lens at knee height looking up: heroes, threats, a truck towering),
 *         'high' (38° down on the subject: watching a crowd, a lonely figure) or 'top' (60° down: maps the place);
 *         cards lean back toward a high lens so they never squash (Card.face), `height` is ignored for these.
 * The distance is the larger of the size's distance and the one that fits every head across the frame with a margin.
 */
export const ANGLES = { eye: null, low: 'low', high: 38, top: 60 };
export function frameShot(targets, { size = 'medium', yaw = 0, height, headAt, x = 0.5, fov = FOV.default, aspect = 1080 / 1920, angle = 'eye' } = {}) {
  const list = Array.isArray(targets) ? targets : [targets];
  const pts = list.map((t) => (Array.isArray(t) ? new THREE.Vector3(...t) : t.group.position.clone()));
  const heads = list.filter((t) => !Array.isArray(t)).map((t) => t.group.position.clone().setY(t.group.position.y - (t.seatDrop || 0)));      // only cards must fit (seated ones sit lower)
  const c = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
  const frac = typeof size === 'number' ? size : SHOT_SIZE[size] ?? SHOT_SIZE.medium;
  if (headAt === undefined) headAt = angle === 'low' ? 0.38 : Math.min(0.44, 0.62 - frac * 0.6);   // low angles: less empty sky      // fix round 4: lower heads, fuller frames
  const tv = Math.tan((fov * Math.PI) / 360), th = tv * aspect;
  const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));          // camera looks along fwd
  const el = typeof ANGLES[angle] === 'number' ? (ANGLES[angle] * Math.PI) / 180 : null;
  // heights are measured from the cards' own floor (a seated driver in a cab stands higher than the sand)
  const y0 = heads.length ? heads.reduce((a, p) => a + p.y, 0) / heads.length : 0;
  const h = angle === 'low' ? y0 + 0.42 : height ?? y0 + (frac >= SHOT_SIZE.medium ? HEAD_Y - 0.25 : frac >= SHOT_SIZE.full ? 1.0 : 1.6);
  const head = new THREE.Vector3(c.x, y0 + HEAD_Y, c.z);
  const place = (d) => {
    // high angles keep the lens-to-head distance d and lift the lens on a slope; others sit d away at height h
    const dd = el === null ? d : d * Math.cos(el);
    const pos = c.clone().addScaledVector(fwd, -dd); pos.y = el === null ? h : head.y + d * Math.sin(el);
    const dir = head.clone().sub(pos), dh = Math.hypot(dir.x, dir.z);
    const pitch = Math.atan2(dir.y, dh) - Math.atan((0.5 - headAt) * 2 * tv);
    const yawDir = Math.atan2(dir.x, dir.z) + Math.atan((x - 0.5) * 2 * th);
    const look = pos.clone().add(new THREE.Vector3(Math.sin(yawDir) * Math.cos(pitch), Math.sin(pitch), Math.cos(yawDir) * Math.cos(pitch)).multiplyScalar(dh));
    return { pos, look };
  };
  // every card's head (and a hat's worth above it) inside 5 % margins, checked through a real projection
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.05, 500), v = new THREE.Vector3(), right = new THREE.Vector3();
  const fits = ({ pos, look }) => {
    cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(look); cam.updateMatrixWorld();
    right.setFromMatrixColumn(cam.matrixWorld, 0);
    return heads.every((p) => {
      const hc = new THREE.Vector3(p.x, p.y + HEAD_Y, p.z);
      const l = v.copy(hc).addScaledVector(right, -HEAD_D * 0.55).project(cam).x, r = v.copy(hc).addScaledVector(right, HEAD_D * 0.55).project(cam).x;
      const top = v.copy(hc).add(new THREE.Vector3(0, HEAD_D * 0.5 + 0.12, 0)).project(cam).y;
      return l > -0.9 && r < 0.9 && top < 0.92;
    });
  };
  let d = HEAD_D / (2 * tv * frac), k = place(d);
  for (let i = 0; i < 40 && !fits(k); i++) { d *= 1.05; k = place(d); }
  const r3 = (p) => p.toArray().map((n) => Math.round(n * 1000) / 1000);
  return { pos: r3(k.pos), look: r3(k.look), fov };
}

/** Keys for keyedCamera from frameShot results: `[[t, frameShot(...), ease?], …]` → `[{ t, pos, look, fov, ease }]`. */
export const keysFrom = (list) => list.map(([t, k, e]) => ({ t, ...k, ...(e ? { ease: e } : {}) }));

/**
 * Hide foreground props that would come between the lens and the subject at any moment of the shot (a candle in front
 * of a face, a post across a close-up). Call after world.cameraFn is set. `objects`: Object3Ds; `subject`: a card or
 * [x, y, z]; anything inside the frame and nearer than `near` × the subject's distance, within `width` (NDC) of the
 * subject across the frame, is hidden for the whole shot (no popping).
 */
export function unblock(world, objects, subject, len, { near = 0.8, width = 0.7, step = 0.1 } = {}) {
  if (!world.cameraFn || !objects.length) return [];
  const cam = new THREE.PerspectiveCamera(60, 1080 / 1920, 0.05, 500), v = new THREE.Vector3(), sv = new THREE.Vector3(), box = new THREE.Box3();
  const subj = () => (Array.isArray(subject) ? sv.set(...subject) : sv.copy(subject.group.position).add(new THREE.Vector3(0, HEAD_Y - 0.3, 0)));
  const hidden = new Set(), cs = new THREE.Vector3();
  for (let t = 0; t <= len + 1e-6; t += step) {
    world.cameraFn(t, cam); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    const s = subj(), ds = cam.position.distanceTo(s), sx = s.clone().project(cam).x;
    for (const o of objects) {
      if (hidden.has(o) || !o.visible) continue;
      o.updateMatrixWorld(true); box.setFromObject(o);
      if (box.isEmpty() || box.distanceToPoint(cam.position) > near * ds) continue;
      // the screen rectangle the box covers (a box reaching behind the lens covers the frame's edge)
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, behind = false;
      for (let k = 0; k < 8; k++) {
        v.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z);
        cs.copy(v).applyMatrix4(cam.matrixWorldInverse);
        if (cs.z > -0.05) { behind = true; continue; }
        v.project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
      if (behind) { if (x0 === Infinity) continue; x0 = Math.min(x0, -1); x1 = Math.max(x1, 1); y0 = Math.min(y0, -1); }
      if (x1 > -1 && x0 < 1 && y1 > -1 && y0 < 1 && x1 > sx - width && x0 < sx + width) hidden.add(o);
    }
  }
  for (const o of hidden) { o.visible = false; o.userData.blocked = true; }
  return [...hidden];
}
