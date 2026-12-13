// 3D cutout core: renderer, per-frame pipeline and stats (STYLE_SPEC §1–3, §8).
// renderFrame(t, { blur }) = world.update(t) → draw (sub-frames over a 180° shutter, averaged in half float)
// → glow (half-res bloom, emissive-only via the alpha mask) → grade → caption → RGBA8 pixels (bottom-up rows).
import * as THREE from 'three';
import { captionLayer } from './caption.js';
import { LIT, look } from './light.js';

export const W = 1080, H = 1920, FPS = 30;
export const BLUR = { off: 1, standard: 4, best: 8 };
const SHUTTER = 0.25 / FPS;              // 90° shutter (fix round: 180° smeared the near foreground at every move)

// ---------------------------------------------------------------- glow mask
// The scene target's alpha channel carries "glow" (0 = none). Opaque materials write 0 unless they define GLOW;
// transparent kit materials use blendKeepAlpha() so they never change the mask.
let patched = false;
function patchChunks() {
  if (patched) return; patched = true;
  THREE.ShaderChunk.opaque_fragment = THREE.ShaderChunk.opaque_fragment.replace(
    'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
    `#ifdef OPAQUE
  #ifdef GLOW
    gl_FragColor = vec4( outgoingLight, GLOW );
  #else
    gl_FragColor = vec4( outgoingLight, 0.0 );
  #endif
#else
  gl_FragColor = vec4( outgoingLight, diffuseColor.a );
#endif`);
}
patchChunks();

/** Mark an opaque material as glowing (bloom source). */
export function glow(mat, k = 1) { mat.defines = { ...(mat.defines || {}), GLOW: k.toFixed(3) }; mat.needsUpdate = true; return mat; }
/** Transparent blending that leaves the glow mask (destination alpha) untouched. */
export function blendKeepAlpha(mat, additive = false) {
  mat.transparent = true; mat.depthWrite = false;
  mat.blending = THREE.CustomBlending;
  mat.blendEquation = THREE.AddEquation;
  mat.blendSrc = THREE.SrcAlphaFactor; mat.blendDst = additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
  mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.OneFactor;
  return mat;
}

// ---------------------------------------------------------------- world
/** A world is a scene + camera + things that change with time. Shots build one each. */
export class World {
  constructor({ grade = 'exterior' } = {}) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(65, W / H, 0.1, 1500);
    this.grade = grade;                  // 'exterior' | 'interior'
    this.cameraFn = null;                // (t) => applies to this.camera
    this.updaters = [];
    this.cards = [];
    this.caption = () => '';
    this.sun = null;
  }
  onUpdate(fn) { this.updaters.push(fn); return fn; }
  addCard(card) { this.cards.push(card); this.scene.add(card.group); return card; }
  update(t) {
    if (this.cameraFn) this.cameraFn(t, this.camera);
    this.camera.updateMatrixWorld();
    for (const fn of this.updaters) fn(t, this);
    for (const c of this.cards) { c.update(t); c.face(this.camera); c.light(this.sun, this.grade); }
  }
}

// ---------------------------------------------------------------- shaders
const fsVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const passMat = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: fsVert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });

const ACCUM = `uniform sampler2D t; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv) * w; }`;
// bloom prefilter: glow mask × colour, soft threshold 0.9, 2×2 box down-sample
// lit look: plus every pixel brighter than allThr after the exposure (the Blender bloom), weighted allK / glow strength
const PRE = `uniform sampler2D t; uniform vec2 px; uniform float thr; uniform float allThr; uniform float allK; uniform float expo; varying vec2 vUv;
vec3 g(vec2 o){ vec4 c = texture2D(t, vUv + o * px); return c.rgb * clamp(c.a, 0.0, 1.0); }
vec3 a(vec2 o){ vec3 c = texture2D(t, vUv + o * px).rgb * expo; float m = max(c.r, max(c.g, c.b)); return c * max(m - allThr, 0.0) / max(m, 1e-4); }
void main(){ vec3 c = 0.25 * (g(vec2(-.5,-.5)) + g(vec2(.5,-.5)) + g(vec2(-.5,.5)) + g(vec2(.5,.5)));
  float m = max(c.r, max(c.g, c.b)); c *= max(m - thr, 0.0) / max(m, 1e-4);
  if (allK > 0.0) c += allK * 0.25 * (a(vec2(-.5,-.5)) + a(vec2(.5,-.5)) + a(vec2(-.5,.5)) + a(vec2(.5,.5)));
  gl_FragColor = vec4(c, 1.0); }`;
