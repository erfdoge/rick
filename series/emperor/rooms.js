// The Workroom (the seven questions), the Square (the fear campaign and the decree), the Void (the crown falls) and the
// crown itself. Series sets.
import { addDaylight, blendKeepAlpha, cardTextures, fitSun, glow, makeClouds, makeSky, merge, paintedTexture, place, rng } from 'cutout';
import * as THREE from 'three';
import { beam, box, candle, cyl, dustMotes, glowMat, glowTex, GOLD, L, parchment, sh, stoneTex, woodTex } from './common.js';
import { POLITICIAN } from './cast.js';

export const QUESTIONS = [
  'Who makes the decisions?', 'How do we exchange value?', 'How do we guarantee the essentials?', 'How do we feed everyone indefinitely?',
  'How do we power civilization?', 'How do we develop capable human beings?', 'How do we protect peace and promote cooperation?',
];

// ---------------------------------------------------------------- the crown (a 3D prop: gold band, points, gems)
export function crown3d() {
  const g = new THREE.Group(); g.name = 'crown';
  const gold = new THREE.MeshPhongMaterial({ color: '#f2c230', emissive: '#6a4a08', emissiveIntensity: 0.5, specular: '#fff4c0', shininess: 80 });
  const band = new THREE.CylinderGeometry(0.16, 0.15, 0.09, 40, 1, true).translate(0, 0.045, 0);
  const pts = []; for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; pts.push(place(new THREE.ConeGeometry(0.035, k % 2 ? 0.1 : 0.16, 4), [Math.cos(a) * 0.155, 0.09 + (k % 2 ? 0.05 : 0.08), Math.sin(a) * 0.155])); pts.push(place(new THREE.SphereGeometry(0.018, 8, 6), [Math.cos(a) * 0.155, 0.09 + (k % 2 ? 0.1 : 0.16), Math.sin(a) * 0.155])); }
  g.add(sh(new THREE.Mesh(merge([band, place(new THREE.TorusGeometry(0.157, 0.012, 8, 40), [0, 0.005, 0], [Math.PI / 2, 0, 0]), place(new THREE.TorusGeometry(0.152, 0.01, 8, 40), [0, 0.088, 0], [Math.PI / 2, 0, 0]), ...pts]), gold)));
  const gems = ['#c8102e', '#1f6fd0', '#2ca05a', '#c8102e', '#1f6fd0', '#2ca05a', '#c8102e', '#1f6fd0'];
  gems.forEach((c, k) => { const a = (k / 8) * Math.PI * 2 + Math.PI / 8; const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), glow(new THREE.MeshPhongMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, shininess: 100 }), 0.4)); m.position.set(Math.cos(a) * 0.16, 0.045, Math.sin(a) * 0.16); g.add(m); });
  const halo = new THREE.Sprite(blendKeepAlpha(new THREE.SpriteMaterial({ map: glowTex(), color: '#ffd76a', opacity: 0.55 }), true)); halo.scale.setScalar(0.9); halo.position.y = 0.08; g.add(halo);
  g.userData.halo = halo;
  return g;
}

/** The Void: black, one shaft of light, dust in it (the hook). */
export function buildVoid(world) {
  const s = world.scene; world.grade = 'hall'; s.background = new THREE.Color('#030305'); s.fog = new THREE.FogExp2('#030305', 0.06);
  world.ink = false;
  s.add(new THREE.HemisphereLight('#20263a', '#000000', 0.3));
  const sun = new THREE.DirectionalLight('#ffe6b8', 1.6); sun.position.set(0.5, 10, 2); sun.userData.dir = sun.position.clone().normalize(); s.add(sun); world.sun = sun;
  const sp = new THREE.SpotLight('#ffe2b0', 60, 20, 0.35, 0.8, 1.2); sp.position.set(0, 10, 0); sp.target.position.set(0, 0, 0); s.add(sp, sp.target);
  s.add(beam([0, 10, 0], 12, 2.6, '#ffe6c0', 0.05));
  s.add(dustMotes([-2, 2, 0, 8, -2, 2], 220, 7));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 48).rotateX(-Math.PI / 2), L('#0c0b10')); floor.receiveShadow = true; s.add(floor);
  world.onUpdate((t, w) => { s.traverse((o) => { if (o.isPoints) o.userData.update?.(t); }); });
  return { sun };
}

