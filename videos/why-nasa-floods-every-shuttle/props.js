// Props and sets for "Why NASA floods every shuttle", built from three.js primitives with the kit's helpers.
// Units are metres. The hero's wet pad is at the origin, the rival's dry pad at RIVAL, the water tower at TOWER.
import * as THREE from 'three';
import {
  buildCoastSite, contactShadow, fitText, fuelSphere, lightPole, shed, glow, latticeTower, makeClouds, makePoster, makeSandFloor, makeSky, merge, paintedTexture,
  PALETTE, place, puffCloud, rng, roundedBox, strut, World,
} from 'cutout';

export const RIVAL = [64, 0, -14], TOWER = [-24, 0, 12], FENCE_X = 34;
const L = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
const sh = (m, cast = true) => { m.castShadow = cast; m.receiveShadow = true; return m; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- the outdoor site
/** Sky, sea, sand, sun, both pads, the water tower and the fence. Returns the parts so shots can animate them. */
export function buildSite(world, { haze = 0.0022, clouds = true } = {}) {
  const s = world.scene;
  // the coast site round both pads; the circles keep its buildings off the pads, the tower and the fence
  const clear = [[0, 0, 26], [...RIVAL].filter((_, i) => i !== 1).concat(26), [TOWER[0], TOWER[2], 10], ...[-30, -15, 0, 15].map((z) => [FENCE_X, z, 6])];
  const { sun } = buildCoastSite(world, { haze, clouds, clear });
  const hero = launchPad({ wet: true }); s.add(hero.group);
  const rival = launchPad({ wet: false }); rival.group.position.set(...RIVAL); s.add(rival.group);
  const tower = waterTower(); tower.group.position.set(...TOWER); s.add(tower.group);
  // the pipe from the tower to the hero's pad, along the ground, with the valve wheel on it
  const pipe = sh(new THREE.Mesh(merge([strut(V(TOWER[0] + 2, 1.75, TOWER[2] - 2), V(-6, 1.75, 4), 0.45, 14), strut(V(-6, 1.75, 4), V(-4.2, 1.75, 2.2), 0.45, 14), strut(V(TOWER[0] + 2, 0.4, TOWER[2] - 2), V(TOWER[0] + 2, 1.75, TOWER[2] - 2), 0.45, 14)]), L('#c9ced8')));
  s.add(pipe);
  const valve = valveWheel(); valve.position.set(-14, 2.45, 7.75); s.add(valve);
  const fence = chainFence(60); fence.position.set(FENCE_X, 0, -6); fence.rotation.y = Math.PI / 2; s.add(fence);
  dressYard(s);
  return { sun, hero, rival, tower, valve, fence };
}
/** The yard on the rival's side of the fence, in front of the wide shot (shot 5): coloured equipment slabs, a shed, a fuel
 * sphere, a light tower, poles and crates, so the foreground reads as a working site like the Blender wide. */
function dressYard(s) {
  const g = new THREE.Group(); g.name = 'yard'; s.add(g);
  const slab = (x, z, w, d, color, ry = 0) => {
    const m = new THREE.Group();
    m.add(sh(new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.12, d + 0.5).translate(0, 0.06, 0), L('#f1eee6')), false));
    m.add(sh(new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d).translate(0, 0.1, 0), L(color)), false));
    m.add(contactShadow(w + 2, d + 2, { strength: 0.3 }));
    m.position.set(x, 0, z); m.rotation.y = ry; g.add(m);
  };
  slab(31, 29, 5, 3.5, '#d9433a'); slab(40, 35, 6, 4, '#3cb043', 0.1); slab(47, 21, 4, 3, '#e85aa8'); slab(25, 39, 4, 4, '#ffb02e');
  slab(36, 26, 3, 2.4, '#1f4fd8', -0.15);
  const b = shed({ w: 7, d: 5, roof: '#1f4fd8' }); b.position.set(22, 0, 22); b.rotation.y = Math.PI / 2; g.add(b);
  const b2 = shed({ w: 5, d: 4, roof: '#e3262b' }); b2.position.set(51, 0, 40); g.add(b2);
  const f = fuelSphere({ r: 2.6 }); f.position.set(48, 0, 31); g.add(f);
  const t = latticeTower({ w: 2.2, h: 14, levels: 6, color: '#e2552b' }); t.position.set(25, 0, 31); g.add(t);
  const tc = contactShadow(4.5, 4.5, { strength: 0.4 }); tc.position.set(25, 0, 31); g.add(tc);
  for (const [x, z] of [[28, 16], [50, 26], [33, 42]]) { const p = lightPole({ h: 8 }); p.position.set(x, 0, z); g.add(p); }
  const crate = L('#b07a45');
  for (const [x, z, h] of [[43, 39, 1.2], [44.4, 39.3, 1.2], [43.6, 39.1, 2.4], [31, 24, 1], [32.1, 24.4, 1]]) {
    const c = sh(new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2).translate(0, h - 0.6, 0), crate)); c.position.set(x, 0, z); g.add(c);
  }
}

