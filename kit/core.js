// 3D cutout core: renderer, per-frame pipeline and stats.
// renderFrame(world, t, { blur, mix }) = per world: update(t) → draw (sub-frames over a 90° shutter, averaged in half
// float) → depth of field (from the last sub-frame's depth) → glow (half-res bloom) → grade; then the finish pass:
// transition composite of two worlds (crossfade, whip or zoom blur, dip to a colour) → vignette → grain → caption →
// RGBA8 pixels (bottom-up rows).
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
    this.captionPop = null;              // { age, emph } of the caption, set by film() (animated pop-in)
    this.sun = null;
    this.camMod = null;                  // (t, camera) => …: a transition's camera offset, set by film() for that window
    // depth of field: aperture in pixels·metres (blur at distance z = aperture × |1/focus − 1/z| px), false for none;
    // focus: 'auto' (the most prominent card's head), a distance in m, a point [x, y, z], an Object3D or card, or (t) => any
    this.dof = { aperture: 36, max: 22 };
    this.focus = 'auto';
  }
  onUpdate(fn) { this.updaters.push(fn); return fn; }
  addCard(card) { this.cards.push(card); this.scene.add(card.group); return card; }
  update(t) {
    const cam = this.camera;
    if (cam.userData.baseFov !== undefined) { cam.fov = cam.userData.baseFov; delete cam.userData.baseFov; cam.updateProjectionMatrix(); }
    if (this.cameraFn) this.cameraFn(t, cam);
    if (this.camMod) this.camMod(t, cam);
    this.camera.updateMatrixWorld();
    for (const fn of this.updaters) fn(t, this);
    for (const c of this.cards) { c.update(t); c.face(this.camera); c.light(this.sun, this.grade); }
  }
}

// ---------------------------------------------------------------- shaders
const fsVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const passMat = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: fsVert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });

