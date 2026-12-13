#!/usr/bin/env node
// Word timings from the narration (the base every Short is cut to). Writes words.json and words.js in the video folder.
//
//   node tools/narration.mjs videos/<slug> [narration files...]
//
// 1. Narration: the files given (one or more, joined in the order given) are copied into the folder as vo.wav; with no
//    files it uses the folder's vo.wav / vo.mp3 / vo.m4a.
// 2. Hearing: Parakeet (a speech recogniser, run locally) writes down what the voice really says, with rough times.
// 3. Spelling: when the folder has script.txt, every word the voice says that the script also has keeps the script's
//    spelling and punctuation (names, numbers, hyphens); words the voice says that the script lacks are kept as heard,
//    and script words the voice skipped are dropped. The differences are printed.
// 4. Timing: a forced aligner (Montreal Forced Aligner's English model) places every word to about 10 ms; words it
//    misses by more than 0.45 s fall back to the recogniser's time.
// Models (about 530 MB) download once into .models/ (npm run setup fetches them too).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { numberWords } from './numwords.mjs';

const require = createRequire(import.meta.url);
const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODELS = path.join(KIT, '.models');
export const ASR_MODEL = { dir: 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8', url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2', check: 'encoder.int8.onnx' };
export const FA_MODEL = { dir: 'english-mfa-v3.1.0', url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/fa-models/english-mfa-v3.1.0.tar.bz2', check: 'final.alimdl' };
const AUDIO = /\.(wav|mp3|m4a|aac|flac|ogg|opus|webm|mp4)$/i;

export function ffmpegPath() {
  if (process.env.FFMPEG && fs.existsSync(process.env.FFMPEG)) return process.env.FFMPEG;
  const st = path.join(KIT, 'node_modules', 'ffmpeg-static', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  return fs.existsSync(st) ? st : 'ffmpeg';
}

/** Downloads and unpacks a model into .models/ once. */
export function ensureModel(m, { quiet = false } = {}) {
  const dir = path.join(MODELS, m.dir);
  if (fs.existsSync(path.join(dir, m.check))) return dir;
  fs.mkdirSync(MODELS, { recursive: true });
  const tarball = path.join(MODELS, `${m.dir}.tar.bz2`);
  if (!quiet) console.log(`Downloading ${m.dir} (once)...`);
  let r = spawnSync('curl', ['-fL', '--retry', '3', '-sS', '-o', tarball, m.url], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`could not download ${m.url}`);
  r = spawnSync('tar', ['xjf', tarball, '-C', MODELS], { stdio: 'inherit' });
  fs.rmSync(tarball, { force: true });
  if (r.status !== 0 || !fs.existsSync(path.join(dir, m.check))) throw new Error(`could not unpack ${m.dir}`);
  return dir;
}

// ---------------------------------------------------------------- audio
function decode16k(file) {
  const r = spawnSync(ffmpegPath(), ['-v', 'error', '-i', file, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 2 ** 31 });
  if (r.status !== 0) throw new Error(`ffmpeg could not read ${file}: ${r.stderr}`);
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length));
}
/** Joins the narration files (in order) into one vo.wav in the folder; one file is copied as it is. */
function intake(V, files) {
  for (const f of files) if (!fs.existsSync(f)) throw new Error(`narration file not found: ${f}`);
  for (const old of fs.readdirSync(V).filter((f) => /^vo\./.test(f))) fs.rmSync(path.join(V, old));
  if (files.length === 1) {
    const ext = path.extname(files[0]).toLowerCase();
    const out = path.join(V, `vo${['.wav', '.mp3', '.m4a'].includes(ext) ? ext : '.wav'}`);
    if (out.endsWith(ext)) fs.copyFileSync(files[0], out);
    else spawnSync(ffmpegPath(), ['-v', 'error', '-y', '-i', files[0], '-c:a', 'pcm_s16le', out], { stdio: 'inherit' });
    return out;
  }
  const out = path.join(V, 'vo.wav');
  const ins = files.flatMap((f) => ['-i', f]);
  const fc = files.map((_, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=stereo[a${i}]`).join(';') + ';' + files.map((_, i) => `[a${i}]`).join('') + `concat=n=${files.length}:v=0:a=1[o]`;
  const r = spawnSync(ffmpegPath(), ['-v', 'error', '-y', ...ins, '-filter_complex', fc, '-map', '[o]', '-c:a', 'pcm_s16le', out], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg could not join the narration files');
  return out;
}
export function findVoice(V) { return ['vo.wav', 'vo.mp3', 'vo.m4a'].map((f) => path.join(V, f)).find((f) => fs.existsSync(f)); }

// ---------------------------------------------------------------- words and keys
const clean = (w) => w.toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9'$%.,\-–—/]/g, '');
/** A written word -> the spoken keys used to compare and align ("bone-dry" -> bone, dry; "300,000" -> three hundred thousand). */
export function keysOf(word) {
  const w = clean(word).replace(/^[.,'\-–—/]+|[.,'\-–—/]+$/g, '');
  if (!w) return [];
  const out = [];
  for (const part of w.split(/[-–—/]+/)) {
    if (!part) continue;
    const num = numberWords(part.replace(/[.,]+$/, ''));
    if (num) { out.push(...num); continue; }
    const p = part.replace(/[.,$%]/g, '').replace(/^'+|'+$/g, '');
    if (p) out.push(p);
  }
  return out;
}

function editDistance(s, t) {
  const d = Array.from({ length: s.length + 1 }, (_, i) => [i, ...new Array(t.length).fill(0)]);
  for (let j = 1; j <= t.length; j++) d[0][j] = j;
  for (let i = 1; i <= s.length; i++) for (let j = 1; j <= t.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (s[i - 1] === t[j - 1] ? 0 : 1));
  return d[s.length][t.length];
}
const similar = (x, y) => Math.min(x.length, y.length) >= 3 && editDistance(x, y) <= Math.max(1, Math.floor(Math.max(x.length, y.length) / 4));

/** Sequence match of the script's keys (a) against the heard keys (b), allowing 1:2 and 2:1 joins ("house plant" ~ "houseplant"). */
function matchKeys(a, b) {
  const n = a.length, m = b.length, INF = 1e9;
  const cost = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(INF)), how = Array.from({ length: n + 1 }, () => new Array(m + 1));
  cost[0][0] = 0;
  const join = (arr, i, k) => arr.slice(i, i + k).map((x) => x.key).join('');
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const c = cost[i][j]; if (c >= INF) continue;
    const go = (di, dj, add, kind) => { if (i + di <= n && j + dj <= m && c + add < cost[i + di][j + dj]) { cost[i + di][j + dj] = c + add; how[i + di][j + dj] = [di, dj, kind]; } };
    // a near miss ("heat" heard as "heap") counts as the script's word: the voice was made from the script, so a small
    // difference is far more likely the recogniser mishearing than the voice changing the word
    if (i < n && j < m) { const same = a[i].key === b[j].key, near = !same && similar(a[i].key, b[j].key); go(1, 1, same ? 0 : near ? 0.5 : 1.6, same || near ? 'match' : 'sub'); }
    go(1, 0, 1, 'script');
    go(0, 1, 1, 'heard');
    for (const k of [2, 3]) {
      if (i + k <= n && j < m && join(a, i, k) === b[j].key) go(k, 1, 0.2, 'match');
      if (j + k <= m && i < n && join(b, j, k) === a[i].key) go(1, k, 0.2, 'match');
    }
  }
  const ops = [];
  for (let i = n, j = m; i > 0 || j > 0;) { const [di, dj, kind] = how[i][j]; ops.unshift({ kind, a: a.slice(i - di, i), b: b.slice(j - dj, j) }); i -= di; j -= dj; }
  return ops;
}

/**
 * Final word list: what the voice says, spelled as the script spells it. heard: [{ w, start, end }] from the recogniser.
 * Returns { words: [{ w, keys, asr }], diffs: [string] }.
 */
export function reconcile(scriptText, heard) {
  const disp = scriptText.replace(/\r/g, '').split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t));
  const a = disp.flatMap((w, d) => keysOf(w).map((key) => ({ key, d })));
  const b = heard.flatMap((x, h) => keysOf(x.w).map((key, k) => ({ key, h, k })));
  const ops = matchKeys(a, b);
  const total = disp.map((w) => keysOf(w).length), matched = disp.map(() => 0), firstHeard = disp.map(() => null);
  const usedHeard = heard.map(() => 0);
  for (const op of ops) if (op.kind === 'match') {
    for (const x of op.a) { matched[x.d]++; if (firstHeard[x.d] === null) firstHeard[x.d] = [op.b[0].h, op.b[0].k]; }
    for (const y of op.b) usedHeard[y.h]++;
  }
  const spoken = disp.map((_, d) => total[d] > 0 && matched[d] / total[d] >= 0.5);
  const items = [];
  disp.forEach((w, d) => { if (spoken[d]) items.push({ order: [...firstHeard[d], 0, d], w, keys: keysOf(w), asr: heard[firstHeard[d][0]] }); });
  heard.forEach((x, h) => { if (!usedHeard[h]) items.push({ order: [h, 0, 1, 0], w: x.w, keys: keysOf(x.w), asr: x, extra: true }); });
  items.sort((p, q) => p.order[0] - q.order[0] || p.order[1] - q.order[1] || p.order[2] - q.order[2] || p.order[3] - q.order[3]);
  // differences, in words: runs of skipped script words and extra heard words between the same matched neighbours
  const diffs = [];
  let skipped = [], extra = [];
  const flush = () => { if (skipped.length || extra.length) diffs.push(extra.length && skipped.length ? `script "${skipped.join(' ')}" -> voice says "${extra.join(' ')}"` : skipped.length ? `voice skips "${skipped.join(' ')}"` : `voice adds "${extra.join(' ')}"`); skipped = []; extra = []; };
  for (const op of ops) {
    if (op.kind === 'match') { flush(); continue; }
    for (const x of op.a) { const w = disp[x.d]; if (!spoken[x.d] && skipped[skipped.length - 1] !== w) skipped.push(w); }
    for (const y of op.b) { const w = heard[y.h].w; if (!usedHeard[y.h] && extra[extra.length - 1] !== w) extra.push(w); }
  }
  flush();
  return { words: items.map(({ w, keys, asr, extra }) => ({ w, keys, asr, ...(extra ? { extra } : {}) })), diffs };
}

// ---------------------------------------------------------------- pronunciations for words the dictionary lacks
const VOICELESS = new Set(['p', 'pʰ', 'pʲ', 'pʷ', 't', 'tʰ', 'tʲ', 'tʷ', 't̪', 'ʈ', 'ʈʲ', 'ʈʷ', 'k', 'kʰ', 'kʷ', 'c', 'cʰ', 'cʷ', 'f', 'fʲ', 'fʷ', 'θ']);
const SIBILANT = new Set(['s', 'z', 'ʃ', 'ʒ', 'tʃ', 'dʒ']);
const plural = (ph) => { const l = ph[ph.length - 1]; return [...ph, ...(SIBILANT.has(l) ? ['ɪ', 'z'] : VOICELESS.has(l) ? ['s'] : ['z'])]; };
const past = (ph) => { const l = ph[ph.length - 1]; return [...ph, ...(/^[tdɖʈ]/.test(l) ? ['ɪ', 'd'] : VOICELESS.has(l) ? ['t'] : ['d'])]; };
function pronounce(word, lex, depth = 0) {
  if (lex.has(word)) return lex.get(word);
  if (depth > 2 || word.length < 2) return null;
  const tryBase = (base, f) => { const p = lex.get(base) || (base.length > 3 && pronounce(base, lex, depth + 1)); return p ? f(p) : null; };
  let p;
  if (word.endsWith("'s")) if ((p = tryBase(word.slice(0, -2), plural))) return p;
  if (word.endsWith("s'")) if ((p = tryBase(word.slice(0, -1), (x) => x))) return p;
  if (word.endsWith("'")) if ((p = tryBase(word.slice(0, -1), (x) => x))) return p;
  if (word.endsWith('es')) if ((p = tryBase(word.slice(0, -2), plural))) return p;
  if (word.endsWith('s')) if ((p = tryBase(word.slice(0, -1), plural))) return p;
  if (word.endsWith('ed')) if ((p = tryBase(word.slice(0, -2), past) || tryBase(word.slice(0, -1), past))) return p;
  if (word.endsWith('ing')) if ((p = tryBase(word.slice(0, -3), (x) => [...x, 'ɪ', 'ŋ']) || tryBase(word.slice(0, -3) + 'e', (x) => [...x, 'ɪ', 'ŋ']))) return p;
  if (word.endsWith('er')) if ((p = tryBase(word.slice(0, -2), (x) => [...x, 'ɚ']))) return p;
  if (word.endsWith('ly')) if ((p = tryBase(word.slice(0, -2), (x) => [...x, 'l', 'i']))) return p;
  if (word.endsWith('y')) if ((p = tryBase(word.slice(0, -1), (x) => [...x, 'i']))) return p;
  // a compound of two dictionary words, longest first part first ("houseplant", "drypad")
  for (let k = word.length - 2; k >= 2; k--) {
    const l = lex.get(word.slice(0, k)), r = lex.get(word.slice(k)) || (depth < 1 && word.length - k > 3 && pronounce(word.slice(k), lex, depth + 1));
    if (l && r) return [...l, ...r];
  }
  return null;
}
function loadLexicon(file) {
  const lex = new Map();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const sp = line.indexOf(' '); if (sp < 0) continue;
    const key = line.slice(0, sp); if (!lex.has(key)) lex.set(key, line.slice(sp + 1).replace(/\s*\|\|\s*/g, ' ').trim().split(/\s+/));
  }
  return lex;
}

// ---------------------------------------------------------------- recognise and align
function recognise(samples) {
  const sherpa = require('sherpa-onnx-node');
  const M = ensureModel(ASR_MODEL);
  const rec = new sherpa.OfflineRecognizer({ featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: { transducer: { encoder: path.join(M, 'encoder.int8.onnx'), decoder: path.join(M, 'decoder.int8.onnx'), joiner: path.join(M, 'joiner.int8.onnx') },
      tokens: path.join(M, 'tokens.txt'), numThreads: Math.max(1, Math.min(8, os.cpus().length)), modelType: 'nemo_transducer', debug: 0 } });
  // long narrations go through in 60 s pieces cut at the quietest moment near each boundary
  const SR = 16000, out = [];
  let at = 0;
  while (at < samples.length) {
    let end = Math.min(samples.length, at + 60 * SR);
    if (end < samples.length) { let best = end, bestE = Infinity; for (let s = end - 3 * SR; s < end; s += 160) { let e = 0; for (let k = s; k < s + 320; k++) e += samples[k] * samples[k]; if (e < bestE) { bestE = e; best = s + 160; } } end = best; }
    const s = rec.createStream(); s.acceptWaveform({ samples: samples.subarray(at, end), sampleRate: SR });
    rec.decode(s); const r = rec.getResult(s);
    r.tokens.forEach((tk, i) => {
      const t = at / SR + r.timestamps[i], d = (r.durations && r.durations[i]) || 0.08;
      if (tk.startsWith(' ') || !out.length || i === 0) out.push({ w: tk.trim(), start: t, end: t + d }); else { out[out.length - 1].w += tk; out[out.length - 1].end = t + d; }
    });
    at = end;
  }
  return out.filter((x) => x.w);
}
function forceAlign(samples, words) {
  const sherpa = require('sherpa-onnx-node');
  const M = ensureModel(FA_MODEL);
  const lex = loadLexicon(path.join(M, 'lexicon.txt'));
  const extra = new Map(), unknown = [];
  for (const w of words) for (const k of w.keys) {
    if (lex.has(k) || extra.has(k)) continue;
    const p = pronounce(k, lex); if (p) extra.set(k, p); else if (!unknown.includes(k)) unknown.push(k);
  }
  const lexFile = path.join(os.tmpdir(), `cutout-lexicon-${process.pid}.txt`);
  fs.writeFileSync(lexFile, fs.readFileSync(path.join(M, 'lexicon.txt'), 'utf8').replace(/\n?$/, '\n') + [...extra].map(([k, p]) => `${k} ${p.join(' ')}`).join('\n') + '\n');
  const keys = words.flatMap((w) => w.keys);
  const run = (lo, hi, k0, k1) => {   // align keys[k0..k1) inside samples[lo..hi)
    const aligner = new sherpa.ForcedAligner({ modelDir: M, lexicon: lexFile });
    const s = aligner.createStream(); s.acceptWaveform({ samples: samples.subarray(lo, hi), sampleRate: 16000 });
    const r = aligner.compute(s, keys.slice(k0, k1).join(' '));
    const iv = (r.tiers.find((t) => t.name === 'words')?.intervals || []).filter((x) => x.text);
    return iv.length === k1 - k0 ? iv.map((x) => ({ start: x.start + lo / 16000, end: x.end + lo / 16000 })) : null;
  };
  let times = null;
  try { times = run(0, samples.length, 0, keys.length); } catch { times = null; }
  if (!times) {   // pieces between the recogniser's sentence ends, each aligned on its own
    times = []; let k = 0;
    const SR = 16000;
    let w0 = 0;
    for (let i = 0; i < words.length; i++) {
      const end = i === words.length - 1 || (/[.!?]["”’)]*$/.test(words[i].w) && i - w0 >= 6);
      if (!end) continue;
      const nk = words.slice(w0, i + 1).reduce((a, w) => a + w.keys.length, 0);
      const lo = Math.max(0, Math.floor((words[w0].asr.start - 0.25) * SR)), hi = Math.min(samples.length, Math.ceil(((words[i + 1]?.asr.start ?? samples.length / SR) + 0.1) * SR));
      let part = null; try { part = run(lo, hi, k, k + nk); } catch { part = null; }
      for (let q = 0; q < nk; q++) times.push(part ? part[q] : null);
      k += nk; w0 = i + 1;
    }
  }
  fs.rmSync(lexFile, { force: true });
  return { times, generated: [...extra.keys()], unknown };
}

// ---------------------------------------------------------------- main
export function timeNarration(V, files = [], { quiet = false } = {}) {
  const log = quiet ? () => {} : console.log;
  const vo = files.length ? intake(V, files) : findVoice(V);
  if (!vo) throw new Error(`no narration in ${V}: pass the narration file(s), e.g. node tools/narration.mjs ${path.relative(process.cwd(), V)} ~/Downloads/narration.mp3`);
  const samples = decode16k(vo), dur = samples.length / 16000;
  const t0 = Date.now();
  const heard = recognise(samples);
  log(`heard ${heard.length} words in ${dur.toFixed(2)} s of narration (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  // spoken.txt (only the words meant to be heard, in order) wins over script.txt when a script mixes in directions
  const scriptFile = [path.join(V, 'spoken.txt'), path.join(V, 'script.txt')].find((f) => fs.existsSync(f)) || path.join(V, 'script.txt');
  let words, diffs = [];
  if (fs.existsSync(scriptFile)) ({ words, diffs } = reconcile(fs.readFileSync(scriptFile, 'utf8'), heard));
  else words = heard.map((x) => ({ w: x.w, keys: keysOf(x.w), asr: x }));
  words = words.filter((w) => w.keys.length);
  const { times, generated, unknown } = forceAlign(samples, words);
  // per word: aligner time, or the recogniser's when the aligner lost it (recogniser times run about 0.05 s late)
  let k = 0, fallbacks = 0;
  const out = words.map((w) => {
    const ts = times.slice(k, k + w.keys.length).filter(Boolean); k += w.keys.length;
    let start = ts.length ? ts[0].start : null, end = ts.length ? ts[ts.length - 1].end : null;
    if (start === null || Math.abs(start - w.asr.start) > 0.45) { start = Math.max(0, w.asr.start - 0.05); end = w.asr.end; fallbacks++; }
    return { w: w.w, start, end };
  });
  for (let i = 1; i < out.length; i++) if (out[i].start < out[i - 1].start + 0.02) out[i].start = out[i - 1].start + 0.02;
  for (let i = 0; i < out.length; i++) out[i].end = Math.max(out[i].start + 0.05, Math.min(out[i].end, out[i + 1]?.start ?? Infinity));
  const list = out.map((x, i) => ({ i, w: x.w, start: +x.start.toFixed(3), end: +x.end.toFixed(3) }));
  fs.writeFileSync(path.join(V, 'words.json'), '[\n' + list.map((x) => JSON.stringify(x)).join(',\n') + '\n]\n');
  fs.writeFileSync(path.join(V, 'words.js'), `// Word timings of the narration (seconds). Made by tools/narration.mjs; do not edit by hand.\nexport default ${JSON.stringify(list)};\n`);
  const report = { narration: path.basename(vo), duration: +dur.toFixed(3), words: list.length, heard: heard.map((x) => x.w).join(' '), differences: diffs, generatedPronunciations: generated, unknownWords: unknown, recogniserFallbacks: fallbacks };
  fs.writeFileSync(path.join(V, 'narration.json'), JSON.stringify(report, null, 2) + '\n');
  log(`${list.length} words, ${list[0]?.start.toFixed(2)}–${list[list.length - 1]?.end.toFixed(2)} s -> words.json, words.js (narration.json has the details)`);
  if (diffs.length) log(`narration vs ${path.basename(scriptFile)} (${diffs.length}):\n  ${diffs.join('\n  ')}`);
  if (unknown.length) log(`timed from the recogniser (not in the aligner's dictionary): ${unknown.join(', ')}`);
  if (fallbacks) log(`${fallbacks} words fell back to the recogniser's timing`);
  log(list.map((x) => `${x.i}:${x.w}@${x.start.toFixed(2)}`).join(' '));
  return { list, report };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  if (!args.length) { console.error('usage: node tools/narration.mjs videos/<slug> [narration files...]'); process.exit(1); }
  const V = path.resolve(args[0]);
  fs.mkdirSync(V, { recursive: true });
  const files = args.slice(1).map((f) => path.resolve(f)).filter((f) => { if (!AUDIO.test(f)) { console.error(`not an audio file: ${f}`); process.exit(1); } return true; });
  try { timeNarration(V, files); } catch (e) { console.error(String(e.message || e)); process.exit(1); }
}
