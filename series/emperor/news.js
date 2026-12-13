// TV news frames: a politician mid-speech on a live broadcast, with a studio backdrop, a LIVE bug, a channel logo, a
// BREAKING NEWS (or LIVE / ALERT) lower third with the headline, and a ticker. Series prop for screens in any set.
import { cardTextures, exprVariant, FIG_SCALE, FIG_TOP, paintedTexture, rng } from 'cutout';

const KICK = { breaking: ['BREAKING NEWS', '#d0101c'], live: ['LIVE', '#1d5fc4'], alert: ['ALERT', '#e06a10'] };
const BG = { blue: ['#071c44', '#1b4f9e'], red: ['#3a0408', '#a3121c'], night: ['#0b0f1e', '#2a3558'] };

/**
 * One broadcast frame (512 x 288, 16:9) as a texture. look: a card look; expr: the face; talk: mouth open (alternate
 * two frames to make the speaker talk); kicker: 'breaking' | 'live' | 'alert'; bg: 'blue' | 'red' | 'night';
 * headline: the lower-third text; channel; ticker; full: true for an all-red full-screen alert with the headline huge.
 */
export function newsFrame(look, { expr = 'shout', pose = 'point', talk = false, kicker = 'breaking', bg = 'blue', headline = '', channel = 'NEWS 24', ticker = '', full = false, seed = 1 } = {}) {
  const key = `em-news|${look.id}|${expr}|${pose}|${talk}|${kicker}|${bg}|${headline}|${channel}|${full}|${seed}`;
  return paintedTexture(key, 512, 288, (x, w, h) => {
    const R = rng(seed), [c0, c1] = BG[bg] || BG.blue;
    // studio backdrop: a deep gradient, light streaks, soft bokeh, a faint globe grid
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, c0); g.addColorStop(1, c1); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.globalAlpha = 0.18; x.fillStyle = '#ffffff'; for (let k = 0; k < 5; k++) { x.beginPath(); const sx = R() * w; x.moveTo(sx, 0); x.lineTo(sx + 40, 0); x.lineTo(sx - 120, h); x.lineTo(sx - 160, h); x.closePath(); x.fill(); }
    x.globalAlpha = 0.22; for (let k = 0; k < 14; k++) { x.beginPath(); x.arc(R() * w, R() * h * 0.7, 6 + R() * 18, 0, Math.PI * 2); x.fillStyle = R() < 0.5 ? '#ffffff' : '#ffd27a'; x.fill(); }
    x.globalAlpha = 0.12; x.strokeStyle = '#ffffff'; x.lineWidth = 1; x.beginPath(); x.arc(w * 0.78, h * 0.42, 70, 0, Math.PI * 2); x.stroke(); for (let k = -2; k <= 2; k++) { x.beginPath(); x.ellipse(w * 0.78, h * 0.42, Math.abs(k) * 22 + 6, 70, 0, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.moveTo(w * 0.78 - 70, h * 0.42 + k * 26); x.lineTo(w * 0.78 + 70, h * 0.42 + k * 26); x.stroke(); }
    x.globalAlpha = 1;
    if (full) {
      // a full-screen alert: red field, the word huge, hazard stripes
      x.fillStyle = 'rgba(160,10,20,0.85)'; x.fillRect(0, 0, w, h);
      for (let k = -2; k < 14; k++) { x.fillStyle = k % 2 ? '#f2c230' : '#141414'; x.beginPath(); x.moveTo(k * 44, 0); x.lineTo(k * 44 + 22, 0); x.lineTo(k * 44 + 2, 22); x.lineTo(k * 44 - 20, 22); x.closePath(); x.fill(); x.beginPath(); x.moveTo(k * 44, h - 22); x.lineTo(k * 44 + 22, h - 22); x.lineTo(k * 44 + 2, h); x.lineTo(k * 44 - 20, h); x.closePath(); x.fill(); }
    }
    // the speaker: head and shoulders from the card, a little left of centre like a press statement
    if (look) {
      const img = cardTextures(look, pose, talk ? exprVariant(expr, 'talk') : expr).map.image, k = FIG_SCALE;
      const cy = (40 + 0.19 * 1024 + FIG_TOP) * k, r = 0.19 * 1024 * k;          // head centre and radius in the card canvas
      // head centre at 36 % of the frame height, head and shoulders above the lower third
      const sx = img.width / 2 - r * 2.25, sy = cy - r * 1.8, sw = r * 4.5, sh = r * 5.0;
      const dh = full ? h * 0.9 : h, dw = (dh * sw) / sh, dx = full ? w / 2 - dw / 2 : w * 0.3 - dw / 2, dy = full ? h * 0.02 : 0;
      x.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    }
    // LIVE bug and channel logo
    x.fillStyle = '#d0101c'; x.fillRect(14, 12, 58, 24); x.fillStyle = '#ffffff'; x.font = '900 17px Montserrat'; x.textBaseline = 'middle'; x.fillText('LIVE', 23, 25);
    x.beginPath(); x.arc(84, 24, 5, 0, Math.PI * 2); x.fillStyle = '#ff4040'; x.fill();
    x.fillStyle = 'rgba(255,255,255,0.92)'; x.fillRect(w - 112, 12, 98, 26); x.fillStyle = '#0b2a5a'; x.font = '900 15px Montserrat'; x.fillText(channel, w - 104, 26);
    if (full) {
      x.fillStyle = '#ffffff'; x.font = '900 64px Montserrat'; x.textAlign = 'center'; x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 10;
      const size = Math.min(64, (64 * (w - 40)) / x.measureText(headline).width); x.font = `900 ${size}px Montserrat`; x.fillText(headline, w / 2, h * 0.82); x.shadowBlur = 0; x.textAlign = 'left';
      return;
    }
    // lower third: the kicker, the headline bar, the ticker
    const [kt, kc] = KICK[kicker] || KICK.breaking, y0 = h - 96;
    x.font = '900 16px Montserrat'; const kw = x.measureText(kt).width + 22;
    x.fillStyle = kc; x.fillRect(16, y0, kw, 26); x.fillStyle = '#ffffff'; x.fillText(kt, 27, y0 + 13);
    x.fillStyle = '#f4f4f4'; x.fillRect(16, y0 + 26, w - 32, 38); x.fillStyle = kc; x.fillRect(16, y0 + 26, 6, 38);
    x.fillStyle = '#111111'; let fs = 26; x.font = `900 ${fs}px Montserrat`; const tw = x.measureText(headline).width; if (tw > w - 60) { fs = Math.floor((fs * (w - 60)) / tw); x.font = `900 ${fs}px Montserrat`; } x.fillText(headline, 30, y0 + 46);
    x.fillStyle = '#0d0f14'; x.fillRect(0, h - 26, w, 26); x.fillStyle = '#f2c230'; x.fillRect(0, h - 26, 70, 26); x.fillStyle = '#111'; x.font = '900 13px Montserrat'; x.fillText('LATEST', 10, h - 13);
    x.fillStyle = '#ffffff'; x.font = '900 12px Montserrat'; x.fillText(ticker, 80, h - 13);
  }, { repeat: false });
}
