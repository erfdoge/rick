// Sets (STYLE_SPEC §3, §5): a desert-day exterior with a small town edge, and a hot-pink interior room.
// Many separate, sharp objects; repeats are InstancedMesh; textures are shared lightness maps.
import * as THREE from 'three';
import { blendKeepAlpha, glow } from './core.js';
import { LIT, look } from './light.js';
import { merge, place, roundedBox } from './geom.js';
import { duneRing, makeConcretePad, makeSandFloor } from './ground.js';
import { mixHex, PALETTE } from './palette.js';
import { makeClouds, makeSky } from './sky.js';
import { paintedTexture, rng, trackTexture, wallpaperTexture, woodTexture } from './textures.js';

const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const shadowed = (m, cast = true) => { m.castShadow = cast; m.receiveShadow = true; return m; };
function instanced(geo, mat, mats) {
  const m = new THREE.InstancedMesh(geo, mat, mats.length);
  mats.forEach((x, i) => m.setMatrixAt(i, x));
  m.computeBoundingSphere();
  return shadowed(m);
}
const M = (pos, rotY = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));

// ---------------------------------------------------------------- lights
/** Sun (directional, 2048 shadow map) + coloured hemisphere fill (§3). */
export function addDaylight(scene, { dir = [-0.55, 0.72, 0.42], sun = 3.8, hemi = 0.32, color = PALETTE.sun, sky = PALETTE.hemiSky, ground = PALETTE.hemiGround } = {}) {
  const s = new THREE.DirectionalLight(color, sun);
  s.userData.dir = new THREE.Vector3(...dir).normalize();
  s.castShadow = true; s.shadow.mapSize.set(2048, 2048);
  s.shadow.bias = -0.0004; s.shadow.normalBias = 0.03;
  scene.add(s, s.target);
  const h = new THREE.HemisphereLight(sky, ground, hemi);
  scene.add(h);
  if (look() === 'lit') {
    // lit look: a stronger sun, less sky fill, and a cool fill from the far side with no shadow (the Blender world light)
    const D = LIT.daylight;
    s.intensity *= D.sunK; h.intensity *= D.hemiK; h.color.set(D.hemiSky); h.groundColor.set(D.hemiGround);
    const f = new THREE.DirectionalLight(D.fill, D.fillK); f.position.set(-dir[0], Math.max(0.3, dir[1] * 0.5), -dir[2]).multiplyScalar(100);
    scene.add(f); s.userData.fill = f;
  }
  return { sun: s, hemi: h };
}
/** Fit the sun's shadow camera around a ground circle (centre [x, z], radius r) for one shot. */
export function fitSun(sun, [x, z], r, y = 0) {
  sun.target.position.set(x, y, z);
  sun.position.copy(sun.target.position).addScaledVector(sun.userData.dir, 120);
  const c = sun.shadow.camera; c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 60; c.far = 200;
  c.updateProjectionMatrix(); sun.target.updateMatrixWorld();
}
/**
 * Put the sun where the Blender shots have it: beyond the subject, seen from the camera, so cast shadows run from the feet
 * toward the lens. `from`/`to` are the shot's camera position and look point; `az` turns the sun off the view line
 * (radians, + = to the right of frame, shadows then lean left), `el` is its height (radians). Call after fitSun; the cool
 * fill light moves to the opposite side with it.
 */
export function aimSun(sun, from, to, { az = 0.6, el = 0.55 } = {}) {
  let fx = to[0] - from[0], fz = to[2] - from[2]; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
  // view direction rotated by az around y (right of frame = view × up)
  const rx = -fz, rz = fx, c = Math.cos(az), s = Math.sin(az);
  const hx = fx * c + rx * s, hz = fz * c + rz * s, ce = Math.cos(el);
  sun.userData.dir.set(hx * ce, Math.sin(el), hz * ce).normalize();
  sun.position.copy(sun.target.position).addScaledVector(sun.userData.dir, 120);
  const f = sun.userData.fill, d = sun.userData.dir;
  if (f) {
    const D = LIT.daylight, h = Math.hypot(d.x, d.z) || 1, e = D.aimFillEl;
    f.position.set((-d.x / h) * Math.cos(e), Math.sin(e), (-d.z / h) * Math.cos(e)).multiplyScalar(100);
    f.intensity = D.aimFillK;
  }
}

// ---------------------------------------------------------------- desert dressing
function waterTower() {
  const legs = [], braces = [], H = 10, top = 1.6, bot = 2.6;
  const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (const [sx, sz] of corners) {
    const a = new THREE.Vector3(sx * bot, 0, sz * bot), b = new THREE.Vector3(sx * top, H, sz * top);
    const len = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(0.5);
    const g = new THREE.CylinderGeometry(0.11, 0.13, len, 8);
    g.applyMatrix4(new THREE.Matrix4().compose(mid, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()), new THREE.Vector3(1, 1, 1)));
    legs.push(g);
  }
  // lattice: X braces on each face, 3 levels, plus rings
  const at = (y) => bot + (top - bot) * (y / H);
  const strut = (p, q, r = 0.045) => { const len = p.distanceTo(q), g = new THREE.CylinderGeometry(r, r, len, 5); g.applyMatrix4(new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()), new THREE.Vector3(1, 1, 1))); return g; };
  for (let l = 0; l < 3; l++) {
    const y0 = 0.6 + l * 3.1, y1 = y0 + 3.1, w0 = at(y0), w1 = at(y1);
    for (const [ax, az, bx, bz] of [[1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1], [-1, 1, 1, 1]]) {
      braces.push(strut(new THREE.Vector3(ax * w0, y0, az * w0), new THREE.Vector3(bx * w1, y1, bz * w1)));
      braces.push(strut(new THREE.Vector3(bx * w0, y0, bz * w0), new THREE.Vector3(ax * w1, y1, az * w1)));
      braces.push(strut(new THREE.Vector3(ax * w1, y1, az * w1), new THREE.Vector3(bx * w1, y1, bz * w1), 0.06));
    }
  }
  // ladder up one leg
  for (let i = 0; i < 2; i++) braces.push(strut(new THREE.Vector3(bot + 0.2, 0, -0.3 + i * 0.6), new THREE.Vector3(top + 0.25, H, -0.3 + i * 0.6), 0.03));
  const frame = new THREE.Mesh(merge([...legs, ...braces, place(new THREE.CylinderGeometry(2.9, 2.9, 0.18, 32), [0, H, 0]),
    place(new THREE.ConeGeometry(2.85, 1.5, 32), [0, H + 4.05, 0]), place(new THREE.SphereGeometry(0.22, 12, 8), [0, H + 4.9, 0])]), lam(PALETTE.tower));
  const tank = new THREE.Mesh(merge([place(new THREE.CylinderGeometry(2.6, 2.6, 3.2, 40), [0, H + 1.7, 0]), place(new THREE.TorusGeometry(2.62, 0.06, 6, 40), [0, H + 2.6, 0], [Math.PI / 2, 0, 0])]), lam(PALETTE.towerTank));
  const g = new THREE.Group(); g.add(shadowed(frame), shadowed(tank)); g.name = 'water-tower';
  return g;
}

