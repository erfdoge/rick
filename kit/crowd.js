// Crowds: many figures at once (a town square, a circle of 150 neighbours, a council ring) drawn as instanced billboards
// that share the cards' textures, so 150 people cost a handful of draw calls. Each person turns to face the camera, sways
// a little, and can change pose and face on a timeline (a crowd that turns angry, a pair that steps forward).
import * as THREE from 'three';
import { cardSize, cardTextures } from './card.js';
import { blendKeepAlpha } from './core.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _e = new THREE.Euler();

/**
 * people: [{ look, at: [x, y, z], path?: (t) => [x, y, z], pose?, expr?, scale?, swaps?: [{ t, pose?, expr? }], hop?: { t0, every, dur, h }, glow?: (t) => 0..1 }]
 * Options: pose, expr (defaults for everyone), sway (radians), bright (emissive lift 0..1), shadows (cast shadows).
 * Returns { group, update(t, camera), people } (the group carries userData.update, so animateFx(world) drives it).
 * A person's `glow(t)` lights a soft ring of light at their feet (a person singled out).
 */
export function crowd(people, { pose = 'stand', expr = 'neutral', sway = 0.04, bright = 0.32, shadows = true } = {}) {
  const group = new THREE.Group(); group.name = 'crowd';
  const geos = new Map(), geoFor = (look) => { const [w, h] = cardSize(look), k = `${w}x${h}`; if (!geos.has(k)) geos.set(k, new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0)); return geos.get(k); };
  const keyOf = (look, p, e, b) => `${look.id}|${p}|${e}${b ? '|back' : ''}`;
  // every (look, pose, face) any person ever shows gets one instanced mesh with a slot per person who uses it
  const meshes = new Map();
  const states = people.map((pp) => {
    const list = [{ t: -1e9, pose: pp.pose || pose, expr: pp.expr || expr }, ...(pp.swaps || [])].sort((a, b) => a.t - b.t);
    let cur = { pose: list[0].pose, expr: list[0].expr };
    return list.map((k) => (cur = { t: k.t, pose: k.pose ?? cur.pose, expr: k.expr ?? cur.expr }));
  });
  const slots = people.map(() => new Map());
  people.forEach((pp, i) => {
    for (const st of states[i]) {
      const key = keyOf(pp.look, st.pose, st.expr, pp.back);
      if (!meshes.has(key)) meshes.set(key, { look: pp.look, pose: st.pose, expr: st.expr, back: !!pp.back, users: [] });
      const m = meshes.get(key);
      if (!slots[i].has(key)) { slots[i].set(key, m.users.length); m.users.push(i); }
    }
  });
  for (const [key, m] of meshes) {
    const { map } = cardTextures(m.look, m.pose, m.expr, m.back ? { back: true } : {});
    const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, emissive: new THREE.Color().setScalar(bright), emissiveMap: map });
    const inst = new THREE.InstancedMesh(geoFor(m.look), mat, m.users.length);
    inst.castShadow = shadows; inst.receiveShadow = true;
    inst.customDepthMaterial = new THREE.MeshDepthMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
    inst.frustumCulled = false; inst.name = `crowd:${key}`;
    m.inst = inst; group.add(inst);
  }
  // rings of light for people who glow (chosen pairs)
  const ringTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 20, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.9)'); g.addColorStop(0.75, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const rings = people.map((pp) => {
    if (!pp.glow) return null;
    const r = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), blendKeepAlpha(new THREE.MeshBasicMaterial({ map: ringTex, color: new THREE.Color(pp.glowColor || '#9fe8ff').multiplyScalar(1.6), fog: false }), true));
    r.position.set(pp.at[0], pp.at[1] + 0.02, pp.at[2]); group.add(r); return r;
  });
  const phase = people.map((_, i) => ((i * 2654435761) % 1000) / 1000 * Math.PI * 2);
  function update(t, cam) {
    if (cam) cam.getWorldPosition(_c);
    for (const m of meshes.values()) for (let k = 0; k < m.users.length; k++) { m.inst.setMatrixAt(k, _m.makeScale(0, 0, 0)); }
    people.forEach((pp, i) => {
      let st = states[i][0]; for (const k of states[i]) if (k.t <= t) st = k;
      const m = meshes.get(keyOf(pp.look, st.pose, st.expr, pp.back)), slot = slots[i].get(keyOf(pp.look, st.pose, st.expr, pp.back));
      const [x, y, z] = pp.path ? pp.path(t) : pp.at, sc = pp.scale || 1;       // path(t) → [x, y, z]: someone who moves (steps aside, walks up)
      let yy = y + 0.012 * Math.sin(t * 1.7 + phase[i]);
      if (pp.hop) { const u = ((t - pp.hop.t0) % pp.hop.every) / pp.hop.dur; if (t >= pp.hop.t0 && u >= 0 && u <= 1) yy += pp.hop.h * 4 * u * (1 - u); }
      const yaw = cam ? Math.atan2(_c.x - x, _c.z - z) : 0;
      _e.set(0, yaw, sway * Math.sin(t * 0.9 + phase[i]), 'YXZ'); _q.setFromEuler(_e);
      _m.compose(_p.set(x, yy, z), _q, _s.set(sc, sc, sc));
      m.inst.setMatrixAt(slot, _m);
      if (rings[i]) { const g = Math.max(0, Math.min(1, pp.glow(t))); rings[i].visible = g > 0.01; rings[i].material.opacity = g; rings[i].scale.setScalar(0.8 + 0.3 * g); rings[i].position.set(x, y + 0.02, z); }
    });
    for (const m of meshes.values()) m.inst.instanceMatrix.needsUpdate = true;
  }
  group.userData.update = update;
  update(0, null);
  return { group, update, people };
}

/** Positions on a ring: n people evenly round a circle of radius r centred on [x, z] (facing inward is automatic: they face the lens). */
export function ringOf(n, r, [x = 0, z = 0] = [], y = 0, start = 0) {
  return Array.from({ length: n }, (_, k) => { const a = start + (k / n) * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; });
}
