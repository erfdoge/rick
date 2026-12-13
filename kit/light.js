// The lit look (LIGHT.md): cards shaded by the scene's sun like the Blender sun-key fix, cast shadows on cards, and the
// look switch ('lit' = default, 'flat' = the older paper look with emissive cards and an ACES tone curve).
import * as THREE from 'three';

let LOOK = 'lit';
/** Pick the look before any world is built: 'lit' (default) or 'flat'. */
export function setLook(name) { if (name !== 'lit' && name !== 'flat') throw new Error(`look must be 'lit' or 'flat' (got ${name})`); LOOK = name; }
export const look = () => LOOK;

/**
 * Every lit-look value in one place (recorded in LIGHT.md). Card values follow the Blender sun-key fix: the key comes from
 * the sun's side of the screen with its depth replaced by a bias toward the lens; key colour = sun eased toward cream;
 * shadow = a cool lavender at 0.88 of the key's brightness; a warm bounce rim on the far edge; a cast shadow multiplies by
 * 0.83 × shadow/key. Maths in sRGB multipliers, then ^2.2 to linear.
 */
export const LIT = {
  card: { bias: 0.08, keyWarm: 0.5, cream: '#fff3dc', shadow: '#c9d0ee', shadowLum: 0.4, sunBoost: 1.08, rim: '#ffbe80', rimAmt: 0.3, cast: 1.3, gain: 1.04,
    // part 6: cast = the floor of a cast shadow on a card, as a multiple of the card's shade colour (was a 0.4 × multiplier)
    // part 3: the card's dome (normal map) and the half-Lambert ramp: s = dot(n, key) * 0.5 + 0.5, then smoothstep(lo, hi)
    dome: 160, domeK: 1.0, rampLo: 0.35, rampHi: 0.8,
    // part 4: the card's own shadow test skips occluders nearer than this (metres), so its sun-facing proxy never shades it
    selfShadow: 0.7,
    // part 3: the contact patch under a card's feet (metres wide × deep, darkness)
    contactW: 0.8, contactD: 0.45, contactK: 0.5 },
  interiorCard: { key: '#fff1dc', shadow: '#e6d8e6' },
  // detailed figures (the illustrated house style): soft, bright shade and a gentle linear ramp, so white heads stay clean
  figure: { shadowLum: 0.82, rampLo: 0.0, rampHi: 1.0, rimAmt: 0.12 },
  nightCard: { key: '#c9d6ff', shadow: '#7f8fd6', shadowLum: 0.8 },
  // sets: a stronger sun, less sky fill, a cool fill from the far side (no shadow), as the Blender world does
  daylight: { sunK: 1.45, hemiK: 0.25, hemiSky: '#2a4cff', hemiGround: '#2a1c18', fill: '#7f9cff', fillK: 0.2,
    // part 5: with aimSun the sun sits beyond the subject, so faces toward the lens are in shade; the cool fill comes from
    // the camera's side, low, and stronger, so those faces read blue-grey like Blender's instead of black
    aimFillK: 1.6, aimFillEl: 0.12 },
  // the Blender "day" grade on a Standard view: exposure (EV), log contrast round 18 % grey, saturation; then bloom on
  // every bright pixel (threshold, strength) on top of the emissive glow
  grades: {
    exterior: { ev: -0.3, contrast: 1.22, sat: 1.12, bloomThr: 0.75, bloomK: 0.6 },
    interior: { ev: 0.0, contrast: 1.06, sat: 1.04, bloomThr: 0.85, bloomK: 0.45 },
    night: { ev: 0.45, contrast: 1.04, sat: 1.06, bloomThr: 0.8, bloomK: 0.5, mul: [0.95, 0.98, 1.06], add: [0.0, 0.004, 0.016] },
    // a dark, rich interior lit by pools and candles (The Emperor's hall)
    hall: { ev: -0.15, contrast: 1.2, sat: 1.1, bloomThr: 0.85, bloomK: 0.5, mul: [1.02, 0.99, 0.97], add: [0.002, 0.002, 0.006] },
  },
};

const VERT = `
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
varying vec2 vUv;
void main() {
  vUv = uv;
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  #include <fog_vertex>
}`;
const FRAG = `
uniform sampler2D map; uniform sampler2D normalMap;
uniform vec3 keyDir; uniform vec3 keyCol; uniform vec3 shadowCol; uniform vec3 rimCol; uniform float rimAmt; uniform float castK; uniform float gain; uniform vec2 ramp; uniform float selfBias;
varying vec2 vUv;
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
SHADOWMASK
void main() {
  vec4 tex = texture2D(map, vUv);
  if (tex.a < 0.5) discard;
  vec3 n = normalize(texture2D(normalMap, vUv).xyz * 2.0 - 1.0);
  float s = smoothstep(ramp.x, ramp.y, dot(n, keyDir) * 0.5 + 0.5);
  vec3 L = mix(shadowCol, keyCol, s);
  float edge = pow(clamp(1.0 - n.z, 0.0, 1.0), 1.5);
  L += rimCol * rimAmt * edge * (1.0 - s);
  float lit = 1.0;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    lit = getShadowMask();
  #endif
  // part 6: a cast shadow takes the card down to its own shade colour × castK (never darker than that), so a card standing in
  // a fence's or a tower's shadow still reads, as in Blender, instead of going black
  L = mix(min(L, castK * shadowCol), L, lit);
  vec3 c = tex.rgb * pow(max(L, 0.0), vec3(2.2)) * gain;
  gl_FragColor = vec4(c, 0.0);
  #include <fog_fragment>
}`;

