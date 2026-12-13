// Chrome's headless shell and ffmpeg on this machine, and the flags both setup and render start Chrome with.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The headless shell: $CHROME, else the one setup put in .chrome/. */
export function findChrome({ exit = true } = {}) {
  if (process.env.CHROME && fs.existsSync(process.env.CHROME)) return process.env.CHROME;
  const want = process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell';
  const walk = (d, depth) => {
    if (depth > 5 || !fs.existsSync(d)) return null;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isFile() && e.name === want) return p;
      if (e.isDirectory()) { const r = walk(p, depth + 1); if (r) return r; }
    }
    return null;
  };
  const found = walk(path.join(KIT, '.chrome'), 0);
  if (found || !exit) return found;
  console.error('Chrome headless shell not found. Run: npm run setup   (or set CHROME=/path/to/chrome-headless-shell)'); process.exit(1);
}

export function findFfmpeg({ exit = true } = {}) {
  if (process.env.FFMPEG && fs.existsSync(process.env.FFMPEG)) return process.env.FFMPEG;
  const st = path.join(KIT, 'node_modules', 'ffmpeg-static', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  if (fs.existsSync(st)) return st;
  if (spawnSync('ffmpeg', ['-version']).status === 0) return 'ffmpeg';
  if (!exit) return null;
  console.error('ffmpeg not found. Run: npm run setup   (or set FFMPEG=/path/to/ffmpeg)'); process.exit(1);
}

/** True when this Linux machine shows no graphics device (cloud containers, CI): Chrome then draws with SwiftShader. */
export const noGpu = () => process.platform === 'linux' && !fs.existsSync('/dev/dri');

/**
 * Flags for every Chrome the kit starts. The graphics chip through ANGLE (Metal, Direct3D 11, Vulkan); on a Linux machine
 * with no graphics device, SwiftShader on the processor (slower, same pixels). CUTOUT_GL=swiftshader forces the processor.
 * Running as root on Linux (containers) needs --no-sandbox.
 */
export function chromeFlags() {
  const cpu = process.env.CUTOUT_GL === 'swiftshader' || noGpu();
  const angle = cpu ? 'swiftshader' : process.platform === 'darwin' ? 'metal' : process.platform === 'win32' ? 'd3d11' : 'vulkan';
  return [`--use-angle=${angle}`, '--use-gl=angle', ...(cpu ? ['--enable-unsafe-swiftshader'] : ['--enable-gpu', '--ignore-gpu-blocklist']),
    '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion', '--disable-extensions', '--mute-audio',
    '--window-size=1080,1920', ...(process.platform === 'linux' && process.getuid?.() === 0 ? ['--no-sandbox'] : [])];
}
export const isSoftware = (gpu) => /swiftshader|llvmpipe|software/i.test(String(gpu));

/** Starts Chrome on a URL; keeps the last 4 KB of its output so an early exit can say why. */
export function startChrome(url, profileDir, { log = !!process.env.CHROME_LOG } = {}) {
  const p = spawn(findChrome(), [...chromeFlags(), `--user-data-dir=${profileDir}`, ...(log ? ['--enable-logging=stderr', '--v=0'] : []), url], { stdio: ['ignore', 'pipe', 'pipe'] });
  p.tail = '';
  const keep = (d) => { p.tail = (p.tail + d.toString()).slice(-4096); if (log) process.stderr.write(d); };
  p.stdout.on('data', keep); p.stderr.on('data', keep);
  return p;
}
