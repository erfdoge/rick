// Effects any story can use, all code-built and driven by time so any frame can be drawn in any order:
// steam/smoke clouds that grow, sound rings that spread or bounce, engine flames, falling debris, bubbles, a lattice tower.
import * as THREE from 'three';
import { glow, blendKeepAlpha } from './core.js';
import { merge } from './geom.js';
import { rng } from './textures.js';
import { cardSize } from './card.js';

const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

/** A cylinder strut from p to q (Vector3), radius r: for lattices, rails and pipes. */
export function strut(p, q, r = 0.05, seg = 6) {
  const len = p.distanceTo(q), g = new THREE.CylinderGeometry(r, r, len, seg);
  g.applyMatrix4(new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()), new THREE.Vector3(1, 1, 1)));
  return g;
}

/**
 * A square lattice tower (a launch tower, a crane, a pylon): four posts w apart, `levels` X-braced bays up to height h,
 * with floor decks every `deckEvery` bays. Returns one merged Mesh in `color` (instanced struts would cost more draw calls).
 */
export function latticeTower({ w = 4, h = 30, levels = 10, color = '#e2552b', r = 0.14, deckEvery = 3, deckColor = '#8a8f99' } = {}) {
  const parts = [], decks = [], s = w / 2, V = (x, y, z) => new THREE.Vector3(x, y, z), dy = h / levels;
  for (const [x, z] of [[s, s], [s, -s], [-s, s], [-s, -s]]) parts.push(strut(V(x, 0, z), V(x, h, z), r));
  for (let i = 0; i < levels; i++) {
    const y0 = i * dy, y1 = y0 + dy;
    const faces = [[[-s, s], [s, s]], [[s, s], [s, -s]], [[s, -s], [-s, -s]], [[-s, -s], [-s, s]]];
    for (const [[ax, az], [bx, bz]] of faces) {
      parts.push(strut(V(ax, y0, az), V(bx, y1, bz), r * 0.55), strut(V(bx, y0, bz), V(ax, y1, az), r * 0.55), strut(V(ax, y1, az), V(bx, y1, bz), r * 0.7));
    }
    if (i % deckEvery === deckEvery - 1) decks.push(new THREE.BoxGeometry(w + 0.4, 0.18, w + 0.4).translate(0, y1, 0));
  }
  const g = new THREE.Group(); g.name = 'lattice-tower';
  const m = new THREE.Mesh(merge(parts), new THREE.MeshLambertMaterial({ color })); m.castShadow = m.receiveShadow = true; g.add(m);
  if (decks.length) { const d = new THREE.Mesh(merge(decks), new THREE.MeshLambertMaterial({ color: deckColor })); d.castShadow = d.receiveShadow = true; g.add(d); }
  return g;
}

/**
 * A billowing cloud of puffs (steam, smoke, dust). `keys` = [[t, amount 0..1], …] grows and shrinks it; puffs rise and
 * roll outward from `at` over radius r and height h. Lit white (or `color`) like the cartoon clouds, a little glow.
 */
export function puffCloud({ at = [0, 0, 0], r = 8, h = 6, n = 60, size = 2.2, color = '#f4f6fa', shade = '#aebfe6', keys = [[0, 1]], seed = 3, roll = 0.25 } = {}) {
  const R = rng(seed), geo = new THREE.IcosahedronGeometry(1, 2);
  // part 3: white with a cool shaded side (the emissive floor is a cool blue, so the shade never goes clay-brown)
  const mat = glow(new THREE.MeshLambertMaterial({ color, emissive: shade, emissiveIntensity: 0.55 }), 0.15);
  const m = new THREE.InstancedMesh(geo, mat, n); m.name = 'puff-cloud'; m.castShadow = true; m.receiveShadow = true;
  const P = Array.from({ length: n }, () => ({ a: R() * Math.PI * 2, d: Math.sqrt(R()), y: R(), s: 0.55 + R() * 0.8, ph: R() * 6 }));
  const amount = (t) => { let v = keys[0][1]; for (let i = 0; i < keys.length; i++) { const [tk, vk] = keys[i]; if (t >= tk) { const nx = keys[i + 1]; v = nx ? vk + (nx[1] - vk) * smooth(tk, nx[0], t) : vk; } } return v; };
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  const update = (t) => {
    const k = Math.max(0, amount(t));
    P.forEach((p, i) => {
      const grow = Math.min(1, k * 1.2 - p.d * 0.2), d = p.d * r * (0.35 + 0.65 * k), a = p.a + roll * t * 0.1;
      pos.set(at[0] + Math.cos(a) * d, at[1] + p.y * h * k + Math.sin(t * 0.8 + p.ph) * 0.15 * size, at[2] + Math.sin(a) * d);
      const s = Math.max(0, grow) * size * p.s * (1 + 0.06 * Math.sin(t * 1.3 + p.ph));
      sc.setScalar(Math.max(1e-4, s)); mx.compose(pos, q, sc); m.setMatrixAt(i, mx);
    });
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
  };
  update(0); m.userData.update = update;
  return m;
}

