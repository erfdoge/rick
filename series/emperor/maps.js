// Maps: the political world map covered in borders, and the new map of rivers and valleys (series props).
import { paintedTexture, rng } from 'cutout';
import { parchment } from './common.js';

// rough continent outlines, [lon, lat]
const LAND = [
  [[-168, 65], [-150, 71], [-125, 70], [-95, 72], [-82, 66], [-65, 60], [-55, 52], [-66, 45], [-70, 42], [-76, 35], [-81, 31], [-80, 25], [-84, 30], [-90, 29], [-97, 27], [-97, 21], [-92, 18], [-88, 16], [-83, 10], [-79, 8], [-85, 13], [-92, 15], [-105, 20], [-112, 30], [-118, 34], [-124, 41], [-124, 48], [-133, 56], [-150, 60], [-165, 60]],
  [[-79, 8], [-75, 11], [-62, 10], [-52, 5], [-50, 0], [-40, -3], [-35, -7], [-39, -15], [-41, -22], [-48, -26], [-53, -33], [-58, -38], [-62, -40], [-65, -47], [-68, -54], [-74, -51], [-73, -42], [-71, -30], [-70, -18], [-76, -14], [-81, -6], [-80, 0], [-78, 2]],
  [[-10, 36], [-9, 43], [-2, 44], [-1, 49], [5, 51], [8, 54], [10, 58], [5, 61], [10, 64], [18, 69], [28, 71], [40, 68], [44, 66], [60, 69], [70, 73], [80, 72], [100, 77], [112, 76], [130, 72], [145, 72], [160, 69], [175, 66], [178, 63], [165, 60], [160, 55], [155, 52], [143, 53], [140, 47], [133, 43], [129, 40], [127, 36], [122, 37], [121, 31], [119, 25], [112, 22], [108, 21], [106, 17], [109, 12], [105, 9], [103, 12], [100, 13], [100, 8], [98, 10], [97, 16], [94, 18], [92, 22], [89, 22], [87, 21], [80, 16], [79, 10], [77, 8], [73, 16], [72, 21], [67, 24], [61, 25], [57, 26], [56, 27], [51, 30], [48, 30], [44, 30], [36, 36], [31, 37], [27, 37], [26, 40], [24, 38], [22, 37], [20, 40], [19, 42], [15, 45], [13, 45], [12, 44], [16, 41], [16, 38], [12, 38], [10, 44], [7, 44], [3, 43], [0, 39], [-1, 37], [-6, 36]],
  [[-17, 15], [-17, 21], [-13, 27], [-9, 31], [-6, 35], [1, 37], [10, 37], [11, 33], [20, 31], [25, 32], [32, 31], [34, 28], [38, 21], [43, 13], [51, 12], [49, 7], [43, 0], [40, -6], [40, -15], [36, -20], [35, -25], [32, -29], [27, -34], [20, -35], [17, -29], [12, -17], [13, -6], [9, -1], [9, 4], [4, 6], [-3, 5], [-8, 4], [-13, 8], [-16, 12]],
  [[35, 30], [44, 30], [48, 30], [51, 25], [56, 25], [59, 22], [55, 17], [45, 13], [43, 13], [39, 21], [35, 28]],
  [[114, -22], [122, -17], [129, -14], [131, -11], [136, -12], [137, -16], [141, -11], [145, -15], [146, -19], [151, -24], [153, -28], [151, -34], [147, -38], [140, -38], [135, -35], [131, -31], [124, -33], [116, -35], [114, -30]],
  [[-45, 60], [-35, 66], [-22, 70], [-20, 78], [-30, 83], [-60, 82], [-70, 78], [-58, 75], [-55, 68], [-50, 63]],
  [[-6, 50], [1, 51], [1, 53], [-2, 56], [-3, 58], [-6, 58], [-5, 55], [-3, 54], [-5, 52]],
  [[130, 31], [134, 34], [140, 35], [141, 38], [142, 42], [145, 44], [141, 45], [140, 41], [136, 37], [132, 34]],
  [[44, -25], [47, -25], [50, -15], [49, -12], [45, -16], [43, -22]],
  [[95, 5], [105, -6], [115, -8], [120, -9], [119, -5], [110, -2], [105, 2], [98, 5]],
  [[-180, -70], [-120, -72], [-60, -64], [0, -70], [60, -67], [120, -66], [180, -70], [180, -90], [-180, -90]],
];
const proj = (w, h) => ([lon, lat]) => [((lon + 180) / 360) * w, ((90 - lat) / 180) * h];
function landPath(x, w, h) { const P = proj(w, h); x.beginPath(); for (const poly of LAND) { poly.forEach((p, i) => { const [px, py] = P(p); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.closePath(); } }

/** The political map: pastel countries cut by hard red borders, on parchment, with a frame and a compass. */
export const worldMapTex = () => paintedTexture('em-worldmap', 2048, 1024, (x, w, h) => {
  parchment(x, w, h, 7);
  // ocean wash and grid
  x.fillStyle = 'rgba(70,120,150,0.22)'; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(60,70,90,0.18)'; x.lineWidth = 2; for (let i = 1; i < 12; i++) { x.beginPath(); x.moveTo((i * w) / 12, 0); x.lineTo((i * w) / 12, h); x.stroke(); } for (let j = 1; j < 6; j++) { x.beginPath(); x.moveTo(0, (j * h) / 6); x.lineTo(w, (j * h) / 6); x.stroke(); }
  // countries: nearest-seed cells over the land, nudged by noise so borders wiggle like real ones
  const sw = 1024, shh = 512, m = document.createElement('canvas'); m.width = sw; m.height = shh; const mx = m.getContext('2d');
  landPath(mx, sw, shh); mx.fillStyle = '#fff'; mx.fill();
  const mask = mx.getImageData(0, 0, sw, shh).data, R = rng(31), seeds = [];
  while (seeds.length < 90) { const sx = Math.floor(R() * sw), sy = Math.floor(R() * shh * 0.86); if (mask[(sy * sw + sx) * 4] > 128) seeds.push([sx, sy]); }
  const cell = new Int16Array(sw * shh).fill(-1);
  for (let y = 0; y < shh; y++) for (let xx = 0; xx < sw; xx++) {
    const i = y * sw + xx; if (mask[i * 4] < 128) continue;
    const nx = xx + 9 * Math.sin(y * 0.07) + 6 * Math.sin(xx * 0.05 + y * 0.03), ny = y + 9 * Math.cos(xx * 0.06);
    let best = 0, bd = 1e12; for (let k = 0; k < seeds.length; k++) { const dx = nx - seeds[k][0], dy = ny - seeds[k][1], d = dx * dx + dy * dy; if (d < bd) { bd = d; best = k; } }
    cell[i] = best;
  }
  const pal = ['#e8c98f', '#cfe0a6', '#f0b6a0', '#c6d6ec', '#e6d0ef', '#f4e2a2', '#bfe3d3', '#f2c7c7', '#d9cfa8', '#c9e7b8'];
  const img = mx.createImageData(sw, shh), d = img.data;
  for (let y = 0; y < shh; y++) for (let xx = 0; xx < sw; xx++) {
    const i = y * sw + xx, c = cell[i]; if (c < 0) continue;
    const border = (xx > 0 && cell[i - 1] !== c && cell[i - 1] >= 0) || (y > 0 && cell[i - sw] !== c && cell[i - sw] >= 0) || (xx < sw - 1 && cell[i + 1] !== c && cell[i + 1] >= 0) || (y < shh - 1 && cell[i + sw] !== c && cell[i + sw] >= 0);
    const col = border ? [180, 20, 30] : pal[c % pal.length].match(/\w\w/g).map((v) => parseInt(v, 16));
    d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255;
  }
  mx.putImageData(img, 0, 0);
  x.imageSmoothingEnabled = true; x.drawImage(m, 0, 0, w, h);
  // coastlines, rivers, a compass rose, a frame
  landPath(x, w, h); x.lineWidth = 4; x.strokeStyle = '#3a2a1a'; x.stroke();
  x.strokeStyle = '#2f78b8'; x.lineWidth = 3; const RR = rng(41);
  for (let k = 0; k < 26; k++) { const s = seeds[Math.floor(RR() * seeds.length)]; let px = (s[0] / sw) * w, py = (s[1] / shh) * h; x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 9; j++) { px += (RR() - 0.5) * 40; py += (RR() - 0.3) * 30; x.lineTo(px, py); } x.stroke(); }
  x.save(); x.translate(w * 0.9, h * 0.78); x.fillStyle = '#3a2a1a'; for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.moveTo(0, -70); x.lineTo(12, 0); x.lineTo(-12, 0); x.closePath(); x.fill(); } x.beginPath(); x.arc(0, 0, 18, 0, Math.PI * 2); x.fillStyle = '#c9952c'; x.fill(); x.restore();
  x.lineWidth = 18; x.strokeStyle = '#5a3a1a'; x.strokeRect(9, 9, w - 18, h - 18); x.lineWidth = 4; x.strokeStyle = '#c9952c'; x.strokeRect(26, 26, w - 52, h - 52);
}, { repeat: false });

