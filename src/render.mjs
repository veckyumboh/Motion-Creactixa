import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import {
  findChromeExecutable,
  findFfmpegExecutable,
  loadProjectBundle,
  parseCliArgs,
  startStudioServer
} from './env.mjs';

function writeBuffer(stream, buf) {
  return new Promise((resolve, reject) => {
    const onErr = (err) => {
      cleanup();
      reject(err);
    };
    const onDrain = () => {
      cleanup();
      resolve();
    };
    const cleanup = () => {
      stream.off('error', onErr);
      stream.off('drain', onDrain);
    };
    stream.once('error', onErr);
    if (stream.write(buf)) {
      cleanup();
      resolve();
    } else {
      stream.once('drain', onDrain);
    }
  });
}

function generateVerifySheet(ffmpegPath, mp4Path, outPngPath, totalDuration) {
  const sampleCount = 8;
  const step = Math.max(0.25, totalDuration / sampleCount);
  const fpsFilter = `fps=1/${step.toFixed(4)},scale=320:-1,tile=4x2:padding=10:margin=10:color=0x0f172a`;
  execFileSync(
    ffmpegPath,
    ['-y', '-i', mp4Path, '-vf', fpsFilter, '-frames:v', '1', outPngPath],
    { stdio: 'pipe' }
  );
}

async function main() {
  const { positionals, flags } = parseCliArgs(process.argv.slice(2));
  const projectArg = positionals[0] || 'demo-starter';
  const bundle = loadProjectBundle(projectArg);
  const { slug, projectDir, relProjectUrl, projectConfig, timeline } = bundle;

  const chrome = findChromeExecutable();
  if (!chrome) {
    throw new Error('Browser Chrome/Edge tidak ditemukan. Jalankan `npm run doctor` untuk panduan setup.');
  }
  const ffmpeg = await findFfmpegExecutable();
  if (!ffmpeg) {
    throw new Error('FFmpeg tidak ditemukan. Jalankan `npm run doctor` untuk panduan setup.');
  }

  const fps = Number(flags.fps || timeline.fps);
  const width = Number(flags.width || timeline.width);
  const height = Number(flags.height || timeline.height);
  const crf = String(flags.crf || projectConfig.crf || 18);
  const preset = String(flags.preset || projectConfig.preset || 'medium');

  const startSec = Math.max(0, Number(flags.start ?? 0));
  const endSec = Math.min(timeline.totalDuration, Number(flags.end ?? timeline.totalDuration));
  const startFrame = Math.floor(startSec * fps);
  const endFrame = Math.max(startFrame + 1, Math.ceil(endSec * fps));
  const frameCount = endFrame - startFrame;

  const distDir = path.join(projectDir, 'dist');
  fs.mkdirSync(distDir, { recursive: true });
  const defaultOutName = `${projectConfig.outputName || slug}.mp4`;
  const outputPath = flags.out ? path.resolve(flags.out) : path.join(distDir, defaultOutName);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  console.log(`=== Motion Creactixa — Deterministic Render ===`);
  console.log(`Project  : ${slug}`);
  console.log(`Browser  : ${chrome.path}`);
  console.log(`FFmpeg   : ${ffmpeg.path}`);
  console.log(`Output   : ${outputPath}`);
  console.log(`Spec     : ${width}x${height} @ ${fps} fps | ${frameCount} frames (${(frameCount / fps).toFixed(2)}s) | CRF ${crf} (${preset})`);

  const studio = await startStudioServer();
  const browser = await chromium.launch({
    executablePath: chrome.path,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none']
  });

  let ffmpegProc = null;
  let ffmpegStderr = '';

  try {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1
    });
    const page = await context.newPage();

    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const url = `${studio.baseUrl}${relProjectUrl}/scene.html`;
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__MOTION__?.ready), null, { timeout: 15000 });
    await page.evaluate(() => {
      window.__MOTION__.setQaBadge('');
      return document.fonts.ready;
    });

    const ffmpegArgs = [
      '-y',
      '-f',
      'image2pipe',
      '-vcodec',
      'png',
      '-framerate',
      String(fps),
      '-i',
      '-',
      '-c:v',
      'libx264',
      '-preset',
      preset,
      '-crf',
      crf,
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-an',
      outputPath
    ];

    ffmpegProc = spawn(ffmpeg.path, ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
    ffmpegProc.stderr.on('data', (chunk) => {
      ffmpegStderr += chunk.toString();
    });

    const ffmpegExit = new Promise((resolve, reject) => {
      ffmpegProc.once('error', reject);
      ffmpegProc.once('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`FFmpeg exited with code ${code}\n${ffmpegStderr.slice(-1200)}`));
      });
    });

    const t0 = Date.now();
    for (let i = 0; i < frameCount; i++) {
      const frameIdx = startFrame + i;
      const t = frameIdx / fps;

      await page.evaluate(
        ({ t, frameIdx }) => {
          window.__MOTION__.seek(t, frameIdx);
          return new Promise((r) => requestAnimationFrame(() => r()));
        },
        { t, frameIdx }
      );

      const pngBuf = await page.screenshot({ type: 'png', animations: 'disabled' });
      await writeBuffer(ffmpegProc.stdin, pngBuf);

      const done = i + 1;
      if (done === 1 || done % 30 === 0 || done === frameCount) {
        const elapsedSec = (Date.now() - t0) / 1000;
        const speedFps = done / Math.max(0.01, elapsedSec);
        const etaSec = (frameCount - done) / Math.max(0.01, speedFps);
        const pct = ((done / frameCount) * 100).toFixed(1).padStart(5);
        process.stdout.write(
          `\rRendering: ${pct}% (${done}/${frameCount}) | ${speedFps.toFixed(1)} fps | ETA ${etaSec.toFixed(1)}s   `
        );
      }
    }
    process.stdout.write('\n');

    ffmpegProc.stdin.end();
    await ffmpegExit;

    if (pageErrors.length > 0) {
      console.warn('Warning — runtime page errors:', pageErrors);
    }

    const stats = fs.statSync(outputPath);
    const totalSec = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(
      `\nRender selesai dalam ${totalSec}s -> ${outputPath} (${(stats.size / (1024 * 1024)).toFixed(2)} MB)`
    );

    if (!flags['no-verify']) {
      const verifyPath = path.join(distDir, 'verify_sheet.png');
      generateVerifySheet(ffmpeg.path, outputPath, verifyPath, frameCount / fps);
      console.log(`Post-encode QA sheet -> ${verifyPath}`);
    }
  } finally {
    if (ffmpegProc && !ffmpegProc.killed && ffmpegProc.exitCode === null) {
      ffmpegProc.kill('SIGTERM');
    }
    await browser.close();
    await studio.close();
  }
}

main().catch((err) => {
  console.error(`\nRender Error: ${err.message}`);
  process.exit(1);
});