// ---------------------------------------------------------------- the shuttle stack
/** Orbiter on the orange tank with two white boosters. Origin at the bottom of the boosters; ~20 m tall; faces +z.
 * `colors` repaints it: { body, tank, stripe } (the rival's stack is purple, as in the Blender version). */
export const RIVAL_STACK = { body: '#dfb2f0', tank: '#7a2fe0', stripe: '#ff3fae' };
export function shuttle({ body = '#f4f4f0', tank: tankC = '#e8782a', stripe = '#1f4fd8' } = {}) {
  const g = new THREE.Group(); g.name = 'shuttle';
  const white = L(body), black = L('#26272d'), orange = L(tankC), grey = L('#9aa0aa');
  const tank = sh(new THREE.Mesh(merge([new THREE.CylinderGeometry(1.45, 1.45, 15, 28).translate(0, 8.5, 0), new THREE.ConeGeometry(1.45, 3.2, 28).translate(0, 17.6, 0)]), orange));
  g.add(tank);
  for (const x of [-2.15, 2.15]) {
    g.add(sh(new THREE.Mesh(merge([new THREE.CylinderGeometry(0.62, 0.62, 14.4, 20).translate(x, 8.2, 0), new THREE.ConeGeometry(0.62, 1.6, 20).translate(x, 16.2, 0)]), white)));
    g.add(sh(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.75, 1.0, 16).translate(x, 0.5, 0), grey)));
    g.add(sh(new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.4, 20).translate(x, 13.2, 0), black)));
  }
  // orbiter on the tank's +z side: fuselage, nose, wings, tail, black belly and nose cap, three engine bells
  const o = new THREE.Group(); o.position.set(0, 2.2, 2.35); g.add(o);
  o.add(sh(new THREE.Mesh(roundedBox(2.2, 10.5, 2.0, 0.55, 3).translate(0, 5.6, 0), white)));
  o.add(sh(new THREE.Mesh(new THREE.SphereGeometry(1.05, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 1.9, 0.95).translate(0, 10.8, 0), white)));
  o.add(sh(new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.2, 0.9).translate(0, 12.3, 0.08), black)));
  const wing = new THREE.Shape(); wing.moveTo(0, 0.4); wing.lineTo(3.4, 0.6); wing.lineTo(3.6, 1.4); wing.lineTo(1.2, 6.2); wing.lineTo(0, 7.2); wing.closePath();
  const wg = new THREE.ExtrudeGeometry(wing, { depth: 0.22, bevelEnabled: false });
  o.add(sh(new THREE.Mesh(merge([wg.clone().translate(0.9, 0, -0.95), wg.clone().translate(0.9, 0, -0.95).scale(-1, 1, 1)]), L(body, { side: THREE.DoubleSide }))));
  const belly = new THREE.Mesh(merge([new THREE.BoxGeometry(2.24, 9.6, 0.5).translate(0, 5.4, -0.85), new THREE.BoxGeometry(7.4, 2.2, 0.3).translate(0, 1.6, -0.25)]), black); o.add(sh(belly));
  const fin = new THREE.Shape(); fin.moveTo(0, 0.6); fin.lineTo(0, 3.4); fin.lineTo(2.2, 0.9); fin.lineTo(2.3, 0.4); fin.closePath();
  o.add(sh(new THREE.Mesh(new THREE.ExtrudeGeometry(fin, { depth: 0.2, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.1, 0, 0.95), white)));
  for (const [x, z] of [[-0.55, 0.25], [0.55, 0.25], [0, 0.95]]) o.add(sh(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 0.8, 14, 1, true).translate(x, -0.2, z), black)));
  // NASA-blue stripe band
  o.add(new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.35, 2.05).translate(0, 8.6, 0), L(stripe)));
  g.userData.engines = [[-2.15, 0, 0], [2.15, 0, 0], [0, 2.0, 2.6]];
  return g;
}

