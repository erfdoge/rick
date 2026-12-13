// On-screen text for the series (drawn on the film's HUD layer, under the captions): the countdown clock with its day
// label, headlines, the reach counter, the end card. All functions draw on a 1080 × 1920 canvas context.
const FONT = 'Montserrat';

/** "HH:MM:SS" for a number of seconds left in the day. */
export const hms = (sec) => { const s = Math.max(0, Math.round(sec)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((v) => String(v).padStart(2, '0')).join(':'); };

/**
 * The clock: white digits on a dark glass plate at the top of the frame, DAY n OF 7 above. Options: alpha (fade), red
 * (under ten minutes), glitch (0..1: the digits stutter and split), scale (a pop when it appears).
 */
export function drawClock(x, { time = '24:00:00', day = 1, alpha = 1, red = false, glitch = 0, scale = 1, t = 0 } = {}) {
  if (alpha <= 0.01) return false;
  x.save(); x.globalAlpha = alpha; x.translate(540, 210); x.scale(scale, scale);
  // plate
  x.fillStyle = 'rgba(8,8,12,0.72)'; x.beginPath(); x.roundRect(-330, -110, 660, 210, 36); x.fill();
  x.lineWidth = 4; x.strokeStyle = red ? 'rgba(255,90,80,0.9)' : 'rgba(255,225,160,0.75)'; x.stroke();
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `900 40px ${FONT}`; x.fillStyle = red ? '#ff7a6a' : '#ffe39a'; x.letterSpacing = '6px'; x.fillText(`DAY ${day} OF 7`, 0, -62); x.letterSpacing = '0px';
  x.font = `900 118px ${FONT}`;
  const col = red ? '#ff5a4a' : '#ffffff';
  if (glitch > 0.01) {
    const j = Math.sin(t * 97) * 14 * glitch, k = Math.sin(t * 61 + 1) * 10 * glitch;
    x.globalAlpha = alpha * 0.7; x.fillStyle = '#ff2a4a'; x.fillText(time, -j, 22 + k * 0.3); x.fillStyle = '#2ae0ff'; x.fillText(time, j, 22 - k * 0.3);
    x.globalAlpha = alpha;
    for (let i = 0; i < 4; i++) { const y = -40 + ((Math.sin(t * 13 + i * 7) + 1) / 2) * 120; x.save(); x.beginPath(); x.rect(-330, y, 660, 10 + i * 4); x.clip(); x.fillStyle = col; x.fillText(time, Math.sin(t * 40 + i) * 30 * glitch, 22); x.restore(); }
  }
  x.shadowColor = red ? 'rgba(255,60,40,0.9)' : 'rgba(255,220,150,0.6)'; x.shadowBlur = 24; x.fillStyle = col; x.fillText(time, 0, 22);
  x.restore();
  return true;
}

/** A flashing headline banner (CHAOS / PANIC / COLLAPSE): red band, white heavy type, tilted; k 0..1 is its pop. */
export function drawHeadline(x, text, { y = 560, k = 1, tilt = -0.06, color = '#d8101e' } = {}) {
  if (k <= 0.01) return false;
  x.save(); x.translate(540, y); x.rotate(tilt); const s = 0.7 + 0.3 * Math.min(1, k * 1.4); x.scale(s, s); x.globalAlpha = Math.min(1, k * 2);
  x.fillStyle = color; x.fillRect(-560, -80, 1120, 160);
  x.fillStyle = '#ffffff'; x.fillRect(-560, -80, 1120, 10); x.fillRect(-560, 70, 1120, 10);
  x.font = `900 124px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffffff'; x.fillText(text, 0, 8);
  x.restore();
  return true;
}

/** The reach counter: a big glowing number with a small label under it. */
export function drawCounter(x, value, label, { y = 330, alpha = 1, pop = 1 } = {}) {
  if (alpha <= 0.01) return false;
  x.save(); x.globalAlpha = alpha; x.translate(540, y); x.scale(pop, pop); x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(10,30,50,0.55)'; x.beginPath(); x.roundRect(-430, -95, 860, 210, 40); x.fill();
  x.font = `900 ${value.length > 9 ? 96 : 120}px ${FONT}`; x.shadowColor = 'rgba(90,220,255,0.9)'; x.shadowBlur = 30; x.fillStyle = '#ffffff'; x.fillText(value, 0, -8);
  x.shadowBlur = 0; x.font = `900 38px ${FONT}`; x.fillStyle = '#9fe8ff'; x.fillText(label, 0, 76);
  x.restore();
  return true;
}

/** A big checkmark (the day's question answered). */
export function drawCheck(x, { cx = 540, cy = 640, r = 120, k = 1 } = {}) {
  if (k <= 0.01) return false;
  x.save(); x.translate(cx, cy); x.globalAlpha = Math.min(1, k * 2); const s = 0.6 + 0.4 * Math.min(1, k * 1.3); x.scale(s, s);
  x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fillStyle = 'rgba(20,60,30,0.75)'; x.fill(); x.lineWidth = 10; x.strokeStyle = '#6fe08a'; x.stroke();
  const u = Math.min(1, k * 1.6); x.beginPath(); x.moveTo(-r * 0.5, 0); x.lineTo(-r * 0.12, r * 0.38); if (u > 0.4) x.lineTo(-r * 0.12 + (r * 0.68) * ((u - 0.4) / 0.6), r * 0.38 - (r * 0.85) * ((u - 0.4) / 0.6)); x.lineWidth = 26; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#ffffff'; x.stroke();
  x.font = `900 44px ${FONT}`; x.textAlign = 'center'; x.fillStyle = '#ffffff'; x.fillText('DAY 1', 0, r + 60);
  x.restore();
  return true;
}

/** The end card: Join the Evolution at Hydropunk.org. */
export function drawEndCard(x, { alpha = 1 } = {}) {
  if (alpha <= 0.01) return false;
  x.save(); x.globalAlpha = alpha; x.textAlign = 'center'; x.textBaseline = 'middle';
  const g = x.createLinearGradient(0, 640, 0, 1240); g.addColorStop(0, 'rgba(5,20,35,0)'); g.addColorStop(0.3, 'rgba(5,20,35,0.6)'); g.addColorStop(0.7, 'rgba(5,20,35,0.6)'); g.addColorStop(1, 'rgba(5,20,35,0)'); x.fillStyle = g; x.fillRect(0, 640, 1080, 600);
  x.font = `900 70px ${FONT}`; x.fillStyle = '#ffffff'; x.fillText('JOIN THE EVOLUTION', 540, 880);
  x.font = `900 92px ${FONT}`; x.shadowColor = 'rgba(90,220,255,0.9)'; x.shadowBlur = 30; x.fillStyle = '#8fe8ff'; x.fillText('Hydropunk.org', 540, 1000);
  x.restore();
  return true;
}
