// Character cards (STYLE_SPEC §4): one flat card per character, drawn with Canvas2D into a 512×1024 texture
// per (character, pose, expression, marks), lit like a rounded object through a puffy normal map made from
// the card's own alpha, alpha-tested shadows, turning about Y only to face the camera.
import * as THREE from 'three';
import { contactShadow } from './geom.js';
import { PALETTE } from './palette.js';
import { LIT, litCardMaterial, look, shadeCard } from './light.js';
import { drawFigure } from './figure.js';
import { blendKeepAlpha } from './core.js';

export const CARD_W = 512, CARD_H = 1024, CARD_M = 1.75;          // texture px, card height in metres
const HEAD_D = 0.38 * CARD_H, R = HEAD_D / 2, CX = CARD_W / 2, CY = 40 + R;
const OUTLINE = 0.023 * HEAD_D;                                     // ≈ 9 px, heavier on the shadow side
const LIMB = 0.016 * HEAD_D;                                        // ≈ 6 px
const BODY_TOP = CY + R * 0.78, BODY_H = 0.72 * HEAD_D, BODY_BOT = BODY_TOP + BODY_H;
const FOOT_Y = 1008;
/** Seated poses (sit*) lower the whole figure by this much so the hips rest on a seat 0.42 m up (legs drawn to reach the floor). */
export const SIT_DROP = 0.205;
const SIT_PX = Math.round((SIT_DROP / CARD_M) * CARD_H);
const INK = PALETTE.ink;

// ---------------------------------------------------------------- shapes
function headRadius(a) { return R * (1 + 0.022 * Math.sin(3 * a + 0.7) + 0.013 * Math.sin(5 * a + 2.1) - 0.012 * Math.cos(2 * a)); }
function headPath(ctx, grow = () => 0, sx = 0, sy = 0) {
  ctx.beginPath();
  for (let i = 0; i <= 120; i++) {
    const a = (i / 120) * Math.PI * 2, r = headRadius(a) + grow(a);
    const x = CX + sx + Math.cos(a) * r, y = CY + sy + Math.sin(a) * r;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}
function bodyPath(ctx, inflate = 0) {
  const t = BODY_TOP, b = BODY_BOT, i = inflate;
  ctx.beginPath();
  ctx.moveTo(CX, t - i);
  ctx.bezierCurveTo(CX + 62 + i, t - i, CX + 82 + i, t + 90, CX + 104 + i, b - 110);
  ctx.bezierCurveTo(CX + 128 + i, b - 40, CX + 92 + i, b + i, CX, b + i);
  ctx.bezierCurveTo(CX - 92 - i, b + i, CX - 128 - i, b - 40, CX - 104 - i, b - 110);
  ctx.bezierCurveTo(CX - 82 - i, t + 90, CX - 62 - i, t - i, CX, t - i);
  ctx.closePath();
}
const stroke = (ctx, w, col = INK) => { ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); };

// rubber-hose limb through S, bowing through E (elbow/knee), to H
function hose(ctx, S, E, Hd) {
  const C = [2 * E[0] - (S[0] + Hd[0]) / 2, 2 * E[1] - (S[1] + Hd[1]) / 2];
  ctx.beginPath(); ctx.moveTo(...S); ctx.quadraticCurveTo(...C, ...Hd); stroke(ctx, LIMB);
}

// arm poses for the LEFT side of the card (screen left); the right side mirrors unless the pose overrides it
const ARMS = {
  stand: { L: [[CX - 74, BODY_TOP + 78], [CX - 134, BODY_TOP + 160], [CX - 112, BODY_TOP + 250]] },
  point: { L: [[CX - 74, BODY_TOP + 78], [CX - 134, BODY_TOP + 160], [CX - 112, BODY_TOP + 250]], R: [[CX + 74, BODY_TOP + 80], [CX + 160, BODY_TOP + 118], [CX + 236, BODY_TOP + 66]], finger: true },
  raise: { L: [[CX - 70, BODY_TOP + 64], [22, BODY_TOP + 6], [34, CY - 14]] },
  shrug: { L: [[CX - 74, BODY_TOP + 74], [CX - 180, BODY_TOP + 130], [CX - 222, BODY_TOP + 52]] },
  stunned: { L: [[CX - 74, BODY_TOP + 78], [CX - 168, BODY_TOP + 172], [CX - 214, BODY_TOP + 250]] },
  // fix round: both hands together in front of the chest (holding a prop: card.hold())
  hold: { L: [[CX - 74, BODY_TOP + 78], [CX - 138, BODY_TOP + 150], [CX - 34, BODY_TOP + 172]] },
  // fix round: one hand up holding something high (a roller, a glass), the other on the hip
  lift: { L: [[CX - 74, BODY_TOP + 78], [CX - 140, BODY_TOP + 150], [CX - 70, BODY_TOP + 176]], R: [[CX + 74, BODY_TOP + 70], [CX + 190, BODY_TOP + 60], [CX + 222, BODY_TOP - 30]] },
  // fix round: both arms reaching to screen right (pushing, painting a wall); pushL mirrors it
  push: { L: [[CX - 74, BODY_TOP + 80], [CX + 30, BODY_TOP + 168], [CX + 190, BODY_TOP + 118]], R: [[CX + 74, BODY_TOP + 80], [CX + 162, BODY_TOP + 134], [CX + 236, BODY_TOP + 88]] },
};
// fix round, part 3: acting poses with a verb (cheer, hips, run, walk, thumb, wave, lean, peek). `legs` picks a leg set.
Object.assign(ARMS, {
  cheer: { L: [[CX - 70, BODY_TOP + 64], [CX - 196, BODY_TOP + 10], [CX - 232, CY - 70]], R: [[CX + 70, BODY_TOP + 64], [CX + 200, BODY_TOP + 4], [CX + 236, CY - 80]], open: 'both' },
  hips: { L: [[CX - 74, BODY_TOP + 78], [CX - 176, BODY_TOP + 150], [CX - 100, BODY_TOP + 214]] },
  run: { L: [[CX - 74, BODY_TOP + 78], [CX - 160, BODY_TOP + 90], [CX - 196, BODY_TOP + 8]], R: [[CX + 74, BODY_TOP + 80], [CX + 120, BODY_TOP + 190], [CX + 200, BODY_TOP + 240]], legs: 'run' },
  walk: { L: [[CX - 74, BODY_TOP + 78], [CX - 140, BODY_TOP + 140], [CX - 150, BODY_TOP + 226]], R: [[CX + 74, BODY_TOP + 80], [CX + 112, BODY_TOP + 172], [CX + 172, BODY_TOP + 230]], legs: 'walk' },
  thumb: { L: [[CX - 74, BODY_TOP + 78], [CX - 134, BODY_TOP + 160], [CX - 112, BODY_TOP + 250]], R: [[CX + 74, BODY_TOP + 80], [CX + 196, BODY_TOP + 150], [CX + 226, BODY_TOP + 50]], thumb: true },
  wave: { L: [[CX - 74, BODY_TOP + 78], [CX - 134, BODY_TOP + 160], [CX - 112, BODY_TOP + 250]], R: [[CX + 70, BODY_TOP + 66], [CX + 214, BODY_TOP + 30], [CX + 232, CY - 30]], open: true },
  lean: { L: [[CX - 74, BODY_TOP + 78], [CX - 176, BODY_TOP + 150], [CX - 100, BODY_TOP + 214]], R: [[CX + 74, BODY_TOP + 80], [CX + 170, BODY_TOP + 150], [CX + 236, BODY_TOP + 196]], legs: 'cross' },
  peek: { L: [[CX - 74, BODY_TOP + 78], [CX - 40, BODY_TOP + 10], [CX - 96, CY + R * 0.5]], R: [[CX + 74, BODY_TOP + 78], [CX + 40, BODY_TOP + 10], [CX + 96, CY + R * 0.5]], legs: 'knees' },
});
const mirror = (p) => [CARD_W - p[0], p[1]];
// seated at a table: forearms resting on the tabletop in front (hands at ~0.85 m), legs bent; sitPoint / sitRaise for talking
Object.assign(ARMS, {
  sit: { L: [[CX - 74, BODY_TOP + 78], [CX - 128, BODY_TOP + 150], [CX - 58, BODY_TOP + 110]], legs: 'sit' },
  sitPoint: { L: [[CX - 74, BODY_TOP + 78], [CX - 128, BODY_TOP + 150], [CX - 58, BODY_TOP + 110]], R: [[CX + 74, BODY_TOP + 80], [CX + 160, BODY_TOP + 118], [CX + 236, BODY_TOP + 66]], finger: true, legs: 'sit' },
  sitRaise: { L: [[CX - 74, BODY_TOP + 78], [CX - 128, BODY_TOP + 150], [CX - 58, BODY_TOP + 110]], R: [[CX + 74, BODY_TOP + 78], [CX + 170, BODY_TOP + 120], [CX + 150, BODY_TOP + 30]], legs: 'sit' },
});
ARMS.pushL = { L: ARMS.push.R.map(mirror), R: ARMS.push.L.map(mirror) };
// standing at a table, hands resting on its top (about 0.79 m up); restPoint / restRaise for talking
ARMS.rest = { L: [[CX - 74, BODY_TOP + 78], [CX - 132, BODY_TOP + 168], [CX - 56, BODY_TOP + 176]] };
ARMS.restPoint = { L: ARMS.rest.L, R: ARMS.point.R, finger: true };
ARMS.restRaise = { L: ARMS.rest.L, R: [[CX + 74, BODY_TOP + 78], [CX + 170, BODY_TOP + 120], [CX + 150, BODY_TOP + 30]] };
ARMS.pointL = { L: ARMS.point.R.map(mirror), R: ARMS.point.L.map(mirror), finger: 'L' };   // pointing to screen left
ARMS.runL = { L: ARMS.run.R.map(mirror), R: ARMS.run.L.map(mirror), legs: 'runL' };
export const POSES = Object.keys(ARMS);
const toM = (h) => [+(((h[0] - CX) / CARD_W) * (CARD_M / 2)).toFixed(3), +(CARD_M * (1 - h[1] / CARD_H)).toFixed(3)];
/** Where each pose's prop hand is, in card metres from the card's foot centre ([x right, y up]). */
export const HANDS = Object.fromEntries(Object.entries(ARMS).map(([k, a]) => [k, toM((a.R || a.L.map(mirror))[2])]));
HANDS.hold = [0, +(CARD_M * (1 - (BODY_TOP + 172) / CARD_H)).toFixed(3)];
/** Both hands of each pose in card metres: { L: [x, y], R: [x, y] } (L = screen left). */
export const GRIPS = Object.fromEntries(Object.entries(ARMS).map(([k, a]) => [k, { L: toM(a.L[2]), R: toM((a.R || a.L.map(mirror))[2]) }]));