// ---------------------------------------------------------------- pads
/** A launch pad: raised concrete deck, mobile platform, service tower, and (wet) a basin whose water level is set by .level(0..1). */
export function launchPad({ wet = true } = {}) {
  const g = new THREE.Group(); g.name = wet ? 'wet-pad' : 'dry-pad';
  const deckTex = paintedTexture(`deck-${wet}`, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = wet ? '#c9c4b8' : '#b9b1a3'; ctx.fillRect(0, 0, w, h);
    const R = rng(wet ? 3 : 4); for (let i = 0; i < 900; i++) { ctx.fillStyle = `rgba(0,0,0,${0.03 + R() * 0.05})`; ctx.fillRect(R() * w, R() * h, 2 + R() * 6, 2 + R() * 6); }
    ctx.strokeStyle = 'rgba(60,55,50,0.35)'; ctx.lineWidth = 3; for (let i = 0; i <= 8; i++) { ctx.beginPath(); ctx.moveTo((i * w) / 8, 0); ctx.lineTo((i * w) / 8, h); ctx.moveTo(0, (i * h) / 8); ctx.lineTo(w, (i * h) / 8); ctx.stroke(); }
    // hazard stripes along the edges
    for (let x = 0; x < w; x += 32) { ctx.fillStyle = '#f2c230'; ctx.fillRect(x, 0, 16, 14); ctx.fillRect(x, h - 14, 16, 14); ctx.fillStyle = '#222'; ctx.fillRect(x + 16, 0, 16, 14); ctx.fillRect(x + 16, h - 14, 16, 14); }
  }, { repeat: false });
  g.add(sh(new THREE.Mesh(new THREE.BoxGeometry(34, 1.2, 34).translate(0, 0.6, 0), [L('#a9a396'), L('#a9a396'), L('#ffffff', { map: deckTex }), L('#a9a396'), L('#a9a396'), L('#a9a396')]), false));
  // mobile platform the stack stands on, with a dark flame hole under the engines
  g.add(sh(new THREE.Mesh(new THREE.BoxGeometry(12, 2.4, 9).translate(0, 2.4, 0), L(wet ? '#7d8590' : '#6f6a66'))));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.05, 2.5).translate(0, 3.63, 0.2), L('#141416')));
  const stack = shuttle(wet ? {} : RIVAL_STACK); stack.position.set(0, 3.6, 0); g.add(stack);
  const cs = contactShadow(40, 40, { strength: 0.45 }); g.add(cs);
  const tw = latticeTower({ w: 4, h: 26, levels: 9, color: wet ? '#e2552b' : '#b8442a' }); tw.position.set(0, 1.2, -6.4); g.add(tw);
  g.add(sh(new THREE.Mesh(merge([new THREE.BoxGeometry(0.5, 0.5, 4).translate(0, 18, -3.6), new THREE.BoxGeometry(0.5, 0.5, 4).translate(0, 12, -3.6)]), L('#9aa0aa'))));
  const out = { group: g, stack, tower: tw };
  if (wet) {
    // the basin round the platform: a rim and a water sheet that rises with .level()
    const rim = merge([new THREE.BoxGeometry(26, 1.0, 1).translate(0, 1.7, 11), new THREE.BoxGeometry(26, 1.0, 1).translate(0, 1.7, -11), new THREE.BoxGeometry(1, 1.0, 23).translate(12.5, 1.7, 0), new THREE.BoxGeometry(1, 1.0, 23).translate(-12.5, 1.7, 0)]);
    g.add(sh(new THREE.Mesh(rim, L('#d8d3c6'))));
    const waterTex = paintedTexture('pad-water', 256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#2aa3f2'; ctx.fillRect(0, 0, w, h);
      const R = rng(21); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3;
      for (let i = 0; i < 40; i++) { const x = R() * w, y = R() * h; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 10, y - 5, x + 22, y); ctx.stroke(); }
    });
    waterTex.repeat.set(4, 4);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(24, 21).rotateX(-Math.PI / 2), L('#7fd0ff', { map: waterTex, emissive: '#0b5fb0', emissiveIntensity: 0.35 }));
    water.receiveShadow = true; g.add(water);
    out.level = (k) => { water.visible = k > 0.01; water.position.y = 1.22 + 0.95 * k; };
    out.level(1);
    out.waterTex = waterTex;
  }
  return out;
}