/**
 * Sound rings: flat glowing rings that spread from `at` (a bell's ring, an engine's roar). mode 'spread' (they fly out and
 * fade), 'bounce' (they hit a surface at y = `floor` and come back up), 'fizzle' (small, short, soft). Active t0…t1.
 */
export function soundRings({ at = [0, 0, 0], t0 = 0, t1 = 3, every = 0.35, color = '#ffffff', r0 = 1, r1 = 9, life = 1.1, mode = 'spread', vy = -6, floor = 0, k = 1.6 } = {}) {
  const g = new THREE.Group(); g.name = 'sound-rings';
  const n = Math.ceil(life / every) + 1, rings = [];
  for (let i = 0; i < n; i++) {
    const mat = blendKeepAlpha(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: true, side: THREE.DoubleSide, fog: false }), true);
    const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.018, 6, 72), mat); m.rotation.x = Math.PI / 2; g.add(m); rings.push(m);
  }
  const fiz = mode === 'fizzle', cp = new THREE.Vector3();
  // lens guard: a ring passing close to the camera (its tube grows with its radius) fades out instead of sweeping a
  // white sheet across the frame
  g.userData.update = (t, cam) => {
    if (cam) cam.getWorldPosition(cp);
    rings.forEach((m, i) => {
      const born = t0 + (Math.floor((t - t0) / every) - i) * every, age = t - born;
      if (t < t0 || born > t1 || born < t0 || age < 0 || age > life) { m.visible = false; return; }
      m.visible = true; const u = age / life;
      const r = fiz ? r0 + (r1 * 0.35 - r0) * u : r0 + (r1 - r0) * Math.sqrt(u);
      let y = at[1] + vy * age;
      if (mode === 'bounce' && y < floor) y = floor + (floor - y) * 0.8;
      m.position.set(at[0], y, at[2]); m.scale.setScalar(r);
      let near = 1;
      if (cam) { const rho = Math.hypot(cp.x - at[0], cp.z - at[2]), d = Math.hypot(rho - r, cp.y - y); near = Math.min(1, Math.max(0, (d - 1.5) / 3)); }
      m.visible = near > 0.01;
      m.material.opacity = (fiz ? 0.45 : 1) * (1 - u) * Math.min(1, age / 0.08) * near;
    });
  };
  g.userData.update(0);
  return g;
}

/**
 * A glowing band of sound round a stack (Blender's "ringing" dry pad): a see-through red band at height at[1], `h` tall,
 * soft top and bottom with horizontal streaks (the rocket shows through at the edges), inside a wider, fainter glow; it
 * throbs in radius and brightness at `hz`. Seen from the side it reads as a glowing red streak across the rocket, with
 * the rocket showing through. Active t0…t1, fading in over 0.25 s.
 */
