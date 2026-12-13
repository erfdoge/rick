// Code-painted textures (STYLE_SPEC §5): lightness only, at most 1024², shared. The palette gives the colour.
import * as THREE from 'three';

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Tileable value noise on a period×period lattice. */
export function valueNoise(period, seed = 1) {
  const r = rng(seed), g = new Float32Array(period * period).map(() => r());
  const at = (x, y) => g[((y % period + period) % period) * period + ((x % period + period) % period)];
  const s = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = s(x - xi), yf = s(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
}

const cache = new Map();
/** Make (or reuse) a CanvasTexture painted by draw(ctx, w, h). */
export function paintedTexture(key, w, h, draw, { repeat = true, srgb = true, aniso = 8 } = {}) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = aniso;
  cache.set(key, t);
  return t;
}

/** Fill a canvas from a per-pixel lightness function v(x, y) in 0..1. */
function fillLightness(ctx, w, h, v) {
  const img = ctx.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = Math.max(0, Math.min(255, Math.round(v(x, y) * 255))), i = (y * w + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = l; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

/** Sand: strong soft mottling (peach sand needs more lightness variation, gate 1) plus wavy ripple stripes. */
export function sandTexture() {
  return paintedTexture('sand', 1024, 1024, (ctx, w, h) => {
    const n1 = valueNoise(8, 11), n2 = valueNoise(32, 12), n3 = valueNoise(16, 13), n4 = valueNoise(4, 14);
    fillLightness(ctx, w, h, (x, y) => {
      const u = x / w, v = y / h;
      const mott = 0.45 * n1(u * 8, v * 8) + 0.25 * n2(u * 32, v * 32) + 0.15 * n3(u * 16, v * 16) + 0.15 * n4(u * 4, v * 4);
      const warp = 0.9 * n1(u * 8 + 3.3, v * 8 + 1.7);
      const rip = Math.sin((v * 22 + warp * 1.6) * Math.PI * 2);
      const ripple = Math.pow(Math.max(0, rip), 6);
      return 0.86 + 0.16 * (mott - 0.5) * 2 - 0.07 * ripple;
    });
  });
}

/** Tyre tracks: two tread bands across u (0..1), chevron treads along v. Alpha carries the mark; colour is white. */
export function trackTexture() {
  return paintedTexture('tracks', 128, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (const cx of [0.12, 0.88]) {
      const bw = 20, x0 = cx * w - bw / 2;
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(x0, 0, bw, h);
      ctx.fillStyle = 'rgba(255,255,255,1)';
      for (let y = 0; y < h; y += 16) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + bw / 2, y + 7); ctx.lineTo(x0 + bw, y); ctx.lineTo(x0 + bw, y + 5); ctx.lineTo(x0 + bw / 2, y + 12); ctx.lineTo(x0, y + 5); ctx.closePath(); ctx.fill(); }
    }
  });
}

/** Concrete slabs: per-slab tone, fine speckle, dark seams. 4×4 slabs per tile. */
export function concreteTexture() {
  return paintedTexture('concrete', 512, 512, (ctx, w, h) => {
    const n = valueNoise(64, 21), r = rng(22), tones = Array.from({ length: 16 }, () => 0.9 + r() * 0.08);
    fillLightness(ctx, w, h, (x, y) => {
      const sx = Math.floor(x / 128), sy = Math.floor(y / 128), lx = x % 128, ly = y % 128;
      const seam = Math.min(lx, ly, 127 - lx, 127 - ly) < 2 ? 0.55 : 1;
      return tones[sy * 4 + sx] * seam * (0.94 + 0.06 * n(x / 8, y / 8));
    });
  });
}

/** Wood planks running along u: seams between planks, grain streaks, a few knots. */
export function woodTexture() {
  return paintedTexture('wood', 512, 512, (ctx, w, h) => {
    const n = valueNoise(32, 31), r = rng(32), tones = Array.from({ length: 8 }, () => 0.84 + r() * 0.14);
    const knots = Array.from({ length: 6 }, () => [r() * w, r() * h, 6 + r() * 6]);
    fillLightness(ctx, w, h, (x, y) => {
      const p = Math.floor(y / 64), ly = y % 64;
      const seam = ly < 3 ? 0.5 : 1;
      const endSeam = ((x + p * 173) % 512) < 3 ? 0.55 : 1;
      const grain = 0.93 + 0.07 * Math.sin((y * 0.9 + n(x / 32, y / 6) * 9) * 1.3);
      let k = 1; for (const [kx, ky, kr] of knots) { const d = Math.hypot(x - kx, (y - ky) * 2); if (d < kr) k = 0.75; }
      return tones[p] * seam * endSeam * grain * k;
    });
  });
}

/** Square tiles with grout. 8×8 tiles per texture. */
export function tileTexture() {
  return paintedTexture('tile', 512, 512, (ctx, w, h) => {
    const r = rng(41), tones = Array.from({ length: 64 }, () => 0.9 + r() * 0.1);
    fillLightness(ctx, w, h, (x, y) => {
      const tx = Math.floor(x / 64), ty = Math.floor(y / 64), lx = x % 64, ly = y % 64;
      return Math.min(lx, ly, 63 - lx, 63 - ly) < 3 ? 0.6 : tones[ty * 8 + tx];
    });
  });
}

/** Wallpaper: vertical stripes with a small diamond motif. */
export function wallpaperTexture() {
  return paintedTexture('wallpaper', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgb(222,222,222)';
    for (let x = 0; x < w; x += 64) ctx.fillRect(x, 0, 20, h);
    ctx.fillStyle = 'rgb(236,236,236)';
    for (let y = 0; y < h; y += 64) for (let x = 42; x < w; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, y + 18); ctx.lineTo(x + 9, y + 32); ctx.lineTo(x, y + 46); ctx.lineTo(x - 9, y + 32); ctx.closePath(); ctx.fill();
    }
  });
}

/** Soft round puff with lighter upper-left, for smoke sprites (alpha in the texture). */
export function puffTexture() {
  return paintedTexture('puff', 256, 256, (ctx, w, h) => {
    const r = rng(51);
    for (let i = 0; i < 7; i++) {
      const x = w * (0.3 + r() * 0.4), y = h * (0.3 + r() * 0.4), rad = w * (0.16 + r() * 0.12);
      const g = ctx.createRadialGradient(x - rad * 0.3, y - rad * 0.3, rad * 0.1, x, y, rad);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.75, 'rgba(225,228,236,0.95)'); g.addColorStop(1, 'rgba(210,214,226,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
  }, { repeat: false });
}