// ---------------------------------------------------------------- water tower
/** The 290-foot water tower (stylised ~30 m): lattice legs, a silver tank with a blue band, a down-pipe; .fill(0..1) shows the gauge. */
export function waterTower() {
  const g = new THREE.Group(); g.name = 'water-tower';
  const legs = latticeTower({ w: 6, h: 26, levels: 7, color: '#d9dde4', r: 0.22, deckEvery: 99 }); g.add(legs);
  const tank = sh(new THREE.Mesh(merge([new THREE.CylinderGeometry(5, 5, 6, 32).translate(0, 29, 0), new THREE.ConeGeometry(5.4, 2.4, 32).translate(0, 33.2, 0), new THREE.SphereGeometry(5, 32, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.4, 1).translate(0, 26, 0)]), L('#dfe5ee')));
  g.add(tank);
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(5.03, 5.03, 1.1, 32).translate(0, 29.6, 0), L('#1f4fd8')));
  g.add(contactShadow(9, 9, { strength: 0.5 }));
  g.add(sh(new THREE.Mesh(strut(V(2, 26, -2), V(2, 0.6, -2), 0.45, 12), L('#c9ced8'))));
  g.add(sh(new THREE.Mesh(merge([new THREE.TorusGeometry(5.3, 0.08, 6, 48).rotateX(Math.PI / 2).translate(0, 26.4, 0), ...Array.from({ length: 16 }, (_, i) => strut(V(5.3 * Math.cos(i * 0.3927), 26.4, 5.3 * Math.sin(i * 0.3927)), V(5.3 * Math.cos(i * 0.3927), 27.4, 5.3 * Math.sin(i * 0.3927)), 0.04, 4))]), L('#9aa0aa'))));
  return { group: g, tank };
}

/** A red valve wheel on a stem; spin it with .rotation.z. */
export function valveWheel() {
  const g = new THREE.Group(); g.name = 'valve';
  const red = L('#d92b2b');
  g.add(sh(new THREE.Mesh(merge([new THREE.TorusGeometry(0.42, 0.06, 8, 28), ...[0, 1, 2].map((i) => new THREE.BoxGeometry(0.84, 0.06, 0.06).rotateZ((i * Math.PI) / 3))]), red)));
  g.add(sh(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 8).rotateX(Math.PI / 2).translate(0, 0, -0.35), L('#8a8f99'))));
  return g;
}

/** A chain-link fence `len` m long along x, 3 m tall, with posts; origin at its middle. */
export function chainFence(len = 40) {
  const g = new THREE.Group(); g.name = 'fence';
  const tex = paintedTexture('chainlink', 128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h); ctx.strokeStyle = 'rgba(70,74,82,0.95)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, h); ctx.moveTo(w, 0); ctx.lineTo(0, h); ctx.stroke();
  });
  tex.repeat.set(len / 0.35, 3 / 0.35);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, 3).translate(0, 1.5, 0), L('#ffffff', { map: tex, alphaTest: 0.4, side: THREE.DoubleSide }));
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ map: tex, alphaTest: 0.4 });
  mesh.userData.seeThrough = true;                  // faces seen through the links still read
  g.add(mesh);
  const posts = [];
  for (let x = -len / 2; x <= len / 2 + 1e-3; x += 3) posts.push(new THREE.CylinderGeometry(0.06, 0.06, 3.1, 8).translate(x, 1.55, 0));
  posts.push(new THREE.CylinderGeometry(0.05, 0.05, len, 8).rotateZ(Math.PI / 2).translate(0, 3.05, 0));
  g.add(sh(new THREE.Mesh(merge(posts), L('#8d939d'))));
  return g;
}