// accumulate one sub-frame; with ink on, first draw ink lines where the depth jumps (silhouettes and creases): the second
// difference of 1/z is zero across any flat surface and large at an edge, so floors and walls stay clean while every
// object gets a drawn outline that thins out with distance
const ACCUM = `uniform sampler2D t; uniform float w; uniform sampler2D tDepth; uniform float inkK; uniform vec2 px; uniform float near; uniform float far; uniform vec3 inkCol; uniform float inkW; uniform float inkFar;
varying vec2 vUv;
float invZ(vec2 uv){ float d = texture2D(tDepth, uv).x; return (far - d * (far - near)) / (near * far); }
void main(){
  vec4 c = texture2D(t, vUv);
  if (inkK > 0.0) {
    vec2 o = px * inkW;
    float wc = invZ(vUv);
    float lap = max(abs(invZ(vUv + vec2(o.x, 0.0)) + invZ(vUv - vec2(o.x, 0.0)) - 2.0 * wc), abs(invZ(vUv + vec2(0.0, o.y)) + invZ(vUv - vec2(0.0, o.y)) - 2.0 * wc));
    float lap2 = max(abs(invZ(vUv + o) + invZ(vUv - o) - 2.0 * wc), abs(invZ(vUv + vec2(o.x, -o.y)) + invZ(vUv - vec2(o.x, -o.y)) - 2.0 * wc));
    float e = smoothstep(0.06, 0.22, max(lap, lap2) / max(wc, 1e-7));
    e *= exp(-(1.0 / max(wc, 1e-7)) / inkFar);
    c.rgb = mix(c.rgb, inkCol, e * inkK);
  }
  gl_FragColor = c * w;
}`;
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
const GRADE = `uniform sampler2D tSrc; uniform sampler2D tB1; uniform sampler2D tB2;
uniform float sat; uniform float contrast; uniform float bloomK;
uniform float mode; uniform float expo; uniform vec3 gMul; uniform vec3 gAdd;
varying vec2 vUv;
#include <common>
${THREE.ShaderChunk.tonemapping_pars_fragment}
vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec3 c;
  if (mode < 0.5) {     // flat look: ACES, then saturation and contrast
    c = texture2D(tSrc, vUv).rgb + bloomK * (texture2D(tB1, vUv).rgb + texture2D(tB2, vUv).rgb);
    c = ACESFilmicToneMapping(c);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(mix(vec3(l), c, sat), 0.0);
    c = 0.18 * pow(c / 0.18, vec3(contrast));
  } else {              // lit look: Standard view + the grade (exposure, log contrast round 18 %, gain/lift, saturation), then bloom
    c = texture2D(tSrc, vUv).rgb * expo;
    c = 0.18 * pow(max(c, 0.0) / 0.18, vec3(contrast));
    c = c * gMul + gAdd;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(mix(vec3(l), c, sat), 0.0);
    c += bloomK * (texture2D(tB1, vUv).rgb + texture2D(tB2, vUv).rgb);
  }
  gl_FragColor = vec4(toSRGB(clamp(c, 0.0, 1.0)), 1.0);
}`;
// depth of field. CoC in full-res pixels from the depth buffer: aperture × (1/focus − 1/z), + behind the focus, − in front.
const COC = `
uniform sampler2D tDepth; uniform float near; uniform float far; uniform float focus; uniform float aperture; uniform float maxCoc;
float linZ(vec2 uv){ float d = texture2D(tDepth, uv).x; return near * far / (far - d * (far - near)); }
float coc(vec2 uv){ return clamp(aperture * (1.0 / focus - 1.0 / linZ(uv)), -maxCoc, maxCoc); }`;
// gather at half resolution: 48 taps on a golden spiral out to the centre's CoC; a tap counts when its own CoC reaches
// back to the centre, so sharp things never smear over a soft background
const DOF_GATHER = `uniform sampler2D tSrc; uniform vec2 px; varying vec2 vUv; ${COC}
void main(){
  float c0 = abs(coc(vUv));
  vec4 base = texture2D(tSrc, vUv);
  if (c0 < 0.6) { gl_FragColor = vec4(base.rgb, c0); return; }
  vec3 sum = base.rgb; float wsum = 1.0;
  for (int i = 1; i < 48; i++) {
    float r = sqrt(float(i) / 47.0) * c0, a = float(i) * 2.39996323;
    vec2 o = vec2(cos(a), sin(a)) * r;
    vec2 uv = vUv + o * px;
    float cs = abs(coc(uv));
    float w = smoothstep(r - 1.5, r + 0.5, cs) + (cs > c0 ? 0.25 : 0.0);
    sum += texture2D(tSrc, uv).rgb * w; wsum += w;
  }
  gl_FragColor = vec4(sum / wsum, c0);
}`;
const DOF_MIX = `uniform sampler2D tSrc; uniform sampler2D tBlur; varying vec2 vUv; ${COC}
void main(){
  vec4 s = texture2D(tSrc, vUv);
  float c = abs(coc(vUv));
  vec3 b = texture2D(tBlur, vUv).rgb;
  gl_FragColor = vec4(mix(s.rgb, b, smoothstep(0.7, 2.2, c)), s.a);   // alpha (the glow mask) stays sharp
}`;
// the finish: one or two graded worlds (a transition), a directional or radial blur along the transition's motion,
// a dip to a colour, vignette, film grain, dither, then the caption on top
const FINISH = `uniform sampler2D tA; uniform sampler2D tB; uniform sampler2D tCap; uniform sampler2D tHud; uniform float hudOn;
uniform float mixK; uniform vec2 blurV; uniform float radial; uniform vec3 dipCol; uniform float dipK;
uniform float vig; uniform float grain; uniform float seed; uniform vec4 capRect; uniform float capOn;
varying vec2 vUv;
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 comp(vec2 uv){ uv = clamp(uv, vec2(0.0005), vec2(0.9995)); vec3 a = texture2D(tA, uv).rgb; if (mixK > 0.001) a = mix(a, texture2D(tB, uv).rgb, mixK); return a; }
void main(){
  vec3 c;
  if (length(blurV) + radial > 0.0008) {
    c = vec3(0.0); float ws = 0.0;
    for (int i = 0; i < 40; i++) {
      float f = float(i) / 39.0 - 0.5, w = 1.0 - abs(f) * 0.9;
      c += comp(vUv + blurV * f + (vUv - 0.5) * radial * f) * w; ws += w;
    }
    c /= ws;
  } else c = comp(vUv);
  c = mix(c, dipCol, dipK);
  vec2 q = (vUv - 0.5) * vec2(1.0, 1.7778);
  c *= 1.0 - vig * smoothstep(0.45, 1.25, length(q));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c += (h12(floor(gl_FragCoord.xy * 0.5) + seed * 17.31) - 0.5) * grain * (1.0 - 0.7 * l);
  c += (h12(gl_FragCoord.xy + seed) - 0.5) / 255.0;
  if (hudOn > 0.5) { vec4 hd = texture2D(tHud, vUv); c = mix(c, hd.rgb, hd.a); }
  if (capOn > 0.5 && vUv.x >= capRect.x && vUv.x <= capRect.z && vUv.y >= capRect.y && vUv.y <= capRect.w) {
    vec4 k = texture2D(tCap, vec2((vUv.x - capRect.x) / (capRect.z - capRect.x), (vUv.y - capRect.y) / (capRect.w - capRect.y)));
    c = mix(c, k.rgb, k.a);
  }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

// grade presets (§3)
export const GRADES = {
  exterior: { exposure: 1.0, sat: 1.12, contrast: 1.2 },
  interior: { exposure: 1.0, sat: 1.05, contrast: 1.08 },
  night: { exposure: 1.0, sat: 1.15, contrast: 1.1 },
  hall: { exposure: 1.0, sat: 1.12, contrast: 1.12 },
};
/** Ink outlines over the 3D world (world.ink overrides, false for none): strength, width in pixels, fade distance in m. */
export const INK = { k: 0.85, width: 1.6, far: 90, color: '#1d1b22' };
/** The finishing look over every frame: vignette (corner darkening) and film grain (amplitude in 0..1). */
export const FINISH_LOOK = { vignette: 0.22, grain: 0.035 };

const _fv = new THREE.Vector3(), _fw = new THREE.Vector3(), _fd = new THREE.Vector3();
/**
 * Focus distance (m) for a world's depth of field. world.focus: 'auto' = the card whose head is biggest on screen (the
 * subject), a number (m), [x, y, z], a THREE.Vector3, an Object3D or a card, or a function (t) → any of those.
 */
export function focusDistance(world, t) {
  const cam = world.camera; cam.getWorldPosition(_fv); cam.getWorldDirection(_fd);
  let f = typeof world.focus === 'function' ? world.focus(t) : world.focus;
  const along = (p) => Math.max(0.3, _fw.copy(p).sub(_fv).dot(_fd));           // depth along the view, as the depth buffer sees it
  if (typeof f === 'number') return f;
  if (Array.isArray(f)) return along(_fw.set(...f).clone());
  if (f?.isVector3) return along(f);
  if (f?.headCenter) return along(f.headCenter(new THREE.Vector3()));
  if (f?.isObject3D) return along(f.getWorldPosition(new THREE.Vector3()));
  let best = null, bestSize = 0;
  for (const c of world.cards) {
    if (!c.group.visible) continue;
    const h = c.headCenter(new THREE.Vector3()), d = h.clone().sub(_fv).dot(_fd);
    if (d < 0.3) continue;
    const p = h.clone().project(cam);
    if (Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05) continue;
    const size = c.headRadius() / d;
    if (size > bestSize) { bestSize = size; best = d; }
  }
  return best ?? 25;
}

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
  const depthTexture = new THREE.DepthTexture(W, H, THREE.FloatType);
  const rtScene = new THREE.WebGLRenderTarget(W, H, { ...rtOpts, samples: msaa, depthBuffer: true, depthTexture });
  rtScene.resolveDepthBuffer = true;
  const rtAccum = new THREE.WebGLRenderTarget(W, H, { ...rtOpts, depthBuffer: false });
  const rtDof = new THREE.WebGLRenderTarget(W, H, { ...rtOpts, depthBuffer: false });
  const hw = W / 2, hh = H / 2, qw = W / 4, qh = H / 4;
  const rtA = new THREE.WebGLRenderTarget(hw, hh, { ...rtOpts, depthBuffer: false });
  const rtA2 = new THREE.WebGLRenderTarget(hw, hh, { ...rtOpts, depthBuffer: false });
  const rtB = new THREE.WebGLRenderTarget(qw, qh, { ...rtOpts, depthBuffer: false });
  const rtB2 = new THREE.WebGLRenderTarget(qw, qh, { ...rtOpts, depthBuffer: false });
  const rtHalfDof = new THREE.WebGLRenderTarget(hw, hh, { ...rtOpts, depthBuffer: false });
  const rtG = [0, 1].map(() => new THREE.WebGLRenderTarget(W, H, { ...rtOpts, depthBuffer: false }));   // graded worlds A and B
  const rtOut = present ? null : new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, colorSpace: THREE.NoColorSpace });
  const outBuf = present ? null : new Uint8Array(W * H * 4);

  const fsScene = new THREE.Scene(), fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); fsQuad.frustumCulled = false; fsScene.add(fsQuad);
  const fsPass = (mat, target, clear = true) => { fsQuad.material = mat; renderer.setRenderTarget(target); renderer.autoClear = clear; renderer.render(fsScene, fsCam); renderer.autoClear = true; };

  const accumMat = passMat(ACCUM, { t: { value: null }, w: { value: 1 }, tDepth: { value: depthTexture }, inkK: { value: 0 }, px: { value: new THREE.Vector2(1 / W, 1 / H) }, near: { value: 0.1 }, far: { value: 1500 }, inkCol: { value: new THREE.Color('#1d1b22') }, inkW: { value: 1.5 }, inkFar: { value: 90 } }, {
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, transparent: true });
  const preMat = passMat(PRE, { t: { value: null }, px: { value: new THREE.Vector2(1 / W, 1 / H) }, thr: { value: 0.9 }, allThr: { value: 1 }, allK: { value: 0 }, expo: { value: 1 } });
  const blurMat = passMat(BLUR9, { t: { value: null }, dir: { value: new THREE.Vector2() } });
  const copyMat = passMat(COPY, { t: { value: null } });
  const cocU = () => ({ tDepth: { value: depthTexture }, near: { value: 0.1 }, far: { value: 1500 }, focus: { value: 10 }, aperture: { value: 36 }, maxCoc: { value: 22 } });
  const gatherMat = passMat(DOF_GATHER, { tSrc: { value: null }, px: { value: new THREE.Vector2(1 / W, 1 / H) }, ...cocU() });
  const dofMixMat = passMat(DOF_MIX, { tSrc: { value: null }, tBlur: { value: rtHalfDof.texture }, ...cocU() });
  const cap = captionLayer({ font: captionFont });
  // the HUD: a full-frame 2D layer over the picture, under the caption (a clock, headlines, counters, an end card)
  const hudCanvas = document.createElement('canvas'); hudCanvas.width = W; hudCanvas.height = H;
  const hudCtx = hudCanvas.getContext('2d');
  const hudTex = new THREE.CanvasTexture(hudCanvas); hudTex.colorSpace = THREE.NoColorSpace; hudTex.generateMipmaps = false; hudTex.minFilter = THREE.LinearFilter;
  const gradeMat = passMat(GRADE, {
    tSrc: { value: null }, tB1: { value: rtA.texture }, tB2: { value: rtB.texture },
    sat: { value: 1.12 }, contrast: { value: 1.2 }, bloomK: { value: 0.9 },
    toneMappingExposure: { value: 1 }, mode: { value: 0 }, expo: { value: 1 }, gMul: { value: new THREE.Vector3(1, 1, 1) }, gAdd: { value: new THREE.Vector3() } });
  const finishMat = passMat(FINISH, {
    tA: { value: rtG[0].texture }, tB: { value: rtG[1].texture }, tCap: { value: cap.texture }, tHud: { value: hudTex }, hudOn: { value: 0 }, mixK: { value: 0 }, blurV: { value: new THREE.Vector2() }, radial: { value: 0 },
    dipCol: { value: new THREE.Vector3(1, 1, 1) }, dipK: { value: 0 }, vig: { value: FINISH_LOOK.vignette }, grain: { value: FINISH_LOOK.grain }, seed: { value: 0 },
    capRect: { value: cap.rect }, capOn: { value: 0 } });

  function blur2(src, a, b, w, h, spread) {
    blurMat.uniforms.t.value = src.texture; blurMat.uniforms.dir.value.set(spread / w, 0); fsPass(blurMat, b);
    blurMat.uniforms.t.value = b.texture; blurMat.uniforms.dir.value.set(0, spread / h); fsPass(blurMat, a);
  }

  /** One world at time t, through draw → depth of field → glow → grade, into rtG[slot]. */
  function drawWorld(world, t, N, slot) {
    let src;
    renderer.shadowMap.autoUpdate = false;
    const dofOn = !!(world.dof && world.dof.aperture > 0);
    // ink outlines (world.ink, default on: { k, width px, far m }): drawn per sub-frame from that sub-frame's depth
    const ink = world.ink === false ? null : { ...INK, ...(world.ink || {}) };
    const au = accumMat.uniforms;
    au.inkK.value = ink ? ink.k : 0;
    if (ink) { au.inkW.value = ink.width; au.inkFar.value = ink.far; au.inkCol.value.set(ink.color); au.near.value = world.camera.near; au.far.value = world.camera.far; }
    if (N === 1 && !ink) {
      world.update(t); renderer.shadowMap.needsUpdate = true;
      rtScene.resolveDepthBuffer = dofOn;                 // depth is read back only for depth of field
      renderer.setRenderTarget(rtScene); renderer.clear(); renderer.render(world.scene, world.camera);
      src = rtScene;
    } else {
      renderer.setRenderTarget(rtAccum); renderer.clear();
      accumMat.uniforms.w.value = 1 / N;
      for (let k = 0; k < N; k++) {
        world.update(t + (k / N) * SHUTTER);
        renderer.shadowMap.needsUpdate = k === 0;       // the sun barely moves inside one shutter: shadows drawn once per frame
        rtScene.resolveDepthBuffer = !!ink || (dofOn && k === N - 1);   // ink reads every sub-frame's depth; depth of field the last
        renderer.setRenderTarget(rtScene); renderer.clear(); renderer.render(world.scene, world.camera);
        accumMat.uniforms.t.value = rtScene.texture; fsPass(accumMat, rtAccum, false);   // autoClear off: keep the running sum
      }
      src = rtAccum;
    }
    // depth of field from the last sub-frame's depth
    const dof = world.dof;
    if (dofOn) {
      const cam = world.camera, f = Math.max(0.3, focusDistance(world, t));
      for (const m of [gatherMat, dofMixMat]) {
        const u = m.uniforms; u.near.value = cam.near; u.far.value = cam.far; u.focus.value = f; u.aperture.value = dof.aperture; u.maxCoc.value = dof.max ?? 22;
      }
      gatherMat.uniforms.tSrc.value = src.texture; fsPass(gatherMat, rtHalfDof);
      dofMixMat.uniforms.tSrc.value = src.texture; fsPass(dofMixMat, rtDof);
      src = rtDof;
    }
    // glow: emissive-only (alpha mask), half then quarter resolution
    const lit = look() === 'lit', lg = LIT.grades[world.grade] || LIT.grades.exterior;
    preMat.uniforms.allK.value = lit ? lg.bloomK / 0.9 : 0; preMat.uniforms.allThr.value = lg.bloomThr; preMat.uniforms.expo.value = Math.pow(2, lg.ev);
    preMat.uniforms.t.value = src.texture; fsPass(preMat, rtA);
    blur2(rtA, rtA, rtA2, hw, hh, 1.0);
    copyMat.uniforms.t.value = rtA.texture; fsPass(copyMat, rtB);
    blur2(rtB, rtB, rtB2, qw, qh, 1.5);
    // grade
    const g = GRADES[world.grade] || GRADES.exterior;
    gradeMat.uniforms.tSrc.value = src.texture;
    gradeMat.uniforms.sat.value = g.sat; gradeMat.uniforms.contrast.value = g.contrast; gradeMat.uniforms.toneMappingExposure.value = g.exposure;
    gradeMat.uniforms.mode.value = lit ? 1 : 0;
    if (lit) {
      gradeMat.uniforms.sat.value = lg.sat; gradeMat.uniforms.contrast.value = lg.contrast; gradeMat.uniforms.expo.value = Math.pow(2, lg.ev);
      gradeMat.uniforms.gMul.value.set(...(lg.mul || [1, 1, 1])); gradeMat.uniforms.gAdd.value.set(...(lg.add || [0, 0, 0]));
    }
    fsPass(gradeMat, rtG[slot]);
  }

  let last = { calls: 0, triangles: 0 };
  /**
   * Render one frame of `world` at time t (seconds). `mix` (transitions, set by film()): { world, t, k } a second world
   * blended in at weight k, plus `blur` [x, y] (a directional blur, uv units), `radial` (zoom blur), `dip` { color, k }.
   * Returns { pixels, ms, calls, triangles, subframes } (pixels null when presenting).
   */
  function renderFrame(world, t, { blur = 'standard', read = !present, mix = null, hud = null } = {}) {
    const N = BLUR[blur] ?? 1;
    renderer.info.reset();
    const t0 = performance.now();
    drawWorld(world, t, N, 0);
    const sceneCalls = renderer.info.render.calls, sceneTris = renderer.info.render.triangles;
    const fu = finishMat.uniforms;
    fu.mixK.value = 0; fu.blurV.value.set(0, 0); fu.radial.value = 0; fu.dipK.value = 0;
    if (mix) {
      if (mix.world && mix.k > 0.001) { drawWorld(mix.world, mix.t, N, 1); fu.mixK.value = mix.k; }
      if (mix.blur) fu.blurV.value.set(mix.blur[0], mix.blur[1]);
      fu.radial.value = mix.radial || 0;
      if (mix.dip) { fu.dipCol.value.set(...mix.dip.color); fu.dipK.value = mix.dip.k; }
    }
    fu.vig.value = world.finish?.vignette ?? FINISH_LOOK.vignette; fu.grain.value = world.finish?.grain ?? FINISH_LOOK.grain;
    fu.seed.value = (t * 37.17) % 97;
    const text = world.caption(t) || '';
    fu.capOn.value = cap.set(text, world.captionPop || {}) ? 1 : 0;
    fu.hudOn.value = 0;
    if (hud) { hudCtx.setTransform(1, 0, 0, 1, 0, 0); hudCtx.clearRect(0, 0, W, H); if (hud(hudCtx)) { hudTex.needsUpdate = true; fu.hudOn.value = 1; } }
    fsPass(finishMat, rtOut);                                    // rtOut null = the canvas itself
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
 *  'no-person' no head anywhere in the frame (every shot needs a person: auditShots reports it once per shot);
 *  'text-cut'  a sign or poster (userData.readable) partly outside the frame, so its words are cut;
 *  'text-in-band' a sign's words under the caption band.
 * Returns [{ name, issue, head: { top, bottom, left, right } }] (fractions of the frame).
 */
const _ray = new THREE.Raycaster();
function covered(world, card, point) {
  const cam = world.camera, o = cam.getWorldPosition(new THREE.Vector3()), dir = point.clone().sub(o), dist = dir.length();
  _ray.set(o, dir.normalize()); _ray.near = 0.05; _ray.far = dist - 0.08; _ray.camera = cam;
  for (const hit of _ray.intersectObject(world.scene, true)) {
    const m = hit.object, mat = Array.isArray(m.material) ? m.material[0] : m.material;
    if (!m.visible || m.isSprite || m.isLine || m.isPoints || m.userData.seeThrough || m.name === 'card-shadow' || (mat && (mat.transparent || mat.visible === false || mat.colorWrite === false))) continue;   // seeThrough: chain link, bubbles; card-shadow: the invisible shadow caster
    let own = false; for (let p = m; p; p = p.parent) if (p === card.group) { own = true; break; }
    if (own) continue;
    return m.name || m.parent?.name || 'something';
  }
  return null;
}
/**
 * Does this person's flat card pass through something solid (a table, a wall, a prop)? Rays run across the figure's
 * body, in the card's own plane as drawn this frame, at hip, waist, chest and shoulder height, both ways; the first solid
 * thing they cross is returned. A person must never go through anything.
 */
function clips(world, card) {
  card.group.updateMatrixWorld(true);
  const m = card.pivot ? card.pivot.matrixWorld : card.group.matrixWorld, a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  for (const h of [0.35, 0.6, 0.85, 1.1]) {
    for (const [x0, x1] of [[-0.3, 0.3], [0.3, -0.3]]) {
      a.set(x0, h, 0).applyMatrix4(m); b.set(x1, h, 0).applyMatrix4(m); d.copy(b).sub(a); const len = d.length();
      _ray.set(a, d.normalize()); _ray.near = 0; _ray.far = len;
      for (const hit of _ray.intersectObject(world.scene, true)) {
        const o = hit.object, mat = Array.isArray(o.material) ? o.material[0] : o.material;
        if (!o.visible || o.isSprite || o.isLine || o.isPoints || o.isInstancedMesh || o.userData.seeThrough || o.name === 'card-shadow' || o.name === 'fist' || (mat && (mat.transparent || mat.visible === false || mat.colorWrite === false))) continue;
        let card2 = false; for (let p = o; p; p = p.parent) if (p === card.group || world.cards.some((k) => k.group === p)) { card2 = true; break; }
        if (card2) continue;
        let named = o; while (named && !named.name && named.parent) named = named.parent;
        return named?.name || 'something';
      }
    }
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
    // a face under the caption band (tiny far figures, under 3.5 % of the frame height, are not faces anyone reads)
    if (head.bottom - head.top >= 0.035 && head.bottom > 0.64 && head.top < 0.77 && head.right > 0.15 && head.left < 0.85) out.push({ name: c.name, issue: 'in-band', head });
    const by = toScreen(c.group.position.clone().add(new THREE.Vector3(0, 0.9, 0)), cam);
    // the face must be clear; the chest too, unless the card stands above the ground (seated in a cab, behind the dash)
    // or the shot set `card.behind = true` (deliberately half behind a counter or a hood)
    const face = covered(world, c, hc);
    const chest = !face && !c.behind && c.group.position.y < 0.05 && by.front && by.y < 1 && by.x > 0 && by.x < 1 ? covered(world, c, c.group.position.clone().add(new THREE.Vector3(0, 0.9, 0))) : null;
    if (face) out.push({ name: c.name, issue: 'hidden', head, detail: `behind ${face}` });
    else if (chest) out.push({ name: c.name, issue: 'body-hidden', head, detail: `behind ${chest}` });
    const through = clips(world, c);
    if (through) out.push({ name: c.name, issue: 'clips', head, detail: `through ${through}` });
  }
  // text on screen (makePoster boards, anything with userData.readable): whole inside the frame, clear of the caption band
  const box = new THREE.Box3(), corners = Array.from({ length: 8 }, () => new THREE.Vector3());
  world.scene.traverse((o) => {
    if (!o.userData.readable || !o.visible) return;
    for (let p = o; p; p = p.parent) if (!p.visible) return;
    box.setFromObject(o);
    let i = 0; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners[i++].set(x, y, z);
    const pts = corners.map((c) => toScreen(c.clone(), cam));
    if (pts.some((q) => !q.front)) return;
    const x0 = Math.min(...pts.map((q) => q.x)), x1 = Math.max(...pts.map((q) => q.x)), y0 = Math.min(...pts.map((q) => q.y)), y1 = Math.max(...pts.map((q) => q.y));
    if (x1 < 0 || x0 > 1 || y1 < 0 || y0 > 1 || (x1 - x0) * (y1 - y0) < 0.004) return;     // off screen or too small to matter
    const name = String(o.userData.readable).slice(0, 24);
    if (x0 < -0.01 || x1 > 1.01 || y0 < -0.01 || y1 > 1.01) out.push({ name, issue: 'text-cut', head: { top: y0, bottom: y1, left: x0, right: x1 } });
    else if (y1 > 0.66 && y0 < 0.75 && x1 > 0.2 && x0 < 0.8) out.push({ name, issue: 'text-in-band', head: { top: y0, bottom: y1, left: x0, right: x1 } });
  });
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
