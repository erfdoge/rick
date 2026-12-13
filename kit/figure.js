// Detailed figures: the 'detailed' card style (cfg.style = 'detailed'). Same skeleton as the cutout style (card.js: the
// head, the arm and leg joints, so poses, hands and held props line up), drawn with clothes: sleeves and trousers with
// cuffs and hems, hands with thumbs and fingers, shoes with soles, ears, hairstyles, skin tones, eyes with irises and
// lids, costume details (lapels, ties, pockets, seams, buttons, sashes, medals, hoods, shawls) and soft painted shading.
// All coordinates are in the cutout's 512 × 1024 layout; the canvas is drawn at a higher resolution by scaling.
//
// Look (cfg) fields for the detailed style:
//   skin (colour), hair: 'short' | 'slick' | 'curly' | 'long' | 'bun' | 'ponytail' | 'buzz' | 'bald' | 'braid',
//   hairColor, eyes: 'normal' | 'snake', eyeColor, brows (colour), beard: 'mustache' | 'beard' | 'stubble', glasses: 'round' | 'square',
//   age: 'old' (lines), outfit: 'suit' | 'hoodie' | 'coat' | 'uniform' | 'turtleneck' | 'raincoat' | 'shawl' | 'overalls' | 'shirt' | 'sweater' | 'dress',
//   body (main garment colour), shirt, tie, legs (trousers colour), shoes, pattern: ['pinstripe' | 'plaid' | 'stripes'],
//   hat: 'crown' | 'tophat' | 'cap' | 'hardhat' | 'helmet' | 'peaked' | 'straw' | 'hood', hatColor,
//   extras: ['sash', 'medals', 'stethoscope', 'pens', 'pocketSquare', 'badge', 'scarf', 'lanyard'], sash: [colours]
import { PALETTE } from './palette.js';

const INK = '#1d1b22';
const SKINS = { white: '#f8f5ee', light: '#f6d7c3', fair: '#f2c9a8', tan: '#d9a77c', brown: '#a8714a', deep: '#6e4529', olive: '#c99c6e' };
const HEAD = '#f8f5ee';            // the house style: white round heads, no ears, no nose; the face does the acting
export const SKIN = SKINS;

function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function shade(hex, k) {             // k < 0 darker, > 0 lighter
  const [r, g, b] = hexToRgb(hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex);
  const f = (c) => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
const ink = (ctx, w, col = INK) => { ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); };
const fill = (ctx, col) => { ctx.fillStyle = col; ctx.fill(); };

/** A tapered tube along a quadratic curve S → (bend E) → H, w0 wide at S and w1 at H: a sleeve or a trouser leg. */
function tube(ctx, S, E, H, w0, w1) {
  const C = [2 * E[0] - (S[0] + H[0]) / 2, 2 * E[1] - (S[1] + H[1]) / 2];
  const N = 18, left = [], right = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, mt = 1 - t;
    const x = mt * mt * S[0] + 2 * mt * t * C[0] + t * t * H[0], y = mt * mt * S[1] + 2 * mt * t * C[1] + t * t * H[1];
    const dx = 2 * mt * (C[0] - S[0]) + 2 * t * (H[0] - C[0]), dy = 2 * mt * (C[1] - S[1]) + 2 * t * (H[1] - C[1]);
    const l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, w = (w0 + (w1 - w0) * t) / 2;
    left.push([x + nx * w, y + ny * w]); right.push([x - nx * w, y - ny * w]);
  }
  ctx.beginPath(); ctx.moveTo(...left[0]);
  for (const p of left.slice(1)) ctx.lineTo(...p);
  for (const p of right.reverse()) ctx.lineTo(...p);
  ctx.closePath();
  return { C, dirEnd: (() => { const dx = H[0] - C[0], dy = H[1] - C[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; })() };
}

// ---------------------------------------------------------------- garments
const SLEEVE = { suit: 'body', hoodie: 'body', coat: '#f4f6f8', uniform: 'body', turtleneck: 'body', raincoat: 'body', shawl: 'body', overalls: 'shirt', shirt: 'body', sweater: 'body', dress: 'body' };
function sleeveColour(cfg) { const s = SLEEVE[cfg.outfit || 'suit']; return s === 'body' ? cfg.body : s === 'shirt' ? (cfg.shirt || '#f3efe6') : s; }

function torsoPath(ctx, SK, inflate = 0, long = 0) {
  // a soft capsule: rounded shoulders, near-straight sides, a flat rounded hem (the house silhouette)
  const { CX, BODY_TOP: T, BODY_BOT: B } = SK, i = inflate, hw = 104 + i, bot = B + 16 + long + i;
  ctx.beginPath();
  ctx.moveTo(CX, T - 6 - i);
  ctx.bezierCurveTo(CX + 46, T - 6 - i, CX + hw, T + 14, CX + hw, T + 70);
  ctx.bezierCurveTo(CX + hw + 2, T + 150, CX + hw + 4, bot - 60, CX + hw + 4, bot - 18);
  ctx.quadraticCurveTo(CX + hw + 4, bot, CX + hw - 14, bot);
  ctx.lineTo(CX - hw + 14, bot);
  ctx.quadraticCurveTo(CX - hw - 4, bot, CX - hw - 4, bot - 18);
  ctx.bezierCurveTo(CX - hw - 4, bot - 60, CX - hw - 2, T + 150, CX - hw, T + 70);
  ctx.bezierCurveTo(CX - hw, T + 14, CX - 46, T - 6 - i, CX, T - 6 - i);
  ctx.closePath();
}

function patternFill(ctx, SK, cfg, base) {
  const p = cfg.pattern || [], { CX, BODY_TOP: T, BODY_BOT: B } = SK;
  if (p.includes('pinstripe')) { ctx.strokeStyle = shade(base, 0.28); ctx.lineWidth = 2; for (let x = CX - 100; x < CX + 100; x += 16) { ctx.beginPath(); ctx.moveTo(x, T - 10); ctx.lineTo(x, B + 30); ctx.stroke(); } }
  if (p.includes('stripes')) { ctx.fillStyle = shade(base, 0.3); for (let y = T + 30; y < B + 20; y += 38) ctx.fillRect(CX - 110, y, 220, 14); }
  if (p.includes('plaid')) {
    ctx.fillStyle = shade(base, -0.18); for (let x = CX - 110; x < CX + 110; x += 34) ctx.fillRect(x, T - 10, 12, B - T + 40);
    ctx.globalAlpha = 0.6; for (let y = T; y < B + 30; y += 34) ctx.fillRect(CX - 110, y, 220, 12); ctx.globalAlpha = 1;
    ctx.strokeStyle = shade(base, 0.35); ctx.lineWidth = 1.5; for (let x = CX - 104; x < CX + 110; x += 34) { ctx.beginPath(); ctx.moveTo(x, T - 10); ctx.lineTo(x, B + 30); ctx.stroke(); }
  }
}

