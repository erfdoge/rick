// Figure test: the cast and the expressions, on a plain stage.
import { Card, film, frameShot, shotCam, World } from 'cutout';
import * as THREE from 'three';
import { CHILD, EXPERTS, SEAT_HOLDERS, YOU_CROWNED } from '/series/emperor/cast.js';

function stage() {
  const w = new World({ grade: 'interior' });
  w.scene.background = new THREE.Color('#cdbfa8');
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#b89b78' })); floor.receiveShadow = true; w.scene.add(floor);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 20), new THREE.MeshLambertMaterial({ color: '#d8c8ae' })); wall.position.set(0, 10, -4); w.scene.add(wall);
  w.scene.add(new THREE.HemisphereLight('#ffffff', '#806040', 1.2));
  const sun = new THREE.DirectionalLight('#fff4e0', 2.2); sun.position.set(-4, 8, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); sun.userData.dir = sun.position.clone().normalize(); w.scene.add(sun); w.sun = sun;
  return w;
}
const row = (looks, exprs = [], poses = []) => () => {
  const w = stage(); const cards = looks.map((l, i) => w.addCard(new Card(l, { pose: poses[i] || 'stand', expr: exprs[i] || 'neutral' })).at((i - (looks.length - 1) / 2) * 0.95, 0, (i % 2) * 0.2));
  w.cameraFn = shotCam(frameShot(cards, { size: 'full', fov: 50 }), null);
  return w;
};
const faces = (look, exprs) => () => {
  const w = stage(); const cards = exprs.map((e, i) => w.addCard(new Card({ ...look, id: `${look.id}-${e}` }, { expr: e, name: `${look.id}-${e}` })).at((i - (exprs.length - 1) / 2) * 0.95, 0, 0));
  cards.forEach((c) => { c.blinks = false; });
  w.cameraFn = shotCam(frameShot(cards, { size: 0.14, fov: 45, headAt: 0.45 }), null);
  return w;
};
const E = EXPERTS;
const faces2 = (looks, exprs) => () => { const w = stage(); const cards = looks.map((l, i) => w.addCard(new Card(l, { expr: exprs[i] })).at((i - (looks.length - 1) / 2) * 0.95, 0, 0)); w.cameraFn = shotCam(frameShot(cards, { size: 0.2, fov: 40, headAt: 0.42 }), null); return w; };
export default film({ words: [], caption: false, shots: [
  { from: 0, to: 1, build: row(SEAT_HOLDERS.slice(0, 4), ['grin', 'sly', 'unimpressed', 'smug'], ['hips', 'stand', 'point', 'stand']) },
  { from: 1, to: 2, build: row(SEAT_HOLDERS.slice(4), ['sly', 'smug', 'angry'], ['stand', 'thumb', 'hips']) },
  { from: 2, to: 3, build: row([YOU_CROWNED, CHILD, E.doctor, E.farmer], ['determined', 'sad', 'happy', 'neutral'], ['stand', 'stand', 'wave', 'shrug']) },
  { from: 3, to: 4, build: row([E.engineer, E.teacher, E.economist, E.hydrologist], ['happy', 'shout', 'unimpressed', 'surprised'], ['point', 'raise', 'stand', 'cheer']) },
  { from: 4, to: 5, build: row([E.peacekeeper, E.elder, YOU_CROWNED], ['neutral', 'smile', 'nervous'], ['stand', 'stand', 'shrug']) },
  { from: 5, to: 6, build: faces({ style: 'detailed', id: 'f', outfit: 'suit', body: '#4a2f6a', tie: '#d4a72c', beard: 'walrus', hat: 'tophat', hatColor: '#222' }, ['laugh', 'unimpressed', 'nervous', 'shout']) },
  { from: 6, to: 7, build: faces2(SEAT_HOLDERS.slice(0, 4), ['sly', 'grin', 'unimpressed', 'smug']) },
  { from: 7, to: 8, build: faces2(SEAT_HOLDERS.slice(4), ['angry', 'sly', 'neutral']) },
  { from: 8, to: 9, build: row([SEAT_HOLDERS[0], SEAT_HOLDERS[1], E.farmer], ['grin', 'sly', 'neutral'], ['sit', 'sitRaise', 'sitPoint']) },
] });