export function soundBand({ at = [0, 0, 0], r = 4, h = 1.6, color = '#ff1428', k = 1.2, t0 = 0, t1 = 99, hz = 7, grow = 0.18, seed = 1 } = {}) {
  // alpha map: soft top and bottom (u across, v up), broken into streaks along the band
  const W = 256, H = 64, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const R = rng(seed + 40), img = x.createImageData(W, H), rows = [];
  for (let j = 0; j < H; j++) rows.push(0.8 + 0.2 * R());
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const v = Math.abs(j / (H - 1) - 0.5) * 2, soft = Math.min(1, 1.6 * Math.pow(Math.max(0, 1 - v), 0.9));
    const streak = rows[j] * (0.88 + 0.12 * Math.sin(i / W * Math.PI * 2 * (3 + (j % 5)) + j));
    const a = Math.min(255, 255 * soft * streak); const o = (j * W + i) * 4;
    img.data[o] = img.data[o + 1] = img.data[o + 2] = a; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.wrapS = THREE.RepeatWrapping;
  const band = (alpha, kk, add) => blendKeepAlpha(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(kk), alphaMap: tex, transparent: true, opacity: alpha, side: THREE.DoubleSide, depthWrite: false, fog: false }), add);
  const g = new THREE.Group(); g.name = 'sound-band'; g.position.set(...at); g.renderOrder = 2;
  const core = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true), band(0.85, k, false));
  const halo = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 2.4, 96, 1, true), band(0.3, k, false));
  g.add(halo, core);
  g.userData.update = (t) => {
    const on = t < t0 || t > t1 ? 0 : Math.min(1, (t - t0) / 0.25);
    g.visible = on > 0.01; if (!g.visible) return;
    const p = Math.sin((t + seed) * hz * Math.PI * 2);
    g.scale.set(r * (1 + grow * p), h * (1 + 0.25 * p), r * (1 + grow * p));
    tex.offset.x = (t * 0.35) % 1;
    core.material.opacity = on * (0.85 + 0.1 * p); halo.material.opacity = on * (0.28 + 0.08 * p);
  };
  g.userData.update(t0);
  return g;
}

/** An engine flame: a glowing core cone in an outer cone, flickering; `on` = (t) → 0..1 (how much is lit). */
export function flame({ len = 4, r = 0.7, on = () => 1, color = '#ffb238', core = '#fff4c2', seed = 1 } = {}) {
  const g = new THREE.Group(); g.name = 'flame';
  const outer = new THREE.Mesh(new THREE.ConeGeometry(r, len, 18, 1, true).rotateX(Math.PI).translate(0, -len / 2, 0),
    glow(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2), fog: false }), 1));
  const inner = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, len * 0.6, 14, 1, true).rotateX(Math.PI).translate(0, -len * 0.3, 0),
    glow(new THREE.MeshBasicMaterial({ color: new THREE.Color(core).multiplyScalar(3), fog: false }), 1));
  g.add(outer, inner);
  g.userData.update = (t) => {
    const k = on(t), f = 1 + 0.12 * Math.sin(t * 47 + seed) + 0.08 * Math.sin(t * 83 + seed * 2);
    g.visible = k > 0.01; g.scale.set(0.6 + 0.4 * k, k * f, 0.6 + 0.4 * k);
  };
  g.userData.update(0);
  return g;
}

/** Debris that pops off and falls (tiles, sparks, rubble): n small boxes leaving `from` (a function t → [x,y,z] or a point) from t0 on. */
export function falling({ from = [0, 10, 0], t0 = 0, every = 0.08, n = 40, size = [0.35, 0.05, 0.35], color = '#1d1f26', spread = 3, g = 9.8, seed = 5 } = {}) {
  const R = rng(seed), m = new THREE.InstancedMesh(new THREE.BoxGeometry(...size), new THREE.MeshLambertMaterial({ color }), n);
  m.name = 'falling'; m.castShadow = true;
  const P = Array.from({ length: n }, (_, i) => ({ t: t0 + i * every * (0.6 + R() * 0.8), v: [(R() - 0.5) * spread, R() * 2, (R() - 0.5) * spread], spin: [R() * 9, R() * 9, R() * 9] }));
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), zero = new THREE.Vector3();
  m.userData.update = (t) => {
    P.forEach((d, i) => {
      const a = t - d.t;
      if (a < 0) { mx.compose(p.set(0, -999, 0), q, zero); m.setMatrixAt(i, mx); return; }
      const o = typeof from === 'function' ? from(d.t) : from;
      p.set(o[0] + d.v[0] * a, Math.max(0.03, o[1] + d.v[1] * a - 0.5 * g * a * a), o[2] + d.v[2] * a);
      const landed = p.y <= 0.031;
      e.set(landed ? 0 : d.spin[0] * a, d.spin[1] * a, landed ? 0 : d.spin[2] * a); q.setFromEuler(e);
      mx.compose(p, q, one); m.setMatrixAt(i, mx);
    });
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
  };
  m.userData.update(0);
  return m;
}