/** A yellow rubber duck, ~0.26 m; origin at its bottom (the grip) so card.hold() puts it in a hand. */
export function rubberDuck() {
  const g = new THREE.Group(); g.name = 'duck';
  const y = L('#ffd21f', { emissive: '#ffb000', emissiveIntensity: 0.12 }), o = L('#ff7a1a');
  g.add(sh(new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 12).scale(1.25, 0.85, 1).translate(0, 0.1, 0), y)));
  g.add(sh(new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12).translate(0.07, 0.22, 0), y)));
  g.add(sh(new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 10).rotateZ(-Math.PI / 2).translate(0.17, 0.21, 0), o)));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6).translate(0.115, 0.245, 0.05), L('#111111')));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6).translate(0.115, 0.245, -0.05), L('#111111')));
  g.rotation.y = -Math.PI / 2;     // beak toward +z (the lens) when held
  const w = new THREE.Group(); w.add(g); return w;
}

/** A brass plaque on two posts. */
export function plaque(lines) {
  return makePoster({ lines, bg: '#d8a23a', w: 2.6, h: 1.6, key: `plaque-${lines.map((l) => l[0]).join('|')}` });
}

/** Engine glow positions for a pad's stack, in world space. */
export const enginesOf = (pad) => pad.stack.userData.engines.map(([x, y, z]) => pad.stack.localToWorld(new THREE.Vector3(x, y, z)));