function drawTorso(ctx, SK, cfg, back = false) {
  const { CX, BODY_TOP: T, BODY_BOT: B } = SK, o = cfg.outfit || 'suit', base = cfg.body || '#4a5a8a';
  // garments run past the hips (the house silhouette is a long capsule; legs show below)
  const long = o === 'coat' || o === 'dress' || o === 'shawl' ? 150 : o === 'raincoat' ? 110 : o === 'overalls' ? 40 : 70;
  // ink silhouette, then the garment
  torsoPath(ctx, SK, 7, long); fill(ctx, INK);
  torsoPath(ctx, SK, 0, long); fill(ctx, base);
  ctx.save(); torsoPath(ctx, SK, 0, long); ctx.clip();
  patternFill(ctx, SK, cfg, base);
  // soft painted shading: a darker flank and a lit chest, so the garment reads as cloth over a body
  let g = ctx.createLinearGradient(CX - 100, 0, CX + 100, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = g; ctx.fillRect(CX - 120, T - 20, 240, B - T + 140);
  if (back) {
    // seen from behind: no buttons, pockets or ties; a hood, a collar or a neckline, the back seam, the sash
    if (o === 'hoodie' || o === 'raincoat') { ctx.beginPath(); ctx.moveTo(CX - 78, T + 2); ctx.quadraticCurveTo(CX - 84, T + 104, CX, T + 112); ctx.quadraticCurveTo(CX + 84, T + 104, CX + 78, T + 2); ctx.closePath(); fill(ctx, shade(base, -0.1)); ink(ctx, 3);
      ctx.beginPath(); ctx.moveTo(CX - 52, T + 4); ctx.quadraticCurveTo(CX, T + 70, CX + 52, T + 4); ink(ctx, 2.5, shade(base, -0.3)); }
    else if (o === 'suit' || o === 'coat' || o === 'uniform') { ctx.beginPath(); ctx.moveTo(CX - 70, T - 2); ctx.quadraticCurveTo(CX, T + 34, CX + 70, T - 2); ctx.lineTo(CX + 58, T - 10); ctx.quadraticCurveTo(CX, T + 16, CX - 58, T - 10); ctx.closePath(); fill(ctx, shade(base, -0.14)); ink(ctx, 2.5);
      ctx.beginPath(); ctx.moveTo(CX, T + 40); ctx.lineTo(CX, B + long - 6); ink(ctx, 2, shade(base, -0.35)); }
    else { ctx.beginPath(); ctx.moveTo(CX - 34, T - 2); ctx.quadraticCurveTo(CX, T + 10, CX + 34, T - 2); ink(ctx, 3); }
    if ((cfg.extras || []).includes('sash')) { const cols = cfg.sash || ['#c8102e', '#ffffff', '#1f3a93']; ctx.save(); ctx.translate(CX, T + 120); ctx.rotate(0.72); cols.forEach((c, k) => { ctx.fillStyle = c; ctx.fillRect(-160, -27 + k * 18, 320, 18); }); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(-160, -27, 320, cols.length * 18); ctx.restore(); }
    ctx.restore(); torsoPath(ctx, SK, 0, long); ink(ctx, 5);
    return;
  }
  const shirt = cfg.shirt || '#f3efe6';
  if (o === 'suit' || o === 'coat' || o === 'uniform') {
    // shirt V and collar points
    ctx.beginPath(); ctx.moveTo(CX - 42, T - 4); ctx.lineTo(CX, T + 120); ctx.lineTo(CX + 42, T - 4); ctx.closePath(); fill(ctx, o === 'uniform' ? shade(base, -0.1) : shirt);
    if (o !== 'uniform') {
      ctx.beginPath(); ctx.moveTo(CX - 40, T - 2); ctx.lineTo(CX - 6, T + 30); ctx.lineTo(CX - 26, T + 40); ctx.closePath(); fill(ctx, shirt); ink(ctx, 3);
      ctx.beginPath(); ctx.moveTo(CX + 40, T - 2); ctx.lineTo(CX + 6, T + 30); ctx.lineTo(CX + 26, T + 40); ctx.closePath(); fill(ctx, shirt); ink(ctx, 3);
      if (cfg.tie) {
        ctx.beginPath(); ctx.moveTo(CX - 10, T + 26); ctx.lineTo(CX + 10, T + 26); ctx.lineTo(CX + 7, T + 42); ctx.lineTo(CX - 7, T + 42); ctx.closePath(); fill(ctx, shade(cfg.tie, -0.15)); ink(ctx, 2.5);
        ctx.beginPath(); ctx.moveTo(CX - 7, T + 42); ctx.lineTo(CX + 7, T + 42); ctx.lineTo(CX + 15, T + 128); ctx.lineTo(CX, T + 146); ctx.lineTo(CX - 15, T + 128); ctx.closePath(); fill(ctx, cfg.tie); ink(ctx, 2.5);
        ctx.strokeStyle = shade(cfg.tie, 0.25); ctx.lineWidth = 2; for (let y = T + 56; y < T + 130; y += 18) { ctx.beginPath(); ctx.moveTo(CX - 9, y); ctx.lineTo(CX + 9, y - 8); ctx.stroke(); }
      }
    }
    // lapels
    const lap = o === 'coat' ? shade(base, -0.06) : shade(base, -0.12);
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(CX + s * 44, T - 6); ctx.lineTo(CX + s * 8, T + 124); ctx.lineTo(CX + s * 24, T + 70); ctx.lineTo(CX + s * 52, T + 52); ctx.lineTo(CX + s * 40, T + 34); ctx.closePath(); fill(ctx, lap); ink(ctx, 3);
    }
    // front edge, buttons, pockets
    ctx.beginPath(); ctx.moveTo(CX, T + 120); ctx.lineTo(CX + 2, B + 18 + long); ink(ctx, 3);
    for (let k = 0; k < (o === 'uniform' ? 5 : 2); k++) { const y = T + 150 + k * (o === 'uniform' ? 34 : 46); ctx.beginPath(); ctx.arc(CX + 12, y, 6, 0, Math.PI * 2); fill(ctx, o === 'uniform' ? '#d8b24a' : shade(base, -0.35)); ink(ctx, 2); }
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(CX + s * 30, B - 28 + long * 0.6); ctx.lineTo(CX + s * 66, B - 30 + long * 0.6); ink(ctx, 3); }
    if (o !== 'uniform') { ctx.beginPath(); ctx.moveTo(CX - 66, T + 92); ctx.lineTo(CX - 36, T + 92); ink(ctx, 2.5); }
  } else if (o === 'hoodie' || o === 'raincoat') {
    // the hood lying round the neck, drawstrings, a kangaroo pocket (hoodie) or toggles (raincoat), ribbed hem
    ctx.beginPath(); ctx.ellipse(CX, T + 6, 62, 26, 0, 0, Math.PI * 2); fill(ctx, shade(base, -0.18)); ink(ctx, 3);
    ctx.beginPath(); ctx.ellipse(CX, T + 2, 40, 14, 0, 0, Math.PI * 2); fill(ctx, shade(base, -0.4));
    if (o === 'hoodie') {
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(CX + s * 14, T + 18); ctx.quadraticCurveTo(CX + s * 20, T + 60, CX + s * 12, T + 96); ink(ctx, 3, '#f2f2f2'); ctx.beginPath(); ctx.arc(CX + s * 12, T + 98, 4, 0, Math.PI * 2); fill(ctx, '#dcdcdc'); }
      ctx.beginPath(); ctx.moveTo(CX - 66, B + long - 10); ctx.lineTo(CX - 48, T + 170); ctx.lineTo(CX + 48, T + 170); ctx.lineTo(CX + 66, B + long - 10); ink(ctx, 3);
      ctx.fillStyle = shade(base, -0.12); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(CX, T + 20); ctx.lineTo(CX, B + 18 + long); ink(ctx, 3);
      for (let k = 0; k < 4; k++) { const y = T + 60 + k * 52; ctx.beginPath(); ctx.roundRect(CX - 14, y - 4, 22, 8, 4); fill(ctx, '#7a4b2a'); ink(ctx, 1.5); }
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(CX + s * 30 - (s < 0 ? 40 : 0), B + long - 60, 40, 34, 4); ink(ctx, 3); ctx.beginPath(); ctx.moveTo(CX + s * 30 - (s < 0 ? 42 : -2), B + long - 60); ctx.lineTo(CX + s * 30 + (s < 0 ? 2 : 42), B + long - 60); ink(ctx, 4); }
    }
    ctx.fillStyle = shade(base, -0.15); ctx.fillRect(CX - 120, B + 2 + long, 240, 18);
  } else if (o === 'turtleneck' || o === 'sweater') {
    ctx.beginPath(); ctx.roundRect(CX - 44, T - 16, 88, 34, 14); fill(ctx, shade(base, -0.1)); ink(ctx, 3);
    ctx.strokeStyle = shade(base, 0.14); ctx.lineWidth = 2; for (let x = CX - 38; x < CX + 40; x += 10) { ctx.beginPath(); ctx.moveTo(x, T - 12); ctx.lineTo(x, T + 14); ctx.stroke(); }
    ctx.fillStyle = shade(base, -0.12); ctx.fillRect(CX - 120, B + 2 + long, 240, 16);
  } else if (o === 'overalls') {
    ctx.fillStyle = cfg.bib || '#3b5f9e';
    ctx.beginPath(); ctx.roundRect(CX - 56, T + 80, 112, B - T, 10); ctx.fill(); ink(ctx, 3);
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(CX + s * 50, T + 86); ctx.lineTo(CX + s * 70, T + 4); ctx.lineWidth = 16; ctx.strokeStyle = cfg.bib || '#3b5f9e'; ctx.stroke(); ctx.beginPath(); ctx.arc(CX + s * 48, T + 92, 6, 0, Math.PI * 2); fill(ctx, '#d8b24a'); }
    ctx.beginPath(); ctx.roundRect(CX - 26, T + 110, 52, 40, 6); ink(ctx, 2.5);
  } else if (o === 'shawl') {
    // a woven shawl over the shoulders: geometric bands and a fringe
    const sc = cfg.shawl || '#9b3b2e';
    ctx.beginPath(); ctx.moveTo(CX - 96, T + 40); ctx.quadraticCurveTo(CX, T - 30, CX + 96, T + 40); ctx.lineTo(CX + 70, T + 170); ctx.quadraticCurveTo(CX, T + 130, CX - 70, T + 170); ctx.closePath(); fill(ctx, sc); ink(ctx, 3);
    ctx.save(); ctx.clip();
    const bands = cfg.shawlBands || ['#e8c35a', '#1f5f6b', '#f2ead8'];
    for (let k = 0; k < 3; k++) { const y = T + 70 + k * 26; ctx.fillStyle = bands[k % bands.length]; ctx.fillRect(CX - 110, y, 220, 10);
      ctx.fillStyle = bands[(k + 1) % bands.length]; for (let x = CX - 110; x < CX + 110; x += 22) { ctx.beginPath(); ctx.moveTo(x, y + 10); ctx.lineTo(x + 11, y + 20); ctx.lineTo(x + 22, y + 10); ctx.closePath(); ctx.fill(); } }
    ctx.restore();
    ctx.strokeStyle = sc; ctx.lineWidth = 3; for (let x = CX - 68; x <= CX + 68; x += 8) { const y = T + 170 - Math.abs(x - CX) * 0.3 - 40 * (1 - Math.abs(x - CX) / 70) * 0; ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 14); ctx.stroke(); }
  } else if (o === 'dress' || o === 'shirt') {
    ctx.beginPath(); ctx.moveTo(CX - 30, T - 2); ctx.quadraticCurveTo(CX, T + 26, CX + 30, T - 2); ink(ctx, 3);
    if (o === 'shirt') { ctx.beginPath(); ctx.moveTo(CX, T + 24); ctx.lineTo(CX, B + 10); ink(ctx, 2.5); for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(CX + 6, T + 50 + k * 44, 4, 0, Math.PI * 2); fill(ctx, '#f2f2f2'); } }
  }
  // hi-vis bands, extras
  const x = cfg.extras || [];
  if (x.includes('sash')) {
    const cols = cfg.sash || ['#c8102e', '#ffffff', '#1f3a93'];
    ctx.save(); ctx.translate(CX, T + 120); ctx.rotate(-0.72);
    cols.forEach((c, k) => { ctx.fillStyle = c; ctx.fillRect(-160, -27 + k * 18, 320, 18); });
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(-160, -27, 320, cols.length * 18);
    ctx.restore();
    ctx.beginPath(); ctx.arc(CX - 52, T + 182, 13, 0, Math.PI * 2); fill(ctx, '#e7c04a'); ink(ctx, 3);   // the rosette
  }
  if (x.includes('medals')) {
    const rib = ['#c8102e', '#f2d14a', '#1f5fb0', '#2c8a4a', '#f2f2f2', '#7a2e8e'];
    for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) { ctx.fillStyle = rib[(r * 3 + k) % 6]; ctx.fillRect(CX - 76 + k * 18, T + 74 + r * 13, 17, 11); }
    ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.strokeRect(CX - 76, T + 74, 54, 24);
    for (const k of [0, 1]) { ctx.beginPath(); ctx.moveTo(CX - 66 + k * 26, T + 100); ctx.lineTo(CX - 66 + k * 26, T + 116); ink(ctx, 5, '#c8102e'); ctx.beginPath(); ctx.arc(CX - 66 + k * 26, T + 124, 9, 0, Math.PI * 2); fill(ctx, '#e7c04a'); ink(ctx, 2); }
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(CX + s * 64 - 22, T + 14, 44, 16, 6); fill(ctx, shade(base, -0.15)); ink(ctx, 2); }
  }
  if (x.includes('pens')) { for (const [dx, c] of [[-60, '#1f3a93'], [-52, '#c8102e']]) { ctx.beginPath(); ctx.moveTo(CX + dx, T + 82); ctx.lineTo(CX + dx, T + 104); ink(ctx, 4, c); } ctx.beginPath(); ctx.moveTo(CX - 70, T + 92); ctx.lineTo(CX - 40, T + 92); ink(ctx, 2.5); }
  if (x.includes('pocketSquare')) { ctx.beginPath(); ctx.moveTo(CX - 66, T + 92); ctx.lineTo(CX - 60, T + 80); ctx.lineTo(CX - 52, T + 88); ctx.lineTo(CX - 44, T + 80); ctx.lineTo(CX - 38, T + 92); ctx.closePath(); fill(ctx, cfg.pocket || '#f2f2f2'); ink(ctx, 2); }
  if (x.includes('badge')) { ctx.beginPath(); ctx.roundRect(CX + 34, T + 84, 36, 24, 4); fill(ctx, '#f2f2f2'); ink(ctx, 2); ctx.fillStyle = '#1f5fb0'; ctx.fillRect(CX + 38, T + 88, 28, 6); }
  if (x.includes('lanyard')) { ctx.beginPath(); ctx.moveTo(CX - 28, T + 4); ctx.lineTo(CX, T + 110); ctx.lineTo(CX + 28, T + 4); ink(ctx, 5, cfg.lanyard || '#1f5fb0'); ctx.beginPath(); ctx.roundRect(CX - 16, T + 110, 32, 42, 4); fill(ctx, '#f8f8f8'); ink(ctx, 2); }
  ctx.restore();
  if (x.includes('stethoscope')) {
    ctx.beginPath(); ctx.moveTo(CX - 40, T + 6); ctx.quadraticCurveTo(CX - 52, T + 110, CX - 12, T + 130); ctx.moveTo(CX + 40, T + 6); ctx.quadraticCurveTo(CX + 48, T + 80, CX + 22, T + 120); ink(ctx, 5, '#2b2f38');
    ctx.beginPath(); ctx.arc(CX + 20, T + 126, 11, 0, Math.PI * 2); fill(ctx, '#c9ced8'); ink(ctx, 3);
  }
  if (x.includes('scarf')) { ctx.beginPath(); ctx.ellipse(CX, T + 8, 64, 22, 0, 0, Math.PI * 2); fill(ctx, cfg.scarf || '#c8102e'); ink(ctx, 3); ctx.beginPath(); ctx.roundRect(CX + 20, T + 16, 26, 90, 6); fill(ctx, cfg.scarf || '#c8102e'); ink(ctx, 3); }
  // re-ink the silhouette
  torsoPath(ctx, SK, 0, long); ink(ctx, 5);
}