const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
/** The lit card material (one per card; map and normalMap swap with the pose). */
export function litCardMaterial() {
  const u = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog, {
    map: { value: null }, normalMap: { value: null }, keyDir: { value: new THREE.Vector3(0.4, 0.7, 0.58).normalize() },
    keyCol: { value: new THREE.Color(1, 1, 1) }, shadowCol: { value: new THREE.Color(0.85, 0.86, 0.94) }, rimCol: { value: new THREE.Color(LIT.card.rim) },
    rimAmt: { value: LIT.card.rimAmt }, ramp: { value: new THREE.Vector2(LIT.card.rampLo, LIT.card.rampHi) }, castK: { value: LIT.card.cast }, gain: { value: LIT.card.gain },
    selfBias: { value: LIT.card.selfShadow / 140 },
  }]);
  // the sun's shadow test with a deeper bias for cards (selfBias, in shadow-map depth: metres / the shadow camera's depth)
  const frag = FRAG.replace('SHADOWMASK', THREE.ShaderChunk.shadowmask_pars_fragment.replace(/directionalLight\.shadowBias/g, '( directionalLight.shadowBias - selfBias )'));
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: frag, lights: true, fog: true, side: THREE.FrontSide });
  m.isLitCard = true;
  return m;
}

// sRGB-multiplier colours (the maths of the Blender fix runs in sRGB values, then ^2.2 in the shader)
const srgb = (hex) => new THREE.Color(hex).convertLinearToSRGB();
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
/**
 * Per-frame card light: key direction in card space from the sun, colours from the sun and the world's grade.
 * `sunDir` points toward the sun (world space), `sunColor` is the sun light's colour, `shadowCam` the sun's shadow camera.
 */
export function shadeCard(card, sunDir, sunColor, grade, shadowCam) {
  const m = card.mat, u = m.uniforms, C = LIT.card;
  u.selfBias.value = C.selfShadow / (shadowCam ? Math.max(1, shadowCam.far - shadowCam.near) : 140);
  card.mesh.getWorldQuaternion(_q).invert();
  _v.copy(sunDir || new THREE.Vector3(-0.55, 0.72, 0.42)).normalize().applyQuaternion(_q);
  let x = _v.x, y = _v.y; const l = Math.hypot(x, y);
  if (l < 1e-3) { x = 0; y = 1; } else { x /= l; y /= l; }
  const side = Math.sqrt(1 - C.bias * C.bias);
  u.keyDir.value.set(x * side, y * side, C.bias);
  let key, shadow, sl = C.shadowLum;
  if (grade === 'interior') { key = srgb(LIT.interiorCard.key); shadow = srgb(LIT.interiorCard.shadow); }
  else if (grade === 'night') { key = srgb(LIT.nightCard.key); shadow = srgb(LIT.nightCard.shadow); sl = LIT.nightCard.shadowLum; }
  else {
    const sun = sunColor ? sunColor.clone().convertLinearToSRGB() : srgb('#fff0d2');
    key = sun.lerp(srgb(C.cream), C.keyWarm).multiplyScalar(C.sunBoost);
    shadow = srgb(C.shadow);
  }
  const mx = Math.max(key.r, key.g, key.b); if (mx > 1) key.multiplyScalar(1 / mx);
  const fig = card.cfg?.style === 'detailed' ? LIT.figure : null;
  if (fig) { sl = Math.max(sl, fig.shadowLum); u.ramp.value.set(fig.rampLo, fig.rampHi); u.rimAmt.value = fig.rimAmt; }
  shadow.multiplyScalar((sl * lum(key)) / Math.max(1e-3, lum(shadow)));
  u.keyCol.value.copy(key); u.shadowCol.value.copy(shadow);
  // the shadow proxy faces the sun across the ground (a full silhouette whatever way the card is turned) and sits a little
  // away from it; the card's own shadow test ignores anything nearer than LIT.card.selfShadow metres, so the proxy never
  // darkens its card while a fence or sign further off still does
  if (card.proxy) {
    const d = (sunDir || new THREE.Vector3(-0.55, 0.72, 0.42)).clone().normalize();
    card.pivot.updateMatrixWorld();
    card.proxy.position.copy(card.pivot.worldToLocal(card.pivot.getWorldPosition(new THREE.Vector3()).addScaledVector(d, -0.1)));
    card.pivot.getWorldQuaternion(_q).invert();
    card.proxy.quaternion.setFromAxisAngle(_up, Math.atan2(d.x, d.z)).premultiply(_q);
  }
}
