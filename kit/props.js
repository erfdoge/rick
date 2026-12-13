// Hero prop (STYLE_SPEC §5): a cartoon 1950s red pickup — rounded body, panel lines, spoked wheels, chrome with
// painted highlights, stylised glass — plus a cartoon-damaged state (glowing cracks, soot, bent panels, smoke,
// debris, impact star). Everything is code-made geometry and code-painted textures.
import * as THREE from 'three';
import { blendKeepAlpha, glow } from './core.js';
import { merge, place, roundedBox } from './geom.js';
import { PALETTE } from './palette.js';
import { paintedTexture, puffTexture, rng } from './textures.js';

// ---------------------------------------------------------------- shared painted materials
/** Chrome: a painted matcap — sky above, a dark horizon band, warm ground below, white streaks. */
export function chromeMaterial() {
  const tex = paintedTexture('chrome-matcap', 256, 256, (ctx, w, h) => {
    ctx.save(); ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); ctx.clip();
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, PALETTE.chromeTop); g.addColorStop(0.42, PALETTE.chromeMid); g.addColorStop(0.5, '#1d2440');
    g.addColorStop(0.56, PALETTE.chromeLow); g.addColorStop(1, '#f3c58a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.ellipse(w * 0.34, h * 0.26, w * 0.2, h * 0.06, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(w * 0.62, h * 0.72, w * 0.12, h * 0.03, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }, { repeat: false });
  return new THREE.MeshMatcapMaterial({ matcap: tex });
}

/** Stylised glass: flat tint at 55 % with two white diagonal streaks. */
function glassMaterial(cracked = false) {
  const tex = paintedTexture(`glass${cracked ? '-cracked' : ''}`, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = PALETTE.glass; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.moveTo(w * 0.18, h); ctx.lineTo(w * 0.34, h); ctx.lineTo(w * 0.62, 0); ctx.lineTo(w * 0.46, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w * 0.42, h); ctx.lineTo(w * 0.47, h); ctx.lineTo(w * 0.75, 0); ctx.lineTo(w * 0.70, 0); ctx.fill();
    if (cracked) {
      const r = rng(77); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      const cx = w * 0.62, cy = h * 0.45;
      for (let i = 0; i < 9; i++) { let x = cx, y = cy, a = (i / 9) * Math.PI * 2 + r() * 0.3; ctx.beginPath(); ctx.moveTo(x, y); for (let k = 0; k < 5; k++) { a += (r() - 0.5) * 0.7; x += Math.cos(a) * 22; y += Math.sin(a) * 22; ctx.lineTo(x, y); } ctx.stroke(); }
      ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.arc(cx, cy, 62, 0, Math.PI * 2); ctx.stroke();
    }
  }, { repeat: false });
  const m = new THREE.MeshBasicMaterial({ map: tex, opacity: PALETTE.glassOpacity, side: THREE.DoubleSide });
  return blendKeepAlpha(m);
}

// body cap faces get uv = shape coordinates (metres); map them onto a 1024×512 painted sheet covering 4.8 × 2.0 m
const SHEET_W = 4.8, SHEET_H = 2.0;
const px = (x) => (x / SHEET_W + 0.5) * 1024, py = (y) => (1 - y / SHEET_H) * 512;
function paintTexture() {
  return paintedTexture('truck-paint', 1024, 512, (ctx) => {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 1024, 512);
    // soft darker lower skirt
    const g = ctx.createLinearGradient(0, py(1.0), 0, py(0.45)); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(60,20,30,0.28)');
    ctx.fillStyle = g; ctx.fillRect(0, py(1.0), 1024, py(0.45) - py(1.0));
    // panel lines: door, hood seam, cab seam, fender line
    ctx.strokeStyle = 'rgba(40,8,14,0.85)'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.roundRect(px(-0.7), py(1.27), px(0.38) - px(-0.7), py(0.56) - py(1.27), 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px(0.55), py(1.18)); ctx.lineTo(px(2.15), py(1.12)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px(0.5), py(1.22)); ctx.lineTo(px(0.5), py(0.56)); ctx.stroke();
    // handle shadow
    ctx.fillStyle = 'rgba(40,8,14,0.6)'; ctx.fillRect(px(0.08), py(1.12), 34, 6);
  });
}
/** Gloss sheet: white diagonal streaks on transparent, laid over the paint as a thin decal (painted highlight). */
function glossTexture() {
  return paintedTexture('truck-gloss', 1024, 512, (ctx) => {
    ctx.clearRect(0, 0, 1024, 512);
    ctx.fillStyle = '#fff';
    const streak = (x, y, len, th, a) => { ctx.save(); ctx.translate(px(x), py(y)); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, 0, len, th, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); };
    streak(1.15, 1.13, 80, 6, -0.12); streak(1.62, 1.1, 30, 4, -0.12);
    streak(-0.3, 1.08, 62, 6, -0.3); streak(-0.12, 0.98, 26, 4, -0.3);
    streak(-1.6, 0.98, 50, 5, -0.2);
  }, { repeat: false });
}