// ---------------------------------------------------------------- limbs
function drawLeg(ctx, SK, cfg, [hip, knee, foot, d]) {
  const trousers = cfg.legs || shade(cfg.body || '#444444', -0.35);
  tube(ctx, hip, knee, foot, 52, 44); fill(ctx, trousers); ink(ctx, 5);
  // a crease and the hem
  ctx.beginPath(); ctx.moveTo(knee[0] + 4, knee[1] - 40); ctx.lineTo((knee[0] + foot[0]) / 2 + 2, (knee[1] + foot[1]) / 2); ink(ctx, 2, shade(trousers, -0.3));
  // shoe: a rounded shoe with a sole and a lace line, toe pointing d
  const shoe = cfg.shoes || '#2b2629';
  ctx.save(); ctx.translate(foot[0] + d * 10, foot[1] + 2);
  ctx.scale(0.8, 0.8);
  ctx.beginPath(); ctx.moveTo(-d * 24, -18); ctx.quadraticCurveTo(-d * 28, 8, -d * 18, 12); ctx.lineTo(d * 36, 12); ctx.quadraticCurveTo(d * 46, 10, d * 42, -2); ctx.quadraticCurveTo(d * 30, -16, d * 4, -20); ctx.closePath();
  fill(ctx, shoe); ink(ctx, 4);
  ctx.beginPath(); ctx.moveTo(-d * 22, 8); ctx.lineTo(d * 40, 8); ink(ctx, 4, shade(shoe, 0.35));
  ctx.beginPath(); ctx.moveTo(d * 2, -16); ctx.lineTo(d * 14, -8); ink(ctx, 2, shade(shoe, 0.5));
  ctx.restore();
}

