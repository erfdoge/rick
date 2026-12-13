// A flat working site by the sea: a tiled concrete plaza with roads, lawns and buildings, a ring of sand with low dunes,
// and the sea on the horizon all round. The default exterior for factories, launch sites, ports, airfields and bases.
import * as THREE from 'three';
import { contactShadow, merge, place } from './geom.js';
import { PALETTE } from './palette.js';
import { addDaylight } from './sets.js';
import { makeClouds, makeSky } from './sky.js';
import { concreteTexture, paintedTexture, rng, sandTexture } from './textures.js';
import { latticeTower } from './fx.js';

const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
const sh = (m, cast = true) => { m.castShadow = cast; m.receiveShadow = true; return m; };
const free = (x, z, clear, pad = 0) => clear.every(([cx, cz, r]) => Math.hypot(x - cx, z - cz) > r + pad);

/** Asphalt with a dashed yellow centre line, running along v. */
function roadTexture() {
  return paintedTexture('road', 64, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3b3e46'; ctx.fillRect(0, 0, w, h);
    const R = rng(41); for (let i = 0; i < 300; i++) { ctx.fillStyle = `rgba(255,255,255,${0.02 + R() * 0.04})`; ctx.fillRect(R() * w, R() * h, 2, 2); }
    ctx.fillStyle = '#f2c230'; ctx.fillRect(w / 2 - 2, 0, 4, h * 0.5);
    ctx.fillStyle = '#e9e6dc'; ctx.fillRect(2, 0, 3, h); ctx.fillRect(w - 5, 0, 3, h);
  });
}

/** A lawn: green with a white curb. */
function lawnTexture() {
  return paintedTexture('lawn', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#efe9dc'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#3cb043'; ctx.fillRect(10, 10, w - 20, h - 20);
    const R = rng(43); for (let i = 0; i < 200; i++) { ctx.fillStyle = `rgba(0,60,0,${0.05 + R() * 0.08})`; ctx.fillRect(10 + R() * (w - 22), 10 + R() * (h - 22), 2, 3); }
  }, { repeat: false });
}

/** A big hangar block: white walls, a dark tall door, a blue band and roof trim. w × h × d metres, origin at the floor. */
export function hangar({ w = 30, h = 34, d = 24, band = '#1f4fd8' } = {}) {
  const g = new THREE.Group(); g.name = 'hangar';
  g.add(sh(new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), lam('#eef0f2'))));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w * 0.34, h * 0.8, 0.2).translate(0, h * 0.4, d / 2 + 0.05), lam('#3a3f4a')));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 1.6, d + 0.1).translate(0, h * 0.86, 0), lam(band)));
  g.add(sh(new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.6, d + 0.6).translate(0, h + 0.3, 0), lam('#b9bec8'))));
  return g;
}
/** A shed: a box with a coloured flat roof. */
export function shed({ w = 6, h = 3.2, d = 4, roof = '#3cb043', wall = '#f2efe8' } = {}) {
  const g = new THREE.Group(); g.name = 'shed';
  g.add(sh(new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), lam(wall))));
  g.add(sh(new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.35, d + 0.3).translate(0, h + 0.17, 0), lam(roof))));
  g.add(contactShadow(w + 1.6, d + 1.6, { strength: 0.4 }));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.5, 0.06).translate(0, h * 0.62, d / 2 + 0.02), lam('#6fb7ff', { emissive: '#1a4f9a', emissiveIntensity: 0.3 })));
  return g;
}
/** A white fuel sphere on legs (radius r). */
export function fuelSphere({ r = 4 } = {}) {
  const g = new THREE.Group(); g.name = 'fuel-sphere';
  g.add(sh(new THREE.Mesh(new THREE.SphereGeometry(r, 32, 18).translate(0, r * 1.5, 0), lam('#f4f5f7'))));
  const legs = []; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; legs.push(new THREE.CylinderGeometry(0.18, 0.18, r * 1.5, 6).translate(Math.cos(a) * r * 0.8, r * 0.75, Math.sin(a) * r * 0.8)); }
  g.add(sh(new THREE.Mesh(merge(legs), lam('#9aa0aa'))));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 1.01, r * 1.01, r * 0.18, 32).translate(0, r * 1.5, 0), lam('#e3262b')));
  g.add(contactShadow(r * 2.6, r * 2.6, { strength: 0.45 }));
  return g;
}
/** A light pole (h metres) with a lamp head. */
export function lightPole({ h = 9 } = {}) {
  return sh(new THREE.Mesh(merge([new THREE.CylinderGeometry(0.1, 0.14, h, 6).translate(0, h / 2, 0), new THREE.BoxGeometry(0.9, 0.22, 0.4).translate(0.3, h, 0)]), lam('#c9ced8')));
}

/**
 * The site. The plaza is `plaza` metres square round the origin; sand runs out to `coast`; the sea lies beyond.
 * `clear` = [[x, z, r], ...] circles kept free of buildings and poles (where your own sets go).
 * Returns { sun, hemi, items } so shots can fit the sun and move things.
 */