// ---------------------------------------------------------------- interiors
/** The control room: navy walls, a big window onto the two pads, consoles with glowing screens, the boss's desk. */
export function buildControlRoom(world) {
  const s = world.scene; world.grade = 'interior';
  s.add(new THREE.HemisphereLight('#dfe6ff', '#3a2a24', 1.1));
  const key = new THREE.DirectionalLight('#fff1dc', 2.4); key.position.set(-4, 8, 6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  key.userData.dir = key.position.clone().normalize();
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 }); s.add(key, key.target); world.sun = key;
  const wallTex = paintedTexture('ctrl-wall', 256, 256, (ctx, w, h) => { ctx.fillStyle = '#5a5fc8'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = 'rgba(20,16,60,0.35)'; for (let x = 0; x < w; x += 64) ctx.fillRect(x, 0, 4, h); ctx.fillRect(0, h * 0.55, w, 4); ctx.fillStyle = 'rgba(255,255,255,0.08)'; for (let x = 4; x < w; x += 64) ctx.fillRect(x, 0, 3, h); });
  wallTex.repeat.set(6, 2);
  const wall = L('#ffffff', { map: wallTex });
  s.add(sh(new THREE.Mesh(new THREE.BoxGeometry(18, 0.2, 14).translate(0, -0.1, 0), L('#3b3f4a')), false));
  s.add(sh(new THREE.Mesh(new THREE.BoxGeometry(18, 0.2, 14).translate(0, 4.6, 0), L('#e8e6e0')), false));
  for (const [x, z, w, d] of [[-9, 0, 0.2, 14], [9, 0, 0.2, 14]]) s.add(sh(new THREE.Mesh(new THREE.BoxGeometry(w, 4.8, d).translate(x, 2.3, z), wall), false));
  // the back wall with the window opening (x -7..7, y 1.5..3.9): sill, lintel and the two ends
  for (const [x, y, w, h] of [[0, 0.7, 18, 1.6], [0, 4.3, 18, 0.8], [-8, 2.7, 2, 2.4], [8, 2.7, 2, 2.4]]) s.add(sh(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.2).translate(x, y, -7), wall), false));
  // ceiling light panels
  for (const x of [-5, 0, 5]) for (const z of [-3, 2]) s.add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.8).translate(x, 4.48, z), glow(L('#ffffff', { emissive: '#fff6e0', emissiveIntensity: 1.6 }), 0.6)));
  // the window onto the pads: the real site outside (sky, plaza, sea, both pads with their stacks, the water tower), a
  // light haze, and a faint glass sheen
  windowView(world);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.4).translate(0, 2.7, -6.95), new THREE.MeshBasicMaterial({ color: '#cfe6ff', transparent: true, opacity: 0.1, depthWrite: false }));
  s.add(glass);
  s.add(sh(new THREE.Mesh(merge([0, 1, 2, 3, 4].map((i) => new THREE.BoxGeometry(0.12, 2.6, 0.2).translate(-7 + i * 3.5, 2.7, -6.8))), L('#1a1f33'))));
  // consoles with screens along the window
  const scrMat = glow(L('#7dffb0', { emissive: '#3aff8a', emissiveIntensity: 0.9 }), 0.5), scrMat2 = glow(L('#7dd0ff', { emissive: '#2aa3ff', emissiveIntensity: 0.9 }), 0.5);
  for (let i = 0; i < 6; i++) {
    const x = -6.5 + i * 2.6;
    s.add(sh(new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.9, 1.0).translate(x, 0.45, -5.6), L('#5b6377'))));
    s.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.05).rotateX(-0.25).translate(x - 0.5, 1.2, -5.9), i % 2 ? scrMat : scrMat2));
    s.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.05).rotateX(-0.25).translate(x + 0.5, 1.2, -5.9), i % 2 ? scrMat2 : scrMat));
  }
  // a wall clock and a row of indicator lights over the window
  const clock = paintedTexture('ctrl-clock', 128, 128, (ctx, w) => { ctx.fillStyle = '#fff8ea'; ctx.beginPath(); ctx.arc(64, 64, 58, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#1a1a1f'; ctx.lineWidth = 8; ctx.stroke(); ctx.lineCap = 'round'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64, 28); ctx.moveTo(64, 64); ctx.lineTo(90, 76); ctx.stroke(); }, { repeat: false });
  s.add(new THREE.Mesh(new THREE.CircleGeometry(0.45, 32).rotateY(Math.PI / 2).translate(-8.88, 3.4, -2), L('#ffffff', { map: clock })));
  const lamps = ['#ff3b3b', '#3aff8a', '#ffd23f'];
  for (let i = 0; i < 14; i++) s.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.05).translate(-6.5 + i, 4.2, -6.86), glow(L(lamps[i % 3], { emissive: lamps[i % 3], emissiveIntensity: 1.2 }), 0.5)));
  // the boss's desk (wood) with a red phone and a mug
  const desk = new THREE.Group(); desk.name = 'desk';
  desk.add(sh(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 1.4).translate(0, 0.92, 0), L('#a8643a'))));
  desk.add(sh(new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.86, 1.2).translate(0, 0.43, -0.05), L('#8a4f2c'))));
  desk.add(sh(new THREE.Mesh(roundedBox(0.36, 0.12, 0.22, 0.04).translate(-0.9, 1.04, 0.1), L('#e02424'))));
  desk.add(sh(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 12).translate(1.0, 1.05, 0.2), L('#ffffff'))));
  desk.add(sh(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.5).translate(1.25, 1.23, -0.3), L('#3a3f4c'))));
  desk.add(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.02).translate(1.25, 1.24, -0.04), scrMat2));
  desk.add(sh(new THREE.Mesh(merge([new THREE.BoxGeometry(0.42, 0.01, 0.3).rotateY(0.2).translate(0.1, 0.985, 0.25), new THREE.BoxGeometry(0.42, 0.01, 0.3).rotateY(-0.15).translate(0.3, 0.995, 0.15)]), L('#f8f6f0'))));
  desk.add(contactShadow(3.8, 2.0, { strength: 0.45 }));
  desk.position.set(0, 0, 1.2); s.add(desk);
  const pt = new THREE.PointLight('#ffd9a8', 6, 8, 2); pt.position.set(0, 3.2, 2.5); s.add(pt);
  return { desk };
}

