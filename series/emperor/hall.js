// The Hall: a vast black hall with the long table, the seven seats and the Eighth Chair (series set, all episodes).
// The camera usually looks down the table toward the throne (−z). Everything a shot animates comes back from buildHall.
import { blendKeepAlpha, glow, merge, paintedTexture, place, rng } from 'cutout';
import * as THREE from 'three';
import { beam, box, candleStick, candle, cyl, dustMotes, glowMat, glowTex, GOLD, goblet, L, marbleTex, medallionTex, runnerTex, sh, stoneTex, SYMBOLS, velvetTex, woodTex, drawSymbol } from './common.js';

export const TABLE = { x0: -1.0, x1: 1.0, z0: -1.0, z1: -13.5, top: 0.68 };
/** Seat holder places, in day order: [x, z] where the figure stands (lowered to sit) and which side of the table. */
export const SEATS = [
  { kind: 'flag', side: -1, z: -3.0 }, { kind: 'coin', side: 1, z: -4.4 }, { kind: 'pill', side: -1, z: -5.8 }, { kind: 'wheat', side: 1, z: -7.2 },
  { kind: 'flame', side: -1, z: -8.6 }, { kind: 'phone', side: 1, z: -10.0 }, { kind: 'tank', side: -1, z: -11.4 },
].map((s) => ({ ...s, chair: [s.side * 1.5, s.z], holder: [s.side * 1.28, 0, s.z] }));   // the holder sits on the front of the seat (pose 'sit')
export const THRONE = { x: 0, z: -15.6, dais: 0.45 };

function chair(kind) {
  const g = new THREE.Group(); g.name = `chair-${kind}`;
  const gold = L(GOLD, { emissive: '#3a2608', emissiveIntensity: 0.25 }), vel = L('#ffffff', { map: velvetTex('#5e0f1d') });
  // legs, seat, back panel in a gold frame, an arched crest with the medallion, finials
  g.add(sh(new THREE.Mesh(merge([cyl(0.04, 0.035, 0.35, [-0.26, 0.175, -0.26], 10), cyl(0.04, 0.035, 0.35, [0.26, 0.175, -0.26], 10), cyl(0.04, 0.035, 0.35, [-0.26, 0.175, 0.26], 10), cyl(0.04, 0.035, 0.35, [0.26, 0.175, 0.26], 10)]), gold)));
  g.add(sh(new THREE.Mesh(box(0.66, 0.1, 0.66, [0, 0.37, 0]), vel)));
  g.add(sh(new THREE.Mesh(box(0.72, 1.75, 0.08, [0, 1.29, -0.33]), vel)));
  g.add(sh(new THREE.Mesh(merge([box(0.08, 1.95, 0.12, [-0.4, 1.32, -0.33]), box(0.08, 1.95, 0.12, [0.4, 1.32, -0.33]), box(0.88, 0.08, 0.12, [0, 0.43, -0.33]), box(0.88, 0.08, 0.12, [0, 2.19, -0.33]),
    place(new THREE.TorusGeometry(0.42, 0.045, 8, 28, Math.PI), [0, 2.19, -0.33]), place(new THREE.SphereGeometry(0.07, 12, 10), [-0.4, 2.35, -0.33]), place(new THREE.SphereGeometry(0.07, 12, 10), [0.4, 2.35, -0.33]),
    place(new THREE.ConeGeometry(0.05, 0.16, 10), [-0.4, 2.47, -0.33]), place(new THREE.ConeGeometry(0.05, 0.16, 10), [0.4, 2.47, -0.33])]), gold)));
  // the crest panel behind the medallion
  const crest = new THREE.Mesh(new THREE.CircleGeometry(0.4, 32, 0, Math.PI).translate(0, 2.19, -0.37), vel); g.add(crest);
  const medal = new THREE.Mesh(new THREE.CircleGeometry(0.27, 40), new THREE.MeshLambertMaterial({ map: medallionTex(kind), emissive: '#ffd27a', emissiveIntensity: 0, emissiveMap: medallionTex(kind) }));
  medal.position.set(0, 2.29, -0.28); g.add(medal);
  const flare = new THREE.Sprite(blendKeepAlpha(new THREE.SpriteMaterial({ map: glowTex(), color: '#ffcf6a', opacity: 0 }), true)); flare.scale.setScalar(1.4); flare.position.set(0, 2.29, -0.2); g.add(flare);
  /** Flash the medallion (0..1): it lights up gold and flares. */
  g.userData.flash = (k) => { medal.material.emissiveIntensity = 1.4 * k; flare.material.opacity = 0.9 * k; flare.scale.setScalar(1.0 + 0.8 * k); };
  g.userData.medal = medal;
  return g;
}

