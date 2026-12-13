// Caption layer (STYLE_SPEC §7): Montserrat 900, 72 px, white, lowercase as given, tracking −3 px,
// black outline 5 px, shadow (+4, +5) blur 2 at 0.9, centred, centre at 70 % of the frame height.
// Drawn into a band texture that the grade pass lays over the finished (blurred, graded) frame.
import * as THREE from 'three';

export const CAPTION = { size: 72, weight: 900, tracking: -3, outline: 5, shadowX: 4, shadowY: 5, shadowBlur: 2, shadowAlpha: 0.9, centreY: 0.70, fill: '#ffffff', ink: '#000000' };
const FW = 1080, FH = 1920, BAND = 240;

export function captionLayer({ font = 'Montserrat' } = {}) {
  const canvas = document.createElement('canvas'); canvas.width = FW; canvas.height = BAND;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace; texture.generateMipmaps = false;
  texture.minFilter = THREE.NearestFilter; texture.magFilter = THREE.NearestFilter;   // 1:1 pixels
  const cy = CAPTION.centreY * FH;
  const top = Math.round(cy - BAND / 2);
  // rect in uv (y up): x0, y0, x1, y1
  const rect = new THREE.Vector4(0, 1 - (top + BAND) / FH, 1, 1 - top / FH);
  let current = null;

  function draw(text) {
    ctx.clearRect(0, 0, FW, BAND);
    if (!text) return;
    ctx.font = `${CAPTION.weight} ${CAPTION.size}px "${font}"`;
    ctx.letterSpacing = `${CAPTION.tracking}px`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.miterLimit = 2;
    const x = FW / 2, y = BAND / 2 + 2;
    // shadow of the outlined word
    ctx.save();
    ctx.shadowColor = `rgba(0,0,0,${CAPTION.shadowAlpha})`; ctx.shadowBlur = CAPTION.shadowBlur;
    ctx.shadowOffsetX = CAPTION.shadowX; ctx.shadowOffsetY = CAPTION.shadowY;
    ctx.strokeStyle = CAPTION.ink; ctx.lineWidth = CAPTION.outline * 2; ctx.strokeText(text, x, y);
    ctx.fillStyle = CAPTION.ink; ctx.fillText(text, x, y);
    ctx.restore();
    // outline then fill
    ctx.strokeStyle = CAPTION.ink; ctx.lineWidth = CAPTION.outline * 2; ctx.strokeText(text, x, y);
    ctx.fillStyle = CAPTION.fill; ctx.fillText(text, x, y);
  }

  /** Set the caption text; returns true when there is something to draw. Re-uploads only on change. */
  function set(text) {
    if (text !== current) { current = text; draw(text); texture.needsUpdate = true; }
    return !!text;
  }
  return { texture, rect, set, canvas };
}
