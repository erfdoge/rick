// The Valley: one river running down through hills, across a border line, past a factory upstream and a town downstream
// where the child fills her cup; the wetland blooms around the town. Series set: the wetland grows every episode.
// The river runs along z (upstream is −z, downstream +z); riverX(z) is its centre line, WATER its surface height.
import { addDaylight, blendKeepAlpha, fitSun, makeClouds, makeSky, merge, paintedTexture, place, puffCloud, rng, valueNoise } from 'cutout';
import * as THREE from 'three';
import { box, cyl, glowTex, L, sh } from './common.js';
import { worldMapTex } from './maps.js';

export const WATER = -0.32;
export const riverX = (z) => 7 * Math.sin(z * 0.028) + 3.5 * Math.sin(z * 0.071 + 1.3);
export const riverW = (z) => 6.5 + 1.2 * Math.sin(z * 0.05 + 0.4);
export const BORDER_Z = -16, FACTORY = { z: -52, side: -1 }, TOWN = { z: 22, side: 1 };
const hillN = (x, z) => 0.55 * Math.sin(x * 0.045 + 1.1) * Math.cos(z * 0.038) + 0.3 * Math.sin(x * 0.11 + z * 0.07) + 0.15 * Math.sin(x * 0.23 - z * 0.19);
const flats = [[riverX(FACTORY.z) - 20, FACTORY.z, 16, 1.3], [riverX(TOWN.z) + 17, TOWN.z, 20, 1.2], [riverX(TOWN.z) - 15, TOWN.z + 6, 11, 1.2]];
/** Ground height at (x, z): the river channel, its banks, rolling hills, mountains far upstream, flat pads for the town and factory. */
export function heightAt(x, z) {
  const d = Math.abs(x - riverX(z)), hw = riverW(z) / 2;
  let h;
  if (d < hw) h = -1.1 + (d / hw) ** 2 * 0.8;
  else if (d < hw + 3) h = -0.3 + ((d - hw) / 3) * 1.3;
  else { const k = Math.min(1, (d - hw - 3) / 28); h = 1.0 + k * k * (7 + 5 * hillN(x, z)) + Math.max(0, -z - 70) * 0.35 * k; }
  for (const [fx, fz, r, fh] of flats) { const dd = Math.hypot(x - fx, z - fz); if (dd < r) { const u = Math.min(1, (r - dd) / 5); h = h * (1 - u) + fh * u; } }
  return h;
}

