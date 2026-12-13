#!/usr/bin/env node
// One-time setup (safe to run again; it skips what is already there): Chrome's headless shell into .chrome/ (three.js
// renders in it), ffmpeg, the speech models into .models/ (narration timing), then one test launch of Chrome that says
// whether it draws on the graphics chip or the processor.
//   npm run setup            everything
//   npm run setup -- --quick skip the models (render only)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Browser, detectBrowserPlatform, install, resolveBuildId } from '@puppeteer/browsers';
import { findChrome, findFfmpeg, isSoftware, KIT, noGpu, startChrome } from './chrome.mjs';
import { ASR_MODEL, ensureModel, FA_MODEL } from './narration.mjs';

const t0 = Date.now();
const quick = process.argv.includes('--quick');
// 1. Chrome's headless shell, pinned so every install draws the same frames (CHROME_BUILD=stable picks the newest)
if (!process.env.CHROME && !findChrome({ exit: false })) {
  const platform = detectBrowserPlatform();
  if (!platform) { console.error('This computer is not a platform Chrome ships for.'); process.exit(1); }
  const PINNED = '158.0.8127.107';
  const buildId = process.env.CHROME_BUILD === 'stable' ? await resolveBuildId(Browser.CHROMEHEADLESSSHELL, platform, 'stable') : (process.env.CHROME_BUILD || PINNED);
  console.log(`Chrome headless shell ${buildId} for ${platform} -> .chrome/`);
  let last = -1;
  await install({ browser: Browser.CHROMEHEADLESSSHELL, buildId, cacheDir: path.join(KIT, '.chrome'), platform,
    downloadProgressCallback: (d, t) => { if (t) { const p = Math.floor((d / t) * 4); if (p !== last) { last = p; process.stdout.write(`  ${p * 25} %\n`); } } } });
}
console.log(`Chrome: ${findChrome()}`);
// 2. ffmpeg
if (!findFfmpeg({ exit: false })) {
  console.log('ffmpeg: fetching the ffmpeg-static binary...');
  spawnSync(process.execPath, [path.join(KIT, 'node_modules', 'ffmpeg-static', 'install.js')], { stdio: 'inherit', cwd: path.join(KIT, 'node_modules', 'ffmpeg-static') });
}
const ff = findFfmpeg({ exit: false });
console.log(ff ? `ffmpeg: ${ff}` : 'ffmpeg: missing. Install it from ffmpeg.org and put it on PATH, or set FFMPEG=/path/to/ffmpeg');
// 3. the speech models for narration timing (about 530 MB, once)
if (!quick) {
  try { console.log(`speech recogniser: ${ensureModel(ASR_MODEL)}`); console.log(`word aligner: ${ensureModel(FA_MODEL)}`); }
  catch (e) { console.error(`speech models: ${e.message}. Narration timing will download them on first use.`); }
}
// 4. one Chrome launch on a tiny page: proves it starts and says what it draws on
console.log('Chrome: test launch...');
const res = await new Promise((ok) => {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cutout-setup-'));
  let ch = null, to = null;
  const done = (r) => { clearTimeout(to); if (ch) { ch.expected = true; try { ch.kill('SIGKILL'); } catch {} } srv.close(); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} ok(r); };
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/gpu') { res.end('ok'); done({ gpu: u.searchParams.get('r') }); return; }
    res.setHeader('content-type', 'text/html');
    res.end(`<canvas id=c></canvas><script>const g=document.getElementById('c').getContext('webgl2');const d=g&&g.getExtension('WEBGL_debug_renderer_info');fetch('/gpu?r='+encodeURIComponent(d?g.getParameter(d.UNMASKED_RENDERER_WEBGL):'no WebGL2'))</script>`);
  });
  srv.listen(0, '127.0.0.1', () => {
    ch = startChrome(`http://127.0.0.1:${srv.address().port}/`, prof);
    ch.on('exit', (code) => { if (!ch.expected) done({ error: `Chrome stopped with code ${code}:\n${ch.tail.trim().split('\n').slice(-12).join('\n')}` }); });
    to = setTimeout(() => done({ error: 'no answer from Chrome in 3 minutes' }), 180000);
  });
});
if (res.error) { console.error(`Chrome: ${res.error}\nRun npm run setup again; if it repeats, delete the .chrome folder and run it once more.`); process.exit(1); }
if (/no WebGL2/.test(res.gpu)) { console.error('Chrome: no WebGL2 here. Update the graphics driver and run setup again.'); process.exit(1); }
const soft = isSoftware(res.gpu);
fs.writeFileSync(path.join(KIT, '.setup.json'), JSON.stringify({ when: new Date().toISOString(), gpu: res.gpu, software: soft, cores: os.cpus().length, platform: process.platform }, null, 2) + '\n');
console.log(soft
  ? `Chrome: ok, drawing on the processor (${res.gpu}${noGpu() ? '; this machine has no graphics device' : ''}). Renders work, slower: 0.5 to 2.5 s per final frame on 4 cores, so a one-minute Short takes 15 to 80 minutes depending on its sets (previews about a quarter of that).`
  : `Chrome: ok, drawing on the graphics chip (${res.gpu}).`);
console.log(`Setup done in ${Math.round((Date.now() - t0) / 1000)} s.`);