// legs: [hip, knee, foot] per side (s = −1 screen left, +1 right) and the toe direction
const LEGS = {
  stand: (s) => [[CX + s * 42, BODY_BOT - 14], [CX + s * 60, (BODY_BOT + FOOT_Y) / 2], [CX + s * 56, FOOT_Y - 10], s],
  run: (s) => (s < 0 ? [[CX - 40, BODY_BOT - 14], [CX - 120, BODY_BOT + 60], [CX - 150, FOOT_Y - 120], -1] : [[CX + 40, BODY_BOT - 14], [CX + 110, (BODY_BOT + FOOT_Y) / 2 + 20], [CX + 70, FOOT_Y - 10], 1]),
  walk: (s) => (s < 0 ? [[CX - 40, BODY_BOT - 14], [CX - 84, (BODY_BOT + FOOT_Y) / 2], [CX - 92, FOOT_Y - 24], -1] : [[CX + 40, BODY_BOT - 14], [CX + 84, (BODY_BOT + FOOT_Y) / 2], [CX + 96, FOOT_Y - 10], 1]),
  cross: (s) => (s < 0 ? [[CX - 42, BODY_BOT - 14], [CX - 20, (BODY_BOT + FOOT_Y) / 2], [CX + 40, FOOT_Y - 10], 1] : [[CX + 42, BODY_BOT - 14], [CX + 60, (BODY_BOT + FOOT_Y) / 2], [CX + 56, FOOT_Y - 10], 1]),
  knees: (s) => [[CX + s * 42, BODY_BOT - 14], [CX + s * 110, (BODY_BOT + FOOT_Y) / 2 + 30], [CX + s * 60, FOOT_Y - 10], s],
  // seated, seen from the front: thighs come toward the lens (short), knees just below the hips, shins straight down
  sit: (s) => [[CX + s * 46, BODY_BOT - 20], [CX + s * 72, BODY_BOT + 26], [CX + s * 68, FOOT_Y - 10 - SIT_PX], s],
  // seated, seen from the side: thighs along the seat toward screen right (sitR) or left (sitL), knees bent, shins down
  sitR: (s) => (s < 0 ? [[CX - 24, BODY_BOT - 24], [CX + 150, BODY_BOT - 10], [CX + 160, FOOT_Y - 10 - SIT_PX], 1] : [[CX + 30, BODY_BOT - 24], [CX + 182, BODY_BOT - 2], [CX + 194, FOOT_Y - 12 - SIT_PX], 1]),
  sitL: (s) => (s > 0 ? [[CX + 24, BODY_BOT - 24], [CX - 150, BODY_BOT - 10], [CX - 160, FOOT_Y - 10 - SIT_PX], -1] : [[CX - 30, BODY_BOT - 24], [CX - 182, BODY_BOT - 2], [CX - 194, FOOT_Y - 12 - SIT_PX], -1]),
};
LEGS.runL = (s) => { const [h, k, f, d] = LEGS.run(-s); return [mirror(h), mirror(k), mirror(f), -d]; };

