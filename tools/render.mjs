#!/usr/bin/env node
// Render a video folder's scene.js with three.js in headless Chrome, frame by frame: a board (one labelled frame per
// shot), stills, a quick preview or the final 1080x1920 30 fps mp4 with the narration. Workers pull frame jobs over local
// HTTP and post raw RGBA back.
//
//   node tools/render.mjs videos/<slug> --board              one frame per shot (its beat) -> out/board.jpg + out/board_checks.txt
//   node tools/render.mjs videos/<slug> --board full         three frames per shot (landing, beat, end) -> out/board_full.jpg
//   node tools/render.mjs videos/<slug> --stills 1.2,5.0     frames at these seconds -> out/stills/ + out/stills_sheet.jpg
//   node tools/render.mjs videos/<slug> --preview            the whole Short, no motion blur, 540x960 -> out/<slug>_preview.mp4
//   node tools/render.mjs videos/<slug> --video              the final Short -> out/<slug>.mp4 (narration muxed in)
//   node tools/render.mjs videos/<slug> --video --from 10 --to 14    a part, for checking a move
//   node tools/render.mjs videos/<slug> --serve              open http://127.0.0.1:8961/page.html?t=3 in a browser
// Options: --blur off|standard|best (motion blur: 1, 4 or 8 sub-frames; default standard for --video, off otherwise)
//          --look lit|flat  --workers N (default: 2 on a graphics chip, one per 2 processor cores on the processor)
//          --out <file.mp4>  --port N  --scale 0.5 (stills and board: smaller PNGs)  --sfx off (no whooshes under whips and pushes)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { findFfmpeg, isSoftware, KIT, startChrome } from './chrome.mjs';

const W = 1080, H = 1920, FPS = 30;
const argv = process.argv.slice(2);
const has = (k) => argv.includes(`--${k}`);
const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const VIDEO = path.resolve(argv.find((a) => !a.startsWith('--') && fs.existsSync(path.join(path.resolve(a), 'scene.js'))) || '');
if (!fs.existsSync(path.join(VIDEO, 'scene.js'))) { console.error('usage: node tools/render.mjs videos/<slug> --board | --stills 1,2 | --preview | --video | --serve   (the folder needs a scene.js)'); process.exit(1); }
const SLUG = path.basename(VIDEO), OUT = path.join(VIDEO, 'out');
fs.mkdirSync(OUT, { recursive: true });
const FFMPEG = findFfmpeg();
const THREE_DIR = path.join(KIT, 'node_modules', 'three');
const LOOK = arg('look', 'lit');

