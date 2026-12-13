#!/usr/bin/env node
// One-time setup: downloads Chrome's headless shell into .chrome/ (the renderer runs three.js in it) and checks ffmpeg.
// Run after `npm install`:  npm run setup
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Browser, detectBrowserPlatform, install, resolveBuildId } from '@puppeteer/browsers';

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cacheDir = path.join(KIT, '.chrome');
const platform = detectBrowserPlatform();
if (!platform) { console.error('This computer is not a platform Chrome ships for.'); process.exit(1); }
// The build the kit renders with, pinned so every install draws the same frames. CHROME_BUILD=stable picks the newest.
const PINNED = '158.0.8127.107';
const buildId = process.env.CHROME_BUILD === 'stable' ? await resolveBuildId(Browser.CHROMEHEADLESSSHELL, platform, 'stable') : (process.env.CHROME_BUILD || PINNED);
console.log(`Chrome headless shell ${buildId} for ${platform} -> .chrome/`);
let last = -1;
const b = await install({ browser: Browser.CHROMEHEADLESSSHELL, buildId, cacheDir, platform, downloadProgressCallback: (d, t) => { if (t) { const p = Math.floor((d / t) * 10); if (p !== last) { last = p; console.log(`  ${p * 10} %`); } }; } });
console.log(`\n  ok: ${b.executablePath}`);
const ff = path.join(KIT, 'node_modules', 'ffmpeg-static', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
const ffOk = fs.existsSync(ff) || spawnSync('ffmpeg', ['-version']).status === 0;
if (!ffOk) {
  console.log('ffmpeg: fetching the ffmpeg-static binary...');
  spawnSync(process.execPath, [path.join(KIT, 'node_modules', 'ffmpeg-static', 'install.js')], { stdio: 'inherit', cwd: path.join(KIT, 'node_modules', 'ffmpeg-static') });
}
console.log(fs.existsSync(ff) ? `ffmpeg: ok (${ff})` : spawnSync('ffmpeg', ['-version']).status === 0 ? 'ffmpeg: ok (on PATH)' : 'ffmpeg: missing. Install it from ffmpeg.org and put it on PATH, or set FFMPEG=/path/to/ffmpeg');

// First launch: the operating system checks a newly downloaded browser once, and Chrome builds its graphics caches.
// Doing it here, on a tiny page, keeps the first render fast and proves Chrome draws on the graphics chip.
console.log('Chrome: first launch and graphics check (up to a minute the first time)...');
const gpu = await new Promise((ok) => {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/gpu') { res.end('ok'); done(u.searchParams.get('r')); return; }
    res.setHeader('content-type', 'text/html');
    res.end(`<canvas id=c></canvas><script>const g=document.getElementById('c').getContext('webgl2');const d=g&&g.getExtension('WEBGL_debug_renderer_info');fetch('/gpu?r='+encodeURIComponent(d?g.getParameter(d.UNMASKED_RENDERER_WEBGL):'no WebGL2'))</script>`);
  });
  let ch = null, to = null;
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cutout-setup-'));
  const done = (r) => { clearTimeout(to); try { ch?.kill('SIGKILL'); } catch {} srv.close(); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} ok(r); };
  srv.listen(0, '127.0.0.1', () => {
    const angle = process.platform === 'darwin' ? 'metal' : process.platform === 'win32' ? 'd3d11' : 'vulkan';
    ch = spawn(b.executablePath, [`--use-angle=${angle}`, '--use-gl=angle', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', `--user-data-dir=${prof}`, `http://127.0.0.1:${srv.address().port}/`], { stdio: 'ignore' });
    to = setTimeout(() => done(null), 180000);
  });
});
if (!gpu) { console.error('Chrome: no answer from the headless shell in 3 minutes. Run npm run setup again; if it repeats, restart the computer and retry.'); process.exit(1); }
if (/swiftshader|llvmpipe|software/i.test(gpu) || /no WebGL2/.test(gpu)) { console.error(`Chrome: drawing on the processor (${gpu}). The renderer needs the graphics chip: update the graphics driver and run setup again.`); process.exit(1); }
console.log(`Chrome: ok, drawing on ${gpu}`);
const ex = fs.existsSync(path.join(KIT, 'videos', 'why-nasa-floods-every-shuttle', 'scene.js'));
console.log(ex ? 'Setup done. Try: node tools/render.mjs videos/why-nasa-floods-every-shuttle --board' : 'Setup done. Ask Claude for a 3D cutout Short.');