function shack() {
  const wood = woodTexture().clone(); wood.needsUpdate = true; wood.repeat.set(1, 1.5); wood.rotation = Math.PI / 2;
  const g = new THREE.Group(); g.name = 'shack';
  const walls = shadowed(new THREE.Mesh(new THREE.BoxGeometry(5, 3, 4).translate(0, 1.5, 0), lam(PALETTE.shack, { map: wood })));
  const roofShape = new THREE.Shape([new THREE.Vector2(-2.8, 0), new THREE.Vector2(2.8, 0), new THREE.Vector2(0, 1.5)]);
  const roof = new THREE.ExtrudeGeometry(roofShape, { depth: 4.6, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 1 }).translate(0, 3, -2.3);
  const trimMat = lam('#ffffff');
  const trim = merge([place(new THREE.BoxGeometry(1.2, 2.2, 0.1), [0.9, 1.1, 2.02]), place(new THREE.BoxGeometry(1.3, 1.0, 0.1), [-1.4, 1.75, 2.02]),
    place(new THREE.BoxGeometry(5.2, 0.15, 0.15), [0, 3.0, 2.05]), place(new THREE.BoxGeometry(0.15, 3, 0.15), [2.5, 1.5, 2.0]), place(new THREE.BoxGeometry(0.15, 3, 0.15), [-2.5, 1.5, 2.0])]);
  const door = merge([place(new THREE.BoxGeometry(1.0, 2.05, 0.08), [0.9, 1.05, 2.07])]);
  const win = merge([place(new THREE.BoxGeometry(1.1, 0.82, 0.06), [-1.4, 1.75, 2.06])]);
  g.add(walls, shadowed(new THREE.Mesh(roof, lam(PALETTE.shackRoof))), shadowed(new THREE.Mesh(trim, trimMat)),
    shadowed(new THREE.Mesh(door, lam('#ffd23f', { map: wood }))), new THREE.Mesh(win, new THREE.MeshBasicMaterial({ color: '#1d2a4a' })));
  // window cross bar + door knob + porch step
  g.add(shadowed(new THREE.Mesh(merge([place(new THREE.BoxGeometry(1.1, 0.07, 0.08), [-1.4, 1.75, 2.1]), place(new THREE.BoxGeometry(0.07, 0.82, 0.08), [-1.4, 1.75, 2.1]),
    place(new THREE.BoxGeometry(1.6, 0.2, 0.7), [0.9, 0.1, 2.4])]), trimMat)));
  return g;
}

function fence(x0, x1, z, gapAt = null) {
  const posts = [], rails = [];
  for (let x = x0; x <= x1; x += 2) { if (gapAt && x > gapAt[0] && x < gapAt[1]) continue; posts.push(M([x, 0.6, z])); }
  const segs = gapAt ? [[x0, gapAt[0]], [gapAt[1], x1]] : [[x0, x1]];
  for (const [a, b] of segs) for (const y of [0.45, 0.95]) rails.push(place(new THREE.BoxGeometry(b - a + 0.2, 0.12, 0.06), [(a + b) / 2, y, z + 0.08]));
  const g = new THREE.Group(); g.name = 'fence';
  g.add(instanced(roundedBox(0.16, 1.2, 0.16, 0.03, 1), lam(PALETTE.fence), posts), shadowed(new THREE.Mesh(merge(rails), lam(PALETTE.fence))));
  return g;
}

function crates(list) {
  const wood = woodTexture();
  const geo = new THREE.BoxGeometry(0.9, 0.9, 0.9).translate(0, 0.45, 0);
  const m = instanced(geo, lam(PALETTE.crate, { map: wood }), list.map(([x, y, z, r]) => M([x, y, z], r)));
  m.name = 'crates'; return m;
}
function barrels(list) {
  const tex = paintedTexture('barrel-bands', 64, 256, (ctx, w, h) => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = 'rgb(150,150,150)'; for (const y of [0.18, 0.5, 0.82]) ctx.fillRect(0, y * h - 6, w, 12); });
  const geo = new THREE.CylinderGeometry(0.38, 0.38, 1.1, 20).translate(0, 0.55, 0);
  const m = instanced(geo, lam(PALETTE.barrel, { map: tex }), list.map(([x, z, r]) => M([x, 0, z], r)));
  m.name = 'barrels'; return m;
}
function cacti(list) {
  const parts = [place(new THREE.CapsuleGeometry(0.32, 3.0, 6, 12), [0, 1.8, 0]),
    place(new THREE.CapsuleGeometry(0.2, 0.9, 4, 10), [0.62, 2.0, 0]), place(new THREE.CapsuleGeometry(0.18, 0.45, 4, 10), [0.38, 1.55, 0], [0, 0, Math.PI / 2]),
    place(new THREE.CapsuleGeometry(0.19, 0.7, 4, 10), [-0.6, 2.4, 0]), place(new THREE.CapsuleGeometry(0.17, 0.4, 4, 10), [-0.36, 2.05, 0], [0, 0, Math.PI / 2])];
  const m = instanced(merge(parts), lam(PALETTE.cactus), list.map(([x, z, s, r]) => M([x, 0, z], r, s)));
  m.name = 'cacti'; return m;
}
function poles(list) {
  const geo = merge([place(new THREE.CylinderGeometry(0.12, 0.15, 8, 8), [0, 4, 0]), place(new THREE.BoxGeometry(2.0, 0.14, 0.14), [0, 7.4, 0]),
    place(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 6), [-0.8, 7.55, 0]), place(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 6), [0.8, 7.55, 0])]);
  const pm = instanced(geo, lam(PALETTE.pole), list.map(([x, z]) => M([x, 0, z], Math.PI / 2)));
  // sagging wires between consecutive poles
  const wires = [];
  for (let i = 0; i < list.length - 1; i++) for (const off of [-0.8, 0.8]) {
    const a = new THREE.Vector3(list[i][0], 7.6, list[i][1] + off), b = new THREE.Vector3(list[i + 1][0], 7.6, list[i + 1][1] + off);
    const mid = a.clone().add(b).multiplyScalar(0.5); mid.y -= 0.7;
    wires.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 16, 0.025, 4));
  }
  const wm = new THREE.Mesh(merge(wires), lam(PALETTE.ink)); wm.castShadow = true;
  const g = new THREE.Group(); g.add(pm, wm); g.name = 'poles';
  return g;
}
function rocks(list) {
  const m = instanced(new THREE.DodecahedronGeometry(0.5, 0), lam(PALETTE.rock, { flatShading: true }), list.map(([x, z, s, r]) => M([x, s * 0.2, z], r, [s, s * 0.65, s])));
  m.name = 'rocks'; return m;
}
/** Fill a line of text into a box, shrinking the font until it fits (no clipped signs). */
export function fitText(ctx, text, cx, cy, maxW, px, weight = 900) {
  let size = px;
  ctx.font = `${weight} ${size}px "Montserrat"`;
  while (size > 12 && ctx.measureText(text).width > maxW) { size -= 2; ctx.font = `${weight} ${size}px "Montserrat"`; }
  ctx.fillText(text, cx, cy);
  return size;
}
function signpost() {
  const tex = paintedTexture('sign-beach-2', 512, 256, (ctx, w, h) => {
    ctx.fillStyle = PALETTE.sign; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 14; ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.fillStyle = PALETTE.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    fitText(ctx, 'BEACH →', w / 2, h * 0.37, w * 0.8, 96);
    fitText(ctx, '900 MILES', w / 2, h * 0.73, w * 0.7, 58);
  }, { repeat: false });
  const g = new THREE.Group(); g.name = 'signpost';
  // two posts behind the board (the old single post ran through the board's face and hid the first letter)
  g.add(shadowed(new THREE.Mesh(merge([place(new THREE.BoxGeometry(0.12, 2.6, 0.12), [-0.2, 1.3, -0.12]), place(new THREE.BoxGeometry(0.12, 2.6, 0.12), [0.9, 1.3, -0.12])]), lam(PALETTE.pole))));
  const board = new THREE.Mesh(place(new THREE.BoxGeometry(1.5, 0.75, 0.08), [0.35, 2.2, 0]), [lam(PALETTE.sign), lam(PALETTE.sign), lam(PALETTE.sign), lam(PALETTE.sign), lam('#ffffff', { map: tex }), lam(PALETTE.sign)]);
  g.add(shadowed(board));
  return g;
}
/**
 * A painted notice (fix round 4: story beats must read on screen): a poster or sign with lines of text, each
 * `[text, colour, px]`, sized to fit, on an optional post. Face toward +z; origin on the ground under the post (or the
 * poster's centre when `post` is false). Use it for MISSING / SOLD OUT / WANTED / a shop name / a door badge.
 */