function drawHand(ctx, cfg, at, dir, kind) {
  const skin = cfg.skin || HEAD, [x, y] = at, [dx, dy] = dir;
  const nx = -dy, ny = dx;
  ctx.save(); ctx.translate(x, y);
  if (kind === 'open') {
    for (let i = 0; i < 4; i++) {
      const a = Math.atan2(dy, dx) + (i - 1.5) * 0.32, len = 34 - Math.abs(i - 1.5) * 4;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len); ink(ctx, 15, INK); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len); ink(ctx, 9, skin);
    }
    const ta = Math.atan2(dy, dx) - 1.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(ta) * 26, Math.sin(ta) * 26); ink(ctx, 15, INK); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(ta) * 26, Math.sin(ta) * 26); ink(ctx, 9, skin);
  }
  ctx.beginPath(); ctx.ellipse(dx * 5, dy * 5, 15, 13, Math.atan2(dy, dx), 0, Math.PI * 2); fill(ctx, skin); ink(ctx, 4);
  if (kind === 'point') {
    ctx.beginPath(); ctx.moveTo(dx * 14, dy * 14); ctx.lineTo(dx * 46, dy * 46); ink(ctx, 14, INK); ctx.beginPath(); ctx.moveTo(dx * 14, dy * 14); ctx.lineTo(dx * 46, dy * 46); ink(ctx, 8, skin);
  } else if (kind === 'thumb') {
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, -40); ink(ctx, 15, INK); ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, -40); ink(ctx, 9, skin);
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(dx * 4 + nx * (i * 7 - 7), dy * 4 + ny * (i * 7 - 7)); ctx.lineTo(dx * 14 + nx * (i * 7 - 7), dy * 14 + ny * (i * 7 - 7)); ink(ctx, 1.5, shade(skin, -0.35)); }
  } else if (kind !== 'open') {
    // a closed hand: knuckle lines and a thumb on the near side
    ctx.beginPath(); ctx.moveTo(dx * 10 + nx * 8, dy * 10 + ny * 8); ctx.quadraticCurveTo(dx * 2 + nx * 16, dy * 2 + ny * 16, -dx * 6 + nx * 10, -dy * 6 + ny * 10); ink(ctx, 2.5, shade(skin, -0.35));
    for (let i = 0; i < 3; i++) { const o = (i - 1) * 6; ctx.beginPath(); ctx.moveTo(dx * 16 + nx * o, dy * 16 + ny * o); ctx.lineTo(dx * 21 + nx * o, dy * 21 + ny * o); ink(ctx, 1.5, shade(skin, -0.35)); }
  }
  ctx.restore();
}

function drawArm(ctx, SK, cfg, [S0, E, H], kind) {
  const col = sleeveColour(cfg), side = S0[0] < SK.CX ? -1 : 1;
  const S = [SK.CX + side * 92, SK.BODY_TOP + 52];      // the shoulder on the capsule's edge
  const t = tube(ctx, S, E, H, 44, 32); fill(ctx, col);
  ctx.save(); ctx.clip();
  const g = ctx.createLinearGradient(S[0] - 40, 0, S[0] + 40, 0); g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = g; ctx.fillRect(Math.min(S[0], E[0], H[0]) - 60, Math.min(S[1], E[1], H[1]) - 60, 400, 400);
  ctx.restore();
  tube(ctx, S, E, H, 44, 32); ink(ctx, 5);
  // the cuff: a band across the wrist (a shirt cuff under a jacket)
  const [dx, dy] = t.dirEnd, nx = -dy, ny = dx, cx = H[0] - dx * 10, cy = H[1] - dy * 10;
  const o = cfg.outfit || 'suit', cuff = o === 'suit' || o === 'uniform' ? (cfg.shirt || '#f3efe6') : shade(col, -0.18);
  ctx.beginPath(); ctx.moveTo(cx + nx * 15, cy + ny * 15); ctx.lineTo(cx - nx * 15, cy - ny * 15); ctx.lineTo(cx - nx * 14 + dx * 9, cy - ny * 14 + dy * 9); ctx.lineTo(cx + nx * 14 + dx * 9, cy + ny * 14 + dy * 9); ctx.closePath(); fill(ctx, cuff); ink(ctx, 3);
  drawHand(ctx, cfg, [H[0] + dx * 8, H[1] + dy * 8], [dx, dy], kind);
}

