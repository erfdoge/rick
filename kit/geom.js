// Small geometry helpers (no addons): merge, place, rounded boxes, vertex colour.
import * as THREE from 'three';
import { paintedTexture } from './textures.js';

/** Place a geometry: position, rotation (euler xyz), scale. Returns the same geometry. */
export function place(g, [x = 0, y = 0, z = 0] = [], [rx = 0, ry = 0, rz = 0] = [], s = 1) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
  g.applyMatrix4(m);
  return g;
}

/** Paint a whole geometry one vertex colour (for merged multi-colour meshes). */
export function tint(g, hex) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

/** Merge geometries (made non-indexed) that share position/normal and optionally uv/color. */
export function merge(list) {
  const gs = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const names = ['position', 'normal', 'uv', 'color'].filter((k) => gs.every((g) => g.attributes[k]));
  const out = new THREE.BufferGeometry();
  for (const k of names) {
    const size = gs[0].attributes[k].itemSize;
    const total = gs.reduce((s, g) => s + g.attributes[k].count, 0);
    const arr = new Float32Array(total * size);
    let off = 0;
    for (const g of gs) { arr.set(g.attributes[k].array, off); off += g.attributes[k].count * size; }
    out.setAttribute(k, new THREE.BufferAttribute(arr, size));
  }
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}

/** Rounded box: extruded rounded rectangle (w × h) with depth d and bevel r, centred. */
export function roundedBox(w, h, d, r = 0.05, seg = 3) {
  const s = new THREE.Shape(), x = -w / 2 + r, y = -h / 2 + r, iw = w - 2 * r, ih = h - 2 * r;
  s.moveTo(x, y - r + 0); s.lineTo(x + iw, y - r);
  s.absarc(x + iw, y, r, -Math.PI / 2, 0, false); s.lineTo(x + iw + r, y + ih);
  s.absarc(x + iw, y + ih, r, 0, Math.PI / 2, false); s.lineTo(x, y + ih + r);
  s.absarc(x, y + ih, r, Math.PI / 2, Math.PI, false); s.lineTo(x - r, y);
  s.absarc(x, y, r, Math.PI, Math.PI * 1.5, false);
  const bev = Math.min(r, d / 2 - 0.001);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * bev), bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.9, bevelSegments: seg, curveSegments: seg * 2 });
  g.translate(0, 0, -(d - 2 * bev) / 2);
  return g;
}

/** A lit kit material: Lambert with optional lightness map and vertex colours. */
export function lambert(color, opts = {}) {
  return new THREE.MeshLambertMaterial({ color, ...opts });
}

/**
 * A soft dark ground decal under a prop or a card's feet: an ellipse w × d metres, darkest in the middle. The cheap
 * stand-in for ambient occlusion where things meet the ground.
 */
export function contactShadow(w, d, { strength = 0.55 } = {}) {
  const tex = paintedTexture('contact', 128, 128, (ctx, W) => {
    const g = ctx.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.5, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.clearRect(0, 0, W, W); ctx.fillStyle = g; ctx.fillRect(0, 0, W, W);
  }, { repeat: false, srgb: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: tex, transparent: true, opacity: strength, depthWrite: false }));
  m.position.y = 0.03; m.renderOrder = 1; m.name = 'contact-shadow';
  return m;
}