/** Bubbles rising in a box (an aquarium, a pool): n small glossy spheres from y0 to y1 over [x0,x1]×[z0,z1]. */
export function bubbles({ box = [-1, 1, 0, 2, -0.3, 0.3], n = 40, size = 0.05, speed = 0.6, seed = 9 } = {}) {
  const [x0, x1, y0, y1, z0, z1] = box, R = rng(seed);
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), glow(new THREE.MeshLambertMaterial({ color: '#e8f8ff', emissive: '#bfe9ff', emissiveIntensity: 0.4 }), 0.3), n);
  m.userData.seeThrough = true;
  m.name = 'bubbles';
  const P = Array.from({ length: n }, () => ({ x: x0 + R() * (x1 - x0), z: z0 + R() * (z1 - z0), o: R(), s: 0.5 + R(), w: R() * 6 }));
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  m.userData.update = (t) => {
    P.forEach((b, i) => {
      const u = (b.o + (t * speed) / (y1 - y0)) % 1;
      p.set(b.x + 0.04 * Math.sin(t * 3 + b.w), y0 + u * (y1 - y0), b.z); sc.setScalar(size * b.s * (0.6 + 0.6 * u));
      mx.compose(p, q, sc); m.setMatrixAt(i, mx);
    });
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
  };
  m.userData.update(0);
  return m;
}

/** Run every object's userData.update(t) in a world each frame (fx objects carry one). Call once after building. */
export function animateFx(world) {
  const list = [];
  world.scene.traverse((o) => { if (typeof o.userData.update === 'function') list.push(o); });
  world.onUpdate((t, w) => { for (const o of list) o.userData.update(t, w.camera); });
  return list.length;
}

/**
 * Turn to dust: at t0 the target vanishes into tumbling stone chunks that fall and settle on the floor, inside a puff of
 * grey dust. target: a card (its figure's area) or any Object3D (its bounding box). Pair it with the card's stone swap
 * (`card.swaps([{ t: t0 - 0.8, marks: { stone: 0.6 } }, { t: t0 - 0.35, marks: { stone: 1 } }])`) so it greys and cracks first.
 */
let dustTex = null;
/** Soft see-through dust: camera-facing puffs that billow out from the base, rise a little and thin away (no solid balls). */
export function dustCloud({ at = [0, 0, 0], r = 1, h = 1, n = 30, size = 0.8, color = '#cfc8bc', t0 = 0, life = 2.6, seed = 5 } = {}) {
  if (!dustTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.45, 'rgba(255,255,255,0.28)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); dustTex = new THREE.CanvasTexture(c); dustTex.colorSpace = THREE.SRGBColorSpace;
  }
  const R = rng(seed), grp = new THREE.Group(); grp.name = 'dust';
  const P = Array.from({ length: n }, () => {
    const sp = new THREE.Sprite(blendKeepAlpha(new THREE.SpriteMaterial({ map: dustTex, color, opacity: 0 })));
    grp.add(sp);
    const a = R() * Math.PI * 2, d = Math.sqrt(R());
    return { sp, a, d, y: R(), s: 0.6 + R() * 0.8, delay: R() * 0.25, rot: (R() - 0.5) * 2 };
  });
  grp.userData.update = (t) => {
    for (const p of P) {
      const u = (t - t0 - p.delay) / life;
      if (u <= 0 || u >= 1) { p.sp.visible = false; continue; }
      p.sp.visible = true;
      const out = 1 - (1 - Math.min(1, u * 2.2)) ** 2, dd = p.d * r * (0.3 + 0.9 * out);
      p.sp.position.set(at[0] + Math.cos(p.a) * dd, at[1] + 0.1 + p.y * h * out + u * 0.3, at[2] + Math.sin(p.a) * dd);
      p.sp.scale.setScalar(size * p.s * (0.4 + 0.9 * out));
      p.sp.material.opacity = Math.min(1, u * 8) * (1 - u) ** 1.5 * 0.9;
      p.sp.material.rotation = p.rot * u;
    }
  };
  grp.userData.update(0);
  return grp;
}

