// Caption layer: Montserrat 900, 76 px, white with a black outline and drop shadow, lowercase as given, centred at 70 %
// of the frame height. Each caption pops in (a quick scale overshoot and lift over 0.16 s); emphasised words (numbers,
// and any word the film marks) are yellow. Drawn into a band texture that the finish pass lays over the finished frame.
import * as THREE from 'three';

export const CAPTION = { size: 76, weight: 900, tracking: -3, outline: 6, shadowX: 4, shadowY: 6, shadowBlur: 3, shadowAlpha: 0.9, centreY: 0.70,
  fill: '#ffffff', emph: '#ffe14a', ink: '#000000', pop: 0.16, popFrom: 0.78, popOver: 1.07, lift: 14 };
const FW = 1080, FH = 1920, BAND = 260;

/** Pop-in scale and lift at `age` seconds after a caption appears. */
export function captionPop(age) {
  if (!(age >= 0) || age >= CAPTION.pop) return { s: 1, y: 0 };
  const u = age / CAPTION.pop;
  // fast rise to an overshoot at 45 %, then settle (a damped spring, as a pure function of time)
  const s = u < 0.45 ? CAPTION.popFrom + (CAPTION.popOver - CAPTION.popFrom) * (1 - (1 - u / 0.45) ** 3) : 1 + (CAPTION.popOver - 1) * Math.cos(((u - 0.45) / 0.55) * Math.PI / 2) ** 2;
  return { s, y: CAPTION.lift * (1 - Math.min(1, u / 0.6)) ** 2 };
}

export function captionLayer({ font = 'Montserrat' } = {}) {
  const canvas = document.createElement('canvas'); canvas.width = FW; canvas.height = BAND;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace; texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter; texture.magFilter = THREE.LinearFilter;
  const cy = CAPTION.centreY * FH;
  const top = Math.round(cy - BAND / 2);
  const rect = new THREE.Vector4(0, 1 - (top + BAND) / FH, 1, 1 - top / FH);   // in uv (y up): x0, y0, x1, y1
  let current = null;

  /** text: the caption; emph: indices of its words to colour (words split on spaces). */
  function draw(text, { s = 1, y = 0 } = {}, emph = []) {
    ctx.clearRect(0, 0, FW, BAND);
    if (!text) return;
    ctx.save();
    ctx.translate(FW / 2, BAND / 2 + 2 + y); ctx.scale(s, s);
    ctx.font = `${CAPTION.weight} ${CAPTION.size}px "${font}"`;
    ctx.letterSpacing = `${CAPTION.tracking}px`;
    ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.miterLimit = 2;
    const words = text.split(' '), space = ctx.measureText(' ').width, widths = words.map((w) => ctx.measureText(w).width);
    let total = widths.reduce((a, b) => a + b, 0) + space * (words.length - 1);
    const fit = Math.min(1, (FW - 80) / total);                 // long captions shrink to fit
    if (fit < 1) { ctx.scale(fit, fit); }
    let x = -total / 2;
    const at = words.map((w, i) => { const x0 = x; x += widths[i] + space; return x0; });
    ctx.textAlign = 'left';
    // shadow of the outlined words
    ctx.save();
    ctx.shadowColor = `rgba(0,0,0,${CAPTION.shadowAlpha})`; ctx.shadowBlur = CAPTION.shadowBlur; ctx.shadowOffsetX = CAPTION.shadowX; ctx.shadowOffsetY = CAPTION.shadowY;
    ctx.strokeStyle = CAPTION.ink; ctx.lineWidth = CAPTION.outline * 2; ctx.fillStyle = CAPTION.ink;
    words.forEach((w, i) => { ctx.strokeText(w, at[i], 0); ctx.fillText(w, at[i], 0); });
    ctx.restore();
    // outline then fill
    ctx.strokeStyle = CAPTION.ink; ctx.lineWidth = CAPTION.outline * 2;
    words.forEach((w, i) => { ctx.strokeText(w, at[i], 0); ctx.fillStyle = emph.includes(i) ? CAPTION.emph : CAPTION.fill; ctx.fillText(w, at[i], 0); });
    ctx.restore();
  }

  /**
   * Set the caption; pop: { age, emph } (seconds since it appeared, word indices to colour). Redraws only when the text,
   * the emphasis or the pop changes. Returns true when there is something to draw.
   */
  function set(text, { age = 1, emph = [] } = {}) {
    const p = captionPop(age);
    const key = `${text}|${emph.join(',')}|${p.s.toFixed(3)}|${p.y.toFixed(1)}`;
    if (key !== current) { current = key; draw(text, p, emph); texture.needsUpdate = true; }
    return !!text;
  }
  return { texture, rect, set, canvas };
}