export function makePoster({ lines = [['NOTICE', PALETTE.ink, 90]], bg = '#fff6e0', w = 0.6, h = 0.8, post = true, star = false, key } = {}) {
  const k = key || `poster-${lines.map((l) => l[0]).join('|')}-${bg}-${star}`;
  const tex = paintedTexture(k, 512, Math.round(512 * (h / w)), (ctx, cw, ch) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 14; ctx.strokeRect(7, 7, cw - 14, ch - 14);
    let y = star ? ch * 0.5 : 0;
    if (star) {             // a five-point badge star
      ctx.fillStyle = '#f2c230'; ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? cw * 0.17 : cw * 0.38; ctx.lineTo(cw / 2 + Math.cos(a) * r, ch * 0.3 + Math.sin(a) * r); }
      ctx.closePath(); ctx.fill(); ctx.lineWidth = 10; ctx.stroke();
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const total = lines.reduce((a, l) => a + l[2] * 1.15, 0);
    y += ((star ? ch * 0.5 : ch) - total) / 2;
    for (const [text, col, px] of lines) { ctx.fillStyle = col; fitText(ctx, text, cw / 2, y + px * 0.575, cw - 60, px); y += px * 1.15; }
  }, { repeat: false });
  const g = new THREE.Group(); g.name = 'poster';
  const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lam('#ffffff', { map: tex, side: THREE.DoubleSide }));
  board.userData.readable = lines.map((l) => l[0]).join(' ');     // the audit checks text stays whole in frame and clear of the caption
  board.position.set(0, post ? 1.15 + h / 2 : 0, post ? 0.07 : 0.01); board.castShadow = true; g.add(board);
  if (post) g.add(shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.2 + h, 0.09).translate(0, (1.2 + h) / 2, 0), lam(PALETTE.fence))));
  return g;
}
/** Night only: a warm street lamp (pole, glowing bulb, a point light with no shadow) making a pool on the sand. */
function streetLamp([x, z]) {
  const g = new THREE.Group(); g.name = 'street-lamp';
  g.add(shadowed(new THREE.Mesh(merge([place(new THREE.CylinderGeometry(0.06, 0.08, 3.4, 10), [x, 1.7, z]), place(new THREE.BoxGeometry(0.7, 0.06, 0.06), [x + 0.32, 3.35, z])]), lam(PALETTE.ink))));
  g.add(new THREE.Mesh(place(new THREE.SphereGeometry(0.14, 16, 10), [x + 0.62, 3.2, z]), glow(new THREE.MeshLambertMaterial({ color: '#ffe2a8', emissive: PALETTE.lampPool, emissiveIntensity: 2.2 }), 1)));
  const pt = new THREE.PointLight(PALETTE.lampPool, 26, 10, 1.6); pt.position.set(x + 0.62, 3.0, z); g.add(pt);
  return g;
}
function mailbox() {
  const g = new THREE.Group(); g.name = 'mailbox';
  g.add(shadowed(new THREE.Mesh(merge([place(new THREE.BoxGeometry(0.1, 1.1, 0.1), [0, 0.55, 0])]), lam(PALETTE.pole))));
  g.add(shadowed(new THREE.Mesh(merge([place(roundedBox(0.3, 0.32, 0.55, 0.14), [0, 1.25, 0]), place(new THREE.BoxGeometry(0.03, 0.22, 0.06), [0.17, 1.42, -0.1])]), lam(PALETTE.truckRed))));
  return g;
}

// ---------------------------------------------------------------- foreground dressing (gate 1: the lower third carries objects)
const inClear = (x, z, clear) => clear.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r);

/** Small rock clusters: one bigger rock and 2–4 pebbles each, half sunk. centres: [[x, z, size]]. One InstancedMesh. */
function rockClusters(centres, R) {
  const mats = [], tones = [];
  for (const [x, z, k] of centres) {
    const n = 3 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      const s = (i === 0 ? 0.5 : 0.16 + R() * 0.2) * k, a = R() * Math.PI * 2, d = i === 0 ? 0 : (0.28 + R() * 0.3) * k;
      mats.push(new THREE.Matrix4().compose(new THREE.Vector3(x + Math.cos(a) * d, s * 0.16, z + Math.sin(a) * d),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 0.5, R() * Math.PI * 2, R() * 0.4)), new THREE.Vector3(s, s * 0.7, s * 0.9)));
      tones.push(0.8 + R() * 0.3);
    }
  }
  const m = instanced(new THREE.DodecahedronGeometry(0.5, 0), lam(PALETTE.rock, { flatShading: true }), mats);
  tones.forEach((v, i) => m.setColorAt(i, new THREE.Color(v, v, v)));
  m.name = 'fg-rocks'; return m;
}

/** One dry grass tuft: thin splayed cones, ink-dark at the base fading to straw at the tips (vertex colours). */
function tuftGeometry() {
  const R = rng(61), parts = [], ink = new THREE.Color(PALETTE.ink), tip = new THREE.Color(PALETTE.grassDry), c = new THREE.Color();
  for (let i = 0; i < 9; i++) {
    const h = 0.24 + R() * 0.22, a = (i / 9) * Math.PI * 2 + R() * 0.5, lean = 0.2 + R() * 0.45;
    const g = new THREE.ConeGeometry(0.022, h, 3, 1).translate(0, h / 2, 0).toNonIndexed();
    g.rotateZ(lean); g.rotateY(a);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let j = 0; j < p.count; j++) { const k = Math.min(1, Math.max(0, p.getY(j) / 0.22)); c.copy(ink).lerp(tip, k * k * (3 - 2 * k)); col.set([c.r, c.g, c.b], j * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  }
  return merge(parts);
}

/** A flat ribbon on the sand along points [[x, z], ...] (uv: u across 0..1, v = metres / vTile). */
function ribbonGeometry(points, width, { y = 0.012, vTile = 3, n = 48 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, y, z)));
  const pos = [], uv = [], nor = [], idx = [], side = new THREE.Vector3();
  let len = 0, prev = null;
  for (let i = 0; i <= n; i++) {
    const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n);
    side.set(t.z, 0, -t.x).normalize().multiplyScalar(width / 2);
    if (prev) len += p.distanceTo(prev); prev = p;
    pos.push(p.x - side.x, y, p.z - side.z, p.x + side.x, y, p.z + side.z);
    uv.push(0, len / vTile, 1, len / vTile); nor.push(0, 1, 0, 0, 1, 0);
    if (i) { const b = (i - 1) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  // make both windings face up
  g.computeVertexNormals(); const nv = g.attributes.normal; for (let i = 0; i < nv.count; i++) nv.setXYZ(i, 0, 1, 0);
  return g;
}