// ---------------------------------------------------------------- faces
export const EXPRESSIONS = {
  neutral: { eyes: 'oval', brow: [0, 0], mouth: 'smirk' },
  happy: { eyes: 'arc', brow: [-0.15, 8], mouth: 'grin', cheeks: true },
  shout: { eyes: 'oval', brow: [0.5, -4], mouth: 'shout' },
  surprised: { eyes: 'wide', brow: [-0.25, 16], mouth: 'o' },
  smug: { eyes: 'half', brow: [0.08, 0], browUp: true, mouth: 'smirk' },
  angry: { eyes: 'oval', brow: [0.55, -6], mouth: 'gritted' },
  stunned: { eyes: 'wide', brow: [-0.35, 12], mouth: 'o', dazed: true },
  blink: { eyes: 'closed', brow: [0, 0], mouth: 'smirk' },
  grin: { eyes: 'oval', brow: [-0.12, 8], mouth: 'bigGrin' },     // a wide toothy grin, eyes open (detailed style)
  smile: { eyes: 'oval', brow: [-0.08, 4], mouth: 'grin' },
  worried: { eyes: 'oval', brow: [-0.45, 10], mouth: 'o' },
  laugh: { eyes: 'arc', brow: [-0.2, 10], mouth: 'bigGrin', tears: true },        // crying with laughter
  unimpressed: { eyes: 'half', brow: [0.15, -2], mouth: 'frown' },
  nervous: { eyes: 'wide', brow: [-0.4, 12], mouth: 'wobble', sweat: true },
  sad: { eyes: 'oval', brow: [-0.5, 8], mouth: 'frown' },
  cry: { eyes: 'closed', brow: [-0.5, 8], mouth: 'frown', tears: true },
  sly: { eyes: 'half', brow: [0.25, 0], mouth: 'smirk' },
  determined: { eyes: 'oval', brow: [0.3, -4], mouth: 'flat' },
};

/**
 * A variant of an expression, registered on first use: 'blink' closes the eyes and keeps the brows and mouth; 'talk'
 * opens the mouth mid-word. Returns the variant's name (usable anywhere an expression name is).
 */
export function exprVariant(expr, kind) {
  const name = `${expr}~${kind}`;
  if (!EXPRESSIONS[name]) {
    const e = EXPRESSIONS[expr] || EXPRESSIONS.neutral;
    EXPRESSIONS[name] = kind === 'blink' ? { ...e, eyes: 'closed' } : { ...e, mouth: e.mouth === 'shout' ? 'talk' : e.mouth === 'grin' ? 'shout' : 'talk' };
  }
  return name;
}
const BLINKS = new Set(['oval', 'half', 'wide']);

