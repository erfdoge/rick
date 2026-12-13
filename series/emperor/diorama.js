// The Diorama: a clean, bright stage that explains Watershed Democracy with small figures: circles, councils, platforms,
// the lottery drum, the calendar, the two pyramids. Series set (later episodes explain on it too).
import { blendKeepAlpha, glow, merge, paintedTexture, place, rng } from 'cutout';
import * as THREE from 'three';
import { box, cyl, glowMat, glowTex, GOLD, L, sh } from './common.js';

/** A ring of soft light on the floor (radius r), brightness set by .set(k). */
export function lightRing(r, color = '#7fd8ff') {
  const tex = paintedTexture('em-ring', 256, 256, (x, w, h) => { const g = x.createRadialGradient(128, 128, 90, 128, 128, 128); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.82, 'rgba(255,255,255,0.95)'); g.addColorStop(0.9, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }, { repeat: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2.3, r * 2.3).rotateX(-Math.PI / 2), blendKeepAlpha(new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(color).multiplyScalar(1.4), opacity: 0 }), true));
  m.position.y = 0.015; m.userData.set = (k) => { m.material.opacity = k; m.visible = k > 0.01; }; m.userData.set(0);
  return m;
}
/** A round platform (a step up for chosen pairs), glowing rim. */
export function platform(r = 1.2, h = 0.5) {
  const g = new THREE.Group();
  g.add(sh(new THREE.Mesh(cyl(r, r * 1.05, h, [0, h / 2, 0], 40), L('#f4f1ea'))));
  g.add(new THREE.Mesh(place(new THREE.TorusGeometry(r * 1.01, 0.03, 8, 48), [0, h, 0], [Math.PI / 2, 0, 0]), glowMat('#7fd8ff', 0.8, 1.6)));
  return g;
}
/** The lottery drum: a wire cage on a stand with balls inside; spin(t) turns it. */
export function lotteryDrum() {
  const g = new THREE.Group(), cage = new THREE.Group(); cage.position.y = 1.4; g.add(cage);
  const gold = L(GOLD, { emissive: '#3a2608', emissiveIntensity: 0.3 });
  const rings = [], bars = [];
  for (const z of [-0.55, 0, 0.55]) rings.push(place(new THREE.TorusGeometry(0.62, 0.02, 6, 40), [0, 0, z]));
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; bars.push(cyl(0.012, 0.012, 1.1, [Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0], 6, [Math.PI / 2, 0, 0])); }
  cage.add(sh(new THREE.Mesh(merge([...rings, ...bars, cyl(0.03, 0.03, 1.5, [0, 0, 0], 8, [Math.PI / 2, 0, 0])]), gold)));
  const R = rng(5), balls = [];
  for (let k = 0; k < 26; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), L(['#f2f2f2', '#c8553d', '#2f7f6f', '#e0a43a', '#4a6fa5'][k % 5])); b.userData.p = [R() * 6.28, R() * 0.4, (R() - 0.5) * 0.9]; cage.add(b); balls.push(b); }
  g.add(sh(new THREE.Mesh(merge([box(0.1, 1.4, 0.1, [0, 0.7, -0.8]), box(0.1, 1.4, 0.1, [0, 0.7, 0.8]), box(0.9, 0.08, 1.8, [0, 0.04, 0]), cyl(0.02, 0.02, 0.4, [0, 1.4, 1.0], 6, [Math.PI / 2, 0, 0]), box(0.06, 0.3, 0.06, [0, 1.25, 1.2])]), L('#5a3a24'))));
  g.userData.spin = (t, speed = 1) => { cage.rotation.z = t * 4 * speed; balls.forEach((b) => { const [a, r, z] = b.userData.p; const aa = a - t * 4 * speed * 0.6; b.position.set(Math.cos(aa) * (0.5 - r), -0.45 + Math.abs(Math.sin(aa * 1.3 + t * 5)) * 0.35, z); }); };
  g.userData.spin(0);
  return g;
}
function calPage(n) {
  return paintedTexture(`em-cal-${n}`, 256, 300, (x, w, h) => { x.fillStyle = '#fbf8f0'; x.fillRect(0, 0, w, h); x.fillStyle = '#c8102e'; x.fillRect(0, 0, w, 70); x.fillStyle = '#ffffff'; x.font = '900 36px Montserrat, sans-serif'; x.textAlign = 'center'; x.fillText('DAY', w / 2, 50); x.fillStyle = '#1d1b22'; x.font = '900 140px Montserrat, sans-serif'; x.fillText(String(n), w / 2, 220); x.fillStyle = '#d8d0c0'; for (let k = 0; k < 6; k++) x.fillRect(30 + k * 34, 80, 14, 14); }, { repeat: false });
}
/** A big desk calendar whose pages flip from day 1 to day 90 over [t0, t1]. */
export function calendar(t0 = 0, t1 = 2.4) {
  const g = new THREE.Group();
  g.add(sh(new THREE.Mesh(merge([box(1.2, 0.08, 0.7, [0, 0.04, 0]), box(1.25, 1.5, 0.06, [0, 0.8, -0.3], [-0.25, 0, 0])]), L('#3a3a42'))));
  const pages = [1, 8, 15, 23, 30, 38, 45, 53, 60, 68, 75, 83, 90];
  const under = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.3), L('#ffffff', { map: calPage(90) })); under.position.set(0, 0.86, -0.22); under.rotation.x = -0.25; g.add(under);
  const flip = new THREE.Group(); flip.position.set(0, 1.5, -0.38); flip.rotation.x = -0.25; g.add(flip);
  const page = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.3).translate(0, -0.65, 0), L('#ffffff', { map: calPage(1), side: THREE.DoubleSide })); page.position.z = 0.02; flip.add(page);
  g.userData.update = (t) => {
    const u = Math.max(0, Math.min(1, (t - t0) / (t1 - t0))), f = u * (pages.length - 1), i = Math.min(pages.length - 2, Math.floor(f)), frac = f - i;
    page.material.map = calPage(pages[i]); under.material.map = calPage(pages[Math.min(pages.length - 1, i + 1)]);
    page.rotation.x = u >= 1 ? -Math.PI : -frac * Math.PI; page.visible = u < 1;
  };
  g.userData.update(0);
  return g;
}
/** A ballot box with a paper half in the slot; vanish(k) pops it away (0 present … 1 gone). */
export function ballotBox() {
  const g = new THREE.Group();
  g.add(sh(new THREE.Mesh(box(0.6, 0.6, 0.45, [0, 0.3, 0]), L('#3a5fa0'))));
  g.add(new THREE.Mesh(box(0.3, 0.02, 0.05, [0, 0.605, 0]), L('#1d1b22')));
  g.add(sh(new THREE.Mesh(box(0.2, 0.26, 0.01, [0, 0.72, 0], [0, 0, 0.1]), L('#fbf8f0'))));
  g.userData.vanish = (k) => { const s = Math.max(0.001, k < 0.2 ? 1 + k * 1.2 : (1 - k) * 1.5); g.scale.setScalar(Math.min(1.24, s)); g.visible = k < 0.99; };
  return g;
}
/**
 * A stepped pyramid of `levels` tiers (base width w0). new: pale with glowing edges; old: dark stone. Returns the group
 * with userData.stepTop(i) → [x, y, z] the top centre of tier i.
 */
