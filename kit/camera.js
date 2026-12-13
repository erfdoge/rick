// Keyed camera (STYLE_SPEC §6): eased in-out moves between keys, slow linear drift on holds,
// a small handheld wobble always on. Lens: 65° default vertical FOV, 75° wides, down to 40° at the end of a push.
import * as THREE from 'three';

export const FOV = { default: 65, wide: 75, tight: 40 };
const ease = { inOut: (u) => u * u * (3 - 2 * u), linear: (u) => u };
const V = (a) => new THREE.Vector3(...a);

/**
 * keys: [{ t, pos:[x,y,z], look:[x,y,z], fov?, ease?: 'inOut'|'linear' }] sorted by t.
 * The segment into a key uses that key's ease (default inOut; use 'linear' for drift holds).
 * Before the first / after the last key the camera keeps drifting with `drift` (m/s, world vector).
 * wobble: amplitude in degrees (0 disables).
 * Returns (t, camera) => applies the pose.
 */
export function keyedCamera(keys, { drift = [0, 0, 0], wobble = 0.18, seed = 0 } = {}) {
  const K = keys.map((k) => ({ t: k.t, pos: V(k.pos), look: V(k.look), fov: k.fov ?? FOV.default, ease: ease[k.ease || 'inOut'] }));
  const dv = V(drift);
  const pos = new THREE.Vector3(), look = new THREE.Vector3(), dA = new THREE.Vector3(), dB = new THREE.Vector3();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  function pose(t) {
    if (t <= K[0].t) { const k = K[0], dt = t - k.t; pos.copy(k.pos).addScaledVector(dv, dt); look.copy(k.look).addScaledVector(dv, dt); return k.fov; }
    const L = K[K.length - 1];
    if (t >= L.t) { const dt = t - L.t; pos.copy(L.pos).addScaledVector(dv, dt); look.copy(L.look).addScaledVector(dv, dt); return L.fov; }
    let i = 0; while (K[i + 1].t < t) i++;
    const a = K[i], b = K[i + 1], u = b.ease((t - a.t) / (b.t - a.t));
    pos.lerpVectors(a.pos, b.pos, u);
    // turn the view direction on the sphere (so whips sweep, not cut across), lerp the focus distance
    dA.subVectors(a.look, a.pos); dB.subVectors(b.look, b.pos);
    const la = dA.length(), lb = dB.length();
    dA.normalize(); dB.normalize();
    qa.setFromUnitVectors(dA, dB); qb.identity().slerp(qa, u);
    look.copy(dA).applyQuaternion(qb).multiplyScalar(la + (lb - la) * u).add(pos);
    return a.fov + (b.fov - a.fov) * u;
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
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  };
  fn.pose = (t) => { const fov = pose(t); return { pos: pos.clone(), look: look.clone(), fov }; };
  return fn;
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
  const heads = list.filter((t) => !Array.isArray(t)).map((t) => t.group.position);      // only cards must fit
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
