// The Hall: a vast black hall with the long table, the seven seats and the Eighth Chair (series set, all episodes).
// The camera usually looks down the table toward the throne (−z). Everything a shot animates comes back from buildHall.
import { blendKeepAlpha, glow, merge, paintedTexture, place, rng } from 'cutout';
import * as THREE from 'three';
import { beam, box, candleStick, candle, cyl, dustMotes, glowMat, glowTex, GOLD, goblet, L, marbleTex, medallionTex, runnerTex, sh, stoneTex, SYMBOLS, velvetTex, woodTex, drawSymbol } from './common.js';

export const TABLE = { x0: -1.0, x1: 1.0, z0: -1.0, z1: -13.5, top: 0.78 };
/** Seat holder places, in day order: where each one stands at the table and which side. */
export const SEATS = [
  { kind: 'flag', side: -1, z: -3.0 }, { kind: 'coin', side: 1, z: -4.4 }, { kind: 'pill', side: -1, z: -5.8 }, { kind: 'wheat', side: 1, z: -7.2 },
  { kind: 'flame', side: -1, z: -8.6 }, { kind: 'phone', side: 1, z: -10.0 }, { kind: 'tank', side: -1, z: -11.4 },
].map((s) => ({ ...s, holder: [s.side * 1.25, 0, s.z] }));   // the holder stands at the table, hands on its top (pose 'rest'); no chairs
export const THRONE = { x: 0, z: -15.6, dais: 0.45 };

/** A seat holder's emblem: a gold medallion with the seat's symbol on a small stand, set on the table (no chairs). */
function plaque(kind) {
  const g = new THREE.Group(); g.name = `plaque-${kind}`;
  const gold = L(GOLD, { emissive: '#3a2608', emissiveIntensity: 0.25 });
  g.add(sh(new THREE.Mesh(merge([cyl(0.07, 0.08, 0.02, [0, 0.01, 0], 20), cyl(0.012, 0.016, 0.1, [0, 0.07, 0], 10), place(new THREE.TorusGeometry(0.115, 0.012, 8, 32), [0, 0.24, 0])]), gold)));
  const medal = new THREE.Mesh(new THREE.CircleGeometry(0.11, 40), new THREE.MeshLambertMaterial({ map: medallionTex(kind), emissive: '#ffd27a', emissiveIntensity: 0, emissiveMap: medallionTex(kind), side: THREE.DoubleSide }));
  medal.position.set(0, 0.24, 0.002); g.add(medal);
  const flare = new THREE.Sprite(blendKeepAlpha(new THREE.SpriteMaterial({ map: glowTex(), color: '#ffcf6a', opacity: 0 }), true)); flare.scale.setScalar(0.5); flare.position.set(0, 0.24, 0.06); g.add(flare);
  /** Flash the medallion (0..1): it lights up gold and flares. */
  g.userData.flash = (k) => { medal.material.emissiveIntensity = 1.4 * k; flare.material.opacity = 0.9 * k; flare.scale.setScalar(0.4 + 0.4 * k); };
  return g;
}

/** A material whose emissive map carries pulses of light travelling along `axis` ('x' or 'y' of the UVs). */
function pulseMat(base, { map = null, emissive = '#9fe6ff', emissiveMap, freq = 3, speed = 0.35, k = 1.6, glowK = 0.7 } = {}) {
  const m = base === 'phong' ? new THREE.MeshPhongMaterial({ color: '#ffffff', map, emissive, emissiveMap, emissiveIntensity: 1, specular: '#1c2029', shininess: 30 }) : new THREE.MeshLambertMaterial({ color: base, emissive, emissiveMap, emissiveIntensity: 1 });
  m.userData.time = { value: 0 }; m.userData.k = { value: k };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = m.userData.time; sh.uniforms.uK = m.userData.k;
    sh.fragmentShader = 'uniform float uTime;\nuniform float uK;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#ifdef USE_EMISSIVEMAP
  vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
  float ph = fract( vEmissiveMapUv.y * ${freq.toFixed(2)} - uTime * ${speed.toFixed(2)} );
  float band = smoothstep( 0.0, 0.05, ph ) * ( 1.0 - smoothstep( 0.05, 0.16, ph ) );
  totalEmissiveRadiance *= emissiveColor.rgb * uK * ( 0.45 + 2.2 * band );
#endif`);
  };
  m.customProgramCacheKey = () => `pulse${freq}${speed}`;
  return glow(m, glowK);
}
/** A pointed gothic arch outline, w wide, straight sides hs tall, the arch ha tall above them. */
function archShape(w, hs, ha) { const s = new THREE.Shape(), hw = w / 2; s.moveTo(-hw, 0); s.lineTo(-hw, hs); s.quadraticCurveTo(-hw, hs + ha * 0.78, 0, hs + ha); s.quadraticCurveTo(hw, hs + ha * 0.78, hw, hs); s.lineTo(hw, 0); s.closePath(); return s; }

