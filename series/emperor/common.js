// Shared pieces for The Emperor's Seven Days sets: painted textures (marble, carpets, velvet, stone, wood, parchment),
// the seven seat symbols, small props, glow helpers. Everything deterministic (rng), drawn once and cached.
import { blendKeepAlpha, glow, merge, paintedTexture, place, rng } from 'cutout';
import * as THREE from 'three';

export const INK = '#1d1b22';
export const GOLD = '#d9a732', GOLD_DARK = '#8a6416', GOLD_LIGHT = '#ffe08a';
export const L = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
export const sh = (m, cast = true, receive = true) => { m.castShadow = cast; m.receiveShadow = receive; return m; };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const box = (w, h, d, at = [0, 0, 0], rot = [0, 0, 0]) => place(new THREE.BoxGeometry(w, h, d), at, rot);
export const cyl = (r0, r1, h, at = [0, 0, 0], seg = 16, rot = [0, 0, 0]) => place(new THREE.CylinderGeometry(r0, r1, h, seg), at, rot);
export const glowMat = (color, k = 1, emissive = 1.6) => glow(new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: emissive }), k);
/** A soft radial glow sprite texture. */
export const glowTex = () => paintedTexture('em-glow', 128, 128, (x, w, h) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }, { repeat: false });

// ---------------------------------------------------------------- textures
/** Polished black marble with pale veins and a gold inlay grid (tiles `tile` m). */
export const marbleTex = () => paintedTexture('em-marble', 1024, 1024, (x, w, h) => {
  const R = rng(11);
  x.fillStyle = '#17151b'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { const g = x.createRadialGradient(R() * w, R() * h, 0, R() * w, R() * h, 80 + R() * 220); g.addColorStop(0, 'rgba(60,54,70,0.5)'); g.addColorStop(1, 'rgba(60,54,70,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  x.lineCap = 'round';
  for (let i = 0; i < 40; i++) { let px = R() * w, py = R() * h; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 14; k++) { px += (R() - 0.3) * 60; py += (R() - 0.5) * 50; x.lineTo(px, py); } x.strokeStyle = `rgba(190,185,205,${0.05 + R() * 0.12})`; x.lineWidth = 0.5 + R() * 2; x.stroke(); }
  // gold inlay: tile seams and a diamond at each crossing
  x.strokeStyle = '#b58a2a'; x.lineWidth = 6; for (const p of [0, w / 2]) { x.beginPath(); x.moveTo(p, 0); x.lineTo(p, h); x.moveTo(0, p); x.lineTo(w, p); x.stroke(); }
  x.fillStyle = '#d9a732'; for (const px of [0, w / 2, w]) for (const py of [0, h / 2, h]) { x.beginPath(); x.moveTo(px, py - 26); x.lineTo(px + 26, py); x.lineTo(px, py + 26); x.lineTo(px - 26, py); x.closePath(); x.fill(); }
});
/** A carpet runner: deep crimson field, gold borders, a repeating diamond medallion. */
export const runnerTex = (field = '#5a0f1a') => paintedTexture(`em-runner-${field}`, 512, 1024, (x, w, h) => {
  x.fillStyle = field; x.fillRect(0, 0, w, h);
  const R = rng(5); for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(0,0,0,${R() * 0.08})`; x.fillRect(R() * w, R() * h, 2, 2); }
  x.fillStyle = '#c9952c'; x.fillRect(18, 0, 22, h); x.fillRect(w - 40, 0, 22, h);
  x.fillStyle = '#1d1b22'; x.fillRect(46, 0, 10, h); x.fillRect(w - 56, 0, 10, h);
  for (let y = 0; y < h; y += 64) { x.fillStyle = '#c9952c'; x.beginPath(); x.moveTo(w / 2, y + 8); x.lineTo(w / 2 + 70, y + 32); x.lineTo(w / 2, y + 56); x.lineTo(w / 2 - 70, y + 32); x.closePath(); x.fill(); x.fillStyle = '#2a0710'; x.beginPath(); x.moveTo(w / 2, y + 18); x.lineTo(w / 2 + 40, y + 32); x.lineTo(w / 2, y + 46); x.lineTo(w / 2 - 40, y + 32); x.closePath(); x.fill(); x.fillStyle = '#e8c35a'; x.beginPath(); x.arc(w / 2, y + 32, 6, 0, Math.PI * 2); x.fill(); }
  for (let y = 0; y < h; y += 24) { x.fillStyle = '#c9952c'; x.fillRect(70, y + 8, 10, 10); x.fillRect(w - 80, y + 8, 10, 10); }
});
/** Tufted velvet upholstery (diamond buttons). */
export const velvetTex = (base = '#6b1020') => paintedTexture(`em-velvet-${base}`, 512, 512, (x, w, h) => {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  const s = 64;
  for (let i = -1; i < 9; i++) for (let j = -1; j < 9; j++) {
    const cx = i * s + (j % 2 ? s / 2 : 0), cy = j * s / 2;
    const g = x.createRadialGradient(cx, cy, 2, cx, cy, s * 0.6); g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(0.6, 'rgba(255,255,255,0.03)'); g.addColorStop(1, 'rgba(0,0,0,0.3)');
    x.fillStyle = g; x.beginPath(); x.moveTo(cx, cy - s / 2); x.lineTo(cx + s / 2, cy); x.lineTo(cx, cy + s / 2); x.lineTo(cx - s / 2, cy); x.closePath(); x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2; x.stroke();
    x.fillStyle = '#e0b04a'; x.beginPath(); x.arc(cx, cy - s / 2, 4, 0, Math.PI * 2); x.fill();
  }
});
/** Dressed stone blocks, dark (the hall) or pale (outdoors). */
export const stoneTex = (dark = true) => paintedTexture(`em-stone-${dark}`, 1024, 1024, (x, w, h) => {
  const R = rng(dark ? 3 : 4), base = dark ? [42, 38, 48] : [214, 206, 192];
  x.fillStyle = `rgb(${base})`; x.fillRect(0, 0, w, h);
  const rowH = 128;
  for (let r = 0; r < h / rowH; r++) {
    const off = r % 2 ? 0 : 96; let px = -off;
    while (px < w) { const bw = 160 + R() * 90, k = (R() - 0.5) * (dark ? 14 : 22);
      x.fillStyle = `rgb(${base.map((c) => Math.max(0, Math.min(255, c + k)))})`; x.fillRect(px + 4, r * rowH + 4, bw - 8, rowH - 8);
      x.fillStyle = dark ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.25)'; x.fillRect(px + 4, r * rowH + 4, bw - 8, 6);
      x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(px + 4, r * rowH + rowH - 12, bw - 8, 8);
      for (let k2 = 0; k2 < 30; k2++) { x.fillStyle = `rgba(0,0,0,${R() * 0.12})`; x.fillRect(px + R() * bw, r * rowH + R() * rowH, 3, 3); }
      px += bw; }
    x.fillStyle = dark ? '#16141a' : '#9c9282'; x.fillRect(0, r * rowH, w, 4);
  }
});
/** Warm wood planks (panelling, floors, tables). */
export const woodTex = (base = '#7a4a2a') => paintedTexture(`em-wood-${base}`, 512, 512, (x, w, h) => {
  const R = rng(8); x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let p = 0; p < 4; p++) { x.fillStyle = `rgba(0,0,0,${0.05 + R() * 0.1})`; x.fillRect(p * 128, 0, 128, h); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(p * 128, 0, 3, h); }
  for (let i = 0; i < 140; i++) { const px = R() * w, py = R() * h; x.strokeStyle = `rgba(40,20,10,${0.08 + R() * 0.14})`; x.lineWidth = 1 + R() * 2; x.beginPath(); x.moveTo(px, py); x.bezierCurveTo(px + 6, py + 40, px - 6, py + 80, px + 2, py + 140); x.stroke(); }
});
/** Parchment (maps, documents). */
export function parchment(x, w, h, seed = 2) {
  const R = rng(seed); x.fillStyle = '#efe2c2'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { const g = x.createRadialGradient(R() * w, R() * h, 0, R() * w, R() * h, 60 + R() * 160); g.addColorStop(0, 'rgba(180,140,80,0.12)'); g.addColorStop(1, 'rgba(180,140,80,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  const e = x.createLinearGradient(0, 0, 0, h); e.addColorStop(0, 'rgba(120,80,30,0.25)'); e.addColorStop(0.08, 'rgba(120,80,30,0)'); e.addColorStop(0.92, 'rgba(120,80,30,0)'); e.addColorStop(1, 'rgba(120,80,30,0.25)'); x.fillStyle = e; x.fillRect(0, 0, w, h);
}

// ---------------------------------------------------------------- the seven symbols (flag, coin, pill, wheat, flame, phone, tank)
export const SYMBOLS = ['flag', 'coin', 'pill', 'wheat', 'flame', 'phone', 'tank'];
/** Draw a seat symbol centred at (cx, cy), radius r, in `col` (gold by default) with ink detail. */
export function drawSymbol(x, kind, cx, cy, r, col = GOLD_LIGHT, ink = '#3a2608') {
  x.save(); x.translate(cx, cy); x.lineJoin = 'round'; x.lineCap = 'round';
  const F = (c) => { x.fillStyle = c; x.fill(); }, S = (w, c = ink) => { x.lineWidth = w; x.strokeStyle = c; x.stroke(); };
  if (kind === 'flag') {
    x.beginPath(); x.moveTo(-r * 0.55, r * 0.85); x.lineTo(-r * 0.55, -r * 0.85); S(r * 0.1); S(r * 0.06, col);
    x.beginPath(); x.moveTo(-r * 0.5, -r * 0.8); x.bezierCurveTo(-r * 0.1, -r * 1.0, r * 0.2, -r * 0.5, r * 0.7, -r * 0.7); x.lineTo(r * 0.7, -r * 0.05); x.bezierCurveTo(r * 0.2, r * 0.15, -r * 0.1, -r * 0.35, -r * 0.5, -r * 0.15); x.closePath(); F(col); S(r * 0.06);
    x.beginPath(); x.arc(-r * 0.55, -r * 0.9, r * 0.09, 0, Math.PI * 2); F(col); S(r * 0.04);
  } else if (kind === 'coin') {
    x.beginPath(); x.arc(0, 0, r * 0.8, 0, Math.PI * 2); F(col); S(r * 0.07);
    x.beginPath(); x.arc(0, 0, r * 0.62, 0, Math.PI * 2); S(r * 0.04);
    x.font = `900 ${r * 0.95}px serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = ink; x.fillText('$', 0, r * 0.05);
  } else if (kind === 'pill') {
    x.rotate(-0.7); x.beginPath(); x.roundRect(-r * 0.85, -r * 0.32, r * 1.7, r * 0.64, r * 0.32); F(col); S(r * 0.07);
    x.beginPath(); x.moveTo(0, -r * 0.32); x.lineTo(0, r * 0.32); S(r * 0.06);
    x.beginPath(); x.roundRect(-r * 0.85, -r * 0.32, r * 0.85, r * 0.64, [r * 0.32, 0, 0, r * 0.32]); F('rgba(0,0,0,0.18)');
  } else if (kind === 'wheat') {
    x.beginPath(); for (const a of [-0.35, 0, 0.35]) { x.moveTo(0, r * 0.9); x.quadraticCurveTo(Math.sin(a) * r * 0.3, 0, Math.sin(a) * r * 0.75, -r * 0.6); } S(r * 0.08); S(r * 0.04, col);
    for (const a of [-0.35, 0, 0.35]) for (let k = 0; k < 4; k++) { const t = 0.35 + k * 0.17, px = Math.sin(a) * r * 0.75 * t * 1.2, py = r * 0.9 - t * r * 1.6; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(px + s * r * 0.09, py, r * 0.08, r * 0.15, s * 0.5 + a, 0, Math.PI * 2); F(col); S(r * 0.03); } }
  } else if (kind === 'flame') {
    x.beginPath(); x.moveTo(0, r * 0.85); x.bezierCurveTo(-r * 0.75, r * 0.6, -r * 0.6, -r * 0.1, -r * 0.1, -r * 0.9); x.bezierCurveTo(-r * 0.1, -r * 0.4, r * 0.2, -r * 0.3, r * 0.3, -r * 0.6); x.bezierCurveTo(r * 0.75, -r * 0.1, r * 0.75, r * 0.6, 0, r * 0.85); x.closePath(); F(col); S(r * 0.07);
    x.beginPath(); x.moveTo(0, r * 0.75); x.bezierCurveTo(-r * 0.35, r * 0.55, -r * 0.25, r * 0.1, 0, -r * 0.2); x.bezierCurveTo(r * 0.3, r * 0.15, r * 0.35, r * 0.55, 0, r * 0.75); F('rgba(255,255,255,0.45)');
  } else if (kind === 'phone') {
    x.beginPath(); x.roundRect(-r * 0.45, -r * 0.85, r * 0.9, r * 1.7, r * 0.15); F(col); S(r * 0.07);
    x.beginPath(); x.roundRect(-r * 0.36, -r * 0.7, r * 0.72, r * 1.32, r * 0.06); F('#0c0c10');
    x.beginPath(); x.arc(0, r * 0.74, r * 0.05, 0, Math.PI * 2); F(ink);
  } else if (kind === 'tank') {
    x.beginPath(); x.roundRect(-r * 0.85, r * 0.15, r * 1.7, r * 0.5, r * 0.25); F(col); S(r * 0.07);
    for (let k = -2; k <= 2; k++) { x.beginPath(); x.arc(k * r * 0.32, r * 0.4, r * 0.1, 0, Math.PI * 2); S(r * 0.04); }
    x.beginPath(); x.roundRect(-r * 0.62, -r * 0.18, r * 1.2, r * 0.36, r * 0.08); F(col); S(r * 0.06);
    x.beginPath(); x.roundRect(-r * 0.3, -r * 0.5, r * 0.6, r * 0.34, r * 0.12); F(col); S(r * 0.06);
    x.beginPath(); x.moveTo(r * 0.28, -r * 0.36); x.lineTo(r * 0.95, -r * 0.5); S(r * 0.12); S(r * 0.06, col);
  }
  x.restore();
}
/** A round gold medallion with a symbol, for a chair back (texture). */
export const medallionTex = (kind) => paintedTexture(`em-medal-${kind}`, 256, 256, (x, w, h) => {
  const g = x.createRadialGradient(100, 90, 10, 128, 128, 128); g.addColorStop(0, '#fff1b0'); g.addColorStop(0.5, '#d9a732'); g.addColorStop(1, '#7a5410');
  x.fillStyle = g; x.beginPath(); x.arc(128, 128, 122, 0, Math.PI * 2); x.fill();
  x.lineWidth = 8; x.strokeStyle = '#3a2608'; x.stroke();
  x.beginPath(); x.arc(128, 128, 98, 0, Math.PI * 2); x.fillStyle = '#1d1218'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#e8c35a'; x.stroke();
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; x.beginPath(); x.arc(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110, 4, 0, Math.PI * 2); x.fillStyle = '#fff1b0'; x.fill(); }
  drawSymbol(x, kind, 128, 128, 66);
}, { repeat: false });

