import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { REPO_ROOT, findChromeExecutable, findFfmpegExecutable, listBrands } from './env.mjs';

async function main() {
  console.log('=== Motion Creactixa — Environment Doctor ===\n');
  console.log(`OS / Arch : ${process.platform} (${process.arch})`);
  console.log(`Node.js   : ${process.version}`);

  let hasError = false;

  // 1. Check Playwright Core
  try {
    await import('playwright-core');
    console.log('Playwright: OK (playwright-core terpasang)');
  } catch (err) {
    hasError = true;
    console.log(`Playwright: MISSING (${err.message})`);
  }

  // 2. Check Chrome / Edge
  const chrome = findChromeExecutable();
  if (chrome) {
    console.log(`Browser   : OK (${chrome.path}) [${chrome.source}]`);
  } else {
    hasError = true;
    console.log('Browser   : NOT FOUND');
    console.log('            Install Google Chrome atau Microsoft Edge, lalu jalankan lagi.');
    console.log('            Atau set CHROME_PATH di file .env (lihat .env.example).');
  }

  // 3. Check FFmpeg
  const ffmpeg = await findFfmpegExecutable();
  if (ffmpeg) {
    try {
      const ver = execFileSync(ffmpeg.path, ['-version'], { encoding: 'utf8' })
        .split(/\r?\n/)[0]
        .trim();
      console.log(`FFmpeg    : OK (${ffmpeg.path}) [${ffmpeg.source}]`);
      console.log(`            ${ver}`);
    } catch (err) {
      hasError = true;
      console.log(`FFmpeg    : FOUND tapi gagal dijalankan (${err.message})`);
    }
  } else {
    hasError = true;
    console.log('FFmpeg    : NOT FOUND');
    if (process.platform === 'win32') {
      console.log('            Solusi Windows: jalankan `node node_modules/ffmpeg-static/install.js`');
      console.log('            atau install via winget: `winget install Gyan.FFmpeg`');
    } else {
      console.log('            Solusi: jalankan `node node_modules/ffmpeg-static/install.js` atau install ffmpeg sistem.');
    }
  }

  // 4. Check local Poppins font
  const fontCss = path.join(REPO_ROOT, 'node_modules', '@fontsource', 'poppins', '700.css');
  if (fs.existsSync(fontCss)) {
    console.log('Font Lokal: OK (@fontsource/poppins tersedia offline)');
  } else {
    hasError = true;
    console.log('Font Lokal: MISSING (jalankan `npm install`)');
  }

  // 5. List brands & projects
  const brands = listBrands();
  console.log(`\nBrand DNA : ${brands.length > 0 ? brands.join(', ') : '(belum ada)'}`);

  const projectsDir = path.join(REPO_ROOT, 'projects');
  if (fs.existsSync(projectsDir)) {
    const slugs = fs
      .readdirSync(projectsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(projectsDir, d.name, 'scene.html')))
      .map((d) => d.name);
    console.log(`Projects  : ${slugs.length > 0 ? slugs.join(', ') : '(belum ada)'}`);
  }

  console.log('\nStatus    :', hasError ? 'BELUM SIAP (perbaiki item di atas)' : 'SIAP PRODUKSI!');
  process.exit(hasError ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