/**
 * The Eighth Chair: a black obsidian throne with circuit traces of light pulsing up its back, a fan of blades for a
 * crown, gold serpents coiled round the arms with burning eyes, segmented halo rings turning behind it, cables of light
 * running into it across the dais, a core gem, and AI burned into the back. Nobody ever sits in it.
 */
function throne(level = 1) {
  const g = new THREE.Group(); g.name = 'eighth-chair';
  const obs = new THREE.MeshPhongMaterial({ color: '#15151c', emissive: '#07080e', specular: '#7a86a0', shininess: 90 });
  const gold = new THREE.MeshPhongMaterial({ color: GOLD, emissive: '#3a2608', emissiveIntensity: 0.35, specular: '#fff0c0', shininess: 60 });
  const edge = glowMat('#dff1ff', 0.8, 1.3);
  // plinth, seat, arms, the tall pointed back and two spired pillars, in polished obsidian
  const back = new THREE.ExtrudeGeometry(archShape(1.8, 3.2, 1.55), { depth: 0.3, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 18 }).translate(0, 0.7, -0.78);
  const pillars = [], spires = [];
  for (const sx of [-1, 1]) { pillars.push(box(0.26, 4.5, 0.34, [sx * 1.08, 2.25, -0.62]), box(0.36, 0.14, 0.44, [sx * 1.08, 0.07, -0.62]), box(0.34, 0.12, 0.42, [sx * 1.08, 4.5, -0.62])); spires.push(place(new THREE.ConeGeometry(0.17, 0.9, 4), [sx * 1.08, 5.01, -0.62], [0, Math.PI / 4, 0])); }
  g.add(sh(new THREE.Mesh(merge([box(2.0, 0.24, 1.6, [0, 0.12, 0]), box(1.55, 0.46, 1.25, [0, 0.47, 0.02]), box(0.24, 0.4, 1.15, [-0.86, 0.9, 0.05]), box(0.24, 0.4, 1.15, [0.86, 0.9, 0.05]), back, ...pillars, ...spires]), obs)));
  // a crown of blades fanning from the arch's peak
  const blades = []; for (let k = -4; k <= 4; k++) { const a = k * 0.33, len = 1.55 - Math.abs(k) * 0.2; const geo = new THREE.ConeGeometry(0.07, len, 4).scale(1, 1, 0.35).translate(0, len / 2, 0).rotateZ(-a).translate(0, 5.32, -0.63); blades.push(geo); }
  g.add(sh(new THREE.Mesh(merge(blades), obs)));
  // gold trim: the arch's rim, the seat's edge, pillar bands
  const archPts = archShape(1.86, 3.2, 1.58).getPoints(40).map((p) => new THREE.Vector3(p.x, p.y + 0.7, -0.43));
  const trim = [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archPts.slice(1, archPts.length - 1)), 80, 0.028, 6), box(1.6, 0.05, 0.05, [0, 0.71, 0.66]), box(2.05, 0.05, 1.65, [0, 0.245, 0])];
  for (const sx of [-1, 1]) for (const y of [1.2, 2.6, 4.0]) trim.push(box(0.3, 0.05, 0.38, [sx * 1.08, y, -0.62]));
  g.add(sh(new THREE.Mesh(merge(trim), gold)));
  // the inner panel: obsidian etched with circuits and gothic tracery; light pulses climb the traces
  const W = 512, H = 1536;
  const baseTex = paintedTexture('em-throne-base', W, H, (x, w, h) => {
    const gr = x.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#1b1c26'); gr.addColorStop(0.5, '#0c0d13'); gr.addColorStop(1, '#16161f'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(217,167,50,0.55)'; x.lineWidth = 3;
    for (let k = 1; k <= 3; k++) { x.beginPath(); const m = 22 * k; x.moveTo(m, h); x.lineTo(m, h * 0.3); x.quadraticCurveTo(m, h * 0.06 + m, w / 2, m * 0.6); x.quadraticCurveTo(w - m, h * 0.06 + m, w - m, h * 0.3); x.lineTo(w - m, h); x.stroke(); }
  }, { repeat: false });
  const traceTex = paintedTexture('em-throne-traces', W, H, (x, w, h) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    const R = rng(77); x.lineCap = 'round'; x.lineJoin = 'round';
    for (let i = 0; i < 46; i++) {
      let px = 40 + R() * (w - 80), py = h - R() * 60; x.beginPath(); x.moveTo(px, py);
      const steps = 4 + Math.floor(R() * 6);
      for (let j = 0; j < steps; j++) { const up = 60 + R() * 220; py -= up; x.lineTo(px, py); if (R() < 0.6) { const d = (R() < 0.5 ? -1 : 1) * (20 + R() * 50); px = Math.max(30, Math.min(w - 30, px + d)); py -= Math.abs(d); x.lineTo(px, py); } }
      x.strokeStyle = `rgba(160,230,255,${0.55 + R() * 0.45})`; x.lineWidth = 2 + R() * 3; x.stroke();
      x.beginPath(); x.arc(px, py, 5 + R() * 4, 0, Math.PI * 2); x.fillStyle = '#d8f4ff'; x.fill();
    }
  }, { repeat: false });
  for (const t of [baseTex, traceTex]) { t.repeat.set(1 / 1.36, 1 / 4.2); t.offset.set(0.5, 0); }
  const panelMat = pulseMat('phong', { map: baseTex, emissive: '#bfeaff', emissiveMap: traceTex, freq: 2.2, speed: 0.32, k: 1.4 });
  const panel = new THREE.Mesh(new THREE.ShapeGeometry(archShape(1.36, 2.95, 1.25), 18).translate(0, 0.95, -0.425), panelMat); panel.receiveShadow = true; g.add(panel);
  // cold white light along the outer edges and the pillars
  g.add(new THREE.Mesh(merge([box(0.035, 4.5, 0.035, [-0.94, 2.25, -0.44]), box(0.035, 4.5, 0.035, [0.94, 2.25, -0.44]), box(1.52, 0.03, 0.03, [0, 0.715, 0.64]), box(0.03, 0.03, 1.15, [-0.99, 1.11, 0.05]), box(0.03, 0.03, 1.15, [0.99, 1.11, 0.05])]), edge));
  // gold serpents coiled round both arms, heads rearing at the front with burning slit eyes
  const snakes = [], eyes = [];
  for (const sx of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 60; i++) { const u = i / 60, a = u * Math.PI * 2 * 2.5; pts.push(new THREE.Vector3(sx * 0.86 + Math.cos(a) * 0.16, 0.92 + Math.sin(a) * 0.16, -0.5 + u * 1.05)); }
    pts.push(new THREE.Vector3(sx * 0.86, 1.25, 0.66), new THREE.Vector3(sx * 0.86, 1.38, 0.74));
    snakes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.045, 8));
    snakes.push(place(new THREE.SphereGeometry(0.1, 14, 10).scale(1, 0.7, 1.5), [sx * 0.86, 1.42, 0.82]), place(new THREE.ConeGeometry(0.075, 0.16, 10).rotateX(Math.PI / 2), [sx * 0.86, 1.4, 0.98]));
    for (const ex of [-1, 1]) eyes.push(place(new THREE.SphereGeometry(0.022, 10, 8).scale(1, 0.6, 1), [sx * 0.86 + ex * 0.075, 1.46, 0.88]));
  }
  g.add(sh(new THREE.Mesh(merge(snakes), gold)));
  const eyeMat = glowMat('#ffc81a', 1, 2.2); g.add(new THREE.Mesh(merge(eyes), eyeMat));
  // the core gem above the letters and gems on the spires
  const gemMat = glowMat('#bfeaff', 1, 1.8);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0).scale(1, 1.5, 1), gemMat); gem.position.set(0, 4.62, -0.38); g.add(gem);
  g.add(new THREE.Mesh(merge([-1, 1].map((sx) => place(new THREE.OctahedronGeometry(0.06, 0).scale(1, 1.6, 1), [sx * 1.08, 5.52, -0.62]))), gemMat));
  // segmented halo rings turning behind the back, like a slow machine
  const rings = [1.7, 2.05, 2.4].map((r, i) => {
    const R = rng(90 + i), arcs = []; let a = 0;
    while (a < Math.PI * 2 - 0.1) { const len = 0.25 + R() * 0.9; arcs.push(new THREE.TorusGeometry(r, i === 1 ? 0.018 : 0.011, 6, 48, Math.min(len, Math.PI * 2 - a - 0.05)).rotateZ(a)); a += len + 0.08 + R() * 0.25; }
    for (let k = 0; k < 24; k++) { const ta = (k / 24) * Math.PI * 2; arcs.push(place(new THREE.BoxGeometry(0.012, 0.09, 0.012), [Math.cos(ta) * (r + 0.07), Math.sin(ta) * (r + 0.07), 0], [0, 0, ta - Math.PI / 2])); }
    const m = new THREE.Mesh(merge(arcs), glow(blendKeepAlpha(new THREE.MeshBasicMaterial({ color: '#cfeeff', transparent: true, opacity: 0.75, fog: false }), true), 1));
    m.position.set(0, 3.55, -1.05); g.add(m); return m;
  });
  // cables of light across the dais, pulses running into the throne
  const cables = [];
  for (let k = 0; k < 8; k++) { const sx = k % 2 ? 1 : -1, j = Math.floor(k / 2), z0 = -0.55 + j * 0.35, ex = sx * (1.25 + j * 0.12), ez = 0.85 + j * 0.06;
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(sx * 1.7, 0.03, ez - 0.2 + j * 0.05), new THREE.Vector3(ex, 0.04, (ez + z0) / 2 + 0.2), new THREE.Vector3(sx * 0.95, 0.06, z0)]);
    cables.push(new THREE.TubeGeometry(c, 40, 0.028, 6)); }
  const cableTex = paintedTexture('em-cable', 64, 256, (x, w, h) => { x.fillStyle = '#9fdcff'; x.fillRect(0, 0, w, h); }, { repeat: false });
  const cableMat = pulseMat('#16171f', { emissive: '#bfeaff', emissiveMap: cableTex, freq: 1.5, speed: -0.6, k: 0.35 });
  // TubeGeometry runs u along the path; the pulse shader reads v, so swap them
  const cg = merge(cables), uv = cg.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i); uv.setX(i, uv.getY(i)); uv.setY(i, u); }
  g.add(sh(new THREE.Mesh(cg, cableMat), false, true));
  // "AI" burned across the back: amber letters with a hot core
  const tex = paintedTexture('em-ai', 512, 512, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.font = '900 330px Montserrat, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = 'rgba(255,140,30,1)'; x.shadowBlur = 40; x.fillStyle = '#ff8a1e'; x.fillText('AI', w / 2, h / 2 + 20);
    x.shadowBlur = 0; x.fillStyle = '#ffd27a'; x.fillText('AI', w / 2, h / 2 + 20);
    x.lineWidth = 10; x.strokeStyle = 'rgba(120,30,0,0.8)'; x.strokeText('AI', w / 2, h / 2 + 20);
    const R = rng(9); for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(255,${200 + R() * 55},${120 + R() * 80},${R() * 0.6})`; x.fillRect(w / 2 - 200 + R() * 400, h / 2 - 120 + R() * 260, 3, 3); }
  }, { repeat: false });
  const letters = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), glow(new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, color: new THREE.Color(1.6, 1.4, 1.2), fog: false }), 1));
  letters.position.set(0, 3.0, -0.4); g.add(letters);
  // a cold aura and a light
  const aura = new THREE.Sprite(blendKeepAlpha(new THREE.SpriteMaterial({ map: glowTex(), color: '#bfe2ff', opacity: 0.35 }), true)); aura.scale.set(6.5, 8.5, 1); aura.position.set(0, 3.0, -1.2); g.add(aura);
  const light = new THREE.PointLight('#cfe8ff', 40, 18, 1.6); light.position.set(0, 1.6, 2.2); g.add(light);
  // embers rising from the letters
  const N = 70, R = rng(13), ep = new Float32Array(N * 3), eb = Array.from({ length: N }, () => [(R() - 0.5) * 1.3, R() * 3, R() * 6.28, 0.25 + R() * 0.4]);
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
  const embers = new THREE.Points(eg, blendKeepAlpha(new THREE.PointsMaterial({ map: glowTex(), color: '#ffb040', size: 0.07, opacity: 0.9 }), true)); embers.frustumCulled = false; g.add(embers);
  let lvl = level;
  g.userData.setGlow = (k) => { lvl = k; };
  g.userData.update = (t) => {
    const fl = 0.9 + 0.1 * Math.sin(t * 9) * Math.sin(t * 3.7);
    edge.emissiveIntensity = 1.3 * lvl; letters.material.color.setRGB(1.6 * lvl * fl, 1.4 * lvl * fl, 1.2 * lvl * fl);
    panelMat.userData.time.value = t; panelMat.userData.k.value = 1.4 * lvl; cableMat.userData.time.value = t; cableMat.userData.k.value = 0.35 * lvl;
    eyeMat.emissiveIntensity = 2.2 * (0.85 + 0.15 * Math.sin(t * 2.1)); gemMat.emissiveIntensity = 1.8 * lvl * (0.85 + 0.15 * Math.sin(t * 1.7));
    gem.rotation.y = t * 0.6;
    rings.forEach((m, i) => { m.rotation.z = (i % 2 ? -1 : 1) * t * (0.12 + i * 0.05); m.material.opacity = 0.55 * Math.min(1.4, lvl); });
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
 * Returns { sun, plaques[7] (each with userData.flash), throne, pools[], seats: SEATS, map, candles }.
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
  // the throne
  // each holder's emblem on the table at his place, facing down the table toward the foot (no chairs anywhere)
  const plaques = SEATS.map(({ kind, side, z }) => { const c = plaque(kind); c.position.set(side * 0.8, T.top, z - 0.45); c.rotation.y = side * 0.35; s.add(c); return c; });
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
  return { sun, plaques, throne: th, pools, seats: SEATS, map: mapMesh, candles };
}
