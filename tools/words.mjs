#!/usr/bin/env node
// Word timings for a video folder: writes words.json and words.js (what scene.js imports) from the voice.
//
//   node tools/words.mjs videos/<slug> --align        times every word of script.txt against vo.* (Node + ffmpeg only)
//   node tools/words.mjs videos/<slug> --whisper f.json   reads whisper.cpp's JSON (whisper-cli -ojf), when you have it
//
// --align reads vo.wav, vo.mp3 or vo.m4a, finds the pauses, matches them to the script's punctuation and spreads each
// phrase's words over its speech by syllables (about 0.1 s from the sound on a minute of narration). Shots cut on word
// indices, so a re-voiced line re-times every cut.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const V = path.resolve(argv[0] || '');
if (!fs.existsSync(V)) { console.error('usage: node tools/words.mjs videos/<slug> --align | --whisper file.json'); process.exit(1); }
const FF = process.env.FFMPEG || [path.join(KIT, 'node_modules', 'ffmpeg-static', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg')].find(fs.existsSync) || 'ffmpeg';

function write(words) {
  const list = words.map((w, i) => ({ i, w: w.w, start: +w.start.toFixed(3), end: +w.end.toFixed(3) }));
  fs.writeFileSync(path.join(V, 'words.json'), JSON.stringify(list, null, 0).replace(/},/g, '},\n'));
  fs.writeFileSync(path.join(V, 'words.js'), `// Word timings of the voice (seconds). Made by tools/words.mjs.\nexport default ${JSON.stringify(list)};\n`);
  console.log(`${list.length} words, ${list[0].start.toFixed(2)}–${list[list.length - 1].end.toFixed(2)} s -> words.json, words.js`);
  console.log(list.map((x) => `${x.i}:${x.w}@${x.start.toFixed(2)}`).join(' '));
}

if (arg('whisper')) {
  const j = JSON.parse(fs.readFileSync(arg('whisper'), 'utf8')), out = [];
  for (const seg of j.transcription) for (const t of seg.tokens) {
    if (t.text.startsWith('[_')) continue;
    const a = t.offsets.from / 1000, b = t.offsets.to / 1000;
    if (t.text.startsWith(' ') || !out.length) out.push({ w: t.text.trim(), start: a, end: b }); else { out[out.length - 1].w += t.text; out[out.length - 1].end = b; }
  }
  write(out.filter((w) => w.w));
} else if (argv.includes('--align')) {
  const vo = ['vo.wav', 'vo.mp3', 'vo.m4a'].map((f) => path.join(V, f)).find(fs.existsSync);
  const scriptFile = path.join(V, 'script.txt');
  if (!vo || !fs.existsSync(scriptFile)) { console.error('needs vo.wav (or vo.mp3 / vo.m4a) and script.txt (the exact words read, one sentence or line per line) in the folder'); process.exit(1); }
  write(align(vo, fs.readFileSync(scriptFile, 'utf8')));
} else console.error('pick --align or --whisper file.json');

// --align: the voice's loudness every 10 ms gives its pauses; the script's punctuation says where pauses belong. A small
// dynamic-programming search matches pauses to word boundaries (sentence ends and commas want a pause, the middle of a
// phrase doesn't, each phrase's length should fit its syllables), then each phrase's words share its speech by syllables
// (a phrase-final word gets a little extra: speakers draw it out).
function align(vo, scriptText) {
  const r = spawnSync(FF, ['-v', 'error', '-i', vo, '-af', 'highpass=f=120,lowpass=f=5000', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) { console.error(`ffmpeg could not read ${vo}: ${r.stderr}`); process.exit(1); }
  const pcm = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length >> 2), HOP = 160, N = Math.floor(pcm.length / HOP);
  const db = new Float64Array(N);
  for (let f = 0; f < N; f++) { let e = 0; for (let k = f * HOP - 80; k < f * HOP + 240; k++) { const v = pcm[k] || 0; e += v * v; } db[f] = 10 * Math.log10(e / 320 + 1e-10); }
  const sorted = [...db].sort((x, y) => x - y), floor = sorted[Math.floor(N * 0.05)], loud = sorted[Math.floor(N * 0.95)];
  const quiet = floor + 0.32 * (loud - floor), T = (f) => f / 100;
  // speech stretches: runs above the threshold, split at every gap of 0.03 s or more (short gaps are often a comma
  // said quickly, sometimes a consonant; the search below weighs that)
  let st = [], f0 = -1;
  for (let f = 0; f <= N; f++) { const on = f < N && db[f] > quiet; if (on && f0 < 0) f0 = f; if (!on && f0 >= 0) { st.push([f0, f]); f0 = -1; } }
  st = st.reduce((o, s) => { const l = o[o.length - 1]; if (l && s[0] - l[1] < 3) l[1] = s[1]; else o.push(s); return o; }, []).filter((s) => s[1] - s[0] >= 3);
  // words of the script; punctuation after a word says how much it wants a pause there
  const toks = scriptText.replace(/\r/g, '').split(/\s+/).filter(Boolean), words = [];
  for (const t of toks) {
    if (!/[\p{L}\p{N}]/u.test(t)) { if (words.length) words[words.length - 1].p = Math.max(words[words.length - 1].p, 1); continue; }
    words.push({ w: t, p: /[.!?…]["”’)]*$/.test(t) ? 2 : /[,;:—–"”)]["”’)]*$/.test(t) ? 1 : 0, s: syl(t) + 0.2 });
  }
  for (const w of words) w.s += 1.2 * w.p;                                        // phrase-final words are drawn out
  if (process.env.ALIGN_DEBUG) console.error(`floor ${floor.toFixed(1)} loud ${loud.toFixed(1)} quiet ${quiet.toFixed(1)}\n` + st.map(([a, b]) => `${T(a).toFixed(2)}-${T(b).toFixed(2)}`).join(' '));
  const n = words.length, m = st.length, cw = [0], cs = [0], cp = [0];
  words.forEach((w) => { cw.push(cw[cw.length - 1] + w.s); cp.push(cp[cp.length - 1] + [0, 0.6, 3][w.p]); });
  st.forEach(([x, y]) => cs.push(cs[cs.length - 1] + (y - x) / 100));
  const gap = (k) => T(st[k + 1][0] - st[k][1]), kind = (g) => (g < 0.09 ? 0 : g < 0.25 ? 1 : 2);
  const gi = [0]; for (let k = 0; k < m - 1; k++) gi.push(gi[gi.length - 1] + [0.15, 1.5, 6][kind(gap(k))]);
  const rate = cs[m] / cw[n], INF = 1e18;
  const cost = (i, i2, j, j2) => {
    if ((j2 < n) !== (i2 < m)) return INF;
    const D = cs[i2] - cs[i], E = rate * (cw[j2] - cw[j]), sig = 0.1 + 0.2 * E;
    let c = ((D - E) / sig) ** 2;
    c += cp[j2 - 1] - cp[j];                                                     // punctuation with no pause after it
    if (j2 < n) c += [[0.8, 3, 5], [0.3, 0, 0], [0.6, -0.5, -0.5]][words[j2 - 1].p][kind(gap(i2 - 1))]; // the pause that ends it
    c += gi[i2 - 1] - gi[i];                                                     // pauses left inside the phrase
    return c;
  };
  const best = Array.from({ length: m + 1 }, () => new Float64Array(n + 1).fill(INF)), from = Array.from({ length: m + 1 }, () => new Int32Array(n + 1).fill(-1));
  best[0][0] = 0;
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
    if (best[i][j] >= INF) continue;
    for (let i2 = i + 1; i2 <= Math.min(m, i + 16); i2++) for (let j2 = j + 1; j2 <= Math.min(n, j + 50); j2++) {
      const c = best[i][j] + cost(i, i2, j, j2);
      if (c < best[i2][j2]) { best[i2][j2] = c; from[i2][j2] = i * (n + 1) + j; }
    }
  }
  if (best[m][n] >= INF) { console.error('could not match the script to the voice: check script.txt is exactly what was read'); process.exit(1); }
  const units = [];
  for (let i = m, j = n; i > 0;) { const k = from[i][j], pi = Math.floor(k / (n + 1)), pj = k % (n + 1); units.unshift([pi, i, pj, j]); i = pi; j = pj; }
  const out = [];
  for (const [i, i2, j, j2] of units) {
    const parts = st.slice(i, i2), talk = parts.reduce((a, [x, y]) => a + y - x, 0);
    const at = (u) => { let left = u * talk; for (const [x, y] of parts) { if (left <= y - x) return x + left; left -= y - x; } return parts[parts.length - 1][1]; };
    const tot = cw[j2] - cw[j], starts = [];
    for (let k = j; k < j2; k++) starts.push(Math.round(at((cw[k] - cw[j]) / tot)));
    starts.forEach((f, q) => out.push({ w: words[j + q].w, start: T(f), end: T(Math.max(f + 5, q + 1 < starts.length ? starts[q + 1] - 2 : parts[parts.length - 1][1])) }));
  }
  return out;
}

// syllables of a word as a narrator says it (numbers read out: 300,000 = three hundred thousand)
function syl(w) {
  const t = w.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (/^\d+$/.test(t)) return numSyl(+t);
  let x = t.replace(/\d/g, '');
  if (x.length > 3) x = x.replace(/([^aeiouy])e$/, '$1').replace(/es$/, (m, o, w) => (/(?:[csxzg]|[cs]h)es$/.test(w) ? 'es' : '')).replace(/([^td])ed$/, '$1');
  const v = (x.replace(/^y/, '').match(/[aeiouy]+/g) || []).length + (/[^aeiouy]le$/.test(t) && t.length > 3 ? 1 : 0);
  return Math.max(1, v) + (t.match(/\d+/g) || []).reduce((a, d) => a + numSyl(+d), 0);
}
function numSyl(x) {
  const small = [1, 1, 1, 1, 1, 1, 2, 2, 1, 1, 1, 3, 1, 2, 2, 2, 2, 3, 2, 2];
  if (x < 20) return small[x];
  if (x < 100) return 2 + (x % 10 ? small[x % 10] : 0);
  if (x < 1000) return small[Math.floor(x / 100)] + 2 + (x % 100 ? numSyl(x % 100) : 0);
  if (x < 1e6) return numSyl(Math.floor(x / 1000)) + 2 + (x % 1000 ? numSyl(x % 1000) : 0);
  return numSyl(Math.floor(x / 1e6)) + 2 + (x % 1e6 ? numSyl(x % 1e6) : 0);
}