// ---------------------------------------------------------------- body geometry
function cabProfile() {
  const s = new THREE.Shape();
  s.moveTo(-0.78, 0.5);
  s.lineTo(0.9, 0.5);
  s.absarc(1.45, 0.45, 0.56, Math.PI - 0.09, 0.09, true);
  s.lineTo(2.18, 0.5);
  s.quadraticCurveTo(2.34, 0.52, 2.34, 0.7);
  s.lineTo(2.32, 0.98);
  s.quadraticCurveTo(2.3, 1.16, 2.1, 1.18);
  s.lineTo(0.55, 1.26);
  s.lineTo(0.45, 1.28);
  s.lineTo(0.08, 1.86);
  s.quadraticCurveTo(0.02, 1.94, -0.1, 1.94);
  s.lineTo(-0.58, 1.94);
  s.quadraticCurveTo(-0.78, 1.94, -0.78, 1.74);
  s.lineTo(-0.78, 0.5);
  return s;
}
function fenderShape(cx) {
  const s = new THREE.Shape(), n = 24;
  for (let i = 0; i <= n; i++) { const a = Math.PI - (i / n) * Math.PI; const x = cx + Math.cos(a) * 0.74, y = 0.46 + Math.sin(a) * 0.6; i ? s.lineTo(x, y) : s.moveTo(x, y); }
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; s.lineTo(cx + Math.cos(a) * 0.52, 0.45 + Math.sin(a) * 0.52); }
  s.closePath();
  return s;
}

function wheelParts(R) {
  const tires = [], hubs = [], chrome = [];
  for (const [x, z] of [[1.45, 0.9], [1.45, -0.9], [-1.35, 0.9], [-1.35, -0.9]]) {
    const out = Math.sign(z);
    tires.push(place(new THREE.TorusGeometry(0.31, 0.125, 12, 32), [x, 0.43, z]));
    hubs.push(place(new THREE.CylinderGeometry(0.235, 0.235, 0.1, 28), [x, 0.43, z + out * 0.02], [Math.PI / 2, 0, 0]));
    // fix round 4: a painted steel wheel with a domed chrome hubcap and five lug nuts (eight spokes read as a wagon wheel)
    chrome.push(place(new THREE.SphereGeometry(0.16, 24, 8, 0, Math.PI * 2, 0, Math.PI / 4), [x, 0.43, z - out * 0.04], [out * Math.PI / 2, 0, 0]));
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; chrome.push(place(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 8), [x + Math.cos(a) * 0.19, 0.43 + Math.sin(a) * 0.19, z + out * 0.075], [Math.PI / 2, 0, 0])); }
    chrome.push(place(new THREE.TorusGeometry(0.235, 0.022, 6, 28), [x, 0.43, z + out * 0.075]));
  }
  return { tires, hubs, chrome };
}

/**
 * The pickup. Local frame: x = forward (nose at +2.4), y = up, z = width (±1.0). Returns
 * { group, update(t), damaged }.
 */