// ---------------------------------------------------------------- head
function drawEars(ctx, SK, cfg) {
  const { CX, CY, R } = SK, skin = cfg.skin || SKINS.fair;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(CX + s * R * 0.96, CY + R * 0.08, R * 0.13, R * 0.19, s * 0.15, 0, Math.PI * 2); fill(ctx, skin); ink(ctx, 6);
    ctx.beginPath(); ctx.ellipse(CX + s * R * 0.98, CY + R * 0.09, R * 0.06, R * 0.11, s * 0.15, 0, Math.PI * 2); ink(ctx, 3, shade(skin, -0.3));
  }
}
function hairBack(ctx, SK, cfg) {
  const { CX, CY, R } = SK, hc = cfg.hairColor || INK, h = cfg.hair;
  if (h === 'long') { ctx.beginPath(); ctx.moveTo(CX - R * 1.02, CY - R * 0.2); ctx.quadraticCurveTo(CX - R * 1.18, CY + R * 1.2, CX - R * 0.7, CY + R * 1.6); ctx.lineTo(CX + R * 0.7, CY + R * 1.6); ctx.quadraticCurveTo(CX + R * 1.18, CY + R * 1.2, CX + R * 1.02, CY - R * 0.2); ctx.closePath(); fill(ctx, hc); ink(ctx, 6);
    ctx.strokeStyle = shade(hc, 0.2); ctx.lineWidth = 3; for (let k = -3; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(CX + k * R * 0.28, CY + R * 0.9); ctx.quadraticCurveTo(CX + k * R * 0.3, CY + R * 1.3, CX + k * R * 0.24, CY + R * 1.55); ctx.stroke(); } }
  if (h === 'braid') { ctx.beginPath(); ctx.roundRect(CX + R * 0.62, CY + R * 0.2, R * 0.3, R * 1.4, R * 0.14); fill(ctx, hc); ink(ctx, 5); for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(CX + R * 0.62, CY + R * (0.35 + k * 0.26)); ctx.lineTo(CX + R * 0.92, CY + R * (0.45 + k * 0.26)); ink(ctx, 3); } }
  if (h === 'ponytail') { ctx.beginPath(); ctx.ellipse(CX + R * 0.95, CY - R * 0.1, R * 0.26, R * 0.52, -0.4, 0, Math.PI * 2); fill(ctx, hc); ink(ctx, 6); }
  if (h === 'bun') { ctx.beginPath(); ctx.arc(CX, CY - R * 1.04, R * 0.26, 0, Math.PI * 2); fill(ctx, hc); ink(ctx, 6); ctx.beginPath(); ctx.moveTo(CX - R * 0.18, CY - R * 0.86); ctx.lineTo(CX + R * 0.18, CY - R * 0.86); ink(ctx, 8, cfg.hairBand || '#c8102e'); }
}
function hairFront(ctx, SK, cfg) {
  const { CX, CY, R, headPath } = SK, hc = cfg.hairColor || INK, h = cfg.hair || 'none';
  if (h === 'none') return;
  const gloss = shade(hc === INK ? '#4a4652' : hc, 0.35);
  ctx.save(); headPath(ctx); ctx.clip();
  if (h === 'bald') { for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(CX + s * R * 0.98, CY - R * 0.05, R * 0.16, R * 0.28, 0, 0, Math.PI * 2); fill(ctx, hc); } ctx.restore(); return; }
  ctx.beginPath();
  if (h === 'slick') {
    // a side parting swept over in one glossy wave
    ctx.moveTo(CX - R * 1.1, CY - R * 0.2); ctx.quadraticCurveTo(CX - R * 0.95, CY - R * 0.62, CX - R * 0.42, CY - R * 0.6);
    ctx.bezierCurveTo(CX - R * 0.1, CY - R * 0.76, CX + R * 0.45, CY - R * 0.5, CX + R * 1.1, CY - R * 0.36);
  } else if (h === 'curly') {
    ctx.moveTo(CX - R * 1.1, CY - R * 0.25);
    for (let k = 0; k <= 9; k++) { const x = CX - R * 0.95 + k * R * 0.21; ctx.quadraticCurveTo(x - R * 0.1, CY - R * 0.38, x, CY - R * 0.58 - (k % 2) * R * 0.06); }
    ctx.lineTo(CX + R * 1.1, CY - R * 0.25);
  } else if (h === 'buzz') {
    ctx.moveTo(CX - R * 1.1, CY - R * 0.4); ctx.quadraticCurveTo(CX, CY - R * 0.78, CX + R * 1.1, CY - R * 0.4);
  } else if (h === 'long') {
    ctx.moveTo(CX - R * 1.1, CY + R * 0.3); ctx.quadraticCurveTo(CX - R * 0.85, CY - R * 0.5, CX - R * 0.05, CY - R * 0.66); ctx.quadraticCurveTo(CX + R * 0.85, CY - R * 0.5, CX + R * 1.1, CY + R * 0.3);
  } else {
    // short, bun, ponytail, braid: a neat cap with a soft fringe of three locks
    ctx.moveTo(CX - R * 1.1, CY - R * 0.22); ctx.quadraticCurveTo(CX - R * 0.92, CY - R * 0.56, CX - R * 0.6, CY - R * 0.6);
    ctx.quadraticCurveTo(CX - R * 0.45, CY - R * 0.48, CX - R * 0.3, CY - R * 0.62); ctx.quadraticCurveTo(CX - R * 0.1, CY - R * 0.5, CX + R * 0.08, CY - R * 0.64);
    ctx.quadraticCurveTo(CX + R * 0.3, CY - R * 0.54, CX + R * 0.5, CY - R * 0.62); ctx.quadraticCurveTo(CX + R * 0.9, CY - R * 0.56, CX + R * 1.1, CY - R * 0.22);
  }
  ctx.lineTo(CX + R * 1.1, CY - R * 1.2); ctx.lineTo(CX - R * 1.1, CY - R * 1.2); ctx.closePath(); fill(ctx, hc);
  // two soft gloss strokes following the skull
  ctx.beginPath(); ctx.arc(CX - R * 0.1, CY + R * 0.1, R * 0.92, Math.PI * 1.28, Math.PI * 1.44); ink(ctx, 6, gloss);
  ctx.beginPath(); ctx.arc(CX - R * 0.1, CY + R * 0.1, R * 0.82, Math.PI * 1.33, Math.PI * 1.4); ink(ctx, 4, gloss);
  if (h === 'slick') { ctx.beginPath(); ctx.moveTo(CX - R * 0.42, CY - R * 0.62); ctx.quadraticCurveTo(CX - R * 0.5, CY - R * 0.9, CX - R * 0.38, CY - R * 1.05); ink(ctx, 3, shade(hc === INK ? '#2a2830' : hc, -0.3)); }
  ctx.restore();
  if (h === 'curly') { for (let k = 0; k < 9; k++) { const a = Math.PI * (1.1 + (k / 8) * 0.8); ctx.beginPath(); ctx.arc(CX + Math.cos(a) * R * 0.97, CY + Math.sin(a) * R * 0.97, 22, 0, Math.PI * 2); fill(ctx, hc); ink(ctx, 4); } }
}
function drawEyes(ctx, SK, cfg, type, ex, ey, turn) {
  const { R } = SK, dx = R * 0.3, w = R * 0.1, hgt = R * 0.14, lidTilt = cfg.lidTilt ?? 0;
  for (const s of [-1, 1]) {
    const x = ex + s * dx + turn * w * 0.3;
    if (cfg.eyes === 'snake' && type !== 'closed' && type !== 'arc') {
      // a venom-green almond with a slit pupil (the glow is added in 3D by the card)
      const W = w * 1.6, Hh = hgt * 1.05;
      ctx.beginPath(); ctx.moveTo(x - W * 1.2, ey + (s > 0 ? -4 : 4) * 0); ctx.quadraticCurveTo(x, ey - Hh * 1.3, x + W * 1.2, ey); ctx.quadraticCurveTo(x, ey + Hh * 1.05, x - W * 1.2, ey); ctx.closePath();
      const g = ctx.createRadialGradient(x, ey, 2, x, ey, W * 1.2); g.addColorStop(0, '#fff6b0'); g.addColorStop(0.45, '#ffd21a'); g.addColorStop(1, '#c87a00');
      ctx.fillStyle = g; ctx.fill(); ink(ctx, 6);
      // the slit: a thin vertical pupil, pointed at both ends
      const px = x + turn * 4; ctx.beginPath(); ctx.moveTo(px, ey - Hh * 0.58); ctx.quadraticCurveTo(px + W * 0.22, ey, px, ey + Hh * 0.52); ctx.quadraticCurveTo(px - W * 0.22, ey, px, ey - Hh * 0.58); fill(ctx, '#0b0c08');
      ctx.beginPath(); ctx.arc(x - W * 0.5, ey - Hh * 0.3, W * 0.12, 0, Math.PI * 2); fill(ctx, 'rgba(255,255,255,0.85)');
      continue;
    }
    if (type === 'arc') { ctx.beginPath(); ctx.arc(x, ey + hgt * 0.7, w * 1.35, Math.PI * 1.15, Math.PI * 1.85); ink(ctx, 9); continue; }
    if (type === 'closed') { ctx.beginPath(); ctx.arc(x, ey - hgt * 0.4, w * 1.2, Math.PI * 0.15, Math.PI * 0.85); ink(ctx, 8); continue; }
    if (type === 'wide') {
      ctx.beginPath(); ctx.ellipse(x, ey, w * 1.55, hgt * 1.3, 0, 0, Math.PI * 2); fill(ctx, '#ffffff'); ink(ctx, 6);
      ctx.beginPath(); ctx.arc(x + turn * w * 0.4, ey + 2, w * 0.42, 0, Math.PI * 2); fill(ctx, INK);
      continue;
    }
    // the plain eye: a solid black oval with a glint
    ctx.beginPath(); ctx.ellipse(x, ey, w, hgt, 0, 0, Math.PI * 2); fill(ctx, INK);
    ctx.beginPath(); ctx.arc(x - w * 0.35, ey - hgt * 0.4, w * 0.28, 0, Math.PI * 2); fill(ctx, '#ffffff');
    if (type === 'half') {
      // heavy, unimpressed lids: the top of the eye hidden under a straight, slightly tilted lid line
      const head = cfg.skin || HEAD, tilt = (lidTilt + 0.12) * s;
      ctx.save(); ctx.translate(x, ey); ctx.rotate(tilt);
      ctx.fillStyle = head; ctx.fillRect(-w * 2, -hgt * 2.2, w * 4, hgt * 2.1);
      ctx.beginPath(); ctx.moveTo(-w * 1.6, -hgt * 0.1); ctx.lineTo(w * 1.6, -hgt * 0.1); ink(ctx, 7);
      ctx.restore();
    }
  }
}
function drawBrows(ctx, SK, cfg, e, ex, ey) {
  const { R } = SK, [tilt, lift] = e.brow || [0, 0], col = cfg.brows || INK;
  for (const s of [-1, 1]) {
    const x = ex + s * R * 0.32, y = ey - R * 0.34 - lift * 1.2;
    ctx.save(); ctx.translate(x, y); ctx.rotate(s * tilt * 0.9);
    // a thick brush stroke, fatter toward the nose
    ctx.beginPath(); ctx.moveTo(-s * R * 0.2, 4); ctx.quadraticCurveTo(0, -16, s * R * 0.2, -2); ctx.quadraticCurveTo(s * R * 0.08, 4, -s * R * 0.2, 16); ctx.closePath();
    fill(ctx, col);
    ctx.restore();
  }
}
function drawMouth(ctx, SK, type, mx, my) {
  const { R } = SK, w = R * 0.3;
  const teeth = '#fbfbf6', tongue = PALETTE.tongue, mouth = '#4a1820';
  if (type === 'smirk') { ctx.beginPath(); ctx.moveTo(mx - w * 0.55, my + 2); ctx.quadraticCurveTo(mx + w * 0.05, my + 14, mx + w * 0.6, my - 10); ink(ctx, 7); return; }
  if (type === 'frown') { ctx.beginPath(); ctx.moveTo(mx - w * 0.6, my + 14); ctx.quadraticCurveTo(mx, my - 18, mx + w * 0.6, my + 14); ink(ctx, 8); return; }
  if (type === 'flat') { ctx.beginPath(); ctx.moveTo(mx - w * 0.45, my + 2); ctx.lineTo(mx + w * 0.45, my); ink(ctx, 7); return; }
  if (type === 'wobble') { ctx.beginPath(); ctx.moveTo(mx - w * 0.6, my); for (let k = 1; k <= 6; k++) ctx.lineTo(mx - w * 0.6 + k * w * 0.2, my + (k % 2 ? -6 : 6)); ink(ctx, 6); return; }
  if (type === 'o') { ctx.beginPath(); ctx.ellipse(mx, my + 4, w * 0.22, w * 0.3, 0, 0, Math.PI * 2); fill(ctx, mouth); ink(ctx, 5); return; }
  if (type === 'gritted') {
    const gw = w * 1.4, gh = w * 0.5; ctx.beginPath(); ctx.roundRect(mx - gw / 2, my - gh / 2, gw, gh, gh * 0.4); fill(ctx, teeth); ink(ctx, 6);
    ctx.beginPath(); ctx.moveTo(mx - gw / 2, my); ctx.lineTo(mx + gw / 2, my); for (let i = 1; i < 6; i++) { const x = mx - gw / 2 + (gw * i) / 6; ctx.moveTo(x, my - gh / 2); ctx.lineTo(x, my + gh / 2); } ink(ctx, 2.5); return;
  }
  // open mouths: grin (a wide toothy smile), shout, talk, bigGrin (the politician's): a dark interior with rows of teeth,
  // never a tongue blob (it read as a ring under the mouth)
  const shape = {
    grin: [w * 0.85, -8, w * 0.95], bigGrin: [w * 1.15, -14, w * 0.9], shout: [w * 0.7, -w * 0.2, w * 1.25], talk: [w * 0.5, -w * 0.05, w * 0.75],
  }[type] || [w * 0.5, -w * 0.05, w * 0.75];
  const [hw, top, depth] = shape;
  const mouthPath = () => { ctx.beginPath(); ctx.moveTo(mx - hw, my + top); ctx.quadraticCurveTo(mx, my + top + (type === 'shout' ? -w * 0.25 : 6), mx + hw, my + top);
    ctx.quadraticCurveTo(mx + hw * 0.8, my + depth, mx, my + depth + 2); ctx.quadraticCurveTo(mx - hw * 0.8, my + depth, mx - hw, my + top); ctx.closePath(); };
  mouthPath(); fill(ctx, '#2a1216');
  ctx.save(); ctx.clip();
  // upper teeth, and lower teeth on grins; a soft dark-red shade low in the mouth for depth (no outline)
  ctx.fillStyle = teeth; ctx.fillRect(mx - hw, my + top - 6, hw * 2, type === 'talk' ? 12 : type === 'shout' ? 18 : 22);
  if (type === 'bigGrin' || type === 'grin') { ctx.fillRect(mx - hw, my + depth - 14, hw * 2, 18); ctx.strokeStyle = '#cfcabd'; ctx.lineWidth = 2; for (let i = -5; i <= 5; i++) { ctx.beginPath(); ctx.moveTo(mx + i * hw * 0.19, my + top - 6); ctx.lineTo(mx + i * hw * 0.19, my + top + 16); ctx.moveTo(mx + i * hw * 0.19 + 4, my + depth - 14); ctx.lineTo(mx + i * hw * 0.19 + 4, my + depth + 4); ctx.stroke(); } }
  else { const g = ctx.createRadialGradient(mx, my + depth + 6, 2, mx, my + depth + 6, hw * 0.9); g.addColorStop(0, 'rgba(150,40,50,0.75)'); g.addColorStop(1, 'rgba(150,40,50,0)'); ctx.fillStyle = g; ctx.fillRect(mx - hw, my, hw * 2, depth + 10); }
  ctx.restore();
  mouthPath(); ink(ctx, 5);
}
function drawFacialHair(ctx, SK, cfg, fx) {
  const { CX, CY, R, headPath } = SK, hc = cfg.beardColor || INK;
  if (cfg.beard === 'mustache' || cfg.beard === 'walrus') {
    // a thick drooping mustache, the house's favourite
    ctx.beginPath(); ctx.moveTo(fx - R * 0.05, CY + R * 0.3);
    ctx.bezierCurveTo(fx - R * 0.2, CY + R * 0.24, fx - R * 0.36, CY + R * 0.34, fx - R * 0.34, CY + R * 0.62);
    ctx.quadraticCurveTo(fx - R * 0.26, CY + R * 0.44, fx, CY + R * 0.42);
    ctx.quadraticCurveTo(fx + R * 0.26, CY + R * 0.44, fx + R * 0.34, CY + R * 0.62);
    ctx.bezierCurveTo(fx + R * 0.36, CY + R * 0.34, fx + R * 0.2, CY + R * 0.24, fx + R * 0.05, CY + R * 0.3);
    ctx.closePath(); fill(ctx, hc);
  }
  if (cfg.beard === 'handlebar') { ctx.beginPath(); ctx.moveTo(fx, CY + R * 0.34); ctx.bezierCurveTo(fx - R * 0.2, CY + R * 0.26, fx - R * 0.32, CY + R * 0.46, fx - R * 0.4, CY + R * 0.26); ctx.moveTo(fx, CY + R * 0.34); ctx.bezierCurveTo(fx + R * 0.2, CY + R * 0.26, fx + R * 0.32, CY + R * 0.46, fx + R * 0.4, CY + R * 0.26); ink(ctx, 11, hc); }
  if (cfg.beard === 'beard') { ctx.save(); headPath(ctx); ctx.clip(); ctx.beginPath(); ctx.moveTo(CX - R * 1.1, CY + R * 0.15); ctx.quadraticCurveTo(CX - R * 0.6, CY + R * 0.5, fx - R * 0.3, CY + R * 0.44); ctx.quadraticCurveTo(fx, CY + R * 0.34, fx + R * 0.3, CY + R * 0.44); ctx.quadraticCurveTo(CX + R * 0.6, CY + R * 0.5, CX + R * 1.1, CY + R * 0.15); ctx.lineTo(CX + R * 1.1, CY + R * 1.2); ctx.lineTo(CX - R * 1.1, CY + R * 1.2); ctx.closePath(); fill(ctx, cfg.beardColor || '#7a7470'); ctx.restore(); }
}
/** Tears (laughing or crying) streaming from the outer eye corners, and a sweat drop for nerves. */
function drawDrops(ctx, SK, e, fx, ey) {
  const { R } = SK;
  if (e.tears) for (const s of [-1, 1]) {
    const x = fx + s * R * 0.46, y = ey + R * 0.04;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x + s * 10, y + 20, x + s * 16, y + 34, x + s * 8, y + 44); ctx.bezierCurveTo(x + s * 0, y + 50, x - s * 10, y + 40, x - s * 2, y + 26); ctx.closePath();
    fill(ctx, '#bfe8ff'); ink(ctx, 3.5);
    ctx.beginPath(); ctx.arc(x + s * 14, y + 62, 7, 0, Math.PI * 2); fill(ctx, '#bfe8ff'); ink(ctx, 3);
  }
  if (e.sweat) { const x = fx + R * 0.72, y = ey - R * 0.55; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 16, y + 26, x + 6, y + 36); ctx.quadraticCurveTo(x - 10, y + 36, x - 6, y + 20); ctx.closePath(); fill(ctx, '#bfe8ff'); ink(ctx, 3.5); }
}
function drawGlasses(ctx, SK, cfg, ex, ey) {
  const { R } = SK;
  for (const s of [-1, 1]) {
    const x = ex + s * R * 0.31;
    ctx.beginPath(); if (cfg.glasses === 'round') ctx.arc(x, ey, R * 0.2, 0, Math.PI * 2); else ctx.roundRect(x - R * 0.22, ey - R * 0.15, R * 0.44, R * 0.3, 8);
    ctx.fillStyle = 'rgba(200,230,255,0.18)'; ctx.fill(); ink(ctx, 5, cfg.glassesColor || INK);
  }
  ctx.beginPath(); ctx.moveTo(ex - R * 0.1, ey - 4); ctx.lineTo(ex + R * 0.1, ey - 4); ink(ctx, 4, cfg.glassesColor || INK);
}
function drawAge(ctx, SK, fx, ey) {
  const { R } = SK;
  for (const s of [-1, 1]) { const x = fx + s * R * 0.52; for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.moveTo(x, ey - 6 + k * 12); ctx.lineTo(x + s * 18, ey - 12 + k * 18); ink(ctx, 2, 'rgba(60,40,40,0.45)'); } }
  ctx.beginPath(); ctx.moveTo(fx - R * 0.2, ey - R * 0.55); ctx.lineTo(fx + R * 0.2, ey - R * 0.55); ink(ctx, 2, 'rgba(60,40,40,0.35)');
}