// ---------------------------------------------------------------- server
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream' };
const state = { hello: [], warm: [], reports: [], stats: [], provider: null, onFrame: null, onDone: null, onError: null, n: 1, tStart: 0 };
const readBody = (req) => new Promise((ok) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => ok(Buffer.concat(c))); });
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), p = decodeURIComponent(u.pathname);
  if (req.method === 'POST') {
    const body = await readBody(req);
    if (p === '/hello') { state.hello.push(JSON.parse(body)); res.end('ok'); return; }
    if (p === '/frame') { await state.onFrame?.(parseInt(u.searchParams.get('f')), body); res.end('ok'); return; }   // answers once the frame is taken: back-pressure
    if (p === '/stat') { state.stats.push(JSON.parse(body)); res.end('ok'); return; }
    if (p === '/warm') { state.warm.push(res); if (state.warm.length === state.n) { state.tStart = Date.now(); for (const r of state.warm) r.end('go'); } return; }
    if (p === '/report') { state.reports.push(JSON.parse(body)); res.end('ok'); if (state.reports.length === state.n) state.onDone?.(); return; }
    if (p === '/error') { res.end('ok'); console.error('PAGE ERROR', body.toString()); state.onError?.(body.toString()); return; }
    res.statusCode = 404; res.end(); return;
  }
  if (p === '/next') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(state.provider(u.searchParams.get('w')))); return; }
  let fp = null;
  if (p === '/page.html') fp = path.join(KIT, 'tools', 'page.html');
  else if (p.startsWith('/three/')) fp = path.join(THREE_DIR, p.slice(7));
  else if (p.startsWith('/models/') && fs.existsSync(path.join(VIDEO, p))) fp = path.join(VIDEO, p);   // a Short's own models first
  else if (/^\/(kit|fonts|models|series)\//.test(p)) fp = path.join(KIT, p);   // series/: assets shared by a series' episodes
  else if (p.startsWith('/video/')) fp = path.join(VIDEO, p.slice(7));
  if (!fp || (!fp.startsWith(KIT) && !fp.startsWith(VIDEO)) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.statusCode = 404; res.end('not found'); return; }
  res.setHeader('content-type', mime[path.extname(fp)] || 'application/octet-stream');
  res.setHeader('cache-control', 'no-store');
  fs.createReadStream(fp).pipe(res);
});
const SERVE = has('serve');
await new Promise((ok) => server.listen(parseInt(arg('port', SERVE ? '8961' : '0')), '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}`;

// ---------------------------------------------------------------- workers
const procs = [];
const profRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cutout-prof-'));
let launches = 0;
const launch = (i) => {
  const p = startChrome(`${BASE}/page.html?server=${encodeURIComponent(BASE)}&w=${i}&look=${LOOK}`, path.join(profRoot, `w${i}-${launches++}`));
  procs[i] = p;
  p.on('exit', (code) => { if (p.expected) return; p.died = true; state.onChromeExit?.(i, code, p.tail); });
};
const cleanup = () => { for (const p of procs) { if (!p) continue; p.expected = true; try { p.kill('SIGKILL'); } catch {} } procs.length = 0; };
process.on('exit', () => { cleanup(); try { fs.rmSync(profRoot, { recursive: true, force: true }); } catch {} });
process.on('SIGINT', () => process.exit(130));

function runWorkers(n, { timeoutS = 7200 } = {}) {
  Object.assign(state, { n, warm: [], reports: [], tStart: 0 });
  const t0 = Date.now();
  return new Promise((ok, no) => {
    const h0 = state.hello.length, said = (i) => state.hello.slice(h0).some((h) => h.w === String(i));
    const missing = () => [...Array(n).keys()].filter((i) => !said(i));
    const timers = [];
    const stop = () => { for (const t of timers) clearTimeout(t); state.onChromeExit = null; };
    state.onError = (e) => { stop(); cleanup(); no(new Error(e)); };
    state.onDone = () => { stop(); cleanup(); const t1 = Date.now(); ok({ wall: (t1 - (state.tStart || t0)) / 1000, total: (t1 - t0) / 1000, times: state.reports.flatMap((r) => r.times) }); };
    state.onChromeExit = (i, code, tail) => state.onError(`Chrome (worker ${i}) stopped with code ${code}${said(i) ? ' while rendering' : ' before the render page loaded'}.\n--- Chrome said ---\n${tail.trim().split('\n').slice(-12).join('\n') || '(nothing)'}\n--- end ---\nIf this repeats: npm run setup`);
    timers.push(setTimeout(() => state.onError(`timeout after ${timeoutS}s`), timeoutS * 1000));
    // start-up watchdog: a worker that has not said hello in 60 s is started again once; after 150 s the render stops
    timers.push(setTimeout(() => { for (const i of missing()) { console.log(`Worker ${i}: Chrome has not answered in 60 s, starting it again.`); procs[i].expected = true; try { procs[i].kill('SIGKILL'); } catch {} launch(i); } }, 60000));
    timers.push(setTimeout(() => { const m = missing(); if (m.length) state.onError(`Chrome did not start the render page (workers ${m.join(', ')}). Run: npm run setup`); }, 150000));
    for (let i = 0; i < n; i++) launch(i);
  });
}
const ff = (args) => { const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] }); if (r.status) throw new Error(`ffmpeg failed: ${args.join(' ')}`); };
const voice = () => ['vo.wav', 'vo.mp3', 'vo.m4a'].map((f) => path.join(VIDEO, f)).find((f) => fs.existsSync(f));