/** A pickup's footprint (m): nose to tailgate, and across the mirrors. Space trucks in a row by at least LEN + 1. */
export const PICKUP = { LEN: 4.8, WIDTH: 2.2 };
export function makePickup({ damaged = false, seed = 3, color = PALETTE.truckRed, bedColor = color } = {}) {
  const R = rng(seed);
  const group = new THREE.Group(); group.name = damaged ? 'pickup-damaged' : 'pickup';
  const red = new THREE.Color(color);
  const capTex = paintTexture(); capTex.repeat.set(1 / SHEET_W, 1 / SHEET_H); capTex.offset.set(0.5, 0); capTex.wrapS = capTex.wrapT = THREE.ClampToEdgeWrapping;
  const paintCap = new THREE.MeshLambertMaterial({ color: red, map: capTex });
  const paintSide = new THREE.MeshLambertMaterial({ color: red });
  const chrome = chromeMaterial();
  const dark = new THREE.MeshLambertMaterial({ color: PALETTE.tire });
  const cream = new THREE.MeshLambertMaterial({ color: '#fff4dc' });

  // cab + hood
  const ext = { depth: 1.7, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.07, bevelSegments: 4, curveSegments: 16 };
  const body = new THREE.ExtrudeGeometry(cabProfile(), ext); body.translate(0, 0, -0.85);
  // fenders (both sides, front and rear), wider than the body
  const fenders = [];
  for (const cx of [1.45, -1.35]) for (const side of [1, -1]) {
    const f = new THREE.ExtrudeGeometry(fenderShape(cx), { depth: 0.3, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 4, curveSegments: 8 });
    f.translate(0, 0, side > 0 ? 0.72 : -1.02);
    fenders.push(f);
  }
  if (damaged) {   // bent front: crumple the nose and pinch the front fender on the near side
    const bend = (g, k = 1) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); if (x > 1.75) { const u = (x - 1.75) / 0.6; p.setX(i, x - u * u * 0.28 * k); p.setY(i, p.getY(i) - u * 0.12 * k + Math.sin(p.getZ(i) * 7) * 0.035 * u); p.setZ(i, p.getZ(i) * (1 - u * 0.06)); } } g.computeVertexNormals(); };
    bend(body); bend(fenders[0], 1.4); bend(fenders[1], 0.8);
  }
  const bodyMesh = new THREE.Mesh(body, [paintCap, paintSide]);
  const fenderMesh = new THREE.Mesh(mergeGroups(fenders), [paintCap, paintSide]);
  // gloss streak overlay (white, additive-ish via keep-alpha blending) on the cab sides
  const gloss = glossTexture();
  // bed: floor + walls + tailgate
  const bed = merge([
    place(new THREE.BoxGeometry(1.52, 0.1, 1.7), [-1.56, 0.58, 0]),
    place(new THREE.BoxGeometry(1.52, 0.5, 0.09), [-1.56, 0.84, 0.85]), place(new THREE.BoxGeometry(1.52, 0.5, 0.09), [-1.56, 0.84, -0.85]),
    place(new THREE.BoxGeometry(0.09, 0.5, 1.79), [-2.3, 0.84, 0]),
    place(new THREE.BoxGeometry(1.52, 0.4, 0.2), [-1.56, 0.48, 0]),
  ]);
  const bedMesh = new THREE.Mesh(bed, bedColor === color ? paintSide : new THREE.MeshLambertMaterial({ color: bedColor }));
  // wheels
  const w = wheelParts(R);
  const tireMesh = new THREE.Mesh(merge(w.tires), dark);
  const hubMesh = new THREE.Mesh(merge(w.hubs), cream);
  // chrome: wheel trim, bumpers, grille, handles, mirror, headlight rings
  const bumperF = place(roundedBox(0.2, 0.17, 2.0, 0.07), [2.42, 0.56, 0]);
  if (damaged) { bumperF.translate(-2.42, -0.56, 0); place(bumperF, [2.36, 0.46, 0.12], [0.32, 0.12, 0]); }
  const grille = [place(roundedBox(0.06, 0.46, 1.04, 0.08), [2.36, 0.82, 0])];
  const bars = [];
  for (let i = 0; i < 4; i++) bars.push(place(new THREE.BoxGeometry(0.05, 0.035, 0.94), [2.39, 0.66 + i * 0.1, 0]));
  const chromeParts = [...w.chrome, bumperF, place(roundedBox(0.18, 0.15, 1.66, 0.06), [-2.36, 0.55, 0])   /* fix round 4: within the bed's width, no chrome tips reading as loose lamps */, ...bars,
    place(new THREE.BoxGeometry(0.16, 0.03, 0.03), [0.12, 1.12, 0.95]), place(new THREE.BoxGeometry(0.16, 0.03, 0.03), [0.12, 1.12, -0.95]),
    place(new THREE.CylinderGeometry(0.012, 0.012, 0.25), [0.42, 1.42, 0.98], [0.4, 0, 0]), place(roundedBox(0.04, 0.12, 0.16, 0.03), [0.42, 1.55, 1.06]),
    ...[0.72, -0.72].map((z) => place(new THREE.TorusGeometry(0.115, 0.022, 8, 24), [2.405, 0.9, z], [0, Math.PI / 2, 0]))];
  const chromeMesh = new THREE.Mesh(merge(chromeParts), chrome);
  const grilleMesh = new THREE.Mesh(merge(grille), chrome);
  const grilleBack = new THREE.Mesh(place(new THREE.PlaneGeometry(0.96, 0.4), [2.345, 0.82, 0], [0, Math.PI / 2, 0]), new THREE.MeshLambertMaterial({ color: '#1d2440' }));
  // headlights (fix round 3): flat cream lenses in paint-coloured pods set into the nose either side of the grille,
  // so a cut-off nose never leaves a loose glowing ball at the frame edge
  const pods = [0.72, -0.72].map((z) => place(new THREE.CylinderGeometry(0.13, 0.14, 0.2, 20), [2.3, 0.9, z], [0, 0, Math.PI / 2]));
  const lamps = new THREE.Mesh(merge([0.72, -0.72].map((z) => place(new THREE.CircleGeometry(0.105, 20), [2.402, 0.9, z], [0, Math.PI / 2, 0]))),
    new THREE.MeshLambertMaterial({ color: '#fff8e0', emissive: '#fff2c0', emissiveIntensity: 0.35 }));
  const podMesh = new THREE.Mesh(merge(pods), paintSide);
  // running boards
  const boards = new THREE.Mesh(merge([place(roundedBox(1.7, 0.06, 0.3, 0.03), [-0.04, 0.5, 1.02]), place(roundedBox(1.7, 0.06, 0.3, 0.03), [-0.04, 0.5, -1.02])]), dark);
  // glass over a dark cab interior: windshield and side windows
  const interior = new THREE.MeshBasicMaterial({ color: '#1d2a4a', side: THREE.DoubleSide });
  const glassMat = glassMaterial(damaged);
  const winShape = new THREE.Shape([new THREE.Vector2(-0.62, 1.32), new THREE.Vector2(0.3, 1.32), new THREE.Vector2(0.07, 1.8), new THREE.Vector2(-0.62, 1.8)]);
  const sideWin = (z, off) => new THREE.ShapeGeometry(winShape).translate(0, 0, z * (0.94 + off));
  const P0 = new THREE.Vector2(0.45, 1.28), P1 = new THREE.Vector2(0.08, 1.86);
  const mid = P0.clone().add(P1).multiplyScalar(0.5), len = P0.distanceTo(P1), ang = Math.atan2(P1.y - P0.y, P1.x - P0.x);
  const n = new THREE.Vector2(P1.y - P0.y, -(P1.x - P0.x)).normalize();
  const windshield = (off) => { const g = new THREE.PlaneGeometry(1.56, len * 0.86); g.rotateY(Math.PI / 2); g.rotateZ(ang - Math.PI / 2); g.translate(mid.x + n.x * off, mid.y + n.y * off, 0); return g; };
  const backing = new THREE.Mesh(merge([windshield(0.1), sideWin(1, 0.003), sideWin(-1, 0.003)]), interior);
  const glass = new THREE.Mesh(merge([windshield(0.11), sideWin(1, 0.008), sideWin(-1, 0.008)]), glassMat);

  for (const m of [bodyMesh, fenderMesh, bedMesh, tireMesh, hubMesh, chromeMesh, grilleMesh, lamps, podMesh, boards]) { m.castShadow = true; m.receiveShadow = true; group.add(m); }
  group.add(grilleBack, backing, glass);
  // gloss streaks: small white decals on the near and far sides
  const glossMat = blendKeepAlpha(new THREE.MeshBasicMaterial({ map: gloss, transparent: true, opacity: 0.85, depthWrite: false }));
  const glossGeo = (z) => { const g = new THREE.PlaneGeometry(SHEET_W, SHEET_H); g.translate(0, SHEET_H / 2, 0); if (z < 0) g.rotateY(Math.PI); g.translate(0, 0, z); return g; };
  if (!damaged) group.add(new THREE.Mesh(merge([glossGeo(0.946)]), glossMat));

  const updaters = [];
  if (damaged) addDamage(group, updaters, R);
  return { group, damaged, update: (t) => { for (const u of updaters) u(t); } };
}

