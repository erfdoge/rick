import { Card, film, frameShot, shotCam, World } from 'cutout';
import { SEAT_HOLDERS } from '/series/emperor/cast.js';
import { buildHall, SEATS, THRONE } from '/series/emperor/hall.js';
const K = (pos, look, fov = 60) => ({ pos, look, fov });
function hall() { const w = new World(); const h = buildHall(w); const cards = SEATS.map((s, i) => w.addCard(new Card(SEAT_HOLDERS[i], { pose: 'sit', expr: i % 2 ? 'sly' : 'grin' })).at(...s.holder)); cards.forEach((c) => { c.behind = true; }); return { w, h, cards }; }
export default film({ words: [], caption: false, shots: [
  { from: 0, to: 1, build: () => { const { w } = hall(); w.cameraFn = shotCam(K([0, 2.1, 3.2], [0, 1.6, -8], 58), null); return w; } },
  { from: 1, to: 2, build: () => { const { w, cards } = hall(); w.cameraFn = shotCam(K([1.6, 1.5, -0.6], [-1.0, 1.3, -6], 52), null); return w; } },
  { from: 2, to: 3, build: () => { const { w, h } = hall(); w.focus = h.throne; w.cameraFn = shotCam(K([0, 1.4, -10.5], [0, 3.2, THRONE.z], 55), null); return w; } },
  { from: 3, to: 4, build: () => { const { w, h, cards } = hall(); h.chairs[1].userData.flash(1); w.focus = cards[1]; w.cameraFn = shotCam(K([-0.3, 1.45, -4.6], [1.3, 1.55, -4.4], 50), null); return w; } },
] });