function drawHat(ctx, SK, cfg) {
  const { CX, CY, R, headPath } = SK, col = cfg.hatColor || '#2b2629', h = cfg.hat;
  if (!h) return;
  if (h === 'crown') {
    const base = CY - R * 0.62, top = CY - R * 1.22;
    ctx.beginPath(); ctx.moveTo(CX - R * 0.62, base); ctx.lineTo(CX - R * 0.7, top + 30); ctx.lineTo(CX - R * 0.42, top + 62); ctx.lineTo(CX - R * 0.22, top); ctx.lineTo(CX, top + 52); ctx.lineTo(CX + R * 0.22, top); ctx.lineTo(CX + R * 0.42, top + 62); ctx.lineTo(CX + R * 0.7, top + 30); ctx.lineTo(CX + R * 0.62, base); ctx.closePath();
    const g = ctx.createLinearGradient(0, top, 0, base); g.addColorStop(0, '#fff1a8'); g.addColorStop(0.5, '#f2c230'); g.addColorStop(1, '#b8801a');
    ctx.fillStyle = g; ctx.fill(); ink(ctx, 5);
    ctx.beginPath(); ctx.roundRect(CX - R * 0.66, base - 26, R * 1.32, 26, 6); fill(ctx, '#d9a325'); ink(ctx, 4);
    for (const [dx, c] of [[-0.4, '#c8102e'], [0, '#1f6fd0'], [0.4, '#2ca05a']]) { ctx.beginPath(); ctx.arc(CX + dx * R, base - 13, 8, 0, Math.PI * 2); fill(ctx, c); ink(ctx, 2); }
    for (const dx of [-0.22, 0.22]) { ctx.beginPath(); ctx.arc(CX + dx * R, top, 8, 0, Math.PI * 2); fill(ctx, '#fff6d0'); ink(ctx, 2); }
    return;
  }
  if (h === 'tophat') {
    // sits on the head: the brim rests on the skull a third of the way down, wider than the head; the crown rises above
    const brim = CY - R * 0.62, cw = R * 0.62;
    ctx.beginPath(); ctx.moveTo(CX - cw, brim); ctx.lineTo(CX - cw * 0.94, brim - R * 1.0); ctx.quadraticCurveTo(CX, brim - R * 1.06, CX + cw * 0.94, brim - R * 1.0); ctx.lineTo(CX + cw, brim); ctx.closePath(); fill(ctx, col); ink(ctx, 6);
    ctx.beginPath(); ctx.moveTo(CX - cw * 0.99, brim - 8); ctx.lineTo(CX - cw * 0.97, brim - 34); ctx.lineTo(CX + cw * 0.97, brim - 34); ctx.lineTo(CX + cw * 0.99, brim - 8); ctx.closePath(); fill(ctx, cfg.hatBand || '#c8a030'); ink(ctx, 3);
    ctx.beginPath(); ctx.moveTo(CX - cw * 0.6, brim - R * 0.92); ctx.lineTo(CX - cw * 0.66, brim - 44); ink(ctx, 7, 'rgba(255,255,255,0.22)');
    // the brim: an upturned ellipse wider than the head, its underside shadow on the forehead
    ctx.beginPath(); ctx.ellipse(CX, brim + 8, R * 1.0, R * 0.1, 0, 0, Math.PI); fill(ctx, 'rgba(0,0,0,0.18)');
    ctx.beginPath(); ctx.moveTo(CX - R * 1.18, brim - 10); ctx.quadraticCurveTo(CX - R * 1.12, brim + 14, CX - R * 0.8, brim + 10); ctx.lineTo(CX + R * 0.8, brim + 10); ctx.quadraticCurveTo(CX + R * 1.12, brim + 14, CX + R * 1.18, brim - 10); ctx.quadraticCurveTo(CX, brim - 20, CX - R * 1.18, brim - 10); ctx.closePath(); fill(ctx, col); ink(ctx, 5);
    return;
  }
  if (h === 'hood') {
    ctx.save(); ctx.beginPath(); ctx.ellipse(CX, CY - R * 0.05, R * 1.22, R * 1.18, 0, 0, Math.PI * 2); ctx.ellipse(CX, CY + R * 0.12, R * 0.86, R * 0.9, 0, 0, Math.PI * 2, true); fill(ctx, col); ink(ctx, 5); ctx.restore();
    return;
  }
  const line = h === 'cap' || h === 'peaked' ? CY - R * 0.42 : h === 'straw' ? CY - R * 0.5 : CY - R * 0.36;
  ctx.save(); headPath(ctx); ctx.clip();
  ctx.fillStyle = col; ctx.fillRect(0, 0, 1000, line);
  if (h === 'hardhat' || h === 'helmet') { ctx.beginPath(); ctx.moveTo(CX - R * 0.5, line); ctx.quadraticCurveTo(CX - R * 0.45, CY - R * 0.9, CX - R * 0.1, CY - R * 0.98); ink(ctx, 5, 'rgba(255,255,255,0.6)'); }
  if (h === 'helmet') { ctx.font = `900 ${Math.round(R * 0.24)}px sans-serif`; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.fillText(cfg.hatText ?? '', CX, line - R * 0.12); }
  if (h === 'straw') { ctx.strokeStyle = shade(col, -0.2); ctx.lineWidth = 2; for (let y = 0; y < line; y += 9) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1000, y); ctx.stroke(); } }
  ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 1000, line + 1); ctx.clip(); headPath(ctx); ink(ctx, 6); ctx.restore();
  if (h === 'cap' || h === 'peaked') {
    ctx.beginPath(); ctx.moveTo(CX - R * 0.92, line); ctx.lineTo(CX + R * 0.92, line); ink(ctx, 6);
    ctx.beginPath(); ctx.ellipse(CX + (h === 'cap' ? R * 0.6 : 0), line + 6, R * (h === 'cap' ? 0.5 : 0.8), R * 0.1, 0, 0, Math.PI * 2); fill(ctx, h === 'peaked' ? '#1d1b22' : col); ink(ctx, 5);
    if (h === 'peaked') { ctx.beginPath(); ctx.arc(CX, line - R * 0.22, 14, 0, Math.PI * 2); fill(ctx, '#e7c04a'); ink(ctx, 3); ctx.fillStyle = '#e7c04a'; ctx.fillRect(CX - R * 0.8, line - 8, R * 1.6, 6); }
  } else if (h === 'hardhat' || h === 'helmet') {
    ctx.beginPath(); ctx.ellipse(CX, line, R * 1.08, R * 0.1, 0, 0, Math.PI * 2); fill(ctx, col); ink(ctx, 5);
  } else if (h === 'straw') {
    ctx.beginPath(); ctx.ellipse(CX, line, R * 1.4, R * 0.16, 0, 0, Math.PI * 2); fill(ctx, col); ink(ctx, 5);
    ctx.fillStyle = cfg.hatBand || '#8a3b22'; ctx.fillRect(CX - R * 0.92, line - 18, R * 1.84, 14);
  }
}

