#!/usr/bin/env node
// Render a video folder's scene.js with three.js in headless Chrome, frame by frame, to PNG stills, a storyboard sheet or
// a 1080x1920 30 fps mp4 with the voice. Workers pull frame jobs over local HTTP and post raw RGBA back.
//
//   node tools/render.mjs videos/<slug> --board                     one frame in the middle of every shot -> out/board.jpg + framing audit
//   node tools/render.mjs videos/<slug> --stills 1.2,5.0,9.8         frames at these seconds -> out/stills/ + out/stills_sheet.jpg
//   node tools/render.mjs videos/<slug> --video [--blur standard]    the whole Short -> out/<slug>.mp4 (voice muxed in)
//   node tools/render.mjs videos/<slug> --video --from 10 --to 14    a part, for checking a move
//   node tools/render.mjs videos/<slug> --serve                      open http://127.0.0.1:8961/page.html?t=3 in a browser
// Options: --blur off|standard|best (motion blur: 1, 4 or 8 sub-frames; default standard for --video, off otherwise)
//          --look lit|flat (default lit)  --workers N (default 2)  --out <file.mp4>  --port 8961  --scale 0.5 (stills and board only: smaller PNGs)
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const W = 1080, H = 1920, FPS = 30;
const argv = process.argv.slice(2);
const has = (k) => argv.includes(`--${k}`);
const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const VIDEO = path.resolve(argv.find((a) => !a.startsWith('--') && fs.existsSync(path.join(path.resolve(a), 'scene.js'))) || '');
if (!fs.existsSync(path.join(VIDEO, 'scene.js'))) { console.error('usage: node tools/render.mjs videos/<slug> --board | --stills 1,2 | --video | --serve   (the folder needs a scene.js)'); process.exit(1); }
const SLUG = path.basename(VIDEO), OUT = path.join(VIDEO, 'out');
fs.mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- tools on this machine
export function findChrome() {
  if (process.env.CHROME && fs.existsSync(process.env.CHROME)) return process.env.CHROME;
  const root = path.join(KIT, '.chrome');
  const want = process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell';
  const walk = (d, depth) => { if (depth > 5 || !fs.existsSync(d)) return null; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isFile() && e.name === want) return p; if (e.isDirectory()) { const r = walk(p, depth + 1); if (r) return r; } } return null; };
  const found = walk(root, 0);
  if (found) return found;
  console.error('Chrome headless shell not found. Run: npm run setup   (or set CHROME=/path/to/chrome-headless-shell)'); process.exit(1);
}
export function findFfmpeg() {
  if (process.env.FFMPEG && fs.existsSync(process.env.FFMPEG)) return process.env.FFMPEG;
  const st = path.join(KIT, 'node_modules', 'ffmpeg-static', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  if (fs.existsSync(st)) return st;
  if (spawnSync('ffmpeg', ['-version']).status === 0) return 'ffmpeg';
  console.error('ffmpeg not found. Run: npm run setup   (or set FFMPEG=/path/to/ffmpeg)'); process.exit(1);
}
const CHROME = findChrome(), FFMPEG = findFfmpeg();
const THREE_DIR = path.join(KIT, 'node_modules', 'three');
const PORT = parseInt(arg('port', '8961'));
const LOOK = arg('look', 'lit');   // 'lit' (default) or 'flat' (the older paper look, for comparisons)

// ---------------------------------------------------------------- server
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream' };
const state = { hello: [], warm: [], reports: [], stats: [], provider: null, onFrame: null, onDone: null, onError: null, n: 1, tStart: 0 };
const readBody = (req) => new Promise((ok) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => ok(Buffer.concat(c))); });
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), p = decodeURIComponent(u.pathname);
  if (req.method === 'POST') {
    const body = await readBody(req);
    if (p === '/hello') { const j = JSON.parse(body); state.hello.push(j); res.end('ok'); if (/swiftshader|llvmpipe|software/i.test(j.gpu)) { console.error(`Chrome is drawing on the processor (${j.gpu}), not the graphics chip: stopping.`); process.exit(2); } return; }
    if (p === '/frame') { res.end('ok'); state.onFrame?.(parseInt(u.searchParams.get('f')), body); return; }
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
  else if (/^\/(kit|fonts|models)\//.test(p)) fp = path.join(KIT, p);
  else if (p.startsWith('/video/')) fp = path.join(VIDEO, p.slice(7));
  if (!fp || !fp.startsWith(KIT) && !fp.startsWith(VIDEO) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.statusCode = 404; res.end('not found'); return; }
  res.setHeader('content-type', mime[path.extname(fp)] || 'application/octet-stream');
  res.setHeader('cache-control', 'no-store');
  fs.createReadStream(fp).pipe(res);
});
await new Promise((ok) => server.listen(PORT, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${PORT}`;

const ANGLE = process.platform === 'darwin' ? 'metal' : process.platform === 'win32' ? 'd3d11' : 'vulkan';
const FLAGS = [`--use-angle=${ANGLE}`, '--use-gl=angle', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--no-default-browser-check',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion',
  '--disable-extensions', '--mute-audio', '--window-size=1080,1920'];
const procs = [];
const profRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cutout-prof-'));
let launches = 0;
const launch = (i) => { procs[i] = spawn(CHROME, [...FLAGS, `--user-data-dir=${path.join(profRoot, `w${i}-${launches++}`)}`, ...(process.env.CHROME_LOG ? ['--enable-logging=stderr', '--v=0'] : []), `${BASE}/page.html?server=${encodeURIComponent(BASE)}&w=${i}&look=${LOOK}`], { stdio: process.env.CHROME_LOG ? ['ignore', 'inherit', 'inherit'] : 'ignore' }); };
const cleanup = () => { for (const p of procs) { try { p?.kill('SIGKILL'); } catch {} } procs.length = 0; };
process.on('exit', () => { cleanup(); try { fs.rmSync(profRoot, { recursive: true, force: true }); } catch {} });
process.on('SIGINT', () => process.exit(130));

function runWorkers(n, { timeoutS = 7200 } = {}) {
  Object.assign(state, { n, warm: [], reports: [], tStart: 0 });
  const t0 = Date.now();
  return new Promise((ok, no) => {
    const to = setTimeout(() => { cleanup(); no(new Error(`timeout after ${timeoutS}s`)); }, timeoutS * 1000);
    state.onError = (e) => { clearTimeout(to); cleanup(); no(new Error(e)); };
    state.onDone = () => { clearTimeout(to); cleanup(); const t1 = Date.now(); ok({ wall: (t1 - (state.tStart || t0)) / 1000, total: (t1 - t0) / 1000, times: state.reports.flatMap((r) => r.times) }); };
    const h0 = state.hello.length, missing = () => [...Array(n).keys()].filter((i) => !state.hello.slice(h0).some((h) => h.w === String(i)));
    // Start-up watchdog: a worker that has not said hello in 60 s is started again once; after 150 s the render stops with a clear message.
    const retry = setTimeout(() => { for (const i of missing()) { console.log(`Worker ${i}: Chrome has not answered in 60 s, starting it again.`); try { procs[i]?.kill('SIGKILL'); } catch {} launch(i); } }, 60000);
    const give = setTimeout(() => { const m = missing(); if (m.length) state.onError(`Chrome did not start the render page (workers ${m.join(', ')}). Close other Chrome render windows and run: npm run setup`); }, 150000);
    const done = state.onDone; state.onDone = () => { clearTimeout(retry); clearTimeout(give); done(); };
    const err = state.onError; state.onError = (e) => { clearTimeout(retry); clearTimeout(give); err(e); };
    for (let i = 0; i < n; i++) launch(i);
  });
}
const ff = (args) => { const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] }); if (r.status) throw new Error(`ffmpeg failed: ${args.join(' ')}`); };
const voice = () => ['vo.wav', 'vo.mp3', 'vo.m4a'].map((f) => path.join(VIDEO, f)).find((f) => fs.existsSync(f));

/** Frames at the given chapter times -> PNGs in dir (named by index). */
async function framesTo(times, dir, { blur, scale = 1, workers = 1 }) {
  fs.mkdirSync(dir, { recursive: true });
  const q = times.map((t, f) => ({ type: 'frame', t, f, blur }));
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
  const tile = 360, rows = Math.ceil(files.length / cols), ins = [], fc = [];
  files.forEach((f) => ins.push('-i', f));
  files.forEach((_, i) => fc.push(`[${i}:v]scale=${tile}:${tile * 16 / 9}:flags=lanczos[s${i}]`));
  const lay = files.map((_, i) => `${(i % cols) * tile}_${Math.floor(i / cols) * tile * 16 / 9}`).join('|');
  fc.push(`${files.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${files.length}:layout=${lay}:fill=black[o]`);
  ff([...ins, '-filter_complex', fc.join(';'), '-map', '[o]', '-frames:v', '1', '-q:v', '3', out]);
}
const probe = async () => { // shots and duration, from the first worker's hello
  state.provider = () => ({ type: 'done' }); state.hello = [];
  await runWorkers(1, { timeoutS: 300 });
  return state.hello[0];
};

if (has('serve')) {
  console.log(`open ${BASE}/page.html?t=1&blur=off in Chrome (Ctrl-C to stop)`);
  await new Promise(() => {});
}

const info = await probe();
console.log(`GPU: ${info.gpu} | ${info.shots.length} shots, ${info.duration.toFixed(2)} s`);

if (has('board') || has('stills')) {
  const board = has('board');
  const times = board ? info.shots.map(([a, b]) => +((a + b) / 2).toFixed(2)) : arg('stills', '1').split(',').map(Number);
  const dir = path.join(OUT, (board ? 'board' : 'stills') + (LOOK === 'flat' ? '_flat' : ''));
  if (board) fs.rmSync(dir, { recursive: true, force: true });
  const r = await framesTo(times, dir, { blur: arg('blur', 'off'), scale: parseFloat(arg('scale', board ? '0.5' : '1')), workers: parseInt(arg('workers', '2')) });
  const out = path.join(OUT, (board ? 'board' : 'stills_sheet') + (LOOK === 'flat' ? '_flat' : '') + '.jpg');
  sheet(r.files.filter(Boolean), out, times.length <= 6 ? times.length : 6);
  console.log(`${times.length} frames in ${r.total.toFixed(1)} s -> ${out}`);
  if (board) {
    state.provider = (() => { let sent = false; return () => (sent ? { type: 'done' } : (sent = true, { type: 'audit' })); })();
    state.stats = [];
    await runWorkers(1, { timeoutS: 600 });
    const a = state.stats.find((s) => s.kind === 'audit')?.audit || [];
    const txt = a.length ? a.map((x) => `shot ${x.shot} t ${x.t} ${x.name} ${x.issue}${x.detail ? ` (${x.detail})` : ''}`).join('\n') : 'framing: clean (no cut heads, no faces in the caption band, no early moves)';
    fs.writeFileSync(path.join(OUT, 'board_checks.txt'), txt + '\n');
    console.log(a.length ? `FRAMING: ${a.length} problems (out/board_checks.txt)\n${txt.split('\n').slice(0, 20).join('\n')}` : txt);
  }
} else if (has('video')) {
  const blur = arg('blur', 'standard'), n = parseInt(arg('workers', '2'));
  const from = parseFloat(arg('from', '0')), to = Math.min(parseFloat(arg('to', String(info.duration))), info.duration);
  const f0 = Math.round(from * FPS), f1 = Math.ceil(to * FPS) - 1, nFrames = f1 - f0 + 1;
  const out = path.resolve(arg('out', path.join(OUT, `${SLUG}${has('from') || has('to') ? `_${from}-${to}` : ''}.mp4`)));
  const q = []; for (let f = f0; f <= f1; f++) q.push(f);
  const started = new Set();
  state.provider = (w) => { if (!started.has(w)) { started.add(w); return { type: 'warm', t: from, blur }; } const f = q.shift(); return f === undefined ? { type: 'done' } : { type: 'frame', t: f / FPS, f, blur }; };
  const vo = voice();
  const audio = vo ? ['-ss', String(from), '-t', String(nFrames / FPS), '-i', vo] : [];
  const enc = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-', ...audio,
    '-vf', 'vflip', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', ...(vo ? ['-c:a', 'aac', '-b:a', '192k', '-shortest'] : []), '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const pending = new Map(); let next = f0, done = 0, last = Date.now();
  state.onFrame = (f, buf) => {
    pending.set(f, buf);
    while (pending.has(next)) { enc.stdin.write(pending.get(next)); pending.delete(next); next++; done++; }
    if (Date.now() - last > 10000) { last = Date.now(); console.log(`  ${done}/${nFrames} frames`); }
  };
  const r = await runWorkers(n);
  enc.stdin.end(); await new Promise((ok) => enc.on('close', ok));
  const line = { when: new Date().toISOString(), video: SLUG, blur, workers: n, frames: nFrames, gpu: info.gpu, wall_s: +r.total.toFixed(1), s_per_frame: +(r.wall / nFrames).toFixed(3), mb: +(fs.statSync(out).size / 1e6).toFixed(1) };
  fs.appendFileSync(path.join(OUT, 'render_log.jsonl'), JSON.stringify(line) + '\n');
  console.log(`${nFrames} frames, blur ${blur}, ${n} workers: ${r.total.toFixed(1)} s (${line.s_per_frame} s/frame) -> ${out} (${line.mb} MB)${vo ? '' : '  [no vo.wav/vo.mp3 in the folder: silent]'}`);
} else {
  console.log('usage: --board | --stills 1,2,3 | --video | --serve');
}
server.close();
process.exit(0);