export function crumble({ target, t0 = 1, color = '#9a958d', n = 90, size = 0.11, floor = null, seed = 4, dust = true, dustColor = '#cfc8bc' } = {}) {
  const g = new THREE.Group(); g.name = 'crumble';
  const R = rng(seed), card = target.group && target.cfg ? target : null, obj = card ? card.group : target;
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3();
  if (card) { const p = obj.position; box.set(new THREE.Vector3(p.x - 0.36, p.y + 0.02, p.z - 0.05), new THREE.Vector3(p.x + 0.36, p.y + 1.72, p.z + 0.05)); }
  else box.setFromObject(obj);
  const fl = floor ?? box.min.y, ctr = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const mat = new THREE.MeshLambertMaterial({ color });
  const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; g.add(m);
  const P = Array.from({ length: n }, () => {
    const p0 = new THREE.Vector3(box.min.x + R() * sz.x, box.min.y + R() * sz.y, box.min.z + R() * sz.z);
    const out = p0.clone().sub(ctr).setY(0).normalize();
    return { p0, v: new THREE.Vector3(out.x * (0.3 + R() * 0.9), 0.2 + R() * 1.2, out.z * (0.3 + R() * 0.9) + (R() - 0.5) * 0.6), s: size * (0.45 + R() * 0.9), spin: new THREE.Vector3(R() * 9, R() * 9, R() * 9), delay: (1 - (p0.y - box.min.y) / Math.max(0.01, sz.y)) * 0.18 };
  });
  // a card breaks along its own outline: chunk starts are sampled from the figure's opaque pixels, laid in the card's
  // plane as the lens sees it (fixed at the first frame), and they fall away from there (no box of rubble round it)
  let shaped = !card;
  const shape = (cam) => {
    if (!cam) return; shaped = true;
    const img = card.mat?.uniforms?.map?.value?.image || card.mat?.map?.image; if (!img?.getContext) return;
    const W = img.width, H = img.height, d = img.getContext('2d').getImageData(0, 0, W, H).data;
    const [cw, ch] = cardSize(card.cfg), p = obj.position, cp = cam.getWorldPosition(new THREE.Vector3());
    const vx = cp.x - p.x, vz = cp.z - p.z, nn = Math.hypot(vx, vz) || 1, rx = vz / nn, rz = -vx / nn, lift = card.pivot?.position.y || 0;
    const RS = rng(seed + 11);
    for (const c of P) {
      let px = 0, py = 0;
      for (let tries = 0; tries < 60; tries++) { px = Math.floor(RS() * W); py = Math.floor(RS() * H); if (d[(py * W + px) * 4 + 3] > 140) break; }
      const xl = (px / W - 0.5) * cw, yl = (1 - py / H) * ch + lift;
      c.p0.set(p.x + rx * xl, p.y + yl, p.z + rz * xl);
      const out = new THREE.Vector3(rx * Math.sign(xl || 1), 0, rz * Math.sign(xl || 1));
      c.v.set(out.x * (0.15 + RS() * 0.5) + (RS() - 0.5) * 0.3, RS() * 0.6, out.z * (0.15 + RS() * 0.5) + (RS() - 0.5) * 0.3);
      c.delay = (1 - yl / ch) * 0.2;
    }
  };
  const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  let puff = null;
  if (dust) { puff = dustCloud({ at: [ctr.x, fl, ctr.z], r: Math.max(sz.x, sz.z) * 0.6 + 0.3, h: sz.y * 0.7, n: 34, size: Math.max(0.5, Math.min(1.6, sz.y * 0.55)), color: dustColor, t0, seed }); g.add(puff); }
  g.userData.update = (t, cam) => {
    if (!shaped) shape(cam);
    obj.visible = t < t0;
    if (puff) puff.userData.update(t, cam);
    P.forEach((c, i) => {
      const u = t - t0 - c.delay;
      if (t < t0) { mm.makeScale(0, 0, 0); m.setMatrixAt(i, mm); return; }
      const tt = Math.max(0, u);
      pos.copy(c.p0).addScaledVector(c.v, tt); pos.y -= 0.5 * 9.8 * tt * tt;
      const land = fl + c.s * 0.6;
      let rot = tt;
      if (pos.y < land) {                       // settled: where it hit the floor, a little slide
        const tl = (c.v.y + Math.sqrt(c.v.y * c.v.y + 2 * 9.8 * Math.max(0, c.p0.y - land))) / 9.8;
        pos.copy(c.p0).addScaledVector(c.v, tl); pos.y = land; rot = tl;
      }
      e.set(c.spin.x * rot, c.spin.y * rot, c.spin.z * rot); q.setFromEuler(e);
      mm.compose(pos, q, sc.setScalar(c.s)); m.setMatrixAt(i, mm);
    });
    m.instanceMatrix.needsUpdate = true;
  };
  g.userData.update(0);
  return g;
}
