#!/usr/bin/env node
// What a downloaded model is: its credit (title, author, licence, link: Sketchfab writes them into the file), size,
// triangles, materials and bounds, so it can be scaled and credited.
//
//   node tools/model-info.mjs models/<file>.glb
import fs from 'node:fs';

const file = process.argv[2];
if (!file || !fs.existsSync(file)) { console.error('usage: node tools/model-info.mjs models/<file>.glb'); process.exit(1); }
const buf = fs.readFileSync(file);
let j;
if (buf.readUInt32LE(0) === 0x46546c67) j = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
else j = JSON.parse(buf.toString('utf8'));
const ex = j.asset?.extras || {};
let tris = 0;
const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
for (const m of j.meshes || []) for (const p of m.primitives || []) {
  if ((p.mode ?? 4) !== 4) continue;
  const n = p.indices !== undefined ? j.accessors[p.indices].count : j.accessors[p.attributes.POSITION].count;
  tris += n / 3;
  const a = j.accessors[p.attributes.POSITION];
  if (a.min && a.max) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], a.min[k]); max[k] = Math.max(max[k], a.max[k]); }
}
console.log(`file:      ${file} (${(buf.length / 1e6).toFixed(2)} MB)`);
console.log(`title:     ${ex.title || '(not in the file: take it from the model page)'}`);
console.log(`author:    ${ex.author || '(not in the file: take it from the model page)'}`);
console.log(`licence:   ${ex.license || '(not in the file: take it from the model page)'}`);
console.log(`link:      ${ex.source || '(not in the file: take it from the model page)'}`);
console.log(`triangles: ${Math.round(tris).toLocaleString('en')}${tris > 100000 ? '  (over 100k: renders slow down; pick a lighter model)' : ''}`);
console.log(`materials: ${(j.materials || []).map((m) => m.name || '?').join(', ') || 'none'}; textures: ${(j.images || []).length}`);
if (Number.isFinite(min[0])) console.log(`mesh bounds (before node transforms): x ${min[0].toFixed(2)}…${max[0].toFixed(2)}, y ${min[1].toFixed(2)}…${max[1].toFixed(2)}, z ${min[2].toFixed(2)}…${max[2].toFixed(2)}`);