export function buildCoastSite(world, { plaza = 220, coast = 230, clear = [], seed = 7, haze = 0.0022, clouds = true, dunes = true } = {}) {
  const s = world.scene, R = rng(seed);
  s.add(makeSky());
  s.fog = new THREE.FogExp2(PALETTE.haze, haze);
  const { sun, hemi } = addDaylight(s, { dir: [-0.5, 0.75, 0.45] });
  world.sun = sun;
  const items = {};
  // the sea under everything, then the sand disc, then the tiled plaza
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), lam(PALETTE.sea, { emissive: PALETTE.seaDeep, emissiveIntensity: 0.35 }));
  sea.position.y = -0.4; s.add(sea); items.sea = sea;
  const st = sandTexture().clone(); st.needsUpdate = true; st.repeat.set(coast / 5, coast / 5);
  const sand = new THREE.Mesh(new THREE.CircleGeometry(coast, 96).rotateX(-Math.PI / 2), lam(PALETTE.siteSand, { map: st }));
  sand.receiveShadow = true; s.add(sand);
  const ct = concreteTexture().clone(); ct.needsUpdate = true; ct.repeat.set(plaza / 3.2, plaza / 3.2);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(plaza, plaza).rotateX(-Math.PI / 2), lam(PALETTE.plaza, { map: ct }));
  pl.position.y = 0.02; pl.receiveShadow = true; s.add(pl); items.plaza = pl;
  // roads: a ring road round the plaza and two cross roads, skipping the clear circles
  const rt = roadTexture(), roads = [];
  const half = plaza / 2 - 8;
  for (const [x0, z0, x1, z1] of [[-half, -half, half, -half], [-half, half, half, half], [-half, -half, -half, half], [half, -half, half, half], [-half, 4 - half * 0.45, half, 4 - half * 0.45], [half * 0.55, -half, half * 0.55, half]]) {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(len / 8);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k;
      if (!free(x, z, clear, 3)) continue;
      const g = new THREE.PlaneGeometry(6, len / n).rotateX(-Math.PI / 2);
      if (Math.abs(x1 - x0) > Math.abs(z1 - z0)) g.rotateY(Math.PI / 2);
      roads.push(g.translate(x, 0.04, z));
    }
  }
  rt.repeat.set(1, 1);
  if (roads.length) { const m = new THREE.Mesh(merge(roads), lam('#ffffff', { map: rt })); m.receiveShadow = true; s.add(m); items.roads = m; }
  // lawns, sheds, fuel spheres, poles, a hangar: placed on a loose grid, kept out of the clear circles
  const lt = lawnTexture(), lawns = [], g = new THREE.Group(); g.name = 'site-dressing'; s.add(g);
  const roofs = ['#3cb043', '#e3262b', '#1f4fd8', '#ffb02e'];
  for (let gx = -half + 14; gx < half - 6; gx += 26) for (let gz = -half + 14; gz < half - 6; gz += 26) {
    const x = gx + (R() - 0.5) * 8, z = gz + (R() - 0.5) * 8, pick = R();
    if (!free(x, z, clear, 10)) continue;
    if (pick < 0.3) lawns.push(new THREE.PlaneGeometry(10 + R() * 8, 5 + R() * 6).rotateX(-Math.PI / 2).translate(x, 0.05, z));
    else if (pick < 0.55) { const b = shed({ w: 5 + R() * 5, d: 4 + R() * 3, roof: roofs[Math.floor(R() * 4)] }); b.position.set(x, 0, z); b.rotation.y = Math.round(R()) * Math.PI / 2; g.add(b); }
    else if (pick < 0.66) { const f = fuelSphere({ r: 3 + R() * 1.5 }); f.position.set(x, 0, z); g.add(f); }
    else if (pick < 0.8) { const p = lightPole(); p.position.set(x, 0, z); g.add(p); }
  }
  if (lawns.length) { const m = new THREE.Mesh(merge(lawns), lam('#ffffff', { map: lt })); m.receiveShadow = true; s.add(m); }
  // one hangar and a few far lattice towers near the coast for the skyline
  for (const [x, z] of [[-70, -95], [80, -100], [-95, 40]]) if (free(x, z, clear, 20)) { const hg = hangar(); hg.position.set(x, 0, z); hg.rotation.y = Math.atan2(-x, -z) + Math.PI; g.add(hg); items.hangar ||= hg; break; }
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI * (0.15 + i * 0.17), r = coast - 25 - R() * 15, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!free(x, z, clear, 10)) continue;
    const t = latticeTower({ w: 4, h: 22 + R() * 10, levels: 8, color: '#e2552b' }); t.position.set(x, 0, z); g.add(t);
  }
  // low dunes on the sand ring
  if (dunes) {
    const dg = [];
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + R() * 0.2, r = plaza * 0.72 + R() * (coast - plaza * 0.72 - 25);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(x) < plaza / 2 + 6 && Math.abs(z) < plaza / 2 + 6) continue;
      dg.push(place(new THREE.SphereGeometry(1, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(14 + R() * 16, 2.5 + R() * 3.5, 8 + R() * 8), [x, -0.05, z], [0, a + Math.PI / 2, 0]));
    }
    if (dg.length) { const dt = sandTexture().clone(); dt.needsUpdate = true; dt.repeat.set(3, 2); const m = new THREE.Mesh(merge(dg), lam(PALETTE.siteSand, { map: dt })); m.receiveShadow = true; s.add(m); }
  }
  if (clouds) {
    const list = [];
    for (let i = 0; i < 18; i++) { const a = R() * Math.PI * 2, r = 300 + R() * 260; list.push({ pos: [Math.cos(a) * r, 60 + R() * 70, Math.sin(a) * r], size: 8 + R() * 8, seed: i + 3, yaw: R() * 3 }); }
    s.add(makeClouds(list));
  }
  items.dressing = g;
  return { sun, hemi, items };
}