/** Frames at the given chapter times -> PNGs in dir (named by index). labels[f] is drawn into the corner (boards). */
async function framesTo(times, dir, { blur, scale = 1, workers = 1, labels = [] }) {
  fs.mkdirSync(dir, { recursive: true });
  const q = times.map((t, f) => ({ type: 'frame', t, f, blur, label: labels[f] }));
  const started = new Set();
  state.provider = (w) => { if (!started.has(w)) { started.add(w); return { type: 'warm', t: times[0], blur }; } return q.shift() || { type: 'done' }; };
  const files = [];
  state.onFrame = (f, buf) => {
    const raw = path.join(dir, `_${f}.raw`), png = path.join(dir, `f${String(f).padStart(3, '0')}_t${times[f].toFixed(2)}.png`);
    fs.writeFileSync(raw, buf);
    ff(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', raw, '-vf', `vflip${scale !== 1 ? `,scale=${Math.round(W * scale)}:-2:flags=lanczos` : ''}`, '-frames:v', '1', png]);
    fs.rmSync(raw); files[f] = png;
  };
  const r = await runWorkers(Math.min(workers, times.length));
  return { files, ...r };
}
function sheet(files, out, cols = 6) {
  const tile = 360, ins = [], fc = [];
  files.forEach((f) => ins.push('-i', f));
  files.forEach((_, i) => fc.push(`[${i}:v]scale=${tile}:${tile * 16 / 9}:flags=lanczos[s${i}]`));
  if (files.length === 1) { ff([...ins, '-vf', `scale=${tile}:${tile * 16 / 9}`, '-frames:v', '1', '-q:v', '3', out]); return; }
  const lay = files.map((_, i) => `${(i % cols) * tile}_${Math.floor(i / cols) * tile * 16 / 9}`).join('|');
  fc.push(`${files.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${files.length}:layout=${lay}:fill=black[o]`);
  ff([...ins, '-filter_complex', fc.join(';'), '-map', '[o]', '-frames:v', '1', '-q:v', '3', out]);
}
const probe = async () => {                // shots and duration, from the first worker's hello
  state.provider = () => ({ type: 'done' }); state.hello = [];
  await runWorkers(1, { timeoutS: 300 });
  return state.hello[0];
};

if (SERVE) {
  console.log(`open ${BASE}/page.html?t=1&blur=off in Chrome (Ctrl-C to stop)`);
  await new Promise(() => {});
}

const info = await probe();
const soft = isSoftware(info.gpu);
const defWorkers = soft ? Math.max(1, Math.min(8, Math.floor(os.cpus().length / 2))) : 2;
const WORKERS = parseInt(arg('workers', String(defWorkers)));
console.log(`GPU: ${info.gpu} | ${info.shots.length} shots, ${info.duration.toFixed(2)} s | ${WORKERS} workers${soft ? ' (no graphics chip: drawing on the processor, slower but the same frames)' : ''}`);

/** Per-shot summary of the framing audit: each problem once per shot, with how much of the shot it covers. */
function auditSummary(rows, shots) {
  const by = new Map();
  for (const x of rows) {
    const k = `${x.shot}|${x.issue}|${x.name}`;
    const e = by.get(k) || { ...x, n: 0, t0: x.t, t1: x.t, details: new Set() };
    e.n++; e.t0 = Math.min(e.t0, x.t); e.t1 = Math.max(e.t1, x.t); if (x.detail) e.details.add(x.detail); by.set(k, e);
  }
  const lines = [];
  shots.forEach((s, i) => {
    const mine = [...by.values()].filter((e) => e.shot === i + 1);
    const len = s.to - s.from, samples = Math.max(1, Math.round(len / 0.25));
    const head = `shot ${i + 1} (${s.from.toFixed(2)}–${s.to.toFixed(2)} s${s.name ? `, ${s.name}` : ''})`;
    if (!mine.length) { lines.push(`${head}: clean`); return; }
    lines.push(`${head}:`);
    for (const e of mine) lines.push(`  ${e.issue}${e.name !== '*' ? ` ${e.name}` : ''}: ${Math.min(100, Math.round((100 * e.n) / samples))} % of the shot (${e.t0.toFixed(2)}–${e.t1.toFixed(2)} s)${e.details.size ? ` [${[...e.details].slice(0, 3).join('; ')}]` : ''}`);
  });
  return lines.join('\n');
}

if (has('board') || has('stills')) {
  const board = has('board'), full = board && arg('board', '') === 'full';
  let times, labels = [];
  if (board) {
    times = [];
    info.shots.forEach((s, i) => {
      const beat = s.from + (Number.isFinite(s.beat) ? s.beat : 0.6 * (s.to - s.from));
      const pick = full ? [[s.from + 0.04, 'a'], [Math.min(s.to - 0.1, Math.max(s.from + 0.1, beat)), 'b'], [s.to - 0.07, 'c']] : [[Math.min(s.to - 0.07, Math.max(s.from + 0.04, beat)), '']];
      for (const [t, k] of pick) { times.push(+t.toFixed(3)); labels.push(`${i + 1}${k}  ${t.toFixed(1)}s`); }
    });
  } else times = arg('stills', '1').split(',').map(Number);
  const name = board ? (full ? 'board_full' : 'board') : 'stills';
  const dir = path.join(OUT, name + (LOOK === 'flat' ? '_flat' : ''));
  if (board) fs.rmSync(dir, { recursive: true, force: true });
  const r = await framesTo(times, dir, { blur: arg('blur', 'off'), scale: parseFloat(arg('scale', board ? '0.5' : '1')), workers: WORKERS, labels });
  const out = path.join(OUT, (board ? name : 'stills_sheet') + (LOOK === 'flat' ? '_flat' : '') + '.jpg');
  sheet(r.files.filter(Boolean), out, full ? 6 : times.length <= 6 ? times.length : 6);
  console.log(`${times.length} frames in ${r.total.toFixed(1)} s -> ${out}`);
  if (board) {
    state.provider = (() => { let sent = false; return () => (sent ? { type: 'done' } : (sent = true, { type: 'audit' })); })();
    state.stats = [];
    await runWorkers(1, { timeoutS: 1200 });
    const a = state.stats.find((s) => s.kind === 'audit')?.audit || [];
    const txt = auditSummary(a, info.shots);
    fs.writeFileSync(path.join(OUT, 'board_checks.txt'), txt + '\n');
    const bad = txt.split('\n').filter((l) => !l.endsWith(': clean'));
    console.log(bad.length ? `CHECKS (out/board_checks.txt):\n${bad.join('\n')}` : 'checks: every shot clean');
  }
} else if (has('video') || has('preview')) {
  const preview = has('preview');
  const blur = arg('blur', preview ? 'off' : 'standard');
  const from = parseFloat(arg('from', '0')), to = Math.min(parseFloat(arg('to', String(info.duration))), info.duration);
  const f0 = Math.round(from * FPS), f1 = Math.ceil(to * FPS) - 1, nFrames = f1 - f0 + 1;
  const part = has('from') || has('to') ? `_${from}-${to}` : '';
  const out = path.resolve(arg('out', path.join(OUT, `${SLUG}${preview ? '_preview' : ''}${part}.mp4`)));
  // the preview draws every other frame (15 fps, each shown twice): half the time, motion still reads
  const step = preview ? 2 : 1;
  const q = []; for (let f = f0; f <= f1; f += step) q.push(f);
  const started = new Set();
  state.provider = (w) => { if (!started.has(w)) { started.add(w); return { type: 'warm', t: from, blur }; } const f = q.shift(); return f === undefined ? { type: 'done' } : { type: 'frame', t: f / FPS, f, blur }; };
  const vo = voice();
  // the narration: cut to the part, loudness to −14 LUFS (where YouTube, TikTok and Instagram play), padded with silence
  // to exactly the picture's length so its last frames survive (an endless pad overflows ffmpeg's queue on slow renders)
  const audio = vo ? ['-ss', String(from), '-t', String(nFrames / FPS), '-i', vo] : [];
  // a soft whoosh under every whip, push and pull (filtered pink noise swelling into the cut), well under the voice;
  // --sfx off for none
  const dur = nFrames / FPS, whooshes = arg('sfx', 'on') === 'off' ? [] : info.shots.map((s) => ({ c: s.from - from, t: s.trans || '' }))
    .filter((x) => /^(whip|push|pull)/.test(x.t) && x.c > 0.3 && x.c < dur - 0.1);
  const sfxIn = whooshes.flatMap(() => ['-f', 'lavfi', '-i', 'anoisesrc=d=0.55:c=pink:r=48000:a=0.6:seed=7']);
  const sfxGraph = whooshes.map((x, k) => {
    const delay = Math.max(0, Math.round((x.c - 0.36) * 1000)), up = x.t.startsWith('whip') ? 'highpass=f=380,lowpass=f=5200' : 'highpass=f=160,lowpass=f=2600';
    return `[${2 + k}:a]${up},afade=t=in:st=0:d=0.36:curve=exp,afade=t=out:st=0.36:d=0.19:curve=qsin,volume=0.3,aformat=channel_layouts=stereo,adelay=${delay}|${delay}[w${k}]`;
  });
  const mixGraph = vo && whooshes.length
    ? `${sfxGraph.join(';')};[1:a]aformat=channel_layouts=stereo[v];[v]${whooshes.map((_, k) => `[w${k}]`).join('')}amix=inputs=${whooshes.length + 1}:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11,apad=whole_dur=${dur.toFixed(3)}[a]`
    : null;
  const vf = preview ? 'vflip,scale=540:960:flags=bicubic' : 'vflip';
  const aOut = !vo ? [] : mixGraph ? ['-filter_complex', mixGraph, '-map', '0:v', '-map', '[a]'] : ['-af', `loudnorm=I=-14:TP=-1.5:LRA=11,apad=whole_dur=${dur.toFixed(3)}`];
  const enc = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-', ...audio, ...(vo ? sfxIn : []),
    '-vf', vf, ...aOut, '-c:v', 'libx264', '-preset', preview ? 'veryfast' : 'slow', '-crf', preview ? '24' : '16', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    ...(vo ? ['-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-t', dur.toFixed(3)] : []), '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  // ffmpeg stopping (a full disk, a bad option) ends the render with its reason, not a stack trace
  enc.stdin.on('error', (e) => state.onError?.(`ffmpeg stopped taking frames (${e.code || e.message}): see its message above. A full disk is the usual cause.`));
  enc.on('exit', (code) => { if (code && next <= f1) state.onError?.(`ffmpeg stopped with code ${code}: see its message above.`); });
  const pending = new Map(); let next = f0, done = 0, last = Date.now();
  const write = (buf) => new Promise((ok) => { if (enc.stdin.write(buf)) ok(); else enc.stdin.once('drain', ok); });
  state.onFrame = async (f, buf) => {
    pending.set(f, buf);
    while (pending.has(next)) { const b = pending.get(next); pending.delete(next); next += step; done += step; await write(b); if (step === 2 && next - 1 <= f1) await write(b); }
    if (Date.now() - last > 10000) { last = Date.now(); const el = (Date.now() - state.tStart) / 1000; console.log(`  ${done}/${nFrames} frames, about ${Math.max(0, Math.round((el / Math.max(1, done)) * (nFrames - done)))} s to go`); }
  };
  // no wall-clock cap that a long CPU render could hit: allow 30 s a frame per worker (a full Short on CPU takes hours)
  const r = await runWorkers(WORKERS, { timeoutS: Math.max(7200, Math.ceil((nFrames * 30) / WORKERS)) });
  enc.stdin.end(); await new Promise((ok) => enc.on('close', ok));
  const line = { when: new Date().toISOString(), video: SLUG, preview, blur, workers: WORKERS, frames: nFrames, gpu: info.gpu, wall_s: +r.total.toFixed(1), s_per_frame: +(r.wall / nFrames).toFixed(3), mb: +(fs.statSync(out).size / 1e6).toFixed(1) };
  fs.appendFileSync(path.join(OUT, 'render_log.jsonl'), JSON.stringify(line) + '\n');
  console.log(`${nFrames} frames, blur ${blur}, ${WORKERS} workers: ${r.total.toFixed(1)} s (${line.s_per_frame} s/frame) -> ${out} (${line.mb} MB)${vo ? '' : '  [no narration (vo.wav / vo.mp3 / vo.m4a) in the folder: silent]'}`);
} else {
  console.log('usage: --board [full] | --stills 1,2,3 | --preview | --video | --serve');
}
server.close();
process.exit(0);