/** What the control-room window looks onto: the site seen from a low control building, the pads 60–110 m off. */
function windowView(world) {
  const s = world.scene;
  s.add(makeSky());
  s.fog = new THREE.FogExp2('#9cc3f0', 0.0035);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), L(PALETTE.sea, { emissive: PALETTE.seaDeep, emissiveIntensity: 0.35 }));
  sea.position.y = -1.6; s.add(sea);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 170).rotateX(-Math.PI / 2).translate(0, -1.2, -95), L(PALETTE.plaza));
  s.add(ground);
  const g = new THREE.Group(); g.name = 'window-view'; s.add(g);
  const hero = launchPad({ wet: true }); hero.group.position.set(-26, -1.2, -78); hero.group.rotation.y = 0.3; g.add(hero.group);
  const rival = launchPad({ wet: false }); rival.group.position.set(34, -1.2, -104); rival.group.rotation.y = -0.2; g.add(rival.group);
  const tower = waterTower(); tower.group.position.set(-48, -1.2, -70); g.add(tower.group);
  const f = fuelSphere({ r: 3.2 }); f.position.set(6, -1.2, -66); g.add(f);
  for (const [x, z, roof] of [[-6, -58, '#3cb043'], [16, -62, '#e3262b'], [58, -80, '#1f4fd8']]) { const b = shed({ w: 7, d: 5, roof }); b.position.set(x, -1.2, z); g.add(b); }
  for (const x of [-70, 70, 110]) { const t = latticeTower({ w: 3, h: 26, levels: 8 }); t.position.set(x, -1.2, -150); g.add(t); }
}