/** The back of a figure (seen from behind: over-the-shoulder shots). Hair or hat over the whole head, no face. */
function drawBackHead(ctx, SK, cfg) {
  const { CX, CY, R, headPath } = SK;
  if (cfg.hair === 'bald' || cfg.hair === 'none') return;
  const hc = cfg.hairColor || INK, long = ['long', 'ponytail', 'braid'].includes(cfg.hair), nape = long ? CY + R * 1.3 : CY + R * (cfg.hair === 'bun' ? 0.88 : 0.84);
  ctx.save(); headPath(ctx); ctx.clip();
  // the hair covers the back of the head down to a soft nape line; the skin shows below it on short cuts
  ctx.beginPath(); ctx.moveTo(CX - R * 1.3, CY - R * 1.3); ctx.lineTo(CX + R * 1.3, CY - R * 1.3); ctx.lineTo(CX + R * 1.3, nape - R * 0.2);
  ctx.quadraticCurveTo(CX + R * 0.55, nape + R * 0.02, CX, nape); ctx.quadraticCurveTo(CX - R * 0.55, nape + R * 0.02, CX - R * 1.3, nape - R * 0.2); ctx.closePath(); fill(ctx, hc);
  // a soft sheen and a few fine strands fanning from the crown (no hard stripes)
  const g = ctx.createRadialGradient(CX - R * 0.32, CY - R * 0.5, R * 0.05, CX - R * 0.32, CY - R * 0.5, R * 0.8); g.addColorStop(0, 'rgba(255,255,255,0.2)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1000, 1000);
  ctx.globalAlpha = 0.45; ctx.strokeStyle = shade(hc, 0.22); ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(CX + k * R * 0.06, CY - R * 0.78); ctx.quadraticCurveTo(CX + k * R * 0.28, CY - R * 0.25, CX + k * R * 0.34, CY + R * 0.22); ctx.stroke(); }
  ctx.globalAlpha = 1;
  // the nape edge, inked lightly
  if (!long) { ctx.beginPath(); ctx.moveTo(CX - R * 1.1, nape - R * 0.17); ctx.quadraticCurveTo(CX - R * 0.55, nape + R * 0.02, CX, nape); ctx.quadraticCurveTo(CX + R * 0.55, nape + R * 0.02, CX + R * 1.1, nape - R * 0.17); ink(ctx, 2.5, shade(hc, -0.2)); }
  ctx.restore();
}