export function pyramid(levels = 6, w0 = 4, h = 0.42, { old = false } = {}) {
  const g = new THREE.Group(), geo = [], edges = [];
  for (let i = 0; i < levels; i++) { const w = w0 * (1 - i / (levels + 0.6)); geo.push(box(w, h, w, [0, h / 2 + i * h, 0])); edges.push(place(new THREE.TorusGeometry(w * 0.7071, 0.015, 4, 4), [0, (i + 1) * h, 0], [Math.PI / 2, 0, Math.PI / 4])); }
  g.add(sh(new THREE.Mesh(merge(geo), L(old ? '#4a4450' : '#f4f1ea'))));
  if (!old) g.add(new THREE.Mesh(merge(edges), glowMat('#7fd8ff', 0.6, 1.4)));
  g.userData.stepTop = (i) => [0, (i + 1) * h, 0];
  return g;
}
/** The glowing line that climbs a pyramid tier by tier: a tube through `points`, revealed by grow(k) 0..1. */
export function climbLine(points, color = '#8fe8ff') {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.1);
  const tube = new THREE.TubeGeometry(curve, 160, 0.035, 8, false);
  const m = new THREE.Mesh(tube, glowMat(color, 1.0, 2.2)); const count = tube.index.count;
  const tip = new THREE.Sprite(blendKeepAlpha(new THREE.SpriteMaterial({ map: glowTex(), color, opacity: 1 }), true)); tip.scale.setScalar(0.6);
  const g = new THREE.Group(); g.add(m, tip);
  g.userData.grow = (k) => { const u = Math.max(0, Math.min(1, k)); tube.setDrawRange(0, Math.floor(count * u / 6) * 6); m.visible = u > 0.002; tip.visible = u > 0.002 && u < 0.999; tip.position.copy(curve.getPointAt(Math.min(0.999, u))); };
  g.userData.grow(0);
  return g;
}
/** Build the Diorama stage: a pale floor with a faint grid, a soft cyclorama, bright even light. Returns { sun }. */
export function buildDiorama(world) {
  const s = world.scene; world.grade = 'interior';
  s.background = new THREE.Color('#e9f1f6'); s.fog = new THREE.FogExp2('#e9f1f6', 0.018);
  const grid = paintedTexture('em-dgrid', 512, 512, (x, w, h) => { x.fillStyle = '#f2efe8'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(120,150,170,0.18)'; x.lineWidth = 2; for (let k = 0; k <= 8; k++) { x.beginPath(); x.moveTo(k * 64, 0); x.lineTo(k * 64, h); x.moveTo(0, k * 64); x.lineTo(w, k * 64); x.stroke(); } });
  grid.repeat.set(20, 20);
  s.add(sh(new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), L('#ffffff', { map: grid })), false, true));
  const cyc = new THREE.Mesh(new THREE.SphereGeometry(70, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ side: THREE.BackSide, map: paintedTexture('em-cyc', 64, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9cc8e8'); g.addColorStop(0.7, '#e6f1f8'); g.addColorStop(1, '#f2efe8'); x.fillStyle = g; x.fillRect(0, 0, w, h); }, { repeat: false }), fog: false }));
  s.add(cyc);
  s.add(new THREE.HemisphereLight('#ffffff', '#c8c0b0', 1.0));
  const sun = new THREE.DirectionalLight('#fff6e8', 1.8); sun.position.set(-8, 16, 10); sun.target.position.set(0, 0, 0); s.add(sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 }); sun.shadow.radius = 4;
  sun.userData.dir = sun.position.clone().normalize(); s.add(sun); world.sun = sun;
  return { sun };
}