/**
 * Foreground dressing 1.5–9 m in front of the origin (+z) and to the sides: rock clusters, dry grass tufts,
 * tyre tracks painted as darker stripes in the sand, two half-buried planks. `clear`: [[x, z, r]] circles kept empty.
 */
export function desertForeground({ seed = 71, clear = [] } = {}) {
  const R = rng(seed), keep = [[0, 0, 1.4], ...clear], g = new THREE.Group(); g.name = 'foreground';
  const pick = (x0, x1, z0, z1) => { for (let k = 0; k < 20; k++) { const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0); if (!inClear(x, z, keep)) return [x, z]; } return null; };
  // rock clusters: a near band right in front of the subjects, then a wider scatter and the sides
  const centres = [];
  for (let i = 0; i < 4; i++) { const p = pick(-1.8, 1.8, 1.6, 3.6); if (p) centres.push([...p, 0.6 + R() * 0.35]); }
  for (let i = 0; i < 6; i++) { const p = pick(-7, 7, 3.6, 9); if (p) centres.push([...p, 0.65 + R() * 0.4]); }
  for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) { const p = pick(3, 10, -3, 1.5); if (p) centres.push([sx * p[0], p[1], 0.8 + R() * 0.5]); }
  g.add(rockClusters(centres, R));
  // grass tufts in little clumps
  const tm = [];
  const clump = (x, z) => { const n = 1 + Math.floor(R() * 3); for (let i = 0; i < n; i++) { const s = 0.75 + R() * 0.55, a = R() * Math.PI * 2, d = i ? 0.15 + R() * 0.25 : 0; tm.push(M([x + Math.cos(a) * d, 0, z + Math.sin(a) * d], R() * Math.PI * 2, s)); } };
  for (let i = 0; i < 7; i++) { const p = pick(-1.6, 1.6, 1.5, 3.6); if (p) clump(...p); }
  for (let i = 0; i < 14; i++) { const p = pick(-7, 7, 3.6, 9); if (p) clump(...p); }
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const p = pick(2.5, 10, -3.5, 1.5); if (p) clump(sx * p[0], p[1]); }
  const tufts = instanced(tuftGeometry(), lam('#ffffff', { vertexColors: true }), tm); tufts.receiveShadow = false; tufts.name = 'fg-tufts';
  g.add(tufts);
  // tyre tracks: two curving pairs crossing the foreground
  const trackTex = trackTexture();
  const trackMat = blendKeepAlpha(lam(mixHex(PALETTE.sandShade, PALETTE.ink, 0.12), { map: trackTex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const tracks = new THREE.Mesh(merge([
    ribbonGeometry([[-11, 9], [-4, 4.4], [1.5, 2.6], [7, 1.4], [13, -1.2]], 1.9),
    ribbonGeometry([[3.5, 10], [4.6, 5.5], [4.2, 2.8], [6.5, -0.6], [11, -3.2]], 1.9, { y: 0.014 }),
  ]), trackMat);
  tracks.receiveShadow = true; tracks.renderOrder = 1; tracks.name = 'fg-tracks';
  g.add(tracks);
  // two half-buried planks
  const wood = woodTexture();
  const planks = [];
  for (const [x, z, yaw, tilt, len] of [[-2.4, 3.1, 0.6, 0.22, 1.5], [3.3, 5.6, -0.9, -0.18, 1.2]]) {
    if (inClear(x, z, keep)) continue;
    planks.push(place(new THREE.BoxGeometry(len, 0.07, 0.24), [x, 0.07, z], [0.08, yaw, tilt]));
  }
  if (planks.length) { const pm = shadowed(new THREE.Mesh(merge(planks), lam(PALETTE.plank, { map: wood }))); pm.name = 'fg-planks'; g.add(pm); }
  return g;
}

/**
 * The desert-day exterior with the town edge around the origin (characters stand near 0,0,0; the town is toward −z).
 * `night` (cobalt, moonlight, a street lamp) and `sunset` (violet-pink sky, a low warm sun from the front) relight it.
 * `foreground` (default on) adds the near dressing (desertForeground); `clear` keeps [[x, z, r]] circles empty of it.
 * Returns { sun, hemi, items } so shots can fit the sun and find landmarks.
 */
export function buildDesert(world, { clouds = true, haze = 0.0064, foreground = true, clear = [], night = false, sunset = false } = {}) {
  const s = world.scene;
  s.add(night ? makeSky({ zenith: PALETTE.nightZenith, horizon: PALETTE.nightHorizon, stars: true })
    : sunset ? makeSky({ zenith: PALETTE.sunsetZenith, horizon: PALETTE.sunsetHorizon }) : makeSky());
  s.fog = new THREE.FogExp2(night ? PALETTE.nightHaze : sunset ? PALETTE.sunsetHaze : PALETTE.haze, haze);
  const { sun, hemi } = night
    ? addDaylight(s, { dir: [0.45, 0.8, 0.25], sun: 1.6, hemi: 0.9, color: PALETTE.moon, sky: PALETTE.nightHemiSky, ground: PALETTE.nightHemiGround })
    : sunset ? addDaylight(s, { dir: [0.7, 0.3, 0.65], sun: 3.2, hemi: 0.95, color: PALETTE.sunsetSun, sky: PALETTE.sunsetHemiSky, ground: PALETTE.sunsetHemiGround })
      : addDaylight(s);
  if (night) { world.grade = 'night'; s.add(streetLamp([-1.9, -1.7])); }
  world.sun = sun;
  s.add(makeSandFloor());
  s.add(duneRing({ r0: 75, r1: 240, count: 30 }));
  s.add(duneRing({ r0: 55, r1: 80, count: 10, seed: 9 }));
  if (clouds) {
    const R = rng(4), list = [];
    for (let i = 0; i < 14; i++) { const a = -Math.PI * (0.05 + R() * 0.9), r = 260 + R() * 240; list.push({ pos: [Math.cos(a) * r, 55 + R() * 70, Math.sin(a) * r], size: 7 + R() * 7, seed: i + 3, yaw: R() * 3 }); }
    for (let i = 0; i < 6; i++) { const a = Math.PI * (0.1 + R() * 0.8), r = 300 + R() * 200; list.push({ pos: [Math.cos(a) * r, 60 + R() * 60, Math.sin(a) * r], size: 8 + R() * 6, seed: i + 40 }); }
    s.add(makeClouds(list));
  }
  const items = {};
  items.shack = shack(); items.shack.position.set(-7.5, 0, -9.5); items.shack.rotation.y = 0.25; s.add(items.shack);
  items.pad = makeConcretePad(7, 4); items.pad.position.set(-6.7, 0, -5.6); items.pad.rotation.y = 0.25; s.add(items.pad);
  items.tower = waterTower(); items.tower.position.set(9, 0, -19); s.add(items.tower);
  items.fence = fence(-17, 17, -4.2, [-2.2, 2.4]); s.add(items.fence);
  items.crates = crates([[3.6, 0, -3.0, 0.2], [4.5, 0, -2.8, -0.15], [4.0, 0.9, -2.9, 0.4], [-11.5, 0, -6.6, 0.1]]); s.add(items.crates);
  items.barrels = barrels([[-3.9, -6.6, 0], [-3.1, -6.9, 1], [-3.5, -7.6, 2], [12.5, -7.5, 0]]); s.add(items.barrels);
  items.cacti = cacti([[-14, -11, 1.0, 0.4], [15.5, -9, 1.15, 2.0], [-22, -24, 1.3, 1.0], [24, -30, 1.4, 0.2], [4, -36, 1.2, 2.5], [-6, 7, 0.9, 1.2], [11, 6, 1.0, 0.7], [-30, -6, 1.3, 2.2], [33, -12, 1.25, 1.4]]); s.add(items.cacti);
  const pl = []; for (let k = 0; k < 7; k++) pl.push([-13 - k * 0.6, -14 - k * 14]); items.poles = poles(pl); s.add(items.poles);
  items.rocks = rocks([[2.8, 1.6, 0.7, 0.3], [-2.6, 2.2, 0.5, 1.2], [6.5, -1, 0.9, 2.0], [-9, -2.5, 1.1, 0.8], [13, -2, 1.4, 1.6], [-16, -15, 1.6, 0.2], [18, -20, 1.8, 2.4], [-4.5, 4.5, 0.6, 0.6], [8, 4.5, 0.8, 1.9]]); s.add(items.rocks);
  items.sign = signpost(); items.sign.position.set(-2.6, 0, -2.8); items.sign.rotation.y = 0.35; s.add(items.sign);
  items.mailbox = mailbox(); items.mailbox.position.set(-4.4, 0, -4.9); items.mailbox.rotation.y = 0.25; s.add(items.mailbox);
  if (foreground) { items.foreground = desertForeground({ clear }); s.add(items.foreground); }
  return { sun, hemi, items };
}

// ---------------------------------------------------------------- interior
function framedPictureTexture() {
  // background gag: a cactus wearing sunglasses, framed
  return paintedTexture('pic-cactus', 256, 320, (ctx, w, h) => {
    ctx.fillStyle = '#ffe7a3'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2fb84f'; ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 6; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.roundRect(98, 70, 60, 210, 30); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(48, 130, 34, 90, 17); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(174, 110, 34, 80, 17); ctx.fill(); ctx.stroke();
    ctx.fillStyle = PALETTE.ink; ctx.beginPath(); ctx.roundRect(92, 110, 32, 20, 6); ctx.fill(); ctx.beginPath(); ctx.roundRect(132, 110, 32, 20, 6); ctx.fill(); ctx.fillRect(120, 114, 16, 5);
    ctx.beginPath(); ctx.arc(128, 160, 12, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.fillStyle = '#e8a24c'; ctx.fillRect(0, 280, w, 40);
  }, { repeat: false });
}
function beamTexture(bars) {
  return paintedTexture(`beam-${bars}`, 256, 64, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0.0)'); g.addColorStop(0.2, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0.15)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';
    for (let i = 1; i <= bars; i++) ctx.fillRect((i / (bars + 1)) * w - 7, 0, 14, h);
  }, { repeat: false });
}

function rugTexture() {
  // a rectangular rug: cream field, teal border, a row of diamonds (lightness and colour both: it is a hero surface)
  return paintedTexture('rug-2', 512, 320, (ctx, w, h) => {
    ctx.fillStyle = PALETTE.roomTeal; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff4dc'; ctx.fillRect(26, 26, w - 52, h - 52);
    ctx.fillStyle = PALETTE.hatYellow; ctx.fillRect(44, 44, w - 88, h - 88);
    ctx.fillStyle = '#fff4dc'; ctx.fillRect(58, 58, w - 116, h - 116);
    ctx.fillStyle = PALETTE.roomTeal;
    for (let i = 0; i < 5; i++) { const x = 110 + i * 73, y = h / 2; ctx.beginPath(); ctx.moveTo(x, y - 46); ctx.lineTo(x + 30, y); ctx.lineTo(x, y + 46); ctx.lineTo(x - 30, y); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = PALETTE.roomHue;
    for (let i = 0; i < 5; i++) { const x = 110 + i * 73, y = h / 2; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill(); }
  }, { repeat: false });
}
function clockTexture() {
  return paintedTexture('clock', 128, 128, (ctx, w) => {
    ctx.fillStyle = '#fff8ea'; ctx.beginPath(); ctx.arc(w / 2, w / 2, 58, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 8; ctx.stroke(); ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44); ctx.lineTo(64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52); ctx.stroke(); }
    ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64, 30); ctx.stroke(); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(92, 74); ctx.stroke();
  }, { repeat: false });
}