/** The new map: no borders, only watersheds: deep blue land, glowing river trees, soft basin outlines. */
export const riverMapTex = () => paintedTexture('em-rivermap', 2048, 1024, (x, w, h) => {
  x.fillStyle = '#071a2e'; x.fillRect(0, 0, w, h);
  landPath(x, w, h); x.fillStyle = '#0e3a4f'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#7fe0ff'; x.stroke();
  x.save(); landPath(x, w, h); x.clip();
  const R = rng(51);
  // branching river trees glowing cyan, each a watershed
  const tree = (px, py, ang, len, wd, depth) => {
    if (depth > 6 || len < 6) return;
    const ex = px + Math.cos(ang) * len, ey = py + Math.sin(ang) * len;
    x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo((px + ex) / 2 + (R() - 0.5) * len * 0.5, (py + ey) / 2 + (R() - 0.5) * len * 0.5, ex, ey);
    x.lineWidth = wd; x.strokeStyle = `rgba(120,230,255,${0.5 + 0.5 / (depth + 1)})`; x.shadowColor = '#5fe6ff'; x.shadowBlur = 12; x.stroke();
    const n = 2 + (R() < 0.4 ? 1 : 0); for (let k = 0; k < n; k++) tree(ex, ey, ang + (R() - 0.5) * 1.6, len * (0.55 + R() * 0.25), wd * 0.7, depth + 1);
  };
  for (let k = 0; k < 70; k++) { const px = R() * w, py = R() * h * 0.85; tree(px, py, R() * Math.PI * 2, 30 + R() * 40, 5, 0); }
  x.restore();
  x.lineWidth = 18; x.strokeStyle = '#0b2a40'; x.strokeRect(9, 9, w - 18, h - 18); x.lineWidth = 4; x.strokeStyle = '#7fe0ff'; x.strokeRect(26, 26, w - 52, h - 52);
}, { repeat: false });