function drawEyes(ctx, type, ex, ey, turn) {
  const dx = R * 0.3, w = R * 0.115, h = R * 0.19;
  for (const s of [-1, 1]) {
    const x = ex + s * dx;
    ctx.save();
    if (type === 'oval' || type === 'half') {
      ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(x, ey, w, h, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - w * 0.3 + turn * w * 0.25, ey - h * 0.42, w * 0.36, 0, Math.PI * 2); ctx.fill();
      if (type === 'half') {          // heavy lid over the top half
        ctx.fillStyle = PALETTE.head; ctx.fillRect(x - w * 1.6, ey - h * 1.5, w * 3.2, h * 1.45);
        ctx.beginPath(); ctx.moveTo(x - w * 1.35, ey - h * 0.02); ctx.lineTo(x + w * 1.35, ey - h * 0.1); stroke(ctx, 8);
      }
    } else if (type === 'arc') {
      ctx.beginPath(); ctx.arc(x, ey + h * 0.35, w * 1.25, Math.PI * 1.12, Math.PI * 1.88); stroke(ctx, 9);
    } else if (type === 'closed') {
      ctx.beginPath(); ctx.moveTo(x - w * 1.2, ey); ctx.quadraticCurveTo(x, ey + h * 0.35, x + w * 1.2, ey); stroke(ctx, 8);
    } else if (type === 'wide') {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x, ey, w * 1.75, h * 1.25, 0, 0, Math.PI * 2); ctx.fill(); stroke(ctx, 6);
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x + turn * w * 0.5, ey + h * 0.1, w * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + turn * w * 0.5 - w * 0.2, ey - h * 0.08, w * 0.18, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

const BROW_W = 13, BROW_GAP = 7;
/** Lowest y the cap brim reaches at x (its line plus the brim ellipse sticking out to the right), with its ink. */
function capBrimBottom(x) {
  const line = CY - R * 0.42, bx = CX + R * 0.78, a = R * 0.42, u = (x - bx) / a;
  return line + (Math.abs(u) < 1 ? R * 0.085 * Math.sqrt(1 - u * u) : 0) + 3.5;
}

function drawBrows(ctx, e, ex, ey, cfg = {}) {
  const [tilt, lift] = e.brow, dx = R * 0.3, len = R * 0.25;
  for (const s of [-1, 1]) {
    const up = e.browUp && s === 1 ? 14 : 0;
    let by = ey - R * 0.3 - lift - up - (e.eyes === 'wide' ? R * 0.06 : 0);
    const x0 = ex + s * dx - len / 2, x1 = ex + s * dx + len / 2;
    // tilt > 0: inner ends down (angry); < 0: inner ends up (worried)
    const inner = s === -1 ? x1 : x0, outer = s === -1 ? x0 : x1;
    let yo = by - tilt * len * 0.25, yi = by + tilt * len * 0.45;
    if (cfg.hat === 'cap') {       // brows stay clear of the cap brim (gate 1): push the whole brow down if an end touches it
      const push = Math.max(0, capBrimBottom(outer) + BROW_GAP + BROW_W / 2 - yo, capBrimBottom(inner) + BROW_GAP + BROW_W / 2 - yi);
      yo += push; yi += push;
    }
    ctx.beginPath(); ctx.moveTo(outer, yo); ctx.lineTo(inner, yi); stroke(ctx, BROW_W);
  }
}

function drawMouth(ctx, type, mx, my, turn) {
  ctx.save();
  const w = R * 0.3;
  if (type === 'smirk') {
    ctx.beginPath(); ctx.moveTo(mx - w * 0.55, my + 2); ctx.quadraticCurveTo(mx + w * 0.05, my + 12, mx + w * 0.6, my - 10); stroke(ctx, 8);
  } else if (type === 'o') {
    ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(mx, my + 4, w * 0.2, w * 0.27, 0, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'grin') {
    ctx.beginPath(); ctx.moveTo(mx - w * 0.8, my - 8); ctx.quadraticCurveTo(mx, my - 2, mx + w * 0.8, my - 8); ctx.quadraticCurveTo(mx, my + w * 0.95, mx - w * 0.8, my - 8); ctx.closePath();
    ctx.fillStyle = INK; ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = '#fff'; ctx.fillRect(mx - w, my - 12, w * 2, w * 0.3); ctx.fillStyle = PALETTE.tongue; ctx.beginPath(); ctx.ellipse(mx, my + w * 0.75, w * 0.4, w * 0.25, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.beginPath(); ctx.moveTo(mx - w * 0.8, my - 8); ctx.quadraticCurveTo(mx, my - 2, mx + w * 0.8, my - 8); ctx.quadraticCurveTo(mx, my + w * 0.95, mx - w * 0.8, my - 8); stroke(ctx, 6);
  } else if (type === 'gritted') {
    const gw = w * 1.4, gh = w * 0.5;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(mx - gw / 2, my - gh / 2, gw, gh, gh * 0.4); ctx.fill(); stroke(ctx, 7);
    ctx.beginPath(); ctx.moveTo(mx - gw / 2, my); ctx.lineTo(mx + gw / 2, my);
    for (let i = 1; i < 5; i++) { const x = mx - gw / 2 + (gw * i) / 5; ctx.moveTo(x, my - gh / 2); ctx.lineTo(x, my + gh / 2); }
    stroke(ctx, 4);
  } else if (type === 'talk') {         // mid-word open mouth (card.talk): a rounded D with a tongue
    ctx.beginPath(); ctx.moveTo(mx - w * 0.55, my - w * 0.05); ctx.quadraticCurveTo(mx, my - w * 0.2, mx + w * 0.55, my - w * 0.05);
    ctx.quadraticCurveTo(mx + w * 0.45, my + w * 0.72, mx, my + w * 0.75); ctx.quadraticCurveTo(mx - w * 0.45, my + w * 0.72, mx - w * 0.55, my - w * 0.05); ctx.closePath();
    ctx.fillStyle = INK; ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = PALETTE.tongue; ctx.beginPath(); ctx.ellipse(mx, my + w * 0.68, w * 0.34, w * 0.22, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  } else if (type === 'shout') {
    ctx.beginPath(); ctx.moveTo(mx - w * 0.75, my - w * 0.2); ctx.quadraticCurveTo(mx, my - w * 0.42, mx + w * 0.75, my - w * 0.2);
    ctx.quadraticCurveTo(mx + w * 0.6, my + w * 1.15, mx, my + w * 1.2); ctx.quadraticCurveTo(mx - w * 0.6, my + w * 1.15, mx - w * 0.75, my - w * 0.2); ctx.closePath();
    ctx.fillStyle = INK; ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = PALETTE.tongue; ctx.beginPath(); ctx.ellipse(mx, my + w * 1.05, w * 0.48, w * 0.35, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(mx - w, my - w * 0.45, w * 2, w * 0.28); ctx.restore();
  }
  ctx.restore();
}

function drawNose(ctx, nx, ny, turn) {
  const d = turn >= 0 ? 1 : -1;
  ctx.beginPath(); ctx.moveTo(nx - d * 4, ny - 16); ctx.quadraticCurveTo(nx + d * 16, ny + 2, nx - d * 4, ny + 8); stroke(ctx, 6);
}

// ---------------------------------------------------------------- outfits
function drawBodyPattern(ctx, cfg) {
  ctx.save(); bodyPath(ctx); ctx.clip();
  const p = cfg.pattern || [];
  if (p.includes('stripes')) {
    ctx.fillStyle = cfg.patternColor || 'rgba(255,255,255,0.35)';
    for (let y = BODY_TOP + 40; y < BODY_BOT; y += 44) ctx.fillRect(0, y, CARD_W, 16);
  }
  if (p.includes('pinstripe')) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
    for (let x = CX - 140; x < CX + 140; x += 22) { ctx.beginPath(); ctx.moveTo(x, BODY_TOP); ctx.lineTo(x, BODY_BOT); ctx.stroke(); }
  }
  if (p.includes('vest')) {
    ctx.fillStyle = PALETTE.shirt;
    ctx.beginPath(); ctx.moveTo(CX - 46, BODY_TOP); ctx.lineTo(CX, BODY_TOP + 120); ctx.lineTo(CX + 46, BODY_TOP); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(CX - 46, BODY_TOP); ctx.lineTo(CX, BODY_TOP + 120); ctx.lineTo(CX + 46, BODY_TOP); stroke(ctx, 5);
  }
  if (p.includes('hivis')) {
    // a hi-vis safety vest over the shirt: two orange panels with a gap down the middle, white reflective bands
    const vc = cfg.vestColor || '#ff7a1a';
    ctx.fillStyle = vc;
    ctx.fillRect(0, BODY_TOP, CX - 26, CARD_H); ctx.fillRect(CX + 26, BODY_TOP, CARD_W, CARD_H);
    ctx.fillStyle = '#f4f6f8';
    for (const y of [BODY_TOP + 150, BODY_TOP + 230]) { ctx.fillRect(0, y, CX - 26, 18); ctx.fillRect(CX + 26, y, CARD_W, 18); }
    for (const x of [CX - 26, CX + 26]) { ctx.beginPath(); ctx.moveTo(x, BODY_TOP); ctx.lineTo(x, BODY_BOT); stroke(ctx, 4, 'rgba(26,26,31,0.7)'); }
  }
  if (p.includes('collar') || p.includes('tie')) {
    ctx.fillStyle = PALETTE.shirt;
    ctx.beginPath(); ctx.moveTo(CX - 40, BODY_TOP + 4); ctx.lineTo(CX, BODY_TOP + 46); ctx.lineTo(CX + 40, BODY_TOP + 4); ctx.lineTo(CX, BODY_TOP - 10); ctx.closePath(); ctx.fill(); stroke(ctx, 5);
  }
  if (p.includes('tie')) {
    ctx.fillStyle = cfg.tie || PALETTE.tieRed;
    ctx.beginPath(); ctx.moveTo(CX - 12, BODY_TOP + 34); ctx.lineTo(CX + 12, BODY_TOP + 34); ctx.lineTo(CX + 20, BODY_TOP + 160); ctx.lineTo(CX, BODY_TOP + 184); ctx.lineTo(CX - 20, BODY_TOP + 160); ctx.closePath(); ctx.fill(); stroke(ctx, 5);
  }
  if (p.includes('buttons')) {
    ctx.beginPath(); ctx.moveTo(CX, BODY_TOP + 40); ctx.lineTo(CX, BODY_BOT); stroke(ctx, 4, 'rgba(26,26,31,0.6)');
    for (let i = 0; i < 3; i++) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(CX + 18, BODY_TOP + 80 + i * 62, 10, 0, Math.PI * 2); ctx.fill(); stroke(ctx, 4); }
  }
  if (p.includes('belt')) { ctx.fillStyle = INK; ctx.fillRect(0, BODY_BOT - 70, CARD_W, 16); ctx.fillStyle = PALETTE.hatYellow; ctx.fillRect(CX - 14, BODY_BOT - 74, 28, 24); }
  ctx.restore();
}

function drawHair(ctx, cfg, singed) {
  const top = CY - R;
  if (singed) {                       // frizzy dark tuft + a curl of smoke
    ctx.beginPath(); let x = CX - 72; ctx.moveTo(x, top + 22);
    for (let i = 0; i < 12; i++) { x += 12; ctx.lineTo(x, top - 6 - (i % 2 ? 24 : 0) - Math.abs(Math.sin(i * 1.7)) * 6); }
    ctx.lineTo(CX + 72, top + 22); ctx.closePath(); ctx.fillStyle = PALETTE.soot; ctx.fill(); stroke(ctx, 5);
    ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.arc(CX + R * 0.95, top + 40, 14, Math.PI * 0.2, Math.PI * 1.6); ctx.moveTo(CX + R * 1.12, top + 6); ctx.arc(CX + R * 1.02, top + 8, 10, 0, Math.PI * 1.4); stroke(ctx, 6, '#8a8f9c'); ctx.globalAlpha = 1;
    return;
  }
  if (cfg.hair === 'tuft') {
    ctx.beginPath(); ctx.moveTo(CX - 18, top + 6); ctx.quadraticCurveTo(CX - 30, top - 30, CX - 4, top - 34);
    ctx.moveTo(CX + 2, top + 4); ctx.quadraticCurveTo(CX + 4, top - 36, CX + 30, top - 30); stroke(ctx, 8);
  } else if (cfg.hair === 'part') {
    ctx.save(); headPath(ctx); ctx.clip();
    ctx.fillStyle = PALETTE.hair; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(CARD_W, 0); ctx.lineTo(CARD_W, CY - R * 0.62);
    for (let i = 0; i <= 10; i++) ctx.lineTo(CARD_W - (i / 10) * CARD_W, CY - R * 0.62 + Math.sin(i * 1.4) * 8 - (i > 6 ? 10 : 0));
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(CX - R * 0.35, top + 4); ctx.lineTo(CX - R * 0.25, CY - R * 0.66); stroke(ctx, 5, '#555');
    ctx.restore();
  } else if (cfg.hair === 'curls') {
    ctx.fillStyle = PALETTE.hair;
    for (let i = 0; i < 7; i++) { const a = Math.PI * (1.15 + (i / 6) * 0.7); ctx.beginPath(); ctx.arc(CX + Math.cos(a) * R * 0.97, CY + Math.sin(a) * R * 0.97, 24, 0, Math.PI * 2); ctx.fill(); }
  }
}

function drawHat(ctx, cfg) {
  // hats hug the skull (the card keeps 40 px of headroom), brims may stick out sideways
  const col = cfg.hatColor || PALETTE.hatYellow;
  const line = cfg.hat === 'cap' ? CY - R * 0.42 : CY - R * 0.36;
  if (!cfg.hat) return;
  ctx.save(); headPath(ctx); ctx.clip();
  ctx.fillStyle = col; ctx.fillRect(0, 0, CARD_W, line);
  if (cfg.hat === 'hardhat') { ctx.beginPath(); ctx.moveTo(CX, 0); ctx.lineTo(CX, line); stroke(ctx, 7); ctx.beginPath(); ctx.moveTo(CX - R * 0.5, line); ctx.quadraticCurveTo(CX - R * 0.45, CY - R * 0.9, CX - R * 0.1, CY - R * 0.98); stroke(ctx, 4, 'rgba(255,255,255,0.7)'); }
  ctx.restore();
  // re-ink the skull edge over the hat, then the brim
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, CARD_W, line + 1); ctx.clip(); headPath(ctx); stroke(ctx, 6); ctx.restore();
  if (cfg.hat === 'cap') {
    ctx.beginPath(); ctx.moveTo(CX - R * 0.92, line); ctx.lineTo(CX + R * 0.6, line); stroke(ctx, 7);
    ctx.beginPath(); ctx.ellipse(CX + R * 0.78, line, R * 0.42, R * 0.085, -0.05, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); stroke(ctx, 7);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(CX, CY - R + 4, 9, 0, Math.PI * 2); ctx.fill(); stroke(ctx, 4);
  } else if (cfg.hat === 'hardhat') {
    ctx.beginPath(); ctx.ellipse(CX, line, R * 1.1, R * 0.1, 0, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); stroke(ctx, 7);
  }
}

function drawSoot(ctx) {
  ctx.save(); headPath(ctx); ctx.clip();
  for (const [x, y, r] of [[CX - R * 0.55, CY + R * 0.25, R * 0.26], [CX + R * 0.45, CY - R * 0.48, R * 0.22], [CX + R * 0.6, CY + R * 0.5, R * 0.16]]) {
    const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, 'rgba(43,37,48,0.62)'); g.addColorStop(1, 'rgba(43,37,48,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r * 1.25, r, 0.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** Paint the whole card. cfg = character look; pose; expression name; marks { soot, singed, turn (-1..1) }. */
export function drawCard(ctx, cfg, pose = 'stand', expr = 'neutral', marks = {}) {
  ctx.clearRect(0, 0, CARD_W, CARD_H);
  const e = EXPRESSIONS[expr] || EXPRESSIONS.neutral, turn = marks.turn ?? cfg.turn ?? 0.4;
  // legs with hook feet
  const legs = LEGS[((ARMS[pose] || ARMS.stand).legs === 'sit' && marks.legs) || (ARMS[pose] || ARMS.stand).legs || 'stand'];
  for (const s of [-1, 1]) {
    const [hip, knee, foot, d] = legs(s);
    hose(ctx, hip, knee, foot);
    // fix round 4: a filled ink shoe, toe pointing `d` (a thin hook read as "no feet")
    ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(foot[0] + d * 14, foot[1] + 4, 25, 12, d * 0.12, 0, Math.PI * 2); ctx.fill();
  }
  // body
  bodyPath(ctx, 8); ctx.fillStyle = INK; ctx.fill();
  bodyPath(ctx); ctx.fillStyle = cfg.body; ctx.fill();
  drawBodyPattern(ctx, cfg);
  // arms
  const a = ARMS[pose] || ARMS.stand;
  hose(ctx, ...a.L);
  const r = a.R || a.L.map(mirror);
  hose(ctx, ...r);
  if (a.finger) { const h = r[2]; ctx.beginPath(); ctx.moveTo(...h); ctx.lineTo(h[0] + 18, h[1] - 8); stroke(ctx, LIMB * 0.9); }
  // fix round 4: every arm ends in a round ink hand (bare line ends read as "no hands"); drawn hands below add fingers
  ctx.fillStyle = INK;
  for (const h of [a.L[2], r[2]]) { ctx.beginPath(); ctx.arc(h[0], h[1], 12, 0, Math.PI * 2); ctx.fill(); }
  if (a.thumb || a.open) {          // a drawn hand: an ink fist with a thumb up, or an open hand with four fingers
    for (const h of a.open === 'both' ? [a.L[2], r[2]] : [r[2]]) {
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(h[0], h[1], 13, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      if (a.thumb) { ctx.moveTo(h[0] - 3, h[1] - 8); ctx.lineTo(h[0] - 5, h[1] - 40); }
      else for (let i = 0; i < 4; i++) { const an = -Math.PI / 2 + (i - 1.5) * 0.45; ctx.moveTo(h[0] + Math.cos(an) * 8, h[1] + Math.sin(an) * 8); ctx.lineTo(h[0] + Math.cos(an) * 30, h[1] + Math.sin(an) * 30); }
      stroke(ctx, LIMB * 1.3);
    }
  }
  // head: ink first (heavier toward lower right, away from the sun), then the white face
  headPath(ctx, (ang) => OUTLINE * (1 + 0.75 * Math.max(0, Math.cos(ang - Math.PI / 4))));
  ctx.fillStyle = INK; ctx.fill();
  headPath(ctx); ctx.fillStyle = PALETTE.head; ctx.fill();
  if (cfg.hair === 'part' && !marks.singed) drawHair(ctx, cfg, false);
  // face
  const fx = CX + turn * R * 0.12, ey = CY - R * 0.02;
  if (e.cheeks) {
    ctx.fillStyle = PALETTE.cheek; ctx.globalAlpha = 0.55;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(fx + s * R * 0.48, CY + R * 0.28, R * 0.13, R * 0.08, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  if (marks.soot) drawSoot(ctx);
  drawEyes(ctx, e.eyes, fx, ey, turn);
  drawBrows(ctx, e, fx, ey, cfg);
  drawNose(ctx, fx + turn * R * 0.08, CY + R * 0.2, turn);
  drawMouth(ctx, e.mouth, fx + turn * R * 0.05, CY + R * 0.46, turn);
  if (e.dazed) {                       // little dizzy swirl beside the head
    ctx.beginPath(); for (let i = 0; i < 40; i++) { const t = i / 39, an = t * Math.PI * 4, rr = 4 + t * 18; const x = CX + R * 0.88 + Math.cos(an) * rr, y = CY - R * 0.9 + Math.sin(an) * rr * 0.6; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } stroke(ctx, 4);
  }
  if (cfg.hair !== 'part' || marks.singed) drawHair(ctx, cfg, marks.singed);
  if (!marks.singed) drawHat(ctx, cfg);
}

// ---------------------------------------------------------------- puffy normal map from alpha
function normalFromAlpha(alpha, w, h, radius = LIT.card.dome, strength = LIT.card.domeK) {
  // two-pass chamfer distance to the nearest transparent pixel
  const INF = 1e9, d = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) d[i] = alpha[i] > 127 ? INF : 0;
  const A = 1, B = 1.4142;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!d[i]) continue; let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + A);
    if (y > 0) { v = Math.min(v, d[i - w] + A); if (x > 0) v = Math.min(v, d[i - w - 1] + B); if (x < w - 1) v = Math.min(v, d[i - w + 1] + B); }
    if (x === 0 || y === 0 || x === w - 1) v = Math.min(v, 1);
    d[i] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x; if (!d[i]) continue; let v = d[i];
    if (x < w - 1) v = Math.min(v, d[i + 1] + A);
    if (y < h - 1) { v = Math.min(v, d[i + w] + A); if (x < w - 1) v = Math.min(v, d[i + w + 1] + B); if (x > 0) v = Math.min(v, d[i + w - 1] + B); }
    d[i] = v;
  }
  // rounded profile: a quarter circle of `radius` px (part 3: radius ≥ a body's half-width, so the whole card is a dome)
  const hgt = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) { const t = Math.min(d[i], radius) / radius; hgt[i] = Math.sqrt(1 - (1 - t) * (1 - t)) * radius; }
  // part 3: smooth the height field (three box passes ≈ a gaussian) so the chamfer distance's star creases vanish
  const tmp = new Float32Array(w * h), br = 7;
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) { let acc = 0; const r0 = y * w;
      for (let x = -br; x <= br; x++) acc += hgt[r0 + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) { tmp[r0 + x] = acc / (2 * br + 1); acc += hgt[r0 + Math.min(w - 1, x + br + 1)] - hgt[r0 + Math.max(0, x - br)]; } }
    for (let x = 0; x < w; x++) { let acc = 0;
      for (let y = -br; y <= br; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) { hgt[y * w + x] = acc / (2 * br + 1); acc += tmp[Math.min(h - 1, y + br + 1) * w + x] - tmp[Math.max(0, y - br) * w + x]; } }
  }
  for (let i = 0; i < w * h; i++) if (alpha[i] <= 127) hgt[i] = 0;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const hx = hgt[y * w + Math.min(w - 1, x + 1)] - hgt[y * w + Math.max(0, x - 1)];
    const hy = hgt[Math.min(h - 1, y + 1) * w + x] - hgt[Math.max(0, y - 1) * w + x];
    // tangent space: +x right, +y up (canvas y is down)
    let nx = -hx * 0.5 * strength, ny = hy * 0.5 * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    out[i * 4] = (nx * 0.5 + 0.5) * 255; out[i * 4 + 1] = (ny * 0.5 + 0.5) * 255; out[i * 4 + 2] = (nz * 0.5 + 0.5) * 255; out[i * 4 + 3] = 255;
  }
  return out;
}

