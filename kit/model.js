// glTF models (.glb / .gltf from models/): loaded once, fitted to metres, lit like the rest of the kit.
//
//   const shuttle = await loadModel('/models/space-shuttle.glb', { height: 20, turn: Math.PI });   // top of scene.js
//   pad.add(shuttle());                                                                            // in a shot's build()
//
// The fitted copy stands on y = 0, centred on x/z (or on `centre`, a model-space [x, z] such as a rocket's main axis),
// turned by `turn` radians about y, scaled so it is `height` metres tall (or by `scale`). Every material becomes the
// kit's Lambert material with the same colour, texture and vertex colours, so the model takes the kit's sun, fill and
// grade like the props built from primitives. Meshes cast and receive shadows.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const toLambert = (m) => {
  const l = new THREE.MeshLambertMaterial({
    color: m.color ? m.color.clone() : new THREE.Color('#ffffff'), map: m.map || null, vertexColors: !!m.vertexColors,
    transparent: !!m.transparent, opacity: m.opacity ?? 1, alphaTest: m.alphaTest || 0, side: m.side,
    emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0), emissiveMap: m.emissiveMap || null,
  });
  l.name = m.name; return l;
};

/**
 * Loads a model once and returns make() → a fresh fitted copy (a THREE.Group) for each shot. Options: `height` (metres;
 * default 2) or `scale`, `turn` (radians about y), `centre` ([x, z] in model units), `lambert` (default true).
 * make().userData: { size: [w, h, d] in metres, toWorld([x, y, z] model units) → [x, y, z] in the copy's metres }.
 */
export async function loadModel(url, { height = 2, scale, turn = 0, centre, lambert = true } = {}) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const src = gltf.scene;
  src.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(src), size = box.getSize(new THREE.Vector3());
  const k = scale ?? height / Math.max(size.y, 1e-6);
  const [cx, cz] = centre || [(box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2];
  let tris = 0;
  src.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    if (lambert) o.material = Array.isArray(o.material) ? o.material.map(toLambert) : toLambert(o.material);
    tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  if (tris > 100000) console.warn(`${url}: ${Math.round(tris / 1000)}k triangles; keep models under about 100k so renders stay fast`);
  const c = Math.cos(turn), s = Math.sin(turn);
  const toWorld = ([x, y, z]) => { const dx = (x - cx) * k, dz = (z - cz) * k; return [c * dx + s * dz, (y - box.min.y) * k, -s * dx + c * dz]; };
  return () => {
    const g = new THREE.Group(), inner = src.clone(true);
    inner.position.set(-cx, -box.min.y, -cz);
    const turnG = new THREE.Group(); turnG.rotation.y = turn; turnG.scale.setScalar(k); turnG.add(inner); g.add(turnG);
    g.name = url.split('/').pop();
    g.userData.size = [size.x * k, size.y * k, size.z * k];
    g.userData.toWorld = toWorld;
    return g;
  };
}
