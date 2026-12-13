// Ground pieces (STYLE_SPEC §3, §5): sand floor and dunes, painted pads. Lightness textures × palette colour.
import * as THREE from 'three';
import { PALETTE } from './palette.js';
import { concreteTexture, rng, sandTexture } from './textures.js';

/** Big sand floor centred on the origin. `repeatM` = metres per texture tile. */
export function makeSandFloor({ size = 900, repeatM = 9 } = {}) {
  const tex = sandTexture().clone(); tex.needsUpdate = true;
  tex.repeat.set(size / repeatM, size / repeatM);
  const g = new THREE.PlaneGeometry(size, size, 1, 1).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: PALETTE.sand, map: tex }));
  m.receiveShadow = true; m.name = 'sand';
  return m;
}

/** Dunes: smooth mounds, sand on top fading to the shade colour at the base (vertex colours). One mesh. */
export function makeDunes(list) {
  const geoms = [];
  const sand = new THREE.Color(PALETTE.sand), shade = new THREE.Color(PALETTE.sandShade);
  for (const d of list) {
    const g = new THREE.SphereGeometry(1, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(d.rx, d.h, d.rz); g.rotateY(d.yaw || 0); g.translate(d.x, -0.02, d.z);
    const p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = Math.min(1, Math.max(0, (p.getY(i) / d.h) * 1.6));
      const col = shade.clone().lerp(sand, k);
      c.set([col.r, col.g, col.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    geoms.push(g.toNonIndexed());
  }
  const merged = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv', 'color']) {
    const total = geoms.reduce((s, g) => s + g.attributes[k].array.length, 0), arr = new Float32Array(total);
    let o = 0; for (const g of geoms) { arr.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }
    merged.setAttribute(k, new THREE.BufferAttribute(arr, geoms[0].attributes[k].itemSize));
  }
  merged.computeBoundingSphere();
  const tex = sandTexture().clone(); tex.needsUpdate = true; tex.repeat.set(6, 3);
  const m = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true, map: tex }));
  m.receiveShadow = true; m.castShadow = false; m.name = 'dunes';
  return m;
}

/** A ring of dunes around the origin between r0 and r1 metres, leaving an opening toward -z if asked. */
export function duneRing({ r0 = 70, r1 = 220, count = 26, seed = 5 } = {}) {
  const R = rng(seed), list = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + R() * 0.2, r = r0 + R() * (r1 - r0);
    list.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, rx: 22 + R() * 30, rz: 12 + R() * 16, h: 5 + R() * 9, yaw: a + Math.PI / 2 });
  }
  return makeDunes(list);
}

/** Concrete pad of slabs (w × d metres, 2 m slabs), slightly above the sand. */
export function makeConcretePad(w, d, color = PALETTE.concrete) {
  const tex = concreteTexture().clone(); tex.needsUpdate = true; tex.repeat.set(w / 8, d / 8);
  const g = new THREE.BoxGeometry(w, 0.12, d); g.translate(0, 0.06, 0);
  // box uvs are 0..1 per face; scale the top face via repeat
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, map: tex }));
  m.receiveShadow = true; m.name = 'pad';
  return m;
}