// ---------------------------------------------------------------- textures (cached)
const texCache = new Map();
/** The skeleton the detailed style draws on (figure.js), so poses, hands and props line up with the cutout style. */
const SKELETON = { CX, CY, R, BODY_TOP, BODY_BOT, ARMS, LEGS, EXPRESSIONS, headPath, mirror: (p) => [CARD_W - p[0], p[1]] };
/** Detailed figures draw at 1.5× the cutout's resolution (768 × 1536), sharp enough for close-ups. */
export const FIG_SCALE = 1.5;
/** Headroom above a detailed figure (layout px) so tall hats sit on the head instead of being cut off. */
export const FIG_TOP = 200;
/** A card's plane size in metres [w, h] (detailed figures are taller by their headroom; the feet stay at the bottom). */
export const cardSize = (cfg) => [CARD_M / 2, cfg.style === 'detailed' ? CARD_M * (CARD_H + FIG_TOP) / CARD_H : CARD_M];
export function cardTextures(cfg, pose, expr, marks = {}) {
  const detailed = cfg.style === 'detailed', k = detailed ? FIG_SCALE : 1;
  const key = `${cfg.id}|${cfg.style || 'cutout'}|${pose}|${expr}|${marks.soot ? 1 : 0}${marks.singed ? 1 : 0}${marks.back ? 'b' : ''}${marks.stone ? `s${marks.stone}` : ''}|${marks.turn ?? cfg.turn ?? 0.4}${marks.legs ? `|${marks.legs}` : ''}`;
  if (texCache.has(key)) return texCache.get(key);
  const top = detailed ? FIG_TOP : 0, w = Math.round(CARD_W * k), h = Math.round((CARD_H + top) * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (detailed) { ctx.scale(k, k); ctx.translate(0, top); drawFigure(ctx, SKELETON, cfg, pose, expr, marks); ctx.setTransform(1, 0, 0, 1, 0, 0); }
  else drawCard(ctx, cfg, pose, expr, marks);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  // the puffy normal map from the alpha, at the cutout's resolution (it is smooth: more pixels add nothing)
  let alphaSrc = ctx, nw = w, nh = h;
  if (detailed) { const sc = document.createElement('canvas'); sc.width = CARD_W; sc.height = CARD_H + top; sc.getContext('2d').drawImage(c, 0, 0, CARD_W, CARD_H + top); alphaSrc = sc.getContext('2d', { willReadFrequently: true }); nw = CARD_W; nh = CARD_H + top; }
  const img = alphaSrc.getImageData(0, 0, nw, nh).data, alpha = new Uint8Array(nw * nh);
  for (let i = 0; i < alpha.length; i++) alpha[i] = img[i * 4 + 3];
  const nc = document.createElement('canvas'); nc.width = nw; nc.height = nh;
  nc.getContext('2d').putImageData(new ImageData(normalFromAlpha(alpha, nw, nh), nw, nh), 0, 0);
  const normalMap = new THREE.CanvasTexture(nc); normalMap.colorSpace = THREE.NoColorSpace;
  const v = { map, normalMap };
  texCache.set(key, v);
  return v;
}

/** Where a figure's eyes sit on its card, in card metres from the foot centre ([x, y] each), for the snake-eye glow. */
export function eyePoints(cfg, marks = {}) {
  const turn = marks.turn ?? cfg.turn ?? 0.3, fx = CX + turn * R * 0.12, ey = CY - R * 0.02;
  return [-1, 1].map((s) => toM([fx + s * R * 0.31, ey]));
}

// ---------------------------------------------------------------- fists (drawn hands closing over a held prop)
let fistGeo = null, fistMat = null;
function fistMesh() {
  if (!fistGeo) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'); x.beginPath(); x.ellipse(32, 32, 28, 24, 0, 0, Math.PI * 2); x.fillStyle = INK; x.fill();      // an ink fist, like the limbs
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    fistGeo = new THREE.PlaneGeometry(0.055, 0.055);
    fistMat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, emissive: new THREE.Color().setRGB(0.35, 0.35, 0.35), emissiveMap: map });
  }
  const m = new THREE.Mesh(fistGeo, fistMat); m.name = 'fist'; m.castShadow = true; return m;
}

