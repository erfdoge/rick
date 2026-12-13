// Sky (STYLE_SPEC §3): gradient dome zenith → horizon, white puff clouds with a flat, tinted underside.
import * as THREE from 'three';
import { PALETTE } from './palette.js';
import { merge, place } from './geom.js';
import { rng } from './textures.js';

/** stars (fix round 4): small round stars above the horizon, for night skies. */
export function makeSky({ zenith = PALETTE.skyZenith, horizon = PALETTE.skyHorizon, radius = 1200, stars = false } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { zen: { value: new THREE.Color(zenith) }, hor: { value: new THREE.Color(horizon) }, stars: { value: stars ? 1 : 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 zen; uniform vec3 hor; varying vec3 vDir;
      uniform float stars;
      void main(){ float h = clamp(vDir.y, 0.0, 1.0); float k = pow(h, 0.55); vec3 col = mix(hor, zen, k);
        if (stars > 0.5) { vec3 q = vDir * 180.0, c = floor(q), f = fract(q) - 0.5;
          float n = fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float r = 0.18 + 0.2 * fract(n * 7.13);
          col += step(0.993, n) * smoothstep(r, r * 0.4, length(f)) * smoothstep(0.06, 0.3, h) * vec3(1.0, 0.96, 0.85); }
        gl_FragColor = vec4(col, 0.0); }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), mat);
  m.renderOrder = -10; m.frustumCulled = false; m.name = 'sky';
  m.onBeforeRender = (r, s, cam) => { m.position.copy(cam.position); m.updateMatrixWorld(); };
  return m;
}

/** One puff: merged spheres, bottom flattened and tinted. */
function puffGeometry(r, seed) {
  const R = rng(seed), parts = [];
  const n = 5 + Math.floor(R() * 3);
  for (let i = 0; i < n; i++) {
    const s = 0.55 + R() * 0.5, x = (i / (n - 1) - 0.5) * 2.6 + (R() - 0.5) * 0.3, y = Math.sin((i / (n - 1)) * Math.PI) * 0.5 + R() * 0.2;
    parts.push(place(new THREE.IcosahedronGeometry(s, 2), [x, y, (R() - 0.5) * 0.6]));
  }
  const g = merge(parts);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), top = new THREE.Color(PALETTE.cloud), under = new THREE.Color(PALETTE.cloudUnder);
  const base = -0.15;
  for (let i = 0; i < p.count; i++) {
    let y = p.getY(i);
    const c = y <= base ? under : top;
    if (y < base) { y = base; p.setY(i, y); }
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g.scale(r, r, r);
}

/** Clouds as one mesh: list of { pos: [x,y,z], size, seed }. Unlit-looking (high emissive floor), no fog. */
export function makeClouds(list) {
  const gs = list.map((c, i) => {
    const g = puffGeometry(c.size, c.seed ?? i + 7);
    const yaw = c.yaw ?? 0;
    return place(g, c.pos, [0, yaw, 0]);
  });
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.55, fog: false, flatShading: true });
  // emissive must follow the vertex colour so the underside stays tinted
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor.rgb;'); };
  const m = new THREE.Mesh(merge(gs), mat);
  m.name = 'clouds';
  return m;
}