/**
 * Paint a detailed figure. SK: the card skeleton { CX, CY, R, BODY_TOP, BODY_BOT, ARMS, LEGS, EXPRESSIONS, headPath,
 * mirror }. pose, expr, marks as in drawCard; marks.back draws the figure from behind.
 */
export function drawFigure(ctx, SK, cfg, pose = 'stand', expr = 'neutral', marks = {}) {
  const { CX, CY, R, ARMS, LEGS, EXPRESSIONS, headPath, mirror } = SK;
  const e = EXPRESSIONS[expr] || EXPRESSIONS.neutral, turn = marks.back ? 0 : (marks.turn ?? cfg.turn ?? 0.3);
  const arm = ARMS[pose] || ARMS.stand, legs = LEGS[(arm.legs === 'sit' && marks.legs) || arm.legs || 'stand'];
  const stone = marks.stone;
  hairBack(ctx, SK, cfg);
  for (const s of [-1, 1]) drawLeg(ctx, SK, cfg, legs(s));
  drawTorso(ctx, SK, cfg, !!marks.back);
  const L = arm.L, Rr = arm.R || arm.L.map(mirror);
  const kind = (side) => (arm.finger && side === (arm.finger === 'L' ? 'L' : 'R') ? 'point' : arm.thumb && side === 'R' ? 'thumb' : arm.open === 'both' || (arm.open && side === 'R') ? 'open' : 'fist');
  drawArm(ctx, SK, cfg, L, kind('L'));
  drawArm(ctx, SK, cfg, Rr, kind('R'));
  // head: a clean white disc with a weighted ink rim
  headPath(ctx, (a) => 6 * (1 + 0.6 * Math.max(0, Math.cos(a - Math.PI / 4)))); fill(ctx, INK);
  headPath(ctx); fill(ctx, cfg.skin || HEAD);
  ctx.save(); headPath(ctx); ctx.clip();
  let g = ctx.createRadialGradient(CX - R * 0.3, CY - R * 0.35, R * 0.2, CX, CY, R * 1.15); g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(0.75, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(70,50,70,0.12)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1000, 1000);
  ctx.restore();
  if (marks.back) { drawBackHead(ctx, SK, cfg); headPath(ctx); ink(ctx, 6); drawHat(ctx, SK, cfg); finishStone(ctx, SK, stone); return; }
  const fx = CX + turn * R * 0.12, ey = CY + R * 0.02;
  if (e.cheeks || cfg.blush) { ctx.fillStyle = 'rgba(240,120,120,0.32)'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(fx + s * R * 0.5, CY + R * 0.32, R * 0.14, R * 0.08, 0, 0, Math.PI * 2); ctx.fill(); } }
  if (cfg.age === 'old') drawAge(ctx, SK, fx, ey);
  if (cfg.beard === 'beard' || cfg.beard === 'stubble') drawFacialHair(ctx, SK, cfg, fx);
  drawEyes(ctx, SK, cfg, e.eyes, fx, ey, turn);
  drawBrows(ctx, SK, cfg, e, fx, ey);
  drawMouth(ctx, SK, cfg.mouth && expr === 'neutral' ? cfg.mouth : e.mouth, fx + turn * R * 0.05, CY + R * 0.5);
  if (cfg.beard === 'mustache' || cfg.beard === 'walrus' || cfg.beard === 'handlebar') drawFacialHair(ctx, SK, cfg, fx);
  drawDrops(ctx, SK, e, fx, ey);
  if (cfg.glasses) drawGlasses(ctx, SK, cfg, fx, ey);
  if (e.dazed) { ctx.beginPath(); for (let i = 0; i < 40; i++) { const t = i / 39, an = t * Math.PI * 4, rr = 4 + t * 18; const x = CX + R * 0.88 + Math.cos(an) * rr, y = CY - R * 0.95 + Math.sin(an) * rr * 0.6; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ink(ctx, 4); }
  hairFront(ctx, SK, cfg);
  headPath(ctx); ink(ctx, 5);
  drawHat(ctx, SK, cfg);
  finishStone(ctx, SK, stone);
}

/** Turned to stone (marks.stone 0..1): grey, granular, cracked. Painted over the whole figure, keeping its outline. */
function finishStone(ctx, SK, k) {
  if (!k) return;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  // keep the figure's own outline: blend modes paint into transparent pixels, so the alpha is restored at the end
  const keep = document.createElement('canvas'); keep.width = W; keep.height = H; keep.getContext('2d').drawImage(ctx.canvas, 0, 0);
  ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = `rgba(128,128,128,${Math.min(1, k)})`; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = `rgba(150,146,140,${0.55 * k})`; ctx.fillRect(0, 0, W, H);
  // grain and cracks
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  ctx.fillStyle = `rgba(60,58,56,${0.25 * k})`; for (let i = 0; i < 900; i++) ctx.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 3, 2 + rnd() * 3);
  if (k > 0.5) {
    ctx.strokeStyle = `rgba(30,28,30,${(k - 0.5) * 1.6})`; ctx.lineWidth = 3 * W / 512;
    for (let c = 0; c < 7; c++) { let x = W * (0.2 + 0.6 * rnd()), y = H * (0.05 + 0.85 * rnd()); ctx.beginPath(); ctx.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (rnd() - 0.5) * W * 0.12; y += rnd() * H * 0.05; ctx.lineTo(x, y); } ctx.stroke(); }
  }
  ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(keep, 0, 0);
  ctx.restore();
}