let _glowTex = null;
/** A soft round glow (white centre to clear edge), shared by every eye glow. */
function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  _glowTex = new THREE.CanvasTexture(c); return _glowTex;
}

// ---------------------------------------------------------------- the card object
const _v = new THREE.Vector3();
const phaseOf = (name) => { let h = 2166136261; for (const ch of String(name)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return (h / 4294967296) * 6; };
export class Card {
  /** cfg: { id, body, pattern[], tie, hat, hatColor, hair, turn }. */
  constructor(cfg, { pose = 'stand', expr = 'neutral', marks = {}, name, contact = true } = {}) {
    this.cfg = cfg; this.name = name || cfg.id;
    this.group = new THREE.Group();
    this.pivot = new THREE.Group(); this.group.add(this.pivot);
    const [gw, gh] = cardSize(cfg), geo = new THREE.PlaneGeometry(gw, gh).translate(0, gh / 2, 0);
    this.lit = look() === 'lit';
    this.mat = this.lit ? litCardMaterial()
      : new THREE.MeshLambertMaterial({ alphaTest: 0.5, side: THREE.FrontSide, shadowSide: THREE.DoubleSide, emissive: new THREE.Color().setRGB(0.35, 0.35, 0.35), normalScale: new THREE.Vector2(1, 1) });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.depthMat = new THREE.MeshDepthMaterial({ alphaTest: 0.5 });
    if (this.lit) {
      // lit look: the card takes cast shadows (a sign's shadow across a face); a hidden proxy turned to face the sun casts
      // the card's own shadow, the whole figure laid on the ground away from the sun (shadeCard turns it every frame)
      this.mesh.castShadow = false; this.mesh.receiveShadow = true;
      // three.js copies map, alphaTest and side from this material onto the depth material in the shadow pass, so it
      // carries the card's picture, the alpha cut and both sides (never drawn on screen: no colour, no depth)
      this.proxyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, alphaTest: 0.5, side: THREE.DoubleSide });
      this.proxy = new THREE.Mesh(geo, this.proxyMat);
      this.proxy.castShadow = true; this.proxy.customDepthMaterial = this.depthMat; this.proxy.name = 'card-shadow';
      this.pivot.add(this.proxy);
      // part 3: a soft dark patch where the feet meet the ground (the cheap stand-in for ambient occlusion)
      if (contact) { this.contact = contactShadow(LIT.card.contactW, LIT.card.contactD, { strength: LIT.card.contactK }); this.group.add(this.contact); }
    } else {
      // flat look: paper people cast shadows but never take them
      this.mesh.castShadow = true; this.mesh.receiveShadow = false;
      this.mesh.customDepthMaterial = this.depthMat;
    }
    this.pivot.add(this.mesh);
    this.motion = { rock: 0.025, rockHz: 0.9, bob: 0.015, bobHz: 1.8, lean: 0, hop: null, phase: phaseOf(this.name) };   // seeded from the name: every worker page draws the same motion
    this.timeline = [];              // [{ t, pose, expr, marks }] swaps, no in-betweens
    this.base = { pose, expr, marks };
    this.blinks = true;              // blinks every 2.6–4.4 s (seeded from the name), never while the eyes are shut or smiling
    this.talkSpans = [];             // [[start, end], …] shot-local: the mouth moves on these words (card.talk)
    this.pop = 0.075;                // squash-and-stretch on each pose or face swap (0 for none)
    if (cfg.eyes === 'snake') {
      // snake eyes glow at all times: two soft additive glows over the painted eyes (they bloom); card.eyeGlow scales them
      this.blinks = false; this.eyeGlow = 1;
      this.glowEyes = [0, 1].map(() => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.055), blendKeepAlpha(new THREE.MeshBasicMaterial({ map: glowTexture(), color: new THREE.Color(cfg.eyeGlowColor || '#ffc81a').multiplyScalar(1.1), fog: false }), true));
        m.renderOrder = 3; m.name = 'eye-glow'; this.pivot.add(m); return m;
      });
    }
    this.set(pose, expr, marks);
  }
  set(pose, expr, marks = this.marks || {}) {
    if (pose === this.pose && expr === this.expr && marks === this.marks) return this;
    this.pose = pose; this.expr = expr; this.marks = marks;
    const { map, normalMap } = cardTextures(this.cfg, pose, expr, marks);
    if (this.lit) { this.mat.uniforms.map.value = map; this.mat.uniforms.normalMap.value = normalMap; } else { this.mat.map = map; this.mat.emissiveMap = map; this.mat.normalMap = normalMap; }
    this.depthMat.map = map; if (this.proxyMat) { this.proxyMat.map = map; this.proxyMat.needsUpdate = true; }
    if (this.glowEyes) {
      const pts = eyePoints(this.cfg, marks), shut = /blink|closed/.test(expr) || (EXPRESSIONS[expr]?.eyes === 'closed');
      this.glowEyes.forEach((g, i) => { g.position.set(pts[i][0], pts[i][1], 0.012); g.userData.off = !!(marks.back || marks.stone || shut); });
    }
    this.mat.needsUpdate = true; this.depthMat.needsUpdate = true;
    return this;
  }
  at(x, y, z) { this.group.position.set(x, y, z); return this; }
  /**
   * Put a prop in the card's hands (fix round): the prop turns with the card, sits just in front of it, and drawn
   * fists close over its grip so it never floats. Props are built with their origin at the grip and their long axis
   * along +y. How the hands take it follows the pose:
   *  - two-hand poses (push, pushL): the grip sits in the rear hand and the prop aims through the front hand (a pole);
   *  - hold: the grip sits between both hands at the chest (a bucket handle, a note, a box);
   *  - every other pose: the grip sits in the prop hand (`side`, default R), tilted away from the head for lift.
   * Options: `hand` (pose name, default the card's pose, or [x, y] card metres), `z` (m in front of the card),
   * `scale`, `rot` (added after the aim), `side` ('L' | 'R'), `fists` (false to draw none).
   */
  hold(obj, { hand = this.pose, z = 0.06, scale = 1, rot = [0, 0, 0], side = 'R', fists = true } = {}) {
    let at, aim = 0, hands = [];
    if (Array.isArray(hand)) { at = hand; hands = [hand]; }
    else {
      const g = GRIPS[hand] || GRIPS.hold;
      if (hand === 'push' || hand === 'pushL') {
        const [rear, front] = hand === 'push' ? [g.L, g.R] : [g.R, g.L];
        at = rear; aim = Math.atan2(-(front[0] - rear[0]), front[1] - rear[1]); hands = [rear, front];
      } else if (hand === 'hold') { at = HANDS.hold; hands = [g.L, g.R]; }
      else { at = g[side]; hands = [at]; if (hand === 'lift') aim = side === 'R' ? -0.45 : 0.45; }
    }
    obj.position.set(at[0], at[1], z); obj.scale.setScalar(scale); obj.rotation.set(rot[0], rot[1], rot[2] + aim);
    // a prop may name where hands close on it (userData.grips, prop-local metres): a note by its two edges
    if (obj.userData.grips) { obj.updateMatrix(); hands = obj.userData.grips.map(([gx, gy]) => { const v = new THREE.Vector3(gx, gy, 0).applyMatrix4(obj.matrix); return [v.x, v.y]; }); }
    if (this.held) this.pivot.remove(this.held);
    if (this.fists) for (const f of this.fists) this.pivot.remove(f);
    this.held = obj; this.pivot.add(obj);
    this.fists = fists ? hands.map(([x, y]) => { const f = fistMesh(); f.position.set(x, y, z + (obj.userData.grips ? 0.01 : 0.075 * scale)); this.pivot.add(f); return f; }) : [];
    return this;
  }
  /** Drop what the card holds (the prop stays where it is in the world: a falling glass, a dropped note). */
  release() {
    if (!this.held) return null;
    const o = this.held; o.updateMatrixWorld(); const m = o.matrixWorld.clone();
    this.pivot.remove(o); for (const f of this.fists || []) this.pivot.remove(f);
    this.held = null; this.fists = [];
    m.decompose(o.position, o.quaternion, o.scale);
    return o;
  }
  /** Face swaps on a timeline: list of { t, pose?, expr?, marks? }. */
  swaps(list) { this.timeline = list.slice().sort((a, b) => a.t - b.t); return this; }
  /** The mouth moves on these words: [[start, end], …] in shot-local seconds (wordsIn(WORDS, shot, i0, i1)). */
  talk(spans) { this.talkSpans = spans.slice().sort((a, b) => a[0] - b[0]); return this; }
  update(t) {
    // the pose and face at t: the start values, then every swap up to t
    let pose = this.base.pose, expr = this.base.expr, marks = this.base.marks, ts = -1;
    for (const k of this.timeline) if (k.t <= t) { pose = k.pose ?? pose; expr = k.expr ?? expr; marks = k.marks ?? marks; ts = k.t; }
    if (this.poseOverride) pose = this.poseOverride;          // set while walking (a walk cycle wins over the timeline)
    const e = EXPRESSIONS[expr] || EXPRESSIONS.neutral;
    let face = expr;
    // talking: open on the first two thirds of each word, flapping at about 7 Hz through long words
    for (const [a, b] of this.talkSpans) {
      if (t < a) break;
      if (t <= b) { const u = t - a, len = b - a; const open = len < 0.28 ? u < 0.66 * len : Math.sin(u * 2 * Math.PI * 7 + Math.PI / 2) > -0.35 && u < len - 0.05; if (open) face = exprVariant(expr, 'talk'); break; }
    }
    // blinking: 0.12 s, every 2.6–4.4 s, at a phase seeded from the name
    if (this.blinks && face === expr && BLINKS.has(e.eyes)) {
      const ph = this.motion.phase, period = 2.6 + (ph % 1) * 1.8, u = (t + ph * 2.3) % period;
      if (u >= 0 && u < 0.12) face = exprVariant(expr, 'blink');
    }
    if (this.seatSide && pose && pose.startsWith('sit')) { if (this._mk?.src !== marks || this._mk.side !== this.seatSide) this._mk = { src: marks, side: this.seatSide, val: { ...marks, legs: this.seatSide, ...(marks.turn === undefined && this.seatSide !== 'sit' ? { turn: this.seatSide === 'sitR' ? 0.35 : -0.35 } : {}) } }; marks = this._mk.val; }
    this.set(pose, face, marks);
    const m = this.motion, ph = m.phase;
    this.pivot.rotation.z = m.lean + m.rock * Math.sin((t * m.rockHz + ph) * Math.PI * 2);
    let y = m.bob * (0.5 + 0.5 * Math.sin((t * m.bobHz + ph) * Math.PI * 2));
    if (m.hop) { const u = ((t - m.hop.t0) % m.hop.every) / m.hop.dur; if (t >= m.hop.t0 && u >= 0 && u <= 1) y += m.hop.h * 4 * u * (1 - u); }
    this.pivot.position.y = y - (pose && pose.startsWith('sit') ? SIT_DROP : 0);
    // squash and stretch for 0.24 s after a swap: squash, stretch past, settle (volume kept)
    let sy = 1;
    if (this.pop && ts > 0 && t - ts < 0.24) { const u = (t - ts) / 0.24; sy = 1 - this.pop * Math.sin(u * 2 * Math.PI) * (1 - u) ** 1.5; }
    this.pivot.scale.set(1 / Math.sqrt(sy), sy, 1);
    if (this.glowEyes) { const k = (this.eyeGlow ?? 1) * (0.85 + 0.15 * Math.sin(t * 2.3 + ph * 3)); for (const g of this.glowEyes) { g.visible = !g.userData.off && k > 0.01; g.material.opacity = Math.min(1, 0.42 * k); g.scale.setScalar(0.85 + 0.25 * k); } }
  }
  /** Turn about Y only, toward the camera. */
  face(camera) {
    camera.getWorldPosition(_v);
    const p = this.group.position;
    // fix round 3: a lens more than 14° above the head leans the card back (from the feet) so its face turns up to it, so high and top
    // angles show a whole person, not a squashed sliver
    const hy = p.y + CARD_M * 0.77, el = Math.atan2(_v.y - hy, Math.hypot(_v.x - p.x, _v.z - p.z));
    const tilt = Math.min(this.maxTilt ?? Infinity, Math.max(0, el - 0.25));   // maxTilt: keep a card from leaning back into what stands behind it
    this.group.rotation.set(-tilt, Math.atan2(_v.x - p.x, _v.z - p.z), 0, 'YXZ');     // lean back: the face turns up to the lens
    // a seated card (seatFacing: the [x, z] way its chair faces) seen from the side draws its legs along the seat
    if (this.seatFacing) {
      const vx = _v.x - p.x, vz = _v.z - p.z, n = Math.hypot(vx, vz) || 1, r = (this.seatFacing[0] * vz - this.seatFacing[1] * vx) / n;
      const side = r > 0.42 ? 'sitR' : r < -0.42 ? 'sitL' : 'sit';
      if (side !== this.seatSide) { this.seatSide = side; if (this.pose?.startsWith('sit')) { const src = this._mk?.src ?? this.marks; this._mk = { src, side, val: { ...src, legs: side, ...(src.turn === undefined && side !== 'sit' ? { turn: side === 'sitR' ? 0.35 : -0.35 } : {}) } }; this.set(this.pose, this.expr, this._mk.val); } }
    }
  }
  /**
   * Fix round 4: paper people read white from any side. A card turned away from the sun (seen through a windshield,
   * from a POV, against the light) or lit by the moon glows up to match a sunlit one, so no face goes grey; indoor cards
   * keep a higher floor under the lamp.
   */
  /** Per-frame light: the lit look shades the card from the sun; the flat look lifts it with emissive paper white. */
  light(sun, grade = 'exterior') {
    if (this.lit) { shadeCard(this, sun?.userData?.dir, sun?.color, grade, sun?.shadow?.camera); return; }
    if (!sun) { this.mat.emissive.setScalar(0.6); return; }
    this.paperLight(sun.userData.dir, grade);
  }
  paperLight(sunDir, grade = 'exterior') {
    const yaw = this.group.rotation.y, lit = Math.max(0, Math.sin(yaw) * sunDir.x + Math.cos(yaw) * sunDir.z);
    // indoors the warm lamp pool must not turn a red cap orange or a white face peach: a higher floor keeps paper colours
    const base = grade === 'interior' ? 0.6 : 0.35;
    this.mat.emissive.setScalar(Math.min(0.85, base + 0.9 * Math.max(0, 0.42 - lit) + (grade === 'night' ? 0.2 : 0)));
  }
  /** How far the figure sits below standing height in its starting pose (framing uses it). */
  get seatDrop() { return this.base?.pose?.startsWith('sit') ? SIT_DROP : 0; }
  headCenter(v = new THREE.Vector3()) { return v.copy(this.group.position).add(new THREE.Vector3(0, CARD_M * (1 - CY / CARD_H) + this.pivot.position.y, 0)); }
  headRadius() { return CARD_M * (R / CARD_H); }
}