// ExtrudeGeometry keeps groups (caps = 0, sides = 1); merging several needs the groups rebuilt
function mergeGroups(list) {
  const caps = [], sides = [];
  for (const g of list) {
    const ng = g.toNonIndexed();
    for (const grp of g.groups) {
      const part = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv']) {
        const a = ng.attributes[k];
        part.setAttribute(k, new THREE.BufferAttribute(a.array.slice(grp.start * a.itemSize, (grp.start + grp.count) * a.itemSize), a.itemSize));
      }
      (grp.materialIndex === 0 ? caps : sides).push(part);
    }
  }
  const a = merge(caps), b = merge(sides), out = merge([a, b]);
  out.addGroup(0, a.attributes.position.count, 0); out.addGroup(a.attributes.position.count, b.attributes.position.count, 1);
  return out;
}

// ---------------------------------------------------------------- damage
function crackTexture() {
  return paintedTexture('cracks', 512, 512, (ctx, w, h) => {
    const r = rng(91), lines = [];
    const branch = (x, y, a, len, depth) => {
      const pts = [[x, y]];
      for (let i = 0; i < 6; i++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * len / 6; y += Math.sin(a) * len / 6; pts.push([x, y]); if (depth < 2 && r() < 0.3) branch(x, y, a + (r() - 0.5) * 1.6, len * 0.5, depth + 1); }
      lines.push([pts, depth]);
    };
    for (let i = 0; i < 6; i++) branch(w / 2, h / 2, (i / 6) * Math.PI * 2 + r() * 0.4, 220, 0);
    const draw = (lw, col, blur) => { ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = blur; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const [pts, d] of lines) { ctx.lineWidth = lw / (1 + d * 0.6); ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); } };
    draw(18, PALETTE.crackGlow, 10);
    draw(10, '#ffb08a', 0);
    ctx.shadowBlur = 0; draw(5, '#2a0505', 0);
  }, { repeat: false });
}
function sootTexture() {
  return paintedTexture('soot', 256, 256, (ctx, w, h) => {
    const r = rng(61);
    for (let i = 0; i < 14; i++) {
      const x = w * (0.2 + r() * 0.6), y = h * (0.2 + r() * 0.6), rad = w * (0.08 + r() * 0.16);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, 'rgba(43,37,48,0.55)'); g.addColorStop(1, 'rgba(43,37,48,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
  }, { repeat: false });
}
export function starTexture() {
  return paintedTexture('impact-star', 512, 512, (ctx, w, h) => {
    const star = (rOut, rIn, n, rot) => { ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * Math.PI * 2, rr = i % 2 ? rIn : rOut * (0.85 + 0.15 * Math.sin(i * 2.3)); ctx.lineTo(w / 2 + Math.cos(a) * rr, h / 2 + Math.sin(a) * rr); } ctx.closePath(); };
    star(240, 120, 11, 0.1); ctx.fillStyle = PALETTE.ink; ctx.fill();
    star(222, 108, 11, 0.1); ctx.fillStyle = PALETTE.impactStar; ctx.fill();
    star(130, 70, 9, 0.35); ctx.fillStyle = PALETTE.impactInner; ctx.fill();
    ctx.lineWidth = 8; ctx.strokeStyle = PALETTE.ink; ctx.lineJoin = 'round'; ctx.stroke();
  }, { repeat: false });
}