// ---------------------------------------------------------------- the Workroom
function boardTex(lit = 0) {
  return paintedTexture(`em-board-${lit}`, 1600, 1000, (x, w, h) => {
    x.fillStyle = '#1f2a26'; x.fillRect(0, 0, w, h);
    const R = rng(4); for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(255,255,255,${R() * 0.035})`; x.fillRect(R() * w, R() * h, 3 + R() * 6, 1 + R() * 2); }
    for (let i = 0; i < 14; i++) { x.strokeStyle = 'rgba(255,255,255,0.05)'; x.lineWidth = 30 + R() * 40; x.beginPath(); x.moveTo(R() * w, R() * h); x.lineTo(R() * w, R() * h); x.stroke(); }
    x.fillStyle = '#f4f1e6'; x.font = '900 64px Montserrat, sans-serif'; x.fillText('SEVEN QUESTIONS', 70, 105);
    x.fillRect(70, 125, 640, 6);
    QUESTIONS.forEach((q, i) => {
      const y = 215 + i * 112;
      x.font = '900 44px Montserrat, sans-serif'; x.fillStyle = i === 0 ? '#ffe9a8' : '#e8e4d8'; x.fillText(`DAY ${i + 1}`, 70, y);
      x.font = '700 42px Montserrat, sans-serif'; x.fillStyle = i === 0 ? '#fff6d8' : '#dcd8cc';
      let txt = q, fs = 42; while (x.measureText(txt).width > 1180 && fs > 26) { fs -= 2; x.font = `700 ${fs}px Montserrat, sans-serif`; }
      x.fillText(txt, 270, y);
      x.strokeStyle = '#f4f1e6'; x.lineWidth = 4; x.strokeRect(w - 130, y - 44, 56, 56);
      if (lit > i) { x.strokeStyle = '#6fe08a'; x.lineWidth = 12; x.beginPath(); x.moveTo(w - 122, y - 16); x.lineTo(w - 104, y + 4); x.lineTo(w - 66, y - 52); x.stroke(); }
    });
    x.strokeStyle = '#8a5a2a'; x.lineWidth = 40; x.strokeRect(0, 0, w, h);
  }, { repeat: false });
}
function sketchTex(seed) {
  return paintedTexture(`em-sketch-${seed}`, 256, 320, (x, w, h) => {
    x.fillStyle = seed % 3 ? '#f4efe0' : '#e8f0f4'; x.fillRect(0, 0, w, h);
    const R = rng(seed); x.strokeStyle = '#2a3a5a'; x.lineWidth = 2.5;
    for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(40 + R() * 170, 50 + R() * 200, 12 + R() * 30, 0, Math.PI * 2); x.stroke(); }
    for (let k = 0; k < 6; k++) { x.beginPath(); x.moveTo(R() * w, R() * h); x.lineTo(R() * w, R() * h); x.stroke(); }
    x.fillStyle = 'rgba(40,40,60,0.6)'; for (let y = 230; y < h - 20; y += 14) x.fillRect(20, y, w - 40 - R() * 60, 3);
    if (seed % 2) { x.strokeStyle = '#c8102e'; x.lineWidth = 7; x.beginPath(); x.moveTo(20, 30); x.lineTo(w - 20, h - 40); x.moveTo(w - 20, 30); x.lineTo(20, h - 40); x.stroke(); }
  }, { repeat: false });
}
/** Build the Workroom. Returns { sun, board: { light(i, k), mesh }, tableTop, seats: [[x, z] around the table] }. */
export function buildWorkroom(world) {
  const s = world.scene; world.grade = 'interior'; s.background = new THREE.Color('#2a1d16'); s.fog = new THREE.FogExp2('#2a1d16', 0.02);
  const wt = woodTex('#6a4024'); wt.repeat.set(6, 6);
  s.add(sh(new THREE.Mesh(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2), L('#ffffff', { map: wt })), false, true));
  // walls: wood wainscot below, warm damask above
  const dam = paintedTexture('em-damask', 256, 256, (x, w, h) => { x.fillStyle = '#7a3a24'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,210,150,0.13)'; for (const [cx, cy] of [[64, 64], [192, 192], [192, -64], [-64, 192], [64, 320]]) { x.beginPath(); x.ellipse(cx, cy, 34, 54, 0, 0, Math.PI * 2); x.fill(); x.beginPath(); x.ellipse(cx, cy, 54, 20, 0, 0, Math.PI * 2); x.fill(); } });
  dam.repeat.set(8, 3);
  const wallM = L('#ffffff', { map: dam }), wain = L('#ffffff', { map: woodTex('#4a2a18') });
  for (const [w, rot, at] of [[16, 0, [0, 0, -6]], [12, Math.PI / 2, [-7, 0, 0]], [12, -Math.PI / 2, [7, 0, 0]]]) {
    const up = new THREE.Mesh(new THREE.PlaneGeometry(w, 4).translate(0, 3.5, 0), wallM); up.rotation.y = rot; up.position.set(...at); s.add(sh(up, false, true));
    const lo = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.5).translate(0, 0.75, 0.01), wain); lo.rotation.y = rot; lo.position.set(...at); s.add(sh(lo, false, true));
  }
  // bookshelves along the back wall: shelves and many books
  const R = rng(19), books = [], shelf = [];
  for (const bx of [-5.2, -2.6, 2.6, 5.2]) { shelf.push(box(2.4, 3.6, 0.45, [bx, 1.8, -5.75])); for (let r = 0; r < 5; r++) { let x0 = bx - 1.1; while (x0 < bx + 1.05) { const bw = 0.05 + R() * 0.07, bh = 0.42 + R() * 0.2; books.push({ g: box(bw, bh, 0.32, [x0 + bw / 2, 0.25 + r * 0.7 + bh / 2, -5.5], [0, 0, R() < 0.08 ? 0.2 : 0]), c: ['#8a2a2a', '#2a4a7a', '#3a6a3a', '#c8a040', '#5a3a6a', '#2a2a2a', '#b85a2a'][Math.floor(R() * 7)] }); x0 += bw + 0.005; } } }
  s.add(sh(new THREE.Mesh(merge(shelf), L('#3a2214'))));
  const byCol = new Map(); for (const b of books) { if (!byCol.has(b.c)) byCol.set(b.c, []); byCol.get(b.c).push(b.g); }
  for (const [c, gs] of byCol) s.add(sh(new THREE.Mesh(merge(gs), L(c))));
  // a window with daylight in the left wall
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.6), glow(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 1.15, 1.25) }), 0.4)); win.position.set(-6.98, 2.8, -1.5); win.rotation.y = Math.PI / 2; s.add(win);
  s.add(sh(new THREE.Mesh(merge([box(0.12, 2.8, 0.12, [-6.95, 2.8, -1.5]), box(0.12, 0.12, 2.4, [-6.95, 2.8, -1.5]), box(0.2, 0.15, 2.6, [-6.9, 1.42, -1.5])]), L('#f2ead8'))));
  // the Board on the right wall, with a glow per line
  const board = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 2.5), L('#ffffff', { map: boardTex(0) })); board.position.set(6.95, 2.9, -1.0); board.rotation.y = -Math.PI / 2; s.add(sh(board, false, true));
  const lines = QUESTIONS.map((_, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 0.24), blendKeepAlpha(new THREE.MeshBasicMaterial({ color: i === 0 ? '#ffe39a' : '#bfe8ff', opacity: 0 }), true)); m.position.set(6.92, 2.9 + 1.25 - (215 + i * 112 - 15) / 1000 * 2.5, -1.0 + 0.05); m.rotation.y = -Math.PI / 2; s.add(m); return m; });
  const boardApi = { mesh: board, light: (i, k) => { lines[i].material.opacity = k * (i === 0 ? 0.55 : 0.3); }, check: (n) => { board.material.map = boardTex(n); board.material.needsUpdate = true; } };
  // the round table: wood, covered in sketches, a model river, mugs, pencils, a lamp
  const tableMesh = sh(new THREE.Mesh(merge([cyl(1.8, 1.8, 0.1, [0, 0.8, 0], 40), cyl(0.18, 0.3, 0.75, [0, 0.38, 0], 16), cyl(0.7, 0.7, 0.05, [0, 0.03, 0], 24)]), L('#ffffff', { map: woodTex('#7a4a2a') }))); tableMesh.name = 'table'; s.add(tableMesh);
  for (let k = 0; k < 14; k++) { const a = R() * 6.28, r = 0.3 + R() * 1.2; s.add(new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.38).rotateX(-Math.PI / 2).rotateY(R() * 6.28).translate(Math.cos(a) * r, 0.852 + k * 0.0006, Math.sin(a) * r), L('#ffffff', { map: sketchTex(k + 1) }))); }
  const river = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.5).rotateX(-Math.PI / 2).translate(-0.2, 0.86, 0.2), L('#ffffff', { map: paintedTexture('em-model-river', 256, 128, (x, w, h) => { x.fillStyle = '#6a9a4a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#3d9fe0'; x.lineWidth = 16; x.beginPath(); x.moveTo(0, 70); x.bezierCurveTo(80, 20, 160, 110, 256, 50); x.stroke(); x.fillStyle = '#d8d0c0'; for (let k = 0; k < 6; k++) x.fillRect(150 + k * 14, 80, 10, 10); }, { repeat: false }) }));
  s.add(sh(river));
  for (const [mx, mz, c] of [[0.9, -0.5, '#c8553d'], [-1.1, 0.6, '#2f7f6f'], [0.4, 1.0, '#e8e8e8']]) s.add(sh(new THREE.Mesh(cyl(0.05, 0.045, 0.11, [mx, 0.91, mz], 14), L(c))));
  const lamp = new THREE.Group(); lamp.add(sh(new THREE.Mesh(merge([cyl(0.12, 0.14, 0.03, [0, 0.015, 0], 16), cyl(0.012, 0.012, 0.35, [0, 0.19, 0], 8)]), L(GOLD)))); lamp.add(sh(new THREE.Mesh(place(new THREE.CylinderGeometry(0.06, 0.18, 0.14, 20, 1, true), [0, 0.38, 0]), L('#1f6a3a', { side: THREE.DoubleSide })))); lamp.position.set(-0.9, 0.85, -0.7); s.add(lamp);
  // light: warm lamplight from above, the window's cool daylight
  s.add(new THREE.HemisphereLight('#ffe6c8', '#3a2418', 0.7));
  const sun = new THREE.DirectionalLight('#ffe0b0', 1.6); sun.position.set(-3, 8, 4); sun.target.position.set(0, 0, 0); s.add(sun.target); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  sun.userData.dir = sun.position.clone().normalize(); s.add(sun); world.sun = sun;
  const pl = new THREE.PointLight('#ffc070', 14, 8, 1.5); pl.position.set(0, 2.4, 0); s.add(pl);
  const day = new THREE.SpotLight('#cfe4ff', 30, 14, 0.5, 0.8, 1); day.position.set(-6.8, 3.5, -1.5); day.target.position.set(1, 0.8, 0); s.add(day, day.target);
  s.add(beam([-6.6, 3.8, -1.5], 8, 2.2, '#dfeaff', 0.025));
  s.add(dustMotes([-5, 3, 0.8, 4, -3, 2], 160, 9));
  world.onUpdate((t) => { s.traverse((o) => { if (o.isPoints) o.userData.update?.(t); }); });
  const seats = Array.from({ length: 9 }, (_, k) => { const a = -Math.PI / 2 + (k / 9) * Math.PI * 2; return [Math.cos(a) * 2.55, Math.sin(a) * 2.55]; });   // 0.75 m clear of the 1.8 m table edge
  return { sun, board: boardApi, seats };
}

// ---------------------------------------------------------------- the Square
function facadeTex(base, seed) {
  return paintedTexture(`em-facade-${base}-${seed}`, 512, 768, (x, w, h) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    const R = rng(seed); for (let i = 0; i < 600; i++) { x.fillStyle = `rgba(0,0,0,${R() * 0.05})`; x.fillRect(R() * w, R() * h, 4, 4); }
    x.fillStyle = 'rgba(0,0,0,0.12)'; for (const y of [250, 500]) x.fillRect(0, y, w, 14);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const wx = 50 + c * 160, wy = 60 + r * 250;
      if (r === 2 && c === 1) { x.fillStyle = '#5a3a24'; x.fillRect(wx - 10, wy + 20, 120, 170); x.fillStyle = ['#c8553d', '#2f7f6f', '#e0a43a'][seed % 3]; x.beginPath(); x.moveTo(wx - 30, wy + 10); x.lineTo(wx + 130, wy + 10); x.lineTo(wx + 110, wy - 30); x.lineTo(wx - 10, wy - 30); x.closePath(); x.fill(); for (let k = 0; k < 6; k++) { x.fillStyle = k % 2 ? '#f2f2f2' : ['#c8553d', '#2f7f6f', '#e0a43a'][seed % 3]; x.fillRect(wx - 30 + k * 27, wy + 10, 27, 16); } continue; }
      x.fillStyle = '#2a3442'; x.fillRect(wx, wy, 100, 140); x.fillStyle = 'rgba(255,200,120,0.5)'; if (R() < 0.5) x.fillRect(wx + 6, wy + 6, 88, 128);
      x.strokeStyle = '#f2ead8'; x.lineWidth = 10; x.strokeRect(wx, wy, 100, 140); x.beginPath(); x.moveTo(wx + 50, wy); x.lineTo(wx + 50, wy + 140); x.stroke();
      x.fillStyle = ['#3f6f5a', '#5a6a8a', '#8a3a2a'][seed % 3]; x.fillRect(wx - 26, wy, 22, 140); x.fillRect(wx + 104, wy, 22, 140);
      if (r < 2 && R() < 0.4) { x.fillStyle = '#2a2a2e'; x.fillRect(wx - 20, wy + 140, 140, 10); for (let k = 0; k < 8; k++) x.fillRect(wx - 16 + k * 18, wy + 110, 4, 32); x.fillStyle = '#c8553d'; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(wx + 6 + k * 22, wy + 108, 9, 0, Math.PI * 2); x.fill(); } } }
  }, { repeat: false });
}
/**
 * Build the Square at golden hour: cobbles, facades, a clock tower, string lights, a stage with podium and flags, a wall of
 * screens showing the Politician, loudspeakers. Returns { sun, stageAt, screens: { setOn(k), glitch(t) }, podiumAt, glowMap }.
 */
export function buildSquare(world) {
  const s = world.scene;
  s.add(makeSky({ zenith: '#4a6ad0', horizon: '#ffc890' })); s.fog = new THREE.FogExp2('#f0c8a0', 0.012);
  const { sun } = addDaylight(s, { dir: [0.6, 0.35, -0.7], sun: 3.0, color: '#ffc890', sky: '#ffd8b0', ground: '#5a4030', hemi: 0.55 }); world.sun = sun; fitSun(sun, [0, -2], 18);
  s.add(makeClouds([{ pos: [-40, 40, -90], size: 14 }, { pos: [30, 46, -110], size: 18 }]));
  const cob = paintedTexture('em-cobbles', 512, 512, (x, w, h) => { x.fillStyle = '#8a7a6a'; x.fillRect(0, 0, w, h); const R = rng(14); for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) { const k = (R() - 0.5) * 26; x.fillStyle = `rgb(${170 + k},${150 + k},${130 + k})`; x.beginPath(); x.roundRect(c * 32 + (r % 2) * 16 + 2, r * 32 + 2, 28, 28, 8); x.fill(); x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(c * 32 + (r % 2) * 16 + 6, r * 32 + 5, 16, 4); } });
  cob.repeat.set(14, 14);
  s.add(sh(new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2).translate(0, 0, -6), L('#ffffff', { map: cob })), false, true));
  const bases = ['#e8d2b0', '#d8b8a0', '#c8d8e0', '#f0dcb0', '#e0c8d8', '#d0c0a8'];
  [[-14, -16, 0], [-7, -16, 0], [0, -17, 0], [7, -16, 0], [14, -16, 0], [-17, -6, Math.PI / 2], [-17, 4, Math.PI / 2], [17, -6, -Math.PI / 2], [17, 4, -Math.PI / 2]].forEach(([x, z, r], k) => {
    const h = 9 + (k % 3) * 2, g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = r; s.add(g);
    g.add(sh(new THREE.Mesh(box(6.6, h, 5, [0, h / 2, -2.5]), [L(bases[k % 6]), L(bases[k % 6]), L('#6a4a3a'), L(bases[k % 6]), L('#ffffff', { map: facadeTex(bases[k % 6], k) }), L(bases[k % 6])])));
    const roof = new THREE.Shape(); roof.moveTo(-3.6, 0); roof.lineTo(0, 2.2); roof.lineTo(3.6, 0); roof.closePath();
    g.add(sh(new THREE.Mesh(new THREE.ExtrudeGeometry(roof, { depth: 5.4, bevelEnabled: false }).translate(0, h, -5.2), L(['#b8453a', '#5a6a8a', '#8a5a3a'][k % 3]))));
  });
  // the clock tower behind the stage
  const tw = new THREE.Group(); tw.position.set(0, 0, -21); s.add(tw);
  tw.add(sh(new THREE.Mesh(box(4, 20, 4, [0, 10, 0]), L('#ffffff', { map: stoneTex(false) }))));
  tw.add(sh(new THREE.Mesh(place(new THREE.ConeGeometry(3.2, 5, 4), [0, 22.5, 0], [0, Math.PI / 4, 0]), L('#3f5a7a'))));
  const face = new THREE.Mesh(new THREE.CircleGeometry(1.4, 40), L('#ffffff', { map: paintedTexture('em-clockface', 256, 256, (x, w, h) => { x.fillStyle = '#f4efe0'; x.beginPath(); x.arc(128, 128, 124, 0, Math.PI * 2); x.fill(); x.lineWidth = 10; x.strokeStyle = '#2a2a2e'; x.stroke(); for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; x.fillStyle = '#2a2a2e'; x.fillRect(128 + Math.cos(a) * 96 - 5, 128 + Math.sin(a) * 96 - 5, 10, 10); } x.lineWidth = 9; x.beginPath(); x.moveTo(128, 128); x.lineTo(128, 50); x.moveTo(128, 128); x.lineTo(190, 128); x.stroke(); }, { repeat: false }) }));
  face.position.set(0, 16, 2.02); tw.add(face);
  // the stage: platform, steps, podium with a microphone, flags, a red-white-blue bunting
  const stage = new THREE.Group(); stage.position.set(0, 0, -9); s.add(stage);
  stage.add(sh(new THREE.Mesh(box(9, 1.1, 4.5, [0, 0.55, 0]), L('#ffffff', { map: woodTex('#8a5a32') }))));
  stage.add(sh(new THREE.Mesh(merge([box(9.2, 0.12, 0.2, [0, 1.12, 2.25]), box(0.3, 1.1, 0.3, [-4.5, 0.55, 2.2]), box(0.3, 1.1, 0.3, [4.5, 0.55, 2.2])]), L('#3a2418'))));
  const bunt = []; for (let k = 0; k < 18; k++) { const sh2 = new THREE.Shape(); sh2.moveTo(0, 0); sh2.lineTo(0.5, 0); sh2.lineTo(0.25, -0.5); sh2.closePath(); bunt.push({ g: new THREE.ShapeGeometry(sh2).translate(-4.5 + k * 0.5, 1.05, 2.3), c: ['#c8102e', '#f2f2f2', '#1f3a93'][k % 3] }); }
  for (const c of ['#c8102e', '#f2f2f2', '#1f3a93']) stage.add(new THREE.Mesh(merge(bunt.filter((b) => b.c === c).map((b) => b.g)), L(c, { side: THREE.DoubleSide })));
  stage.add(sh(new THREE.Mesh(merge([box(0.9, 0.78, 0.55, [0, 1.49, 1.2]), box(1.05, 0.07, 0.7, [0, 1.91, 1.2])]), L('#1f2f5c'))));
  stage.add(sh(new THREE.Mesh(merge([cyl(0.012, 0.012, 0.4, [0.18, 2.1, 1.3], 6, [0.5, 0, 0]), place(new THREE.SphereGeometry(0.045, 10, 8), [0.18, 2.28, 1.4])]), L('#2a2a2e'))));
  const seal = new THREE.Mesh(new THREE.CircleGeometry(0.32, 32), L('#ffffff', { map: paintedTexture('em-seal', 128, 128, (x) => { x.fillStyle = '#d9a732'; x.beginPath(); x.arc(64, 64, 62, 0, Math.PI * 2); x.fill(); x.fillStyle = '#1f2f5c'; x.beginPath(); x.arc(64, 64, 48, 0, Math.PI * 2); x.fill(); x.fillStyle = '#f2f2f2'; for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k / 5) * Math.PI * 2; x.beginPath(); x.arc(64 + Math.cos(a) * 26, 64 + Math.sin(a) * 26, 7, 0, Math.PI * 2); x.fill(); } }, { repeat: false }) }));
  seal.position.set(0, 1.5, 1.48); seal.scale.setScalar(0.85); stage.add(seal);
  for (const fx of [-3.6, 3.6]) { stage.add(sh(new THREE.Mesh(cyl(0.04, 0.04, 3.2, [fx, 2.7, -1.6], 8), L(GOLD)))); const f = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9), L('#ffffff', { map: paintedTexture('em-stageflag', 128, 80, (x, w, h) => { for (let k = 0; k < 5; k++) { x.fillStyle = k % 2 ? '#f2f2f2' : '#c8102e'; x.fillRect(0, (k * h) / 5, w, h / 5); } x.fillStyle = '#1f3a93'; x.fillRect(0, 0, w * 0.42, h * 0.6); }, { repeat: false }), side: THREE.DoubleSide })); f.position.set(fx + 0.7, 3.8, -1.6); stage.add(f); }
  // the wall of screens: a 3 × 3 grid on scaffolding, each showing the Politician
  const scr = new THREE.Group(); scr.position.set(-9.5, 0, -11); scr.rotation.y = 0.45; s.add(scr);
  scr.add(sh(new THREE.Mesh(merge([box(0.15, 7, 0.15, [-3.2, 3.5, 0]), box(0.15, 7, 0.15, [3.2, 3.5, 0]), box(6.6, 0.15, 0.15, [0, 1.0, 0]), box(6.6, 0.15, 0.15, [0, 6.6, 0])]), L('#3a3a42'))));
  const portrait = cardTextures(POLITICIAN, 'point', 'grin').map, screens = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    scr.add(sh(new THREE.Mesh(box(2.04, 1.22, 0.16, [-2.1 + c * 2.1, 1.95 + r * 1.8, 0]), L('#141418'))));   // front face 2 cm behind the screen (no z-fighting)
    const tex = portrait.clone(); tex.repeat.set(0.9, 0.5); tex.offset.set(0.05, 0.48); tex.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.07), glow(new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.05, 1.05, 1.1) }), 0.25)); m.position.set(-2.1 + c * 2.1, 1.95 + r * 1.8, 0.1); scr.add(m); screens.push(m);
  }
  const scanTex = paintedTexture('em-scan', 64, 64, (x, w, h) => { for (let y = 0; y < h; y += 4) { x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, y, w, 2); } });
  scanTex.wrapS = scanTex.wrapT = THREE.RepeatWrapping; scanTex.repeat.set(1, 24);   // fine broadcast lines, not stripes
  screens.forEach((m) => { const o = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ map: scanTex, transparent: true, opacity: 0.22 })); o.position.copy(m.position).add(new THREE.Vector3(0, 0, 0.01)); scr.add(o); });
  // loudspeakers on poles
  for (const [lx, lz, r] of [[6, -6, -0.6], [-6, -3, 0.6]]) { const g = new THREE.Group(); g.position.set(lx, 0, lz); g.rotation.y = r; s.add(g); g.add(sh(new THREE.Mesh(cyl(0.07, 0.09, 5, [0, 2.5, 0], 8), L('#5a5f6a')))); for (const dy of [4.6, 4.1]) g.add(sh(new THREE.Mesh(place(new THREE.CylinderGeometry(0.06, 0.32, 0.6, 16, 1, true), [0, dy, 0.3], [Math.PI / 2, 0, 0]), L('#d8d8d8', { side: THREE.DoubleSide })))); }
  // string lights across the square
  const bulbs = []; for (const [z, sag] of [[-3, 0.8], [2, 0.9]]) for (let k = 0; k <= 22; k++) { const x = -15 + k * (30 / 22), y = 7 - sag * (1 - ((x / 15) ** 2)); bulbs.push(place(new THREE.SphereGeometry(0.07, 8, 6), [x, y, z])); }
  s.add(new THREE.Mesh(merge(bulbs), glowMat('#ffd78a', 0.8, 2.0)));
  // the glowing river map that spreads across the cobbles at the decree (scale 0 → 1)
  const glowMap = new THREE.Mesh(new THREE.PlaneGeometry(2, 1).rotateX(-Math.PI / 2),   // the river map's 2:1 globe; transparent outside it
 glow(new THREE.MeshBasicMaterial({ map: null, color: new THREE.Color(1, 1, 1), transparent: true, opacity: 0.95 }), 0.5));
  glowMap.position.y = 0.012; glowMap.visible = false; s.add(glowMap);
  return { sun, stage, screens: { meshes: screens, setOn: (k) => screens.forEach((m) => { m.material.color.setScalar(1.05 * k); }) }, podiumAt: [0, 1.1, -8.3], glowMap };
}