/**
 * The hot-pink room (8 × 6 m, 3.2 m high, open toward +z where the camera is). Pink owns the walls; the floor is
 * honey wood, the trim white, the sofa and rug teal, so the pink reads as a colour, not as a pink fog.
 * A barred window in the left wall lets the sun in as stripes; a pendant lamp makes a warm pool (spot, 768 shadow map)
 * around `poolAt`; the fill light is low so the pool, the stripes and the dark corners carry the room (fix round).
 */
export function buildRoom(world, { poolAt = [0.6, -0.6] } = {}) {
  const s = world.scene;
  const hue = PALETTE.roomHue, dark = PALETTE.roomDark, wains = PALETTE.roomWainscot;
  const W = 8, D = 6, Hh = 3.2, WY = 1.0;                                // WY: wainscot height
  const wall = wallpaperTexture().clone(); wall.needsUpdate = true; wall.repeat.set(5, 2);
  const wood = woodTexture().clone(); wood.needsUpdate = true; wood.repeat.set(4, 4);
  const wallMat = lam(hue, { map: wall }), wainsMat = lam(wains, { map: wood }), trim = lam('#fff6ea');
  // floor (honey wood), ceiling (cream), back wall, right wall: pink paper above a deep wainscot
  s.add(shadowed(new THREE.Mesh(place(new THREE.BoxGeometry(W + 2, 0.2, D + 6), [0, -0.1, 1]), lam(PALETTE.roomFloor, { map: wood })), false));
  s.add(shadowed(new THREE.Mesh(place(new THREE.BoxGeometry(W + 2, 0.3, D + 1), [0, Hh + 0.15, -0.5]), lam('#ffe9dc'))));
  s.add(shadowed(new THREE.Mesh(place(new THREE.BoxGeometry(W + 2, Hh - WY, 0.3), [0, WY + (Hh - WY) / 2, -D / 2 - 0.15]), wallMat)));
  s.add(shadowed(new THREE.Mesh(place(new THREE.BoxGeometry(W + 2, WY, 0.3), [0, WY / 2, -D / 2 - 0.15]), wainsMat)));
  s.add(shadowed(new THREE.Mesh(place(new THREE.BoxGeometry(0.3, Hh - WY, D + 1), [W / 2 + 0.15, WY + (Hh - WY) / 2, -0.5]), wallMat)));
  s.add(shadowed(new THREE.Mesh(place(new THREE.BoxGeometry(0.3, WY, D + 1), [W / 2 + 0.15, WY / 2, -0.5]), wainsMat)));
  // white chair rail and skirting on the back and right walls
  s.add(shadowed(new THREE.Mesh(merge([
    place(new THREE.BoxGeometry(W + 2, 0.08, 0.06), [0, WY, -D / 2 + 0.03]), place(new THREE.BoxGeometry(W + 2, 0.14, 0.05), [0, 0.07, -D / 2 + 0.025]),
    place(new THREE.BoxGeometry(0.06, 0.08, D + 1), [W / 2 - 0.03, WY, -0.5]), place(new THREE.BoxGeometry(0.05, 0.14, D + 1), [W / 2 - 0.025, 0.07, -0.5]),
  ]), trim)));
  // left wall with a window hole (z −1.6..0.2, y 1.0..2.4)
  const wx0 = -1.6, wx1 = 0.2, wy0 = 1.0, wy1 = 2.4, x = -W / 2 - 0.15;
  const lw = [place(new THREE.BoxGeometry(0.3, Hh, wx0 + D / 2 + 0.5), [x, Hh / 2, (-D / 2 - 0.5 + wx0) / 2]), place(new THREE.BoxGeometry(0.3, Hh, D / 2 + 0.5 - wx1), [x, Hh / 2, (wx1 + D / 2 + 0.5) / 2]),
    place(new THREE.BoxGeometry(0.3, wy0, wx1 - wx0), [x, wy0 / 2, (wx0 + wx1) / 2]), place(new THREE.BoxGeometry(0.3, Hh - wy1, wx1 - wx0), [x, (Hh + wy1) / 2, (wx0 + wx1) / 2])];
  s.add(shadowed(new THREE.Mesh(merge(lw), wallMat)));
  // window frame + bars (shadow casting), yellow curtains either side
  const bars = [];
  for (let i = 1; i <= 4; i++) bars.push(place(new THREE.CylinderGeometry(0.035, 0.035, wy1 - wy0, 8), [x + 0.05, (wy0 + wy1) / 2, wx0 + ((wx1 - wx0) * i) / 5]));
  bars.push(place(new THREE.BoxGeometry(0.08, 0.08, wx1 - wx0), [x + 0.05, (wy0 + wy1) / 2, (wx0 + wx1) / 2]));
  bars.push(place(new THREE.BoxGeometry(0.2, 0.12, wx1 - wx0 + 0.2), [x + 0.12, wy0, (wx0 + wx1) / 2]), place(new THREE.BoxGeometry(0.2, 0.12, wx1 - wx0 + 0.2), [x + 0.12, wy1, (wx0 + wx1) / 2]));
  s.add(shadowed(new THREE.Mesh(merge(bars), lam('#ffffff'))));
  s.add(shadowed(new THREE.Mesh(merge([place(roundedBox(0.12, 1.9, 0.42, 0.05), [x + 0.25, 1.65, wx0 - 0.3]), place(roundedBox(0.12, 1.9, 0.42, 0.05), [x + 0.25, 1.65, wx1 + 0.3])]), lam(PALETTE.hatYellow))));
  // outside the window: bright sky card so the window reads as daylight
  s.add(new THREE.Mesh(place(new THREE.PlaneGeometry(D, 4), [x - 3, 1.7, -0.7], [0, Math.PI / 2, 0]), new THREE.MeshBasicMaterial({ color: '#9fd0ff', fog: false })));

  // lights: a LOW fill (was 2.0 in the room hue, which flattened everything), sun through the window, warm spot pool
  const hemi = new THREE.HemisphereLight(mixHex(hue, '#ffffff', 0.55), mixHex(dark, '#2a0a20', 0.4), 0.85); s.add(hemi);
  const sun = new THREE.DirectionalLight(PALETTE.sun, 7.5);
  sun.userData.dir = new THREE.Vector3(-1, 0.95, -0.12).normalize();
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  s.add(sun, sun.target); fitSun(sun, [0, -0.5], 6.5, 0); world.sun = sun;
  const [px, pz] = poolAt;
  const spot = new THREE.SpotLight(PALETTE.lampPool, 55, 9, 0.66, 0.6, 2);
  spot.position.set(px, Hh - 0.55, pz); spot.target.position.set(px, 0, pz + 0.1);
  spot.castShadow = true; spot.shadow.mapSize.set(768, 768); spot.shadow.bias = -0.0008; spot.shadow.normalBias = 0.02;
  s.add(spot, spot.target);
  // pendant lamp: cord + glowing shade (dimmer than before: it blew out to a white blob)
  const shadeMat = glow(new THREE.MeshLambertMaterial({ color: '#ffd9a0', emissive: PALETTE.lampPool, emissiveIntensity: 1.1, side: THREE.DoubleSide }), 0.5);
  s.add(new THREE.Mesh(place(new THREE.CylinderGeometry(0.015, 0.015, 0.45), [px, Hh - 0.22, pz]), lam(PALETTE.ink)));
  s.add(new THREE.Mesh(place(new THREE.CylinderGeometry(0.16, 0.36, 0.3, 24, 1, true), [px, Hh - 0.58, pz]), shadeMat));
  // sunbeam: soft additive slab from the window along the sun, striped by the bars
  const beamMat = blendKeepAlpha(new THREE.MeshBasicMaterial({ map: beamTexture(4), color: '#fff0d2', opacity: 0.2, side: THREE.DoubleSide, fog: false }), true);
  const L = 3.6, beam = new THREE.Mesh(new THREE.BoxGeometry(L, wy1 - wy0, wx1 - wx0).translate(L / 2, 0, 0), beamMat);
  beam.position.set(x + 0.1, (wy0 + wy1) / 2, (wx0 + wx1) / 2);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), sun.userData.dir.clone().negate());
  s.add(beam);

  // furniture: teal sofa with yellow and white cushions (contrast against the pink)
  const sofa = merge([place(roundedBox(2.6, 0.5, 1.0, 0.15), [2.3, 0.45, -2.35]), place(roundedBox(2.6, 0.9, 0.3, 0.13), [2.3, 0.85, -2.8]),
    place(roundedBox(0.3, 0.7, 1.0, 0.13), [1.05, 0.55, -2.35]), place(roundedBox(0.3, 0.7, 1.0, 0.13), [3.55, 0.55, -2.35])]);
  s.add(shadowed(new THREE.Mesh(sofa, lam(PALETTE.roomTeal))));
  s.add(shadowed(new THREE.Mesh(place(roundedBox(0.9, 0.35, 0.5, 0.12), [1.85, 0.8, -2.25]), lam(PALETTE.hatYellow))));
  s.add(shadowed(new THREE.Mesh(place(roundedBox(0.9, 0.35, 0.5, 0.12), [2.85, 0.8, -2.25]), lam('#fff6ea'))));
  // side table + table lamp (glowing shade, small point light, no shadow)
  const woodMat = lam(PALETTE.roomFloor, { map: woodTexture() });
  s.add(shadowed(new THREE.Mesh(merge([place(new THREE.CylinderGeometry(0.35, 0.35, 0.06, 24), [-1.9, 0.7, -2.4]), place(new THREE.CylinderGeometry(0.05, 0.08, 0.7, 10), [-1.9, 0.35, -2.4]), place(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 20), [-1.9, 0.02, -2.4])]), woodMat)));
  s.add(shadowed(new THREE.Mesh(place(new THREE.CylinderGeometry(0.03, 0.09, 0.35, 10), [-1.9, 0.9, -2.4]), lam(PALETTE.ink))));
  s.add(new THREE.Mesh(place(new THREE.CylinderGeometry(0.13, 0.24, 0.28, 20, 1, true), [-1.9, 1.2, -2.4]), shadeMat));
  const pt = new THREE.PointLight(PALETTE.lampPool, 3, 4, 2); pt.position.set(-1.9, 1.2, -2.2); s.add(pt);
  // bookshelf with books
  s.add(shadowed(new THREE.Mesh(merge([place(new THREE.BoxGeometry(1.6, 0.06, 0.4), [-0.4, 1.4, -2.8]), place(new THREE.BoxGeometry(1.6, 0.06, 0.4), [-0.4, 1.95, -2.8])]), woodMat)));
  const R = rng(17), cols = [PALETTE.roomTeal, dark, '#ffffff', PALETTE.hatYellow, PALETTE.truckRed, PALETTE.outfitPurple];
  const books = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.38, 0.3).translate(0, 0.19, 0), lam('#ffffff'), 26);
  let i = 0;
  for (const y of [1.43, 1.98]) { let bx = -1.12; while (bx < 0.3 && i < 26) { const s2 = 0.85 + R() * 0.25, tilt = R() < 0.12 ? 0.25 : 0; books.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(bx, y, -2.8), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, tilt)), new THREE.Vector3(1, s2, 1))); books.setColorAt(i, new THREE.Color(cols[Math.floor(R() * cols.length)])); bx += 0.1 + (tilt ? 0.08 : 0); i++; } }
  books.count = i; shadowed(books); s.add(books);
  // rectangular patterned rug in the lamp pool (the old round one read as a target)
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.9).rotateX(-Math.PI / 2).translate(px, 0.012, pz + 0.35), lam('#ffffff', { map: rugTexture() }));
  rug.receiveShadow = true; s.add(rug);
  // picture frame gag on the back wall, a clock over the sofa
  s.add(shadowed(new THREE.Mesh(place(roundedBox(1.0, 1.2, 0.08, 0.03), [-1.0, 2.55, -2.97]), lam(PALETTE.hatYellow))));
  s.add(new THREE.Mesh(place(new THREE.PlaneGeometry(0.8, 1.0), [-1.0, 2.55, -2.92]), lam('#ffffff', { map: framedPictureTexture(), emissive: '#ffffff', emissiveIntensity: 0.15, emissiveMap: framedPictureTexture() })));
  s.add(new THREE.Mesh(new THREE.CircleGeometry(0.32, 40).translate(2.3, 2.35, -2.98), lam('#ffffff', { map: clockTexture() })));
  // a white door in the right wall
  s.add(shadowed(new THREE.Mesh(merge([place(new THREE.BoxGeometry(0.08, 2.3, 1.15), [W / 2 - 0.02, 1.15, 0.6]), place(new THREE.BoxGeometry(0.1, 0.1, 1.35), [W / 2 - 0.03, 2.35, 0.6])]), trim)));
  s.add(shadowed(new THREE.Mesh(place(new THREE.SphereGeometry(0.06, 12, 8), [W / 2 - 0.1, 1.05, 0.15]), lam(PALETTE.hatYellow))));
  // potted plant by the window
  s.add(shadowed(new THREE.Mesh(merge([place(new THREE.CylinderGeometry(0.25, 0.18, 0.45, 16), [-3.4, 0.22, 1.2])]), lam(PALETTE.towerTank))));
  s.add(shadowed(new THREE.Mesh(merge([place(new THREE.IcosahedronGeometry(0.45, 1), [-3.4, 0.85, 1.2]), place(new THREE.IcosahedronGeometry(0.32, 1), [-3.2, 1.2, 1.05])]), lam('#2fb84f', { flatShading: true }))));
  return { sun, hemi, spot };
}