function throne(level = 1) {
  const g = new THREE.Group(); g.name = 'eighth-chair';
  const obs = L('#121218', { emissive: '#0a0c14' }), edge = glowMat('#dff1ff', 0.8, 1.3);
  // seat block, arms, a tall angular back crowned with spikes
  g.add(sh(new THREE.Mesh(merge([box(1.5, 0.7, 1.2, [0, 0.35, 0]), box(0.22, 0.5, 1.1, [-0.78, 0.95, 0.05]), box(0.22, 0.5, 1.1, [0.78, 0.95, 0.05]), box(1.7, 3.9, 0.28, [0, 2.6, -0.5])]), obs)));
  const spikes = []; for (const [x, h] of [[-0.75, 0.6], [-0.38, 0.95], [0, 1.4], [0.38, 0.95], [0.75, 0.6]]) spikes.push(place(new THREE.ConeGeometry(0.16, h, 4), [x, 4.55 + h / 2, -0.5], [0, Math.PI / 4, 0]));
  g.add(sh(new THREE.Mesh(merge(spikes), obs)));
  // cold white light along every edge
  const e = (w, h, d, at) => box(Math.min(w, 0.03) === w ? w * 0.7 : w, Math.min(h, 0.03) === h ? h : h, d * 0.7, at);
  g.add(new THREE.Mesh(merge([e(0.05, 3.9, 0.05, [-0.86, 2.6, -0.35]), e(0.05, 3.9, 0.05, [0.86, 2.6, -0.35]), e(1.72, 0.05, 0.05, [0, 4.55, -0.35]), e(1.52, 0.04, 0.04, [0, 0.71, 0.61]), e(0.04, 0.04, 1.12, [-0.89, 1.21, 0.05]), e(0.04, 0.04, 1.12, [0.89, 1.21, 0.05])]), edge));
  // "AI" burned across the back: amber letters with a hot core
  const tex = paintedTexture('em-ai', 512, 512, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.font = '900 330px Montserrat, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = 'rgba(255,140,30,1)'; x.shadowBlur = 40; x.fillStyle = '#ff8a1e'; x.fillText('AI', w / 2, h / 2 + 20);
    x.shadowBlur = 0; x.fillStyle = '#ffd27a'; x.fillText('AI', w / 2, h / 2 + 20);
    x.lineWidth = 10; x.strokeStyle = 'rgba(120,30,0,0.8)'; x.strokeText('AI', w / 2, h / 2 + 20);
    const R = rng(9); for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(255,${200 + R() * 55},${120 + R() * 80},${R() * 0.6})`; x.fillRect(w / 2 - 200 + R() * 400, h / 2 - 120 + R() * 260, 3, 3); }
  }, { repeat: false });
  const letters = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35), glow(new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, color: new THREE.Color(1.6, 1.4, 1.2), fog: false }), 1));
  letters.position.set(0, 3.05, -0.35); g.add(letters);
  // a cold aura and a light
  const aura = new THREE.Sprite(blendKeepAlpha(new THREE.SpriteMaterial({ map: glowTex(), color: '#bfe2ff', opacity: 0.35 }), true)); aura.scale.set(6, 8, 1); aura.position.set(0, 2.8, -0.8); g.add(aura);
  const light = new THREE.PointLight('#cfe8ff', 40, 18, 1.6); light.position.set(0, 3.2, 1.4); g.add(light);
  // embers rising from the letters
  const N = 70, R = rng(13), ep = new Float32Array(N * 3), eb = Array.from({ length: N }, () => [(R() - 0.5) * 1.3, R() * 3, R() * 6.28, 0.25 + R() * 0.4]);
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
  const embers = new THREE.Points(eg, blendKeepAlpha(new THREE.PointsMaterial({ map: glowTex(), color: '#ffb040', size: 0.07, opacity: 0.9 }), true)); embers.frustumCulled = false; g.add(embers);
  let lvl = level;
  g.userData.setGlow = (k) => { lvl = k; };
  g.userData.update = (t) => {
    const fl = 0.9 + 0.1 * Math.sin(t * 9) * Math.sin(t * 3.7);
    edge.emissiveIntensity = 1.3 * lvl; letters.material.color.setRGB(1.6 * lvl * fl, 1.4 * lvl * fl, 1.2 * lvl * fl);
    aura.material.opacity = 0.22 * lvl * (0.95 + 0.05 * Math.sin(t * 1.3)); light.intensity = 26 * lvl;
    eb.forEach(([x, y0, p, sp], i) => { const y = (y0 + t * sp) % 3; ep[i * 3] = x + 0.08 * Math.sin(t * 2 + p); ep[i * 3 + 1] = 2.4 + y; ep[i * 3 + 2] = -0.28 + 0.1 * Math.sin(p); });
    eg.attributes.position.needsUpdate = true; embers.material.opacity = 0.8 * Math.min(1, lvl);
  };
  g.userData.update(0);
  return g;
}

/** Wall banner with a seat symbol (black field, gold border and fringe). */
function banner(kind) {
  const tex = paintedTexture(`em-banner-${kind}`, 256, 640, (x, w, h) => {
    x.fillStyle = '#120f16'; x.fillRect(0, 0, w, h - 60);
    x.beginPath(); x.moveTo(0, h - 60); x.lineTo(w / 2, h); x.lineTo(w, h - 60); x.closePath(); x.fill();
    x.strokeStyle = '#c9952c'; x.lineWidth = 12; x.beginPath(); x.moveTo(14, 0); x.lineTo(14, h - 66); x.lineTo(w / 2, h - 12); x.lineTo(w - 14, h - 66); x.lineTo(w - 14, 0); x.stroke();
    x.lineWidth = 4; x.strokeRect(30, 30, w - 60, h - 160);
    drawSymbol(x, kind, w / 2, h * 0.42, 80, '#e8c35a', '#120f16');
  }, { repeat: false });
  const m = sh(new THREE.Mesh(new THREE.PlaneGeometry(1.3, 3.25), new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide })), false, true);
  return m;
}

/**
 * Build the Hall into a world. Options: throneGlow (the Eighth Chair's level, 1 at the start of the series), lights
 * (0..1 overall, or per-pool overrides later through hall.pools), map (a world map on the table: a texture).
 * Returns { sun, chairs[7], throne, pools[], seats: SEATS, table, map }.
 */
export function buildHall(world, { throneGlow = 1, map = null, motes = true } = {}) {
  const s = world.scene; world.grade = 'hall';
  s.background = new THREE.Color('#09080c'); s.fog = new THREE.FogExp2('#0b0a0f', 0.028);
  world.dof = { aperture: 30, max: 22 };
  // floor, runner
  const mt = marbleTex(); mt.repeat.set(10, 10);
  const floor = sh(new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2).translate(0, 0, -6), L('#ffffff', { map: mt })), false, true); s.add(floor);
  const rt = runnerTex(); rt.repeat.set(1, 3);
  s.add(sh(new THREE.Mesh(new THREE.PlaneGeometry(3.6, 19).rotateX(-Math.PI / 2).translate(0, 0.006, -8.5), L('#ffffff', { map: rt })), false, true));
  // the dais: three steps, carpeted on top
  for (let k = 0; k < 3; k++) s.add(sh(new THREE.Mesh(box(5 - k * 0.8, 0.15, 3.6 - k * 0.6, [THRONE.x, 0.075 + k * 0.15, THRONE.z + 0.2 - k * 0.1]), L(k === 2 ? '#3a0c14' : '#1b1820')), false, true));
  // walls, columns, arches, banners, sconces
  const st = stoneTex(true); st.repeat.set(6, 3);
  const wallM = L('#ffffff', { map: st });
  for (const sx of [-1, 1]) s.add(sh(new THREE.Mesh(new THREE.PlaneGeometry(26, 13).translate(0, 6.5, 0).rotateY(-sx * Math.PI / 2).translate(sx * 7.2, 0, -6), wallM), false, true));
  const back = sh(new THREE.Mesh(new THREE.PlaneGeometry(15, 13).translate(0, 6.5, -19), wallM.clone()), false, true); back.material.map = st.clone(); back.material.map.repeat.set(3.5, 3); back.material.map.needsUpdate = true; s.add(back);
  const colGeo = [], ringGeo = [];
  for (const sx of [-1, 1]) for (const z of [2, -2, -6, -10, -14, -18]) {
    colGeo.push(cyl(0.42, 0.42, 9, [sx * 6.5, 4.5, z], 20), box(1.15, 0.5, 1.15, [sx * 6.5, 0.25, z]), box(1.2, 0.45, 1.2, [sx * 6.5, 9.2, z]));
    ringGeo.push(place(new THREE.TorusGeometry(0.44, 0.05, 8, 24), [sx * 6.5, 1.2, z], [Math.PI / 2, 0, 0]), place(new THREE.TorusGeometry(0.44, 0.05, 8, 24), [sx * 6.5, 8.6, z], [Math.PI / 2, 0, 0]));
  }
  s.add(sh(new THREE.Mesh(merge(colGeo), L('#3a3542'))));
  s.add(sh(new THREE.Mesh(merge(ringGeo), L(GOLD, { emissive: '#3a2608', emissiveIntensity: 0.3 }))));
  // arches between columns (a curved band of darker stone)
  const archG = [];
  for (const sx of [-1, 1]) for (const z of [0, -4, -8, -12, -16]) archG.push(place(new THREE.TorusGeometry(1.95, 0.18, 8, 24, Math.PI), [sx * 6.9, 9.4, z], [0, Math.PI / 2, 0]));
  s.add(sh(new THREE.Mesh(merge(archG), L('#2a2630')), false, true));
  SYMBOLS.forEach((kind, i) => { const sx = i % 2 ? 1 : -1, z = -i * 2.2 + 0.2; const b = banner(kind); b.position.set(sx * 7.1, 5.4, z); b.rotation.y = -sx * Math.PI / 2; s.add(b); });
  for (const sx of [-1, 1]) for (const z of [0, -4, -8, -12, -16]) { const c = candle(0.3, 0.035); c.position.set(sx * 6.85, 3.2, z); s.add(c); s.add(sh(new THREE.Mesh(merge([box(0.3, 0.04, 0.3, [sx * 6.9, 3.18, z]), box(0.06, 0.4, 0.06, [sx * 7.05, 3.0, z])]), L(GOLD)), false)); }
  // the rose window above the throne: cold stained glass, glowing
  const rose = paintedTexture('em-rose', 512, 512, (x, w, h) => {
    x.fillStyle = '#0a0a12'; x.fillRect(0, 0, w, h); const c = w / 2;
    const cols = ['#d8ecff', '#8fb8ff', '#b48cff', '#f2f6ff', '#6fd6ff'];
    for (let ring = 4; ring >= 1; ring--) for (let k = 0; k < 12; k++) { x.beginPath(); x.moveTo(c, c); x.arc(c, c, ring * 58, (k / 12) * Math.PI * 2 + ring * 0.13, ((k + 1) / 12) * Math.PI * 2 + ring * 0.13); x.closePath(); x.fillStyle = cols[(k + ring) % cols.length]; x.fill(); x.lineWidth = 6; x.strokeStyle = '#0a0a12'; x.stroke(); }
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; x.beginPath(); x.arc(c + Math.cos(a) * 160, c + Math.sin(a) * 160, 30, 0, Math.PI * 2); x.fillStyle = '#ffffff'; x.fill(); x.stroke(); }
    x.lineWidth = 14; x.beginPath(); x.arc(c, c, 236, 0, Math.PI * 2); x.stroke();
  }, { repeat: false });
  const win = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), glow(new THREE.MeshBasicMaterial({ map: rose, color: new THREE.Color(0.75, 0.8, 0.95), fog: false }), 0.25)); win.position.set(0, 9.2, -18.95); s.add(win);
  s.add(beam([0, 9.2, -18.6], 11, 3.2, '#cfe4ff', 0.035));
  // the table: lacquered black top with gold edging on turned legs, a red runner, candelabras, goblets, plates, papers
  const T = TABLE, len = T.z0 - T.z1, cz = (T.z0 + T.z1) / 2;
  s.add(sh(new THREE.Mesh(box(T.x1 - T.x0, 0.09, len, [0, T.top - 0.045, cz]), L('#141217'))));
  s.add(sh(new THREE.Mesh(merge([box(0.05, 0.05, len + 0.06, [T.x0, T.top - 0.02, cz]), box(0.05, 0.05, len + 0.06, [T.x1, T.top - 0.02, cz]), box(T.x1 - T.x0 + 0.06, 0.05, 0.05, [0, T.top - 0.02, T.z0]), box(T.x1 - T.x0 + 0.06, 0.05, 0.05, [0, T.top - 0.02, T.z1]), box(T.x1 - T.x0 - 0.2, 0.14, len - 0.2, [0, T.top - 0.16, cz])]), L(GOLD, { emissive: '#3a2608', emissiveIntensity: 0.25 }))));
  const legs = []; for (const x of [T.x0 + 0.15, T.x1 - 0.15]) for (let k = 0; k <= 5; k++) { const z = T.z0 - 0.3 - k * (len - 0.6) / 5; legs.push(cyl(0.07, 0.05, T.top - 0.1, [x, (T.top - 0.1) / 2, z], 12), place(new THREE.SphereGeometry(0.1, 12, 10), [x, 0.35, z])); }
  s.add(sh(new THREE.Mesh(merge(legs), L('#1a171d'))));
  const tr = runnerTex('#4a0c16'); tr.repeat.set(1, 3);
  s.add(new THREE.Mesh(new THREE.PlaneGeometry(0.75, len - 0.6).rotateX(-Math.PI / 2).translate(0, T.top + 0.002, cz), L('#ffffff', { map: tr })));
  const candles = [];
  // plain candles in brass holders down the middle of the table, in pairs and threes
  for (const [x, z, h] of [[-0.12, -1.9, 0.22], [0.12, -2.2, 0.16], [0, -4.9, 0.2], [-0.14, -7.0, 0.24], [0.1, -7.3, 0.17], [0.0, -9.7, 0.21], [-0.1, -12.1, 0.18], [0.13, -12.4, 0.23]]) { const c = candleStick(h); c.name = 'table-candle'; c.position.set(x, T.top, z); s.add(c); candles.push(c); }
  const plateM = L('#1e1b22'), rimM = L(GOLD);
  SEATS.forEach(({ side, z }) => {
    const p = new THREE.Mesh(cyl(0.17, 0.15, 0.02, [side * 0.62, T.top + 0.01, z], 24), plateM); s.add(p);
    s.add(new THREE.Mesh(place(new THREE.TorusGeometry(0.165, 0.01, 6, 28), [side * 0.62, T.top + 0.02, z], [Math.PI / 2, 0, 0]), rimM));
    const gb = goblet(); gb.position.set(side * 0.62, T.top, z - 0.32); s.add(gb);
  });
  const papers = paintedTexture('em-papers', 256, 320, (x, w, h) => { x.fillStyle = '#efe6d2'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(40,30,30,0.6)'; for (let y = 30; y < h - 20; y += 16) x.fillRect(20, y, w - 40 - (y % 48 === 30 ? 60 : 0), 4); x.fillStyle = '#8a1020'; x.beginPath(); x.arc(w - 50, h - 50, 22, 0, Math.PI * 2); x.fill(); }, { repeat: false });
  const R = rng(21);
  for (let k = 0; k < 9; k++) { const pz = -2 - R() * 10, px = (R() - 0.5) * 1.2; const p = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.27).rotateX(-Math.PI / 2).rotateY(R() * 2 - 1).translate(px, T.top + 0.004 + k * 0.0004, pz), L('#ffffff', { map: papers })); s.add(p); }
  let mapMesh = null;
  if (map) { mapMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75).rotateX(-Math.PI / 2).translate(0, T.top + 0.008, -5.0), L('#ffffff', { map })); s.add(mapMesh); }
  // chairs and the throne
  const chairs = SEATS.map(({ kind, side, z }) => { const c = chair(kind); c.position.set(side * 1.5, 0, z); c.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2; s.add(c); return c; });
  const th = throne(throneGlow); th.position.set(THRONE.x, THRONE.dais, THRONE.z); s.add(th);
  // light: a dim cool fill, a warm key from above the table that casts the shadows (world.sun for the cards), pools over
  // the table, a beam under each
  s.add(new THREE.HemisphereLight('#2a3150', '#1a1210', 0.35));
  const sun = new THREE.DirectionalLight('#ffe2b8', 1.05); sun.position.set(3, 14, 4); sun.target.position.set(0, 0, -7); s.add(sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 12, bottom: -12, near: 1, far: 40 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  sun.userData.dir = sun.position.clone().sub(sun.target.position).normalize(); s.add(sun); world.sun = sun;
  const pools = [-2.4, -6.2, -10.0, -13.6].map((z) => {
    const sp = new THREE.SpotLight('#ffd9a0', 0, 14, 0.42, 0.65, 1.2); sp.position.set(0, 9.5, z); sp.target.position.set(0, 0, z); s.add(sp, sp.target);
    const b = beam([0, 9.5, z], 9.5, 3.4, '#ffe0b0', 0.03); s.add(b);
    const pool = { spot: sp, beam: b, set: (k) => { sp.intensity = 34 * k; b.visible = k > 0.02; b.scale.setScalar(Math.max(0.01, k)); } };
    pool.set(1); return pool;
  });
  if (motes) s.add(dustMotes([-3, 3, 0.8, 7, -15, 1], 320, 5));
  world.onUpdate((t, w) => { for (const o of animated) o.userData.update(t, w.camera); });
  const animated = []; s.traverse((o) => { if (typeof o.userData.update === 'function') animated.push(o); });
  return { sun, chairs, throne: th, pools, seats: SEATS, map: mapMesh, candles };
}