function grassTex() {
  return paintedTexture('em-grass', 512, 512, (x, w, h) => {
    const n = valueNoise(64, 3), n2 = valueNoise(16, 5), img = x.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { const v = 0.75 + 0.18 * n(xx, y) + 0.1 * n2(xx, y), i = (y * w + xx) * 4; d[i] = 255 * v; d[i + 1] = 255 * v; d[i + 2] = 255 * v; d[i + 3] = 255; }
    x.putImageData(img, 0, 0);
    const R = rng(7); for (let i = 0; i < 1600; i++) { x.strokeStyle = `rgba(30,70,20,${0.1 + R() * 0.15})`; x.lineWidth = 1.5; const px = R() * w, py = R() * h; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (R() - 0.5) * 4, py - 6 - R() * 6); x.stroke(); }
  });
}
function waterTex() {
  return paintedTexture('em-water', 256, 512, (x, w, h) => {
    x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, w, h);
    const R = rng(12); x.strokeStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 70; i++) { const px = R() * w, py = R() * h, l = 14 + R() * 40; x.strokeStyle = i % 3 ? `rgba(120,120,120,${0.35 + R() * 0.35})` : 'rgba(255,255,255,0.95)'; x.lineWidth = 2 + R() * 3; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 4, py + l / 2, px, py + l); x.stroke(); }
  });
}
function houseTex(wall, seed) {
  return paintedTexture(`em-house-${wall}-${seed}`, 256, 256, (x, w, h) => {
    x.fillStyle = wall; x.fillRect(0, 0, w, h);
    const R = rng(seed); for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(0,0,0,${R() * 0.06})`; x.fillRect(R() * w, R() * h, 3, 3); }
    x.fillStyle = 'rgba(0,0,0,0.15)'; x.fillRect(0, h - 26, w, 26);
    for (const wx of [40, 160]) { x.fillStyle = '#f7f1dc'; x.fillRect(wx - 4, 70, 64, 74); x.fillStyle = '#5b8fb8'; x.fillRect(wx, 74, 56, 66); x.strokeStyle = '#3a2a22'; x.lineWidth = 6; x.strokeRect(wx, 74, 56, 66); x.beginPath(); x.moveTo(wx + 28, 74); x.lineTo(wx + 28, 140); x.moveTo(wx, 107); x.lineTo(wx + 56, 107); x.stroke(); x.fillStyle = '#c8553d'; x.fillRect(wx - 8, 140, 72, 10); x.fillStyle = '#5a8f3e'; for (let k = 0; k < 6; k++) { x.beginPath(); x.arc(wx + k * 11, 138, 6, 0, Math.PI * 2); x.fill(); } }
    x.fillStyle = '#6a3e24'; x.fillRect(110, 150, 40, 80); x.strokeStyle = '#2a1a12'; x.lineWidth = 5; x.strokeRect(110, 150, 40, 80); x.fillStyle = '#e8c35a'; x.beginPath(); x.arc(142, 192, 4, 0, Math.PI * 2); x.fill();
  }, { repeat: false });
}
function brickTex() {
  return paintedTexture('em-brick', 512, 512, (x, w, h) => {
    x.fillStyle = '#8a4a36'; x.fillRect(0, 0, w, h); const R = rng(17);
    for (let r = 0; r < 32; r++) for (let c = -1; c < 9; c++) { const k = (R() - 0.5) * 30; x.fillStyle = `rgb(${150 + k},${74 + k * 0.5},${54 + k * 0.4})`; x.fillRect(c * 64 + (r % 2) * 32 + 2, r * 16 + 2, 60, 12); }
    x.fillStyle = 'rgba(20,20,20,0.35)'; for (let k = 0; k < 6; k++) x.fillRect(0, 0, w, 3);
    for (const wx of [40, 200, 360]) { x.fillStyle = '#2a2f38'; x.fillRect(wx, 120, 100, 180); x.strokeStyle = '#d8d0c0'; x.lineWidth = 8; x.strokeRect(wx, 120, 100, 180); x.fillStyle = 'rgba(255,220,140,0.35)'; for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) x.fillRect(wx + 8 + a * 31, 128 + b * 43, 24, 36); }
  });
}

/** A gabled house: walls (painted windows and door), a pitched roof, a chimney. */
function house(wall, roof, seed, w = 6, d = 5, hgt = 3.4) {
  const g = new THREE.Group();
  const wm = L('#ffffff', { map: houseTex(wall, seed) });
  g.add(sh(new THREE.Mesh(box(w, hgt, d, [0, hgt / 2, 0]), wm)));
  const shape = new THREE.Shape(); shape.moveTo(-w / 2 - 0.4, 0); shape.lineTo(0, 2.2); shape.lineTo(w / 2 + 0.4, 0); shape.closePath();
  const rg = new THREE.ExtrudeGeometry(shape, { depth: d + 0.8, bevelEnabled: false }).translate(0, hgt, -d / 2 - 0.4);
  g.add(sh(new THREE.Mesh(rg, L(roof))));
  g.add(sh(new THREE.Mesh(box(0.6, 1.6, 0.6, [w * 0.25, hgt + 1.6, -d * 0.15]), L('#7a5a4a'))));
  return g;
}
/** A cup (the child's): its contents tinted brown or clear by setClear. */
export function cup() {
  const g = new THREE.Group();
  const outer = new THREE.LatheGeometry([[0.03, 0], [0.045, 0.002], [0.05, 0.09], [0.046, 0.09], [0.042, 0.006], [0, 0.006]].map(([r, y]) => new THREE.Vector2(r, y)), 20);
  g.add(sh(new THREE.Mesh(outer, L('#e8eef2'))));
  g.add(sh(new THREE.Mesh(place(new THREE.TorusGeometry(0.025, 0.007, 6, 14, Math.PI), [0.052, 0.05, 0], [0, 0, -Math.PI / 2]), L('#e8eef2'))));
  const liquid = new THREE.Mesh(new THREE.CircleGeometry(0.044, 20).rotateX(-Math.PI / 2).translate(0, 0.075, 0), L('#7a5a2e', { emissive: '#2a1a08', emissiveIntensity: 0.3 }));
  g.add(liquid);
  g.userData.setClear = (k) => { liquid.material.color.set('#6e5228').lerp(new THREE.Color('#7fd0f5'), k); liquid.material.emissive.set('#2a1a08').lerp(new THREE.Color('#1a5f8a'), k); };
  g.userData.grips = [[0, 0.03]];
  return g;
}

/**
 * Build the Valley. Options: clear (0 brown … 1 clear water), wetland (0..1 bloom), sunset, factoryOn (smoke and sludge),
 * Returns { sun, river: { setClear(k) }, pipe: { setFlow(k), valveAt }, wetland: { bloom(k) }, childAt, town, factory,
 * border, floating(maps) }.
 */
export function buildValley(world, { clear = 0, wetland: wetLevel = 0, sunset = false, factoryOn = true, border = true } = {}) {
  const s = world.scene;
  s.add(sunset ? makeSky({ zenith: '#3b3c8a', horizon: '#ff9e6a' }) : makeSky({ zenith: '#2f6fd6', horizon: '#bfe0ff' }));
  s.fog = new THREE.FogExp2(sunset ? '#e8a080' : '#cfe6ff', 0.0055);
  const { sun } = addDaylight(s, sunset ? { dir: [0.3, 0.22, -0.92], sun: 2.6, color: '#ffb070', sky: '#ffc8a0', ground: '#4a3040', hemi: 0.6 } : { dir: [-0.5, 0.75, 0.42], sun: 3.2 });
  world.sun = sun; fitSun(sun, [0, 0], 60);
  s.add(makeClouds([{ pos: [-60, 55, -160], size: 16 }, { pos: [30, 62, -200], size: 22 }, { pos: [90, 48, -140], size: 14 }, { pos: [-120, 50, -90], size: 18 }, { pos: [10, 70, -260], size: 26 }]));
  // terrain with vertex colours: grass, darker hollows, mud by the water, rock and snow high up
  const SIZE = 260, SEG = 170, tg = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2).translate(0, 0, -40);
  const P = tg.attributes.position, col = new Float32Array(P.count * 3), c = new THREE.Color();
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i), h = heightAt(x, z); P.setY(i, h);
    const d = Math.abs(x - riverX(z)) - riverW(z) / 2;
    if (h > 24) c.set('#f2f4f8'); else if (h > 15) c.set('#8a8578'); else if (d < 0.6) c.set('#4c5630'); else c.set(sunset ? '#7aa04a' : '#78b04a').offsetHSL(0.02 * Math.sin(x * 0.1), 0, -0.06 * Math.max(0, 2 - h) + 0.03 * Math.sin(z * 0.13 + x * 0.07));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(col, 3)); tg.computeVertexNormals();
  const gt = grassTex(); gt.repeat.set(40, 40);
  const terrain = sh(new THREE.Mesh(tg, L('#ffffff', { map: gt, vertexColors: true })), false, true); terrain.name = 'terrain'; s.add(terrain);
  // the river: a ribbon following the centre line, flowing; its colour goes from brown to clear
  const pts = [], uvs = [], idx = [];
  let row = 0;
  for (let z = -130; z <= 90; z += 1, row++) { const cx = riverX(z), hw = riverW(z) / 2 + 0.6; pts.push(cx - hw, WATER, z, cx + hw, WATER, z); uvs.push(0, z / 10, 1, z / 10); if (row) { const a = (row - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); rg.setIndex(idx); rg.computeVertexNormals();
  const wt = waterTex(); wt.repeat.set(2, 1);
  const rm = new THREE.MeshPhongMaterial({ color: '#7a5a2e', emissive: '#2a1a08', emissiveIntensity: 0.25, specular: '#2e2b26', shininess: 24 });   // a sheen, never a white glare from above
  const river = new THREE.Mesh(rg, rm); river.receiveShadow = true; river.name = 'river'; s.add(river);
  // glints: short bright ripples drifting with the current, so the water reads as water from any height, muddy or clear
  const gl = paintedTexture('em-glints', 256, 512, (x, w, h) => { const G = rng(71); x.clearRect(0, 0, w, h); for (let k = 0; k < 46; k++) { const cx = 30 + G() * (w - 60), cy = G() * h, len = 40 + G() * 90, a = 0.3 + G() * 0.5, bow = (G() - 0.5) * 18; x.strokeStyle = `rgba(255,255,255,${a})`; x.lineWidth = 3 + G() * 4; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx - len / 2, cy); x.bezierCurveTo(cx - len / 4, cy - 6 + bow, cx + len / 4, cy + 6 + bow, cx + len / 2, cy); x.stroke(); } });
  gl.wrapS = gl.wrapT = THREE.RepeatWrapping; gl.repeat.set(1, 0.45);
  const glints = new THREE.Mesh(rg, blendKeepAlpha(new THREE.MeshBasicMaterial({ map: gl, color: sunset ? '#ffd9a8' : '#fff6e2', opacity: 0.28, transparent: true }), true));
  glints.position.y = 0.015; glints.name = 'river-glints'; glints.userData.seeThrough = true; s.add(glints);
  const setClear = (k) => { rm.color.set('#6b4a1e').lerp(new THREE.Color(sunset ? '#5aa8e0' : '#3d9fe0'), k); rm.emissive.set('#3a2408').lerp(new THREE.Color('#0a3a6a'), k); };
  setClear(clear);
  // reeds and stones along the banks
  const R = rng(23), reedG = [], stoneG = [];
  for (let z = -120; z < 80; z += 0.9) for (const side of [-1, 1]) { if (R() < 0.45) continue; const x = riverX(z) + side * (riverW(z) / 2 + 0.3 + R() * 1.6); const y = heightAt(x, z); if (R() < 0.7) reedG.push(place(new THREE.ConeGeometry(0.06, 0.9 + R() * 0.8, 4), [x, y + 0.5, z], [(R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3])); else stoneG.push(place(new THREE.DodecahedronGeometry(0.18 + R() * 0.3, 0), [x, y + 0.05, z])); }
  const bankReeds = sh(new THREE.Mesh(merge(reedG), L('#5f8f3a'))); bankReeds.name = 'bank-reeds'; s.add(bankReeds, sh(new THREE.Mesh(merge(stoneG), L('#9a958d'))));
  // trees: trunks and canopies, instanced, off the river and the pads
  const trunks = [], crowns = [], crownCols = [];
  for (let k = 0; k < 420; k++) {
    const x = (R() - 0.5) * 220, z = -150 + R() * 230, d = Math.abs(x - riverX(z)) - riverW(z) / 2;
    if (d < 9 || flats.some(([fx, fz, r]) => Math.hypot(x - fx, z - fz) < r + 2)) continue;
    const y = heightAt(x, z); if (y > 11) continue;
    const sc = 0.8 + R() * 0.9; trunks.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + 1.0 * sc, z), new THREE.Quaternion(), new THREE.Vector3(sc, sc, sc)));
    crowns.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + 2.9 * sc, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6, 0)), new THREE.Vector3(sc * (1 + R() * 0.3), sc * (1 + R() * 0.4), sc)));
    crownCols.push(new THREE.Color(['#3f8f3a', '#2f7a3a', '#5aa040', '#2a6a44'][k % 4]));
  }
  const ti = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.26, 2, 7), L('#6b4a30'), trunks.length); trunks.forEach((m, i) => ti.setMatrixAt(i, m)); sh(ti); s.add(ti);
  const ci = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.5, 0), L('#ffffff', { flatShading: true }), crowns.length); crowns.forEach((m, i) => { ci.setMatrixAt(i, m); ci.setColorAt(i, crownCols[i]); }); sh(ci); s.add(ci);
  // the border: a dashed red line across the land, striped posts, buoys across the river, a barrier, two flags
  const bg = new THREE.Group(); bg.name = 'border'; bg.visible = border; s.add(bg);
  const bz = BORDER_Z, dash = [], posts = [], stripes = [];
  for (let x = -110; x < 110; x += 1.6) { const y = heightAt(x, bz); if (Math.abs(x - riverX(bz)) < riverW(bz) / 2 + 0.4) continue; dash.push(box(0.9, 0.06, 0.32, [x, y + 0.04, bz])); }
  for (let x = -100; x < 100; x += 6) { const y = heightAt(x, bz); if (Math.abs(x - riverX(bz)) < riverW(bz) / 2 + 1) continue; posts.push(cyl(0.09, 0.09, 1.6, [x, y + 0.8, bz], 8)); for (const k of [0.3, 0.9, 1.5]) stripes.push(cyl(0.095, 0.095, 0.22, [x, y + k, bz], 8)); }
  for (let k = -3; k <= 3; k++) { const x = riverX(bz) + k * 0.9; stripes.push(place(new THREE.SphereGeometry(0.22, 10, 8), [x, WATER + 0.12, bz])); }
  bg.add(sh(new THREE.Mesh(merge(dash), L('#d01828', { emissive: '#600008', emissiveIntensity: 0.4 }))), sh(new THREE.Mesh(merge(posts), L('#f2f2f2'))), sh(new THREE.Mesh(merge(stripes), L('#d01828'))));
  const gx = riverX(bz) + 13, gy = heightAt(gx, bz);
  bg.add(sh(new THREE.Mesh(merge([box(0.3, 1.3, 0.3, [gx - 3, gy + 0.65, bz]), box(1.6, 2.4, 1.6, [gx + 3.4, gy + 1.2, bz + 0.4])]), L('#d8d2c4'))));
  const bar = sh(new THREE.Mesh(box(5.6, 0.16, 0.16, [gx - 0.2, gy + 1.15, bz]), L('#f2f2f2'))); bg.add(bar);
  bg.add(sh(new THREE.Mesh(merge([box(0.8, 0.17, 0.17, [gx - 2, gy + 1.15, bz]), box(0.8, 0.17, 0.17, [gx - 0.2, gy + 1.15, bz]), box(0.8, 0.17, 0.17, [gx + 1.6, gy + 1.15, bz])]), L('#d01828'))));
  const flagTex = (a, b) => paintedTexture(`em-flag-${a}-${b}`, 128, 80, (x, w, h) => { x.fillStyle = a; x.fillRect(0, 0, w, h); x.fillStyle = b; x.fillRect(0, h / 3, w, h / 3); x.beginPath(); x.arc(w * 0.28, h / 2, h * 0.2, 0, Math.PI * 2); x.fillStyle = '#f2f2f2'; x.fill(); }, { repeat: false });
  const flags = [];
  for (const [dz, a, b] of [[-1.2, '#1f5fb0', '#f2c230'], [1.2, '#c8102e', '#f2f2f2']]) {
    const fx = gx - 4.5, fy = heightAt(fx, bz + dz); bg.add(sh(new THREE.Mesh(cyl(0.05, 0.05, 5, [fx, fy + 2.5, bz + dz], 8), L('#cfcfcf'))));
    const fg = new THREE.PlaneGeometry(1.6, 1.0, 8, 1).translate(0.8, 0, 0); const f = new THREE.Mesh(fg, L('#ffffff', { map: flagTex(a, b), side: THREE.DoubleSide })); f.position.set(fx, fy + 4.4, bz + dz); bg.add(f); flags.push(f);
  }
  // the factory upstream: a brick hall with a saw-tooth roof, two banded chimneys, tanks, pipes, the waste pipe to the river
  const fz = FACTORY.z, fx0 = riverX(fz) - 20, fy0 = heightAt(fx0, fz);
  const factory = new THREE.Group(); factory.position.set(fx0, fy0, fz); s.add(factory);
  const bt = brickTex(); bt.repeat.set(2, 1);
  factory.add(sh(new THREE.Mesh(box(18, 8, 11, [0, 4, 0]), L('#ffffff', { map: bt }))));
  const saw = []; for (let k = 0; k < 5; k++) { const sh2 = new THREE.Shape(); sh2.moveTo(0, 0); sh2.lineTo(3.6, 0); sh2.lineTo(0, 2); sh2.closePath(); saw.push(new THREE.ExtrudeGeometry(sh2, { depth: 11, bevelEnabled: false }).translate(-9 + k * 3.6, 8, -5.5)); }
  factory.add(sh(new THREE.Mesh(merge(saw), L('#5a5f6a'))));
  for (const cx of [-5, 3]) { factory.add(sh(new THREE.Mesh(cyl(0.9, 1.1, 20, [cx, 10, -3], 16), L('#d8d0c4')))); for (const k of [14, 17.5]) factory.add(sh(new THREE.Mesh(cyl(0.95, 0.95, 1.2, [cx, k, -3], 16), L('#c8302e')))); }
  for (const tx of [12, 15.5]) { const tank = sh(new THREE.Mesh(merge([cyl(1.6, 1.6, 5, [tx, 2.5, 2], 18), place(new THREE.SphereGeometry(1.6, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), [tx, 5, 2])]), L('#c9ced8'))); tank.name = 'tank'; factory.add(tank); }
  const smoke = []; for (const cx of [-5, 3]) { const p = puffCloud({ at: [fx0 + cx, fy0 + 21, fz - 3], r: 3, h: 14, n: 26, size: 2.2, color: '#9a9aa2', shade: '#6a6a72', keys: [[0, factoryOn ? 1 : 0]], seed: cx + 9 }); s.add(p); smoke.push(p); }
  // the waste pipe: from the factory wall to the bank, gushing brown sludge into the river
  const bankX = riverX(fz) - riverW(fz) / 2 - 0.4, pipeY = heightAt(bankX, fz) + 0.9;
  s.add(sh(new THREE.Mesh(merge([cyl(0.45, 0.45, bankX - (fx0 + 9), [(bankX + fx0 + 9) / 2, pipeY, fz + 3], 16, [0, 0, Math.PI / 2]), place(new THREE.TorusGeometry(0.55, 0.12, 8, 20), [bankX - 0.1, pipeY, fz + 3], [0, Math.PI / 2, 0])]), L('#7a8088'))));
  s.children[s.children.length - 1].name = 'waste pipe';
  const valve = new THREE.Group(); valve.name = 'valve'; valve.position.set(bankX - 3, pipeY + 0.7, fz + 3);
  valve.add(sh(new THREE.Mesh(merge([place(new THREE.TorusGeometry(0.4, 0.06, 8, 20), [0, 0, 0], [Math.PI / 2, 0, 0]), box(0.8, 0.06, 0.06), box(0.06, 0.06, 0.8), cyl(0.06, 0.06, 0.7, [0, -0.35, 0], 8)]), L('#c8302e')))); s.add(valve);
  const sludgeM = L('#5a3e1c', { emissive: '#1a1008', emissiveIntensity: 0.3 });
  const sludge = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.6, pipeY - WATER, 12, 1, true).translate(0, -(pipeY - WATER) / 2, 0), sludgeM); sludge.position.set(bankX + 0.35, pipeY, fz + 3); s.add(sludge);
  const stain = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), blendKeepAlpha(new THREE.MeshBasicMaterial({ color: '#4a3010', opacity: 0.55, fog: true }))); stain.scale.set(3, 1, 9); stain.position.set(riverX(fz + 7), WATER + 0.02, fz + 7); s.add(stain);
  const foam = puffCloud({ at: [bankX + 0.6, WATER, fz + 3], r: 0.8, h: 0.6, n: 10, size: 0.45, color: '#8a6a3a', shade: '#5a4020', keys: [[0, 1]], seed: 3 }); s.add(foam);
  const pipe = { valveAt: valve.position.clone(), valve, setFlow: (k) => { sludge.visible = k > 0.02; sludge.scale.set(k, 1, k); stain.material.opacity = 0.55 * k; foam.visible = k > 0.05; }, setSmoke: (k) => smoke.forEach((p) => { p.visible = k > 0.02; }) };
  pipe.setFlow(factoryOn ? 1 : 0); pipe.setSmoke(factoryOn ? 1 : 0);
  // the town downstream: houses in varied colours along a lane, fences, a well, a little dock by the child's spot
  const town = new THREE.Group(); s.add(town);
  const walls = ['#f2e2c4', '#e8c8b0', '#d8e4ec', '#f4d8a8', '#e4d0e8', '#f0eadc'], roofs = ['#b8453a', '#5a6a8a', '#8a5a3a', '#3f6f5a', '#a8603a'];
  const spots = [];
  for (let k = 0; k < 13; k++) { const side = k % 3 === 0 ? -1 : 1, z = TOWN.z - 12 + (k * 37 % 30), x = riverX(z) + side * (riverW(z) / 2 + 9 + (k * 13 % 14)); spots.push([x, z, side]); }
  spots.forEach(([x, z, side], k) => { const hh = house(walls[k % walls.length], roofs[k % roofs.length], k + 3, 5 + (k % 3), 4.5, 3.2 + (k % 2) * 0.8); hh.position.set(x, heightAt(x, z) - 0.05, z); hh.rotation.y = side > 0 ? -Math.PI / 2 + (k % 3 - 1) * 0.15 : Math.PI / 2; town.add(hh); });
  const cz = TOWN.z, cxBank = riverX(cz) + riverW(cz) / 2 + 0.7, childAt = [cxBank, heightAt(cxBank, cz), cz];
  town.add(sh(new THREE.Mesh(merge([box(2.4, 0.12, 1.6, [cxBank + 0.2, WATER + 0.55, cz + 2.4]), cyl(0.08, 0.08, 1.2, [cxBank - 0.8, WATER, cz + 1.7], 8), cyl(0.08, 0.08, 1.2, [cxBank - 0.8, WATER, cz + 3.1], 8)]), L('#8a6a4a'))));
  const fence = []; for (let k = 0; k < 14; k++) { const z = cz + 4 + k * 0.9, x = riverX(z) + riverW(z) / 2 + 3.2, y = heightAt(x, z); fence.push(box(0.1, 0.9, 0.1, [x, y + 0.45, z])); } fence.push(...[0.35, 0.7].map((dy) => { const z0 = cz + 4, z1 = cz + 4 + 13 * 0.9, x = riverX(z0 + 6) + riverW(z0 + 6) / 2 + 3.2; return box(0.06, 0.08, z1 - z0, [x, heightAt(x, z0 + 6) + dy, (z0 + z1) / 2]); }));
  town.add(sh(new THREE.Mesh(merge(fence), L('#f2ead8'))));
  const wellX = cxBank + 6, wellY = heightAt(wellX, cz - 3); town.add(sh(new THREE.Mesh(merge([cyl(0.8, 0.8, 0.9, [wellX, wellY + 0.45, cz - 3], 16), box(0.12, 1.8, 0.12, [wellX - 0.75, wellY + 1.3, cz - 3]), box(0.12, 1.8, 0.12, [wellX + 0.75, wellY + 1.3, cz - 3])]), L('#a8a29a'))));
  // the wetland around the town: ponds, reeds, cattails, lily pads; bloom(k) grows it in
  const W = new THREE.Group(); s.add(W);
  const pondM = L('#3d9fe0', { emissive: '#0a3a6a', emissiveIntensity: 0.3 }), padM = L('#4f9a3a'), reedM = L('#6a9a3a'), tailM = L('#6b4a2a');
  const wl = [];
  for (let k = 0; k < 9; k++) { const z = cz - 10 + k * 3.2, x = riverX(z) + (k % 2 ? 1 : -1) * (riverW(z) / 2 + 2.5 + (k % 3)), y = heightAt(x, z);
    const pond = new THREE.Mesh(new THREE.CircleGeometry(1.4 + (k % 3) * 0.5, 24).rotateX(-Math.PI / 2), pondM); pond.position.set(x, y + 0.03, z); W.add(pond);
    const grp = new THREE.Group(); grp.position.set(x, y, z); W.add(grp); wl.push({ g: grp, pond, delay: k * 0.07 });
    const reeds = [], tails = [], pads = [];
    for (let j = 0; j < 22; j++) { const a = j * 2.4, r = 1.5 + (j % 5) * 0.25 + (k % 3) * 0.4; reeds.push(place(new THREE.ConeGeometry(0.035, 0.9 + (j % 4) * 0.25, 4), [Math.cos(a) * r, 0.5, Math.sin(a) * r], [(j % 3 - 1) * 0.15, 0, (j % 2 - 0.5) * 0.2])); if (j % 3 === 0) tails.push(place(new THREE.CapsuleGeometry(0.05, 0.18, 4, 6), [Math.cos(a) * r, 1.1 + (j % 4) * 0.2, Math.sin(a) * r])); }
    for (let j = 0; j < 6; j++) { const a = j * 1.3, r = 0.3 + (j % 3) * 0.35; pads.push(place(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 10), [Math.cos(a) * r, 0.06, Math.sin(a) * r])); }
    grp.add(sh(new THREE.Mesh(merge(reeds), reedM)), sh(new THREE.Mesh(merge(tails), tailM)), new THREE.Mesh(merge(pads), padM));
  }
  const wetland = { groups: wl.map((o) => o.g), bloom: (k) => wl.forEach(({ g, pond, delay }) => { const u = Math.max(0, Math.min(1, (k - delay) / 0.4)), e = u * u * (3 - 2 * u); pond.visible = e > 0.01; g.visible = e > 0.01 && !g.userData.blocked; g.scale.set(e, e, e); pond.scale.setScalar(Math.max(0.01, e)); }) };
  wetland.bloom(wetLevel);
  // flow and flags move with time; the wetland reeds sway
  world.onUpdate((t) => {
    wt.offset.y = -t * 0.18; gl.offset.y = -t * 0.05; gl.offset.x = 0.03 * Math.sin(t * 0.7);
    flags.forEach((f, i) => { const a = f.geometry.attributes.position; for (let v = 0; v < a.count; v++) { const x = a.getX(v); a.setZ(v, 0.12 * Math.sin(x * 3 - t * 6 + i) * (x / 1.6)); } a.needsUpdate = true; });
    for (const p of smoke) p.userData.update?.(t);
    foam.userData.update?.(t);
  });
  /** Two halves of the torn border map floating downstream from z0 at speed v (m/s) after t0. */
  const floating = ({ t0 = 0, z0 = TOWN.z - 14, v = 1.4 } = {}) => {
    const tex = worldMapTex(), halves = [0, 1].map((k) => { const tx = tex.clone(); tx.repeat.set(0.5, 1); tx.offset.set(k * 0.5, 0); tx.needsUpdate = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1, 4, 4).rotateX(-Math.PI / 2), L('#ffffff', { map: tx, side: THREE.DoubleSide })); s.add(m); return m; });
    world.onUpdate((t) => { halves.forEach((m, k) => { const z = z0 + Math.max(0, t - t0) * v * (k ? 0.92 : 1.05) + k * 1.4, x = riverX(z) + (k ? 1.1 : -1.0) + 0.3 * Math.sin(t * 0.7 + k); m.position.set(x, WATER + 0.04 + 0.02 * Math.sin(t * 2 + k), z); m.rotation.set(0.04 * Math.sin(t * 1.3 + k), t * 0.15 * (k ? 1 : -1) + k, 0.04 * Math.cos(t * 1.1 + k)); }); });
    return halves;
  };
  return { sun, river: { setClear, mesh: river }, pipe, wetland, childAt, town, factory, border: { z: bz, gateAt: [gx, gy, bz], group: bg }, bankReeds, floating, heightAt };
}