function addDamage(group, updaters, R) {
  // glowing cracks on the near-side door and hood
  const crackMat = glow(new THREE.MeshBasicMaterial({ map: crackTexture(), alphaTest: 0.25, color: new THREE.Color(1, 1, 1).multiplyScalar(2.6), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }), 1);
  const crack = (x, y, z, s, ry, rz = 0) => place(new THREE.PlaneGeometry(s, s), [x, y, z], [0, ry, rz]);
  group.add(new THREE.Mesh(merge([crack(1.25, 0.86, 0.958, 0.9, 0, 0.3), crack(-0.15, 0.95, 0.958, 0.75, 0, 1.2), crack(1.3, 1.215, 0.3, 0.8, 0, 0).rotateX(0)]), crackMat));
  // the hood crack lies on top
  const hoodCrack = new THREE.Mesh(place(new THREE.PlaneGeometry(0.9, 0.9), [1.25, 1.235, 0.25], [-Math.PI / 2, 0, 0.5]), crackMat);
  group.add(hoodCrack);
  // soot smudges
  const sootMat = blendKeepAlpha(new THREE.MeshBasicMaterial({ map: sootTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
  group.add(new THREE.Mesh(merge([
    place(new THREE.PlaneGeometry(1.3, 1.0), [1.7, 0.85, 0.955]), place(new THREE.PlaneGeometry(1.2, 1.2), [1.45, 1.232, -0.2], [-Math.PI / 2, 0, 0]),
    place(new THREE.PlaneGeometry(0.9, 0.7), [0.0, 1.45, 0.955]),
  ]), sootMat));
  // debris chunks: red paint shards and dark bits on the ground in front
  const deb = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.09, 0), new THREE.MeshLambertMaterial({ color: '#ffffff' }), 18);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  for (let i = 0; i < 18; i++) {
    const a = R() * Math.PI * 1.2 - 0.6, d = 2.6 + R() * 1.6;
    q.setFromEuler(new THREE.Euler(R() * 3, R() * 3, R() * 3));
    m4.compose(new THREE.Vector3(Math.cos(a) * d, 0.05, Math.sin(a) * d), q, new THREE.Vector3(0.6 + R(), 0.4 + R() * 0.5, 0.6 + R()));
    deb.setMatrixAt(i, m4); deb.setColorAt(i, col.set(i % 3 ? PALETTE.truckRed : PALETTE.tire));
  }
  deb.castShadow = true; deb.receiveShadow = true; group.add(deb);
  // a loose hubcap on the ground
  const cap = new THREE.Mesh(place(new THREE.CylinderGeometry(0.22, 0.24, 0.05, 24), [3.2, 0.03, 0.9], [0, 0, 0.08]), chromeMaterial()); cap.castShadow = true; group.add(cap);
  // smoke puffs rising from the hood
  const puffMat = blendKeepAlpha(new THREE.SpriteMaterial({ map: puffTexture(), color: PALETTE.smoke, depthWrite: false }));
  const puffs = [];
  for (let i = 0; i < 8; i++) { const s = new THREE.Sprite(puffMat.clone()); s.userData = { ph: i / 8, x: 1.5 + (R() - 0.5) * 0.6, z: (R() - 0.5) * 0.7 }; puffs.push(s); group.add(s); }
  updaters.push((t) => {
    for (const s of puffs) {
      const u = (t * 0.32 + s.userData.ph) % 1;
      s.position.set(s.userData.x - u * 0.5, 1.35 + u * 2.6, s.userData.z + Math.sin(u * 6 + s.userData.ph * 9) * 0.15);
      const k = 0.45 + u * 1.3; s.scale.set(k, k, 1);
      s.material.opacity = Math.min(1, u * 6) * (1 - u) * 0.95;
      s.material.rotation = u * 1.5 + s.userData.ph * 6;
    }
  });
  // comic impact star near the crumpled nose
  const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture(), alphaTest: 0.5, transparent: false }));
  star.position.set(2.65, 0.95, 0.5); star.scale.set(1.1, 1.1, 1);
  group.add(star);
  updaters.push((t) => { const k = 1.1 + 0.06 * Math.sin(t * 9); star.scale.set(k, k, 1); star.material.rotation = 0.15 * Math.sin(t * 3); });
}

