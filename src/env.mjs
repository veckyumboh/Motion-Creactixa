import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseSrt, buildTimeline } from './srt.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, '..');

/**
 * Load simple KEY=VALUE lines from .env in repo root without extra dependencies.
 */
export function loadDotEnv() {
  const envPath = path.join(REPO_ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env) && val) {
      process.env[key] = val;
    }
  }
}

loadDotEnv();

/**
 * Auto-detect local Chrome / Chromium / Edge across Linux, Windows, and macOS.
 */
export function findChromeExecutable() {
  const envPath = process.env.CHROME_PATH;
  if (envPath && fs.existsSync(envPath)) {
    return { path: envPath, source: 'env:CHROME_PATH' };
  }

  const platform = process.platform;
  const candidates = [];

  if (platform === 'linux') {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
      '/usr/bin/microsoft-edge',
      '/usr/bin/brave-browser'
    );
  } else if (platform === 'win32') {
    const pf = process.env.PROGRAMFILES || 'C:\\Program Files';
    const pf86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
    const local = process.env.LOCALAPPDATA || '';
    candidates.push(
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      local && path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      local && path.join(local, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      local && path.join(local, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe')
    );
  } else if (platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
    );
  }

  for (const candidate of candidates.filter(Boolean)) {
    if (fs.existsSync(candidate)) {
      return { path: candidate, source: `auto:${platform}` };
    }
  }

  // Last resort: check PATH
  const pathCmds =
    platform === 'win32'
      ? ['chrome.exe', 'msedge.exe']
      : ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'];
  const locator = platform === 'win32' ? 'where' : 'which';
  for (const cmd of pathCmds) {
    try {
      const out = execFileSync(locator, [cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
        .split(/\r?\n/)[0]
        .trim();
      if (out && fs.existsSync(out)) {
        return { path: out, source: `PATH:${cmd}` };
      }
    } catch {
      // continue
    }
  }

  return null;
}

/**
 * Resolve FFmpeg binary: FFMPEG_PATH env -> ffmpeg-static -> system PATH.
 */
export async function findFfmpegExecutable() {
  const envPath = process.env.FFMPEG_PATH;
  if (envPath) {
    return { path: envPath, source: 'env:FFMPEG_PATH' };
  }

  try {
    const mod = await import('ffmpeg-static');
    const staticPath = mod.default;
    if (staticPath && fs.existsSync(staticPath)) {
      return { path: staticPath, source: 'npm:ffmpeg-static' };
    }
  } catch {
    // fallback to system ffmpeg
  }

  const locator = process.platform === 'win32' ? 'where' : 'which';
  try {
    const out = execFileSync(locator, ['ffmpeg'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split(/\r?\n/)[0]
      .trim();
    if (out) {
      return { path: out, source: 'PATH:ffmpeg' };
    }
  } catch {
    // not found
  }

  return null;
}

export function resolveProjectDir(projectArg) {
  if (!projectArg) {
    throw new Error('Nama project wajib diisi. Contoh: npm run render -- demo-starter');
  }
  const direct = path.resolve(REPO_ROOT, projectArg);
  const underProjects = path.resolve(REPO_ROOT, 'projects', projectArg);
  const dir = fs.existsSync(path.join(underProjects, 'scene.html'))
    ? underProjects
    : fs.existsSync(path.join(direct, 'scene.html'))
      ? direct
      : null;

  if (!dir) {
    throw new Error(
      `Project "${projectArg}" tidak ditemukan (harus ada file scene.html di projects/${projectArg}/).`
    );
  }
  return dir;
}

function deepMerge(base = {}, override = {}) {
  const result = { ...base };
  for (const [k, v] of Object.entries(override || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && base?.[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
      result[k] = deepMerge(base[k], v);
    } else if (v !== undefined) {
      result[k] = v;
    }
  }
  return result;
}

export function listBrands() {
  const brandsDir = path.join(REPO_ROOT, 'brands');
  if (!fs.existsSync(brandsDir)) return [];
  return fs
    .readdirSync(brandsDir, { withFileTypes: true })
    .filter(
      (d) =>
        d.isDirectory() &&
        !d.name.startsWith('_') &&
        fs.existsSync(path.join(brandsDir, d.name, 'brand.json'))
    )
    .map((d) => d.name)
    .sort();
}

export function loadBrandDna(brandSlug) {
  if (!brandSlug) return null;
  const brandDir = path.join(REPO_ROOT, 'brands', brandSlug);
  const brandJsonPath = path.join(brandDir, 'brand.json');
  if (!fs.existsSync(brandJsonPath)) {
    throw new Error(`Brand DNA "${brandSlug}" tidak ditemukan di brands/${brandSlug}/brand.json`);
  }
  const dna = JSON.parse(fs.readFileSync(brandJsonPath, 'utf8'));
  const contextPath = path.join(brandDir, 'context.md');
  const dnaMdPath = path.join(brandDir, 'dna.md');
  if (dna.logo?.file) {
    const absLogo = path.resolve(brandDir, dna.logo.file);
    if (fs.existsSync(absLogo)) {
      dna.logo.url = '/' + path.relative(REPO_ROOT, absLogo).split(path.sep).join('/');
    }
  }
  dna._brandDir = brandDir;
  dna._contextPath = fs.existsSync(contextPath) ? contextPath : null;
  dna._dnaPath = fs.existsSync(dnaMdPath) ? dnaMdPath : null;
  return dna;
}

export function loadProjectBundle(projectArg) {
  const projectDir = resolveProjectDir(projectArg);
  const slug = path.basename(projectDir);

  const projectJsonPath = path.join(projectDir, 'project.json');
  const brandJsonPath = path.join(projectDir, 'brand.json');

  const projectConfig = fs.existsSync(projectJsonPath)
    ? JSON.parse(fs.readFileSync(projectJsonPath, 'utf8'))
    : {};
  const localBrand = fs.existsSync(brandJsonPath)
    ? JSON.parse(fs.readFileSync(brandJsonPath, 'utf8'))
    : {};

  const sharedBrand = projectConfig.brandRef ? loadBrandDna(projectConfig.brandRef) : null;
  const brand = sharedBrand ? deepMerge(sharedBrand, localBrand) : localBrand;

  const srtFile = projectConfig.srtFile || 'subtitles.srt';
  const srtPath = path.resolve(projectDir, srtFile);
  const srtCues = fs.existsSync(srtPath) ? parseSrt(fs.readFileSync(srtPath, 'utf8')) : [];
  const timeline = buildTimeline(srtCues, projectConfig);

  const relProjectUrl =
    '/' + path.relative(REPO_ROOT, projectDir).split(path.sep).join('/');

  return {
    slug,
    projectDir,
    relProjectUrl,
    srtPath: fs.existsSync(srtPath) ? srtPath : null,
    brandRef: projectConfig.brandRef || null,
    projectConfig,
    brand,
    srtCues,
    timeline
  };
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.srt': 'text/plain; charset=utf-8'
};

/**
 * Lightweight static server rooted at REPO_ROOT + virtual /__bundle/<slug>.json endpoint.
 * Reloads project JSON/SRT on every request so preview reflects live edits on refresh.
 */
export function startStudioServer({ port = 0, host = '127.0.0.1' } = {}) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const urlObj = new URL(req.url || '/', `http://${host}`);
        const pathname = decodeURIComponent(urlObj.pathname);

        // Dynamic bundle endpoint for scene.html
        const bundleMatch = pathname.match(/^\/__bundle\/([^/]+)\.json$/);
        if (bundleMatch) {
          const slug = bundleMatch[1];
          const bundle = loadProjectBundle(slug);
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store'
          });
          res.end(
            JSON.stringify({
              slug: bundle.slug,
              projectConfig: bundle.projectConfig,
              brand: bundle.brand,
              srtCues: bundle.srtCues,
              timeline: bundle.timeline
            })
          );
          return;
        }

        const safePath = path.normalize(path.join(REPO_ROOT, pathname));
        if (!safePath.startsWith(REPO_ROOT)) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }

        let filePath = safePath;
        if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
          filePath = path.join(filePath, 'scene.html');
        }

        if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
          res.writeHead(404);
          res.end(`Not Found: ${pathname}`);
          return;
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': contentType,
          'Cache-Control': 'no-store'
        });
        fs.createReadStream(filePath).pipe(res);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(String(err?.stack || err));
      }
    });

    server.on('error', reject);
    server.listen(port, host, () => {
      const addr = server.address();
      resolve({
        server,
        host,
        port: addr.port,
        baseUrl: `http://${host}:${addr.port}`,
        close: () => new Promise((r) => server.close(() => r()))
      });
    });
  });
}

/**
 * Simple CLI argument parser supporting positional args and --key value / --flag.
 */
export function parseCliArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const eq = token.indexOf('=');
      if (eq !== -1) {
        flags[token.slice(2, eq)] = token.slice(eq + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positionals.push(token);
    }
  }
  return { positionals, flags };
}