/** The staff lounge with an aquarium: warm orange walls, a big glass tank (the boss screams inside it). */
export function buildLounge(world) {
  const s = world.scene; world.grade = 'interior';
  s.add(new THREE.HemisphereLight('#fff0e0', '#5a2a1a', 1.2));
  const key = new THREE.DirectionalLight('#fff1dc', 2.2); key.position.set(-5, 8, 7); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  key.userData.dir = key.position.clone().normalize();
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 }); s.add(key, key.target); world.sun = key;
  const tileTex = paintedTexture('lounge-tiles', 256, 256, (ctx, w, h) => { ctx.fillStyle = '#e8834a'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#b85a2a'; ctx.lineWidth = 6; ctx.strokeRect(0, 0, w, h); });
  tileTex.repeat.set(10, 8);
  s.add(sh(new THREE.Mesh(new THREE.PlaneGeometry(20, 16).rotateX(-Math.PI / 2), L('#ffffff', { map: tileTex })), false));
  const stripes = paintedTexture('lounge-wall', 128, 128, (ctx, w, h) => { ctx.fillStyle = '#f0644a'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#ff8466'; ctx.fillRect(0, 0, w / 2, h); });
  stripes.repeat.set(26, 1);
  s.add(sh(new THREE.Mesh(new THREE.BoxGeometry(20, 5, 0.2).translate(0, 2.5, -4), L('#ffffff', { map: stripes })), false));
  // a warm lamp glow on the wall above the tank
  const halo = paintedTexture('lounge-halo', 128, 128, (ctx, W) => { const g = ctx.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); g.addColorStop(0, 'rgba(255,230,170,0.9)'); g.addColorStop(1, 'rgba(255,230,170,0)'); ctx.clearRect(0, 0, W, W); ctx.fillStyle = g; ctx.fillRect(0, 0, W, W); }, { repeat: false });
  s.add(new THREE.Mesh(new THREE.PlaneGeometry(4.5, 3).translate(0, 4.2, -3.88), new THREE.MeshBasicMaterial({ map: halo, transparent: true, depthWrite: false })));
  s.add(sh(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.2, 0.3, 16).translate(0, 4.75, -3.6), L('#2a2230'))));
  const lampPt = new THREE.PointLight('#ffd9a0', 4, 7, 2); lampPt.position.set(0, 4.2, -2.6); s.add(lampPt);
  s.add(new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.45).translate(0, 3.55, -3.88), new THREE.MeshLambertMaterial({ map: paintedTexture('lounge-sign', 512, 56, (ctx, w, h) => { ctx.fillStyle = '#3a2416'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#ffd98a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; fitText(ctx, 'STAFF LOUNGE · AQUARIUM', w / 2, h / 2, w - 30, 34); }, { repeat: false }) })));
  // the tank: dark stand, blue water box, glass edges, sand and weed at the bottom
  const tank = new THREE.Group(); tank.name = 'tank';
  tank.add(sh(new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.9, 1.9).translate(0, 0.45, 0), L('#2a2230'))));
  tank.add(sh(new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 1.7).translate(0, 1.02, 0), L('#f2d29a'))));
  const water = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.3, 1.7).translate(0, 2.05, 0), new THREE.MeshBasicMaterial({ color: '#4fc3f7', transparent: true, opacity: 0.42, depthWrite: false, fog: false }));
  water.renderOrder = 2; tank.add(water);
  tank.add(new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.3).translate(0, 2.05, -0.84), L('#1d7fd0', { emissive: '#0b4f9c', emissiveIntensity: 0.5 })));
  tank.add(new THREE.Mesh(merge([[-2.1, 0.85], [2.1, 0.85], [-2.1, -0.85], [2.1, -0.85]].map(([x, z]) => new THREE.BoxGeometry(0.06, 2.4, 0.06).translate(x, 2.1, z))), L('#c8d4dc')));
  for (const [x, h] of [[-1.6, 1.1], [-1.3, 0.8], [1.5, 1.3]]) tank.add(sh(new THREE.Mesh(new THREE.ConeGeometry(0.12, h, 6).translate(x, 1.15 + h / 2, -0.5), L('#2ca84a'))));
  // rocks, a shell and fish that swim back and forth
  tank.add(sh(new THREE.Mesh(merge([[-0.9, 0.25, 0.28], [0.4, 0.18, 0.22], [1.1, 0.3, 0.32]].map(([x, z, r]) => new THREE.DodecahedronGeometry(r, 0).translate(x, 1.15 + r * 0.6, z))), L('#9a8a7a'))));
  tank.add(sh(new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI).scale(1, 0.8, 0.6).translate(-0.3, 1.2, 0.4), L('#ffb6a0'))));
  const fishes = [], fc = ['#ff8a1e', '#ffd23f', '#ff4fa3', '#3fd0ff', '#ff8a1e', '#ffd23f'];
  fc.forEach((c, i) => {
    const f = new THREE.Group();
    f.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10).scale(1.5, 1, 0.55), L(c, { emissive: c, emissiveIntensity: 0.25 })));
    f.add(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.2, 4).rotateZ(Math.PI / 2).translate(-0.3, 0, 0), L(c)));
    f.add(new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6).translate(0.15, 0.04, 0.08), L('#1a1a1f')));
    tank.add(f); fishes.push({ f, y: 1.5 + (i % 3) * 0.45, z: -0.45 + (i % 2) * 0.7, sp: 0.35 + (i % 4) * 0.12, ph: i * 1.7 });
  });
  world.onUpdate((t) => fishes.forEach(({ f, y, z, sp, ph }) => {
    const u = Math.sin(t * sp + ph); f.position.set(u * 1.7, y + 0.08 * Math.sin(t * 2 + ph), z); f.rotation.y = Math.cos(t * sp + ph) >= 0 ? 0 : Math.PI;
  }));
  tank.add(contactShadow(5.2, 2.6, { strength: 0.5 }));
  s.add(tank);
  // a potted plant beside the tank
  const pot = new THREE.Group(); pot.position.set(-3.0, 0, 0.3);
  pot.add(sh(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.6, 16).translate(0, 0.3, 0), L('#c8563a'))));
  pot.add(sh(new THREE.Mesh(merge(Array.from({ length: 7 }, (_, i) => new THREE.ConeGeometry(0.14, 1.1, 5).translate(0, 0.55, 0).rotateZ(0.5 * Math.sin(i * 2.4)).rotateY(i * 0.9).translate(0, 0.6, 0))), L('#2ca84a'))));
  pot.add(contactShadow(1.0, 1.0, { strength: 0.5 }));
  s.add(pot);
  return { tank, water };
}

// small helper so props.js can place text without importing sets.js internals
export { fitText };