// ---------------------------------------------------------------- small hand props (fix round, 3 Dec 2026)
// Built at hand scale with their origin at the grip, so `card.hold(prop)` puts them in the card's hands.
const L = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
/** A paint bucket (open, paint inside, wire handle). */
export function makeBucket({ paint = PALETTE.roomHue, can = '#e9eef5', label = PALETTE.hatYellow } = {}) {
  const g = new THREE.Group(); g.name = 'bucket';
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.26, 24, 1, true).translate(0, -0.13, 0), L(can, { side: THREE.DoubleSide })));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.1, 24, 1, true).translate(0, -0.13, 0), L(label)));
  g.add(new THREE.Mesh(new THREE.CircleGeometry(0.145, 24).rotateX(-Math.PI / 2).translate(0, -0.03, 0), L(paint)));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.008, 6, 24, Math.PI).translate(0, 0, 0), L(PALETTE.ink)));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.012, 6, 24).rotateX(Math.PI / 2), L(paint)));      // drip rim
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
/** A paint roller on a stick, paint on the sleeve. */
export function makeRoller({ paint = PALETTE.roomHue, handle = PALETTE.hatYellow } = {}) {
  const g = new THREE.Group(); g.name = 'roller';
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 10).translate(0, 0.17, 0), L(handle)));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 8).translate(0, 0.49, 0), L(PALETTE.ink)));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.025, 0.025).translate(-0.1, 0.64, 0), L(PALETTE.ink)));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.36, 18).rotateZ(Math.PI / 2).translate(-0.2, 0.64, 0.04), L(paint)));
  for (const s2 of [-1, 1]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.087, 0.087, 0.02, 18).rotateZ(Math.PI / 2).translate(-0.2 + s2 * 0.18, 0.64, 0.04), L('#fff6ea')));
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
/** A tall glass of lemonade with a straw and a lemon slice. */
export function makeGlass({ drink = '#ffe14a' } = {}) {
  const g = new THREE.Group(); g.name = 'glass';
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.18, 16).translate(0, 0.05, 0), L(drink, { emissive: drink, emissiveIntensity: 0.2 })));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.14, 6).rotateZ(0.3).translate(0.03, 0.19, 0), L(PALETTE.truckRed)));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.012, 16).rotateX(Math.PI / 2).translate(-0.05, 0.14, 0.02), L('#f6e04a')));
  return g;
}
/** A sheet of paper with ink lines (a note, a letter). */
export function makeNote({ lines = 4, title } = {}) {
  const g = new THREE.Group(); g.name = 'note';
  // fix round 4: an optional first line in real words ("Dear Earl,") so a note reads as a note
  if (title) {
    const tex = paintedTexture(`note-${title}`, 256, 64, (ctx, w, h) => { ctx.clearRect(0, 0, w, h); ctx.fillStyle = PALETTE.ink; ctx.font = 'italic 800 40px "Montserrat"'; ctx.textBaseline = 'middle'; ctx.fillText(title, 12, h / 2, w - 20); }, { repeat: false });
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.0475).translate(0, 0.205, 0.003), new THREE.MeshLambertMaterial({ map: tex, transparent: true, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.2 })));
    lines = Math.min(lines, 3);
  }
  g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.28).translate(0, 0.1, 0), L('#fffdf3', { side: THREE.DoubleSide, emissive: '#fffdf3', emissiveIntensity: 0.25 })));
  g.userData.grips = [[-0.105, 0.02], [0.105, 0.02]];
  for (let i = 0; i < lines; i++) g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.15 - (i === lines - 1 ? 0.06 : 0), 0.012).translate(-(i === lines - 1 ? 0.03 : 0), (title ? 0.15 : 0.19) - i * 0.04, 0.002), L(PALETTE.ink)));
  return g;
}