const BLUR9 = `uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
void main(){ vec3 c = texture2D(t, vUv).rgb * 0.2270270270;
  c += (texture2D(t, vUv + dir * 1.3846153846).rgb + texture2D(t, vUv - dir * 1.3846153846).rgb) * 0.3162162162;
  c += (texture2D(t, vUv + dir * 3.2307692308).rgb + texture2D(t, vUv - dir * 3.2307692308).rgb) * 0.0702702703;
  gl_FragColor = vec4(c, 1.0); }`;
const COPY = `uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0); }`;
const GRADE = `uniform sampler2D tSrc; uniform sampler2D tB1; uniform sampler2D tB2; uniform sampler2D tCap;
uniform float sat; uniform float contrast; uniform float bloomK; uniform vec4 capRect; uniform float capOn; uniform float seed;
uniform float mode; uniform float expo; uniform vec3 gMul; uniform vec3 gAdd;
varying vec2 vUv;
#include <common>
${THREE.ShaderChunk.tonemapping_pars_fragment}
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec3 c;
  if (mode < 0.5) {     // flat look: ACES, then saturation and contrast
    c = texture2D(tSrc, vUv).rgb + bloomK * (texture2D(tB1, vUv).rgb + texture2D(tB2, vUv).rgb);
    c = ACESFilmicToneMapping(c);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(mix(vec3(l), c, sat), 0.0);
    c = 0.18 * pow(c / 0.18, vec3(contrast));
  } else {              // lit look: Standard view + the day grade (exposure, log contrast round 18 %, gain/lift, saturation), then bloom
    c = texture2D(tSrc, vUv).rgb * expo;
    c = 0.18 * pow(max(c, 0.0) / 0.18, vec3(contrast));
    c = c * gMul + gAdd;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(mix(vec3(l), c, sat), 0.0);
    c += bloomK * (texture2D(tB1, vUv).rgb + texture2D(tB2, vUv).rgb);
  }
  c = toSRGB(clamp(c, 0.0, 1.0));
  c += (h12(gl_FragCoord.xy + seed) - 0.5) / 255.0;
  if (capOn > 0.5 && vUv.x >= capRect.x && vUv.x <= capRect.z && vUv.y >= capRect.y && vUv.y <= capRect.w) {
    vec4 k = texture2D(tCap, vec2((vUv.x - capRect.x) / (capRect.z - capRect.x), (vUv.y - capRect.y) / (capRect.w - capRect.y)));
    c = mix(c, k.rgb, k.a);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

// grade presets (§3)
export const GRADES = {
  exterior: { exposure: 1.0, sat: 1.12, contrast: 1.2 },
  interior: { exposure: 1.0, sat: 1.05, contrast: 1.08 },
  night: { exposure: 1.0, sat: 1.15, contrast: 1.1 },
};

// ---------------------------------------------------------------- core
/**
 * The renderer and its passes. `present: true` draws the final (graded, captioned) pass straight to `canvas`
 * with no pixel read-back, so the page's own screenshot sees it (the app's render path); otherwise the frame
 * lands in an offscreen RGBA8 target and renderFrame returns its pixels (the dev harness).
 */
export function createCore({ canvas, msaa = 4, captionFont = 'Montserrat', present = false } = {}) {
  if (!canvas) { canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; }
  if (present && (canvas.width !== W || canvas.height !== H)) throw new Error(`the kit draws ${W}x${H} only (canvas is ${canvas.width}x${canvas.height})`);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: present });
  renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  renderer.setClearColor(0x000000, 0);
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown';

  const rtOpts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace };
  const rtScene = new THREE.WebGLRenderTarget(W, H, { ...rtOpts, samples: msaa, depthBuffer: true });
  const rtAccum = new THREE.WebGLRenderTarget(W, H, { ...rtOpts, depthBuffer: false });
  const hw = W / 2, hh = H / 2, qw = W / 4, qh = H / 4;
  const rtA = new THREE.WebGLRenderTarget(hw, hh, { ...rtOpts, depthBuffer: false });
  const rtA2 = new THREE.WebGLRenderTarget(hw, hh, { ...rtOpts, depthBuffer: false });
  const rtB = new THREE.WebGLRenderTarget(qw, qh, { ...rtOpts, depthBuffer: false });
  const rtB2 = new THREE.WebGLRenderTarget(qw, qh, { ...rtOpts, depthBuffer: false });
  const rtOut = present ? null : new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, colorSpace: THREE.NoColorSpace });
  const outBuf = present ? null : new Uint8Array(W * H * 4);

  const fsScene = new THREE.Scene(), fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); fsQuad.frustumCulled = false; fsScene.add(fsQuad);
  const fsPass = (mat, target, clear = true) => { fsQuad.material = mat; renderer.setRenderTarget(target); renderer.autoClear = clear; renderer.render(fsScene, fsCam); renderer.autoClear = true; };

  const accumMat = passMat(ACCUM, { t: { value: null }, w: { value: 1 } }, {
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, transparent: true });
  const preMat = passMat(PRE, { t: { value: null }, px: { value: new THREE.Vector2(1 / W, 1 / H) }, thr: { value: 0.9 }, allThr: { value: 1 }, allK: { value: 0 }, expo: { value: 1 } });
  const blurMat = passMat(BLUR9, { t: { value: null }, dir: { value: new THREE.Vector2() } });
  const copyMat = passMat(COPY, { t: { value: null } });
  const cap = captionLayer({ font: captionFont });
  const gradeMat = passMat(GRADE, {
    tSrc: { value: null }, tB1: { value: rtA.texture }, tB2: { value: rtB.texture }, tCap: { value: cap.texture },
    sat: { value: 1.12 }, contrast: { value: 1.2 }, bloomK: { value: 0.9 }, capRect: { value: cap.rect }, capOn: { value: 0 }, seed: { value: 0 },
    toneMappingExposure: { value: 1 }, mode: { value: 0 }, expo: { value: 1 }, gMul: { value: new THREE.Vector3(1, 1, 1) }, gAdd: { value: new THREE.Vector3() } });

  function blur2(src, a, b, w, h, spread) {
    blurMat.uniforms.t.value = src.texture; blurMat.uniforms.dir.value.set(spread / w, 0); fsPass(blurMat, b);
    blurMat.uniforms.t.value = b.texture; blurMat.uniforms.dir.value.set(0, spread / h); fsPass(blurMat, a);
  }

  let last = { calls: 0, triangles: 0 };
  /** Render one frame of `world` at time t (seconds). Returns { pixels, ms, calls, triangles, subframes } (pixels null when presenting). */
  function renderFrame(world, t, { blur = 'standard', read = !present } = {}) {
    const N = BLUR[blur] ?? 1;
    renderer.info.reset();
    const t0 = performance.now();
    let src;
    renderer.shadowMap.autoUpdate = false;
    if (N === 1) {
      world.update(t); renderer.shadowMap.needsUpdate = true;
      renderer.setRenderTarget(rtScene); renderer.clear(); renderer.render(world.scene, world.camera);
      src = rtScene;
    } else {
      renderer.setRenderTarget(rtAccum); renderer.clear();
      accumMat.uniforms.w.value = 1 / N;
      for (let k = 0; k < N; k++) {
        world.update(t + (k / N) * SHUTTER);
        renderer.shadowMap.needsUpdate = k === 0;       // the sun barely moves inside one shutter: shadows drawn once per frame
        renderer.setRenderTarget(rtScene); renderer.clear(); renderer.render(world.scene, world.camera);
        accumMat.uniforms.t.value = rtScene.texture; fsPass(accumMat, rtAccum, false);   // autoClear off: keep the running sum
      }
      src = rtAccum;
    }
    const sceneCalls = renderer.info.render.calls, sceneTris = renderer.info.render.triangles;
    // glow: emissive-only (alpha mask), half then quarter resolution
    const lit = look() === 'lit', lg = LIT.grades[world.grade] || LIT.grades.exterior;
    preMat.uniforms.allK.value = lit ? lg.bloomK / 0.9 : 0; preMat.uniforms.allThr.value = lg.bloomThr; preMat.uniforms.expo.value = Math.pow(2, lg.ev);
    preMat.uniforms.t.value = src.texture; fsPass(preMat, rtA);
    blur2(rtA, rtA, rtA2, hw, hh, 1.0);
    copyMat.uniforms.t.value = rtA.texture; fsPass(copyMat, rtB);
    blur2(rtB, rtB, rtB2, qw, qh, 1.5);
    // grade + caption
    const g = GRADES[world.grade] || GRADES.exterior;
    gradeMat.uniforms.tSrc.value = src.texture;
    gradeMat.uniforms.sat.value = g.sat; gradeMat.uniforms.contrast.value = g.contrast; gradeMat.uniforms.toneMappingExposure.value = g.exposure;
    gradeMat.uniforms.mode.value = lit ? 1 : 0;
    if (lit) {
      gradeMat.uniforms.sat.value = lg.sat; gradeMat.uniforms.contrast.value = lg.contrast; gradeMat.uniforms.expo.value = Math.pow(2, lg.ev);
      gradeMat.uniforms.gMul.value.set(...(lg.mul || [1, 1, 1])); gradeMat.uniforms.gAdd.value.set(...(lg.add || [0, 0, 0]));
    }
    gradeMat.uniforms.seed.value = (t * 37.17) % 97;
    const text = world.caption(t) || '';
    gradeMat.uniforms.capOn.value = cap.set(text) ? 1 : 0;
    fsPass(gradeMat, rtOut);                                     // rtOut null = the canvas itself
    if (read && rtOut) renderer.readRenderTargetPixels(rtOut, 0, 0, W, H, outBuf);
    renderer.setRenderTarget(null);
    const ms = performance.now() - t0;
    last = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, sceneCalls, sceneTris };
    return { pixels: outBuf, ms, subframes: N, ...last };
  }

  /** Light-budget stats for a world (§8). Run after one Off frame so the counts are per scene pass. */
  function stats(world) {
    const tex = new Set();
    let casters = 0, lights = 0;
    world.scene.traverse((o) => {
      if (o.isLight) { lights++; if (o.castShadow) casters++; }
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) for (const k of ['map', 'normalMap', 'emissiveMap', 'alphaMap', 'bumpMap']) if (m[k]) tex.add(m[k]);
      if (o.customDepthMaterial?.map) tex.add(o.customDepthMaterial.map);
    });
    let bytes = 0;
    const seen = new Set();
    for (const t of tex) { const im = t.image; if (!im?.width || seen.has(t.source)) continue; seen.add(t.source); bytes += im.width * im.height * 4 * (t.generateMipmaps ? 1.333 : 1); }
    let shadowBytes = 0;
    world.scene.traverse((o) => { if (o.isLight && o.castShadow) shadowBytes += o.shadow.mapSize.x * o.shadow.mapSize.y * 4; });
    return {
      sceneCalls: last.sceneCalls, sceneTris: last.sceneTris, frameCalls: last.calls,
      programs: renderer.info.programs?.length ?? 0, textures: seen.size, textureMB: +(bytes / 1048576).toFixed(1),
      shadowMB: +(shadowBytes / 1048576).toFixed(1), lights, shadowCasters: casters,
    };
  }

  /** Where each card's head sits on screen (fractions of frame height, 0 = top). */
  function faces(world) {
    const v = new THREE.Vector3(), out = [];
    for (const c of world.cards) {
      if (!c.group.visible) continue;
      const hc = c.headCenter(v.clone()), r = c.headRadius();
      const top = hc.clone().add(new THREE.Vector3(0, r, 0)).project(world.camera);
      const bot = hc.clone().add(new THREE.Vector3(0, -r, 0)).project(world.camera);
      if (top.z > 1 || bot.z > 1) continue;
      const fx = hc.clone().project(world.camera).x;
      if (Math.abs(fx) > 1.1) continue;
      out.push({ name: c.name, top: +((1 - top.y) / 2).toFixed(3), bottom: +((1 - bot.y) / 2).toFixed(3), x: +((fx + 1) / 2).toFixed(3) });
    }
    return out;
  }

  return { renderer, gpu, renderFrame, stats, faces, W, H, FPS, caption: cap };
}

// ---------------------------------------------------------------- framing audit (fix round, 3 Dec 2026)
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const toScreen = (v, cam) => { v.project(cam); return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, front: v.z < 1 }; };
/**
 * What is wrong with the framing of `world` right now (call after world.update(t)). One row per problem:
 *  'head-cut'  a head partly outside the frame (a card wholly outside is fine);
 *  'body-cut'  a card's body crosses the left or right edge while its head is inside;
 *  'in-band'   a face overlaps the caption band (64–77 % of the frame height, the middle 70 % across);
 *  'small'     every visible head is under 10 % of the frame height (only shots meant to be wide may);
 *  'hidden'    something other than the card (a wheel, a wall, another card) covers its face;
 *  'body-hidden' the same over its chest (a truck wheel over the body), unless `card.behind` is set;
 *  'no-person' no head anywhere in the frame (every shot needs a person: auditShots reports it once per shot).
 * Returns [{ name, issue, head: { top, bottom, left, right } }] (fractions of the frame).
 */
const _ray = new THREE.Raycaster();
function covered(world, card, point) {
  const cam = world.camera, o = cam.getWorldPosition(new THREE.Vector3()), dir = point.clone().sub(o), dist = dir.length();
  _ray.set(o, dir.normalize()); _ray.near = 0.05; _ray.far = dist - 0.08; _ray.camera = cam;
  for (const hit of _ray.intersectObject(world.scene, true)) {
    const m = hit.object, mat = Array.isArray(m.material) ? m.material[0] : m.material;
    if (!m.visible || m.isSprite || m.isLine || m.isPoints || (mat && (mat.transparent || mat.visible === false))) continue;
    let own = false; for (let p = m; p; p = p.parent) if (p === card.group) { own = true; break; }
    if (own) continue;
    return m.name || m.parent?.name || 'something';
  }
  return null;
}
export function framing(world) {
  const cam = world.camera, out = [], heads = [];
  world.scene.updateMatrixWorld();
  for (const c of world.cards) {
    if (!c.group.visible) continue;
    const hc = c.headCenter(_a.clone()), r = c.headRadius();
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).setY(0).normalize();
    const t = toScreen(hc.clone().add(new THREE.Vector3(0, r, 0)), cam), b = toScreen(hc.clone().add(new THREE.Vector3(0, -r, 0)), cam);
    const l = toScreen(hc.clone().addScaledVector(right, -r), cam), rr = toScreen(hc.clone().addScaledVector(right, r), cam);
    if (!t.front || !b.front) continue;
    const head = { top: +t.y.toFixed(3), bottom: +b.y.toFixed(3), left: +l.x.toFixed(3), right: +rr.x.toFixed(3) };
    const outside = head.right < 0 || head.left > 1 || head.bottom < 0 || head.top > 1;
    if (outside) continue;
    heads.push(head);
    if (head.left < 0 || head.right > 1 || head.top < 0) out.push({ name: c.name, issue: 'head-cut', head });
    else {
      const body = _b.copy(c.group.position).add(new THREE.Vector3(0, 0.75, 0));
      const bl = toScreen(body.clone().addScaledVector(right, -0.3), cam), br = toScreen(body.clone().addScaledVector(right, 0.3), cam);
      if (bl.front && br.front && b.y < 0.98 && (bl.x < 0 || br.x > 1)) out.push({ name: c.name, issue: 'body-cut', head });
    }
    if (head.bottom > 0.64 && head.top < 0.77 && head.right > 0.15 && head.left < 0.85) out.push({ name: c.name, issue: 'in-band', head });
    const by = toScreen(c.group.position.clone().add(new THREE.Vector3(0, 0.9, 0)), cam);
    // the face must be clear; the chest too, unless the card stands above the ground (seated in a cab, behind the dash)
    // or the shot set `card.behind = true` (deliberately half behind a counter or a hood)
    const face = covered(world, c, hc);
    const chest = !face && !c.behind && c.group.position.y < 0.05 && by.front && by.y < 1 && by.x > 0 && by.x < 1 ? covered(world, c, c.group.position.clone().add(new THREE.Vector3(0, 0.9, 0))) : null;
    if (face) out.push({ name: c.name, issue: 'hidden', head, detail: `behind ${face}` });
    else if (chest) out.push({ name: c.name, issue: 'body-hidden', head, detail: `behind ${chest}` });
  }
  if (heads.length && heads.every((h) => h.bottom - h.top < 0.1)) out.push({ name: '*', issue: 'small', head: heads[0] });
  if (!heads.length) out.push({ name: '*', issue: 'no-person' });
  return out;
}

/**
 * Free a world's GPU objects: geometries, materials (incl. card depth materials) and shadow maps.
 * Textures are left alone: the kit caches and shares them (clones share one GPU copy), so they are never disposed here.
 */
export function disposeWorld(world) {
  const geos = new Set(), mats = new Set();
  world.scene.traverse((o) => {
    if (o.isLight) o.dispose?.();
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry && !o.isSprite) geos.add(o.geometry);
    for (const m of [o.material, o.customDepthMaterial, o.customDistanceMaterial].flat()) if (m?.isMaterial) mats.add(m);
  });
  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();
  world.scene.clear();
  world.updaters.length = 0; world.cards.length = 0;
}