// ---------------------------------------------------------------- props
/** A lathe-turned goblet (gold), ~0.22 m. */
export function goblet(col = GOLD) {
  const pts = [[0, 0], [0.05, 0], [0.052, 0.01], [0.012, 0.03], [0.01, 0.1], [0.03, 0.12], [0.055, 0.16], [0.06, 0.22], [0.055, 0.22], [0.048, 0.17], [0.0, 0.14]].map(([r, y]) => new THREE.Vector2(r, y));
  return sh(new THREE.Mesh(new THREE.LatheGeometry(pts, 20), L(col, { emissive: '#3a2608', emissiveIntensity: 0.2 })));
}
/** A candle with a glowing flame (flame flickers with t via userData.update). */
export function candle(h = 0.22, r = 0.025) {
  const g = new THREE.Group();
  g.add(sh(new THREE.Mesh(cyl(r, r, h, [0, h / 2, 0], 12), L('#f4ecd8'))));
  const f = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8).scale(0.022, 0.05, 0.022).translate(0, h + 0.045, 0), glowMat('#ffb347', 1.2, 2.2));
  g.add(f);
  const halo = new THREE.Sprite(blendKeepAlpha(new THREE.SpriteMaterial({ map: glowTex(), color: '#ffb347', opacity: 0.55 }), true));
  halo.scale.setScalar(0.32); halo.position.y = h + 0.05; g.add(halo);
  g.userData.update = (t) => { const k = 0.85 + 0.15 * Math.sin(t * 17 + g.position.x * 7 + g.position.z * 3) * Math.sin(t * 5.3 + g.position.z); f.scale.set(1, k, 1); halo.material.opacity = 0.45 + 0.15 * k; };
  return g;
}
/** A single candle in a small brass holder (dish and handle ring), ~0.3 m. */
export function candleStick(h = 0.2) {
  const g = new THREE.Group();
  g.add(sh(new THREE.Mesh(merge([cyl(0.06, 0.07, 0.015, [0, 0.008, 0], 20), cyl(0.018, 0.026, 0.06, [0, 0.045, 0], 12), cyl(0.034, 0.028, 0.02, [0, 0.085, 0], 14), place(new THREE.TorusGeometry(0.022, 0.006, 6, 14), [0.07, 0.02, 0], [0, 0, Math.PI / 2])]), L(GOLD, { emissive: '#3a2608', emissiveIntensity: 0.25 }))));
  const c = candle(h, 0.022); c.position.y = 0.095; g.add(c);
  return g;
}
/** A five-arm candelabra in gold. */
export function candelabra() {
  const g = new THREE.Group();
  g.add(sh(new THREE.Mesh(merge([cyl(0.09, 0.12, 0.03, [0, 0.015, 0], 20), cyl(0.02, 0.025, 0.42, [0, 0.24, 0], 12), place(new THREE.TorusGeometry(0.2, 0.012, 8, 24, Math.PI), [0, 0.42, 0], [0, 0, Math.PI]), cyl(0.02, 0.02, 0.06, [0, 0.45, 0], 10)]), L(GOLD, { emissive: '#3a2608', emissiveIntensity: 0.25 }))));
  for (const dx of [-0.2, -0.1, 0, 0.1, 0.2]) { const c = candle(0.16, 0.018); c.position.set(dx, dx === 0 ? 0.48 : 0.42 - Math.abs(dx) * 0.0, 0); g.add(c); }
  return g;
}
/** Floating dust motes in a box [x0, x1, y0, y1, z0, z1] (drift slowly, catch the light). */
export function dustMotes(bx, n = 260, seed = 3, color = '#ffe8c0') {
  const R = rng(seed), pos = new Float32Array(n * 3), base = Array.from({ length: n }, () => [bx[0] + R() * (bx[1] - bx[0]), bx[2] + R() * (bx[3] - bx[2]), bx[4] + R() * (bx[5] - bx[4]), R() * 6.28]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, blendKeepAlpha(new THREE.PointsMaterial({ map: glowTex(), color, size: 0.035, opacity: 0.7, sizeAttenuation: true }), true));
  pts.frustumCulled = false;
  pts.userData.update = (t) => { base.forEach(([x, y, z, p], i) => { pos[i * 3] = x + 0.12 * Math.sin(t * 0.21 + p); pos[i * 3 + 1] = y + 0.15 * Math.sin(t * 0.13 + p * 1.7); pos[i * 3 + 2] = z + 0.12 * Math.cos(t * 0.17 + p); }); geo.attributes.position.needsUpdate = true; };
  pts.userData.update(0);
  return pts;
}
/** A soft additive light beam (a cone of haze) from `top` down to radius r at the floor. */
export function beam(top, h, r, color = '#fff1d0', k = 0.16) {
  const tex = paintedTexture('em-beam', 64, 256, (x, w, hh) => { const g = x.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, hh); const s = x.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(0,0,0,1)'); s.addColorStop(0.5, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,1)'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = s; x.fillRect(0, 0, w, hh); }, { repeat: false });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.12, r, h, 24, 1, true).translate(0, -h / 2, 0), blendKeepAlpha(new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(color).multiplyScalar(k * 4), side: THREE.DoubleSide, fog: false }), true));
  m.position.set(...top); m.name = 'beam'; return m;
}