// ---------------------------------------------------------------- truck cab (fix round 3: a second place)
function gaugeTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 200; const x = c.getContext('2d');
  x.fillStyle = '#1b2034'; x.beginPath(); x.roundRect(0, 0, 512, 200, 40); x.fill();
  for (const [cx, lab] of [[140, 'MPH'], [372, 'FUEL']]) {
    x.fillStyle = '#fff8e8'; x.beginPath(); x.arc(cx, 100, 82, 0, Math.PI * 2); x.fill(); x.lineWidth = 10; x.strokeStyle = '#c9cdd8'; x.stroke();
    x.strokeStyle = PALETTE.ink; x.lineWidth = 5;
    for (let i = 0; i <= 8; i++) { const a = Math.PI * (0.8 + (i / 8) * 1.4); x.beginPath(); x.moveTo(cx + Math.cos(a) * 62, 100 + Math.sin(a) * 62); x.lineTo(cx + Math.cos(a) * 74, 100 + Math.sin(a) * 74); x.stroke(); }
    x.fillStyle = PALETTE.ink; x.font = '900 22px Montserrat, sans-serif'; x.textAlign = 'center'; x.fillText(lab, cx, 150);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/**
 * Inside a pickup's cab, parked in the desert (or the night desert): painted dash with two gauges whose needles move,
 * a steering wheel, a bench seat, open windshield and side windows, the hood out front, an optional fuzzy-dice gag.
 * The cab faces −z with its floor at Y0 (0.55 m); seat cards with `card.at(...cab.driver)` (their legs go under the
 * floor). Shots: through the windshield from the hood (cab.windshield), the driver's view over the wheel (cab.pov),
 * the side window (cab.side). Returns { driver, passenger, pov, windshield, side, Y0, setSpeed(t → 0..1) }.
 */
export function buildCab(world, { color = PALETTE.truckRed, night = false, dice = true, seat = PALETTE.roomTeal } = {}) {
  const s = world.scene, Y0 = 0.55;
  const d = buildDesert(world, { night, clear: [[0, 0, 3.2], [0, -2.6, 2.2]] });
  fitSun(d.sun, [0, -1], 9);
  const paint = lam(color), dash = lam('#2b3350'), inner = lam(mixHex(color, '#ffffff', 0.12)), vinyl = lam(seat), cream = lam('#f3e6cf'), chrome = lam('#d9dde6');
  const P = (g, at, r) => place(g, at, r);
  const parts = (list, mat, cast = true) => { const m = shadowed(new THREE.Mesh(merge(list), mat), cast); s.add(m); return m; };
  // body shell: floor, hood, door panels, back wall, roof, pillars
  parts([P(new THREE.BoxGeometry(1.8, 0.12, 1.9), [0, Y0 - 0.06, -0.05]), P(new THREE.BoxGeometry(1.8, Y0 - 0.15, 3.6), [0, (Y0 + 0.15) / 2 - 0.05, -0.9])], lam(PALETTE.tire));
  parts([P(roundedBox(1.84, 0.4, 1.75, 0.12), [0, Y0 + 0.55, -1.85]), P(new THREE.BoxGeometry(1.84, 0.5, 0.3), [0, Y0 + 0.6, -1.0]), P(roundedBox(1.9, 0.18, 0.3, 0.06), [0, Y0 + 0.35, -2.75])], paint);
  parts([P(new THREE.BoxGeometry(0.08, 0.85, 1.85), [-0.9, Y0 + 0.42, -0.05]), P(new THREE.BoxGeometry(0.08, 0.85, 1.85), [0.9, Y0 + 0.42, -0.05])], inner);
  parts([P(new THREE.BoxGeometry(1.84, 1.1, 0.08), [0, Y0 + 0.55, 0.88]), P(new THREE.BoxGeometry(1.84, 0.14, 0.08), [0, Y0 + 1.73, 0.88]),
    P(new THREE.BoxGeometry(0.22, 0.6, 0.08), [-0.81, Y0 + 1.4, 0.88]), P(new THREE.BoxGeometry(0.22, 0.6, 0.08), [0.81, Y0 + 1.4, 0.88])], inner);
  parts([P(roundedBox(1.92, 0.1, 1.55, 0.04), [0, Y0 + 1.85, 0.12])], paint);
  parts([P(new THREE.PlaneGeometry(1.8, 1.5), [0, Y0 + 1.795, 0.12], [Math.PI / 2, 0, 0])], cream, false);
  // A-pillars (windshield frame), B-pillars, the header and the window sills
  const pillar = (x) => { const g = new THREE.BoxGeometry(0.07, 1.0, 0.07); g.rotateX(-0.42); return P(g, [x, Y0 + 1.34, -0.74]); };
  parts([pillar(-0.88), pillar(0.88), P(new THREE.BoxGeometry(1.84, 0.08, 0.08), [0, Y0 + 1.8, -0.55]),
    P(new THREE.BoxGeometry(0.07, 0.95, 0.07), [-0.9, Y0 + 1.32, 0.6]), P(new THREE.BoxGeometry(0.07, 0.95, 0.07), [0.9, Y0 + 1.32, 0.6]),
    P(new THREE.BoxGeometry(0.1, 0.06, 1.85), [-0.9, Y0 + 0.86, -0.05]), P(new THREE.BoxGeometry(0.1, 0.06, 1.85), [0.9, Y0 + 0.86, -0.05])], paint);
  // dash: dark body, painted top, the gauge cluster in front of the driver
  parts([P(roundedBox(1.76, 0.36, 0.5, 0.08), [0, Y0 + 0.7, -0.75])], dash);
  parts([P(roundedBox(1.8, 0.07, 0.56, 0.035), [0, Y0 + 0.9, -0.77])], paint);
  const gauges = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.195).translate(-0.4, Y0 + 0.72, -0.498), lam('#ffffff', { map: gaugeTexture(), emissive: '#ffffff', emissiveIntensity: 0.25, emissiveMap: gaugeTexture() }));
  s.add(gauges);
  const needles = [-0.531, -0.269].map((x) => { const n = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.055, 0.004).translate(0, 0.0275, 0), lam(PALETTE.truckRed, { emissive: PALETTE.truckRed, emissiveIntensity: 0.4 })); n.position.set(x, Y0 + 0.722, -0.494); s.add(n); return n; });
  // steering wheel on its column, three spokes, top tipped toward the windshield
  const wheel = new THREE.Group(); wheel.position.set(-0.4, Y0 + 0.86, -0.36); wheel.rotation.x = -0.75;
  wheel.add(shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 10, 40), lam(PALETTE.ink))));
  wheel.add(shadowed(new THREE.Mesh(merge([P(new THREE.BoxGeometry(0.36, 0.03, 0.02), [0, 0, 0]), P(new THREE.BoxGeometry(0.03, 0.18, 0.02), [0, -0.09, 0]), P(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 16), [0, 0, 0], [Math.PI / 2, 0, 0])]), chrome)));
  wheel.add(shadowed(new THREE.Mesh(P(new THREE.CylinderGeometry(0.025, 0.03, 0.4, 10), [0, 0, -0.2], [Math.PI / 2, 0, 0]), dash)));
  s.add(wheel);
  // bench seat
  parts([P(roundedBox(1.66, 0.18, 0.55, 0.07), [0, Y0 + 0.38, 0.5]), P(roundedBox(1.66, 0.85, 0.16, 0.07), [0, Y0 + 0.88, 0.8], [-0.12, 0, 0])], vinyl);
  // rear-view mirror and the dice
  parts([P(roundedBox(0.26, 0.08, 0.03, 0.015), [0.05, Y0 + 1.66, -0.52]), P(new THREE.BoxGeometry(0.02, 0.1, 0.02), [0.05, Y0 + 1.74, -0.52])], chrome);
  const diceG = new THREE.Group(); diceG.position.set(0.05, Y0 + 1.62, -0.52);
  if (dice) {
    const dm = lam(PALETTE.roomHue), cord = lam(PALETTE.ink);
    diceG.add(new THREE.Mesh(P(new THREE.CylinderGeometry(0.004, 0.004, 0.16), [0, -0.08, 0]), cord));
    for (const [x, y] of [[-0.035, -0.18], [0.04, -0.2]]) diceG.add(shadowed(new THREE.Mesh(P(roundedBox(0.07, 0.07, 0.07, 0.015), [x, y, 0], [0.3, 0.5, 0.2]), dm)));
    s.add(diceG);
  }
  // a soft warm fill under the roof so the dash and seat read (the roof shades them from the sun)
  const fill = new THREE.PointLight(night ? '#7f8fd6' : '#ffe2b8', night ? 0.8 : 1.4, 3, 2); fill.position.set(0, Y0 + 1.1, 0.4); s.add(fill);
  let speed = () => 0;
  world.onUpdate((t) => {
    const k = speed(t);
    needles[0].rotation.z = 1.1 - 2.2 * k; needles[1].rotation.z = 0.6 - 0.15 * Math.sin(t * 0.7);
    wheel.rotation.z = 0.08 * Math.sin(t * 1.3) * (0.3 + k);
    diceG.rotation.z = 0.12 * Math.sin(t * 3.1) * (0.4 + k); diceG.rotation.x = 0.05 * Math.sin(t * 2.3);
  });
  return {
    Y0, items: d.items, sun: d.sun,
    driver: [-0.4, Y0 - 0.1, 0.32], passenger: [0.45, Y0 - 0.1, 0.36],
    /** Camera keys for the cab's three standard set-ups (driver's seat; mirror x for the passenger). */
    windshield: { pos: [-0.3, Y0 + 1.45, -2.6], look: [-0.4, Y0 + 1.15, 0.32], fov: 46 },
    pov: { pos: [-0.4, Y0 + 1.38, 0.62], look: [-0.3, Y0 + 1.0, -4], fov: 72 },
    side: { pos: [-2.4, Y0 + 1.3, 0.1], look: [-0.4, Y0 + 1.08, 0.3], fov: 42 },
    setSpeed(fn) { speed = fn; },
  };
}
