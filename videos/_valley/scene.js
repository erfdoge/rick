import { Card, film, frameShot, shotCam, World } from 'cutout';
import { CHILD } from '/series/emperor/cast.js';
import { buildValley, cup, FACTORY, riverX, TOWN, BORDER_Z, heightAt } from '/series/emperor/valley.js';
const K = (pos, look, fov = 60) => ({ pos, look, fov });
function v(opts) { const w = new World(); const V = buildValley(w, opts); const c = w.addCard(new Card(CHILD, { pose: 'hold', expr: 'sad' })).at(...V.childAt); c.group.scale.setScalar(0.68); c.hold(cup(), { hand: 'hold', scale: 1.6 }); return { w, V, c }; }
export default film({ words: [], caption: false, shots: [
  { from: 0, to: 1, build: () => { const { w } = v({}); w.cameraFn = shotCam(K([40, 34, 40], [0, 0, -14], 62), null); return w; } },
  { from: 1, to: 2, build: () => { const { w } = v({}); const z = FACTORY.z; w.cameraFn = shotCam(K([riverX(z) + 9, 4, z + 14], [riverX(z) - 6, 2, z], 58), null); return w; } },
  { from: 2, to: 3, build: () => { const { w, c } = v({}); w.cameraFn = shotCam(frameShot([c], { size: 'medium', yaw: -0.6, x: 0.45 }), null); return w; } },
  { from: 3, to: 4, build: () => { const { w, c } = v({ clear: 1, wetland: 1, factoryOn: false }); w.cameraFn = shotCam(K([riverX(TOWN.z) + 22, 10, TOWN.z + 22], [riverX(TOWN.z), 0, TOWN.z - 4], 60), null); return w; } },
] });
