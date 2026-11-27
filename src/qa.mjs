import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import {
  findChromeExecutable,
  findFfmpegExecutable,
  loadProjectBundle,
  parseCliArgs,
  startStudioServer
} from './env.mjs';
import { formatSeconds } from './srt.mjs';

function buildSampleTimes(timeline, flags) {
  if (flags.times) {
    return String(flags.times)
      .split(',')
      .map((v) => Number(v.trim()))
      .filter((v) => Number.isFinite(v) && v >= 0 && v <= timeline.totalDuration)
      .map((t) => ({ t, label: `${t.toFixed(2)}s` }));
  }

  if (flags.every) {
    const step = Math.max(0.25, Number(flags.every));
    const samples = [];
    for (let t = 0; t <= timeline.totalDuration; t += step) {
      samples.push({ t: Number(Math.min(t, timeline.totalDuration).toFixed(2)), label: `${t.toFixed(2)}s` });
    }
    return samples;
  }

  // Default: 2 representative checkpoints per scene (early-mid & settled state)
  const samples = [];
  for (const s of timeline.scenes) {
    const t1 = Number((s.start + Math.min(0.65, s.duration * 0.32)).toFixed(2));
    const t2 = Number((s.start + Math.max(s.duration * 0.78, s.duration - 0.45)).toFixed(2));
    samples.push({ t: Math.min(t1, timeline.totalDuration), sceneId: s.id });
    if (Math.abs(t2 - t1) >= 0.35) {
      samples.push({ t: Math.min(t2, timeline.totalDuration), sceneId: s.id });
    }
  }
  return samples;
}

async function main() {
  const { positionals, flags } = parseCliArgs(process.argv.slice(2));
  const projectArg = positionals[0] || 'demo-starter';
  const bundle = loadProjectBundle(projectArg);
  const { slug, projectDir, relProjectUrl, timeline } = bundle;

  const chrome = findChromeExecutable();
  if (!chrome) {
    throw new Error('Browser Chrome/Edge tidak ditemukan. Jalankan `npm run doctor` untuk panduan setup.');
  }
  const ffmpeg = await findFfmpegExecutable();
  if (!ffmpeg) {
    throw new Error('FFmpeg tidak ditemukan. Jalankan `npm run doctor` untuk panduan setup.');
  }

  const samples = buildSampleTimes(timeline, flags);
  const cols = Number(flags.cols || 4);
  const rows = Number(flags.rows || 2);
  const perSheet = cols * rows;
  const tileWidth = Number(flags.tileWidth || 360);
  const showLabel = flags['no-label'] ? false : true;

  const qaDir = path.join(projectDir, 'dist', 'qa');
  const framesDir = path.join(qaDir, '_frames');
  fs.mkdirSync(framesDir, { recursive: true });

  const studio = await startStudioServer();
  const browser = await chromium.launch({
    executablePath: chrome.path,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none']
  });

  try {
    const context = await browser.newContext({
      viewport: { width: timeline.width, height: timeline.height },
      deviceScaleFactor: 1
    });
    const page = await context.newPage();

    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const url = `${studio.baseUrl}${relProjectUrl}/scene.html`;
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__MOTION__?.ready), null, { timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);

    console.log(`Capturing ${samples.length} QA keyframes for "${slug}"...`);

    for (let i = 0; i < samples.length; i++) {
      const sample = samples[i];
      const frameIdx = Math.min(timeline.totalFrames - 1, Math.round(sample.t * timeline.fps));
      await page.evaluate(
        ({ t, frameIdx, showLabel, sceneLabel }) => {
          window.__MOTION__.seek(t, frameIdx);
          if (showLabel) {
            const active = window.MotionKit.findActiveScene(t, window.__MOTION__.scenes);
            const id = sceneLabel || active.scene?.id || 'none';
            window.__MOTION__.setQaBadge(
              `${id}`,
              `${t.toFixed(2)}s | f${frameIdx}`
            );
          } else {
            window.__MOTION__.setQaBadge('');
          }
          return new Promise((r) => requestAnimationFrame(() => r()));
        },
        { t: sample.t, frameIdx, showLabel, sceneLabel: sample.sceneId }
      );

      const framePath = path.join(framesDir, `qa_${String(i + 1).padStart(4, '0')}.png`);
      await page.screenshot({ path: framePath, type: 'png', animations: 'disabled' });
    }

    if (pageErrors.length > 0) {
      console.warn('Warning — page errors detected:', pageErrors);
    }

    // Stitch contact sheets via FFmpeg tile filter (cross-platform, zero native addon)
    const sheetCount = Math.ceil(samples.length / perSheet);
    const sheetPaths = [];
    for (let s = 0; s < sheetCount; s++) {
      const startNum = s * perSheet + 1;
      const chunkLen = Math.min(perSheet, samples.length - s * perSheet);
      const sheetRows = Math.ceil(chunkLen / cols);
      const sheetCols = Math.min(cols, chunkLen);
      const outSheet = path.join(qaDir, `sheet_${s + 1}.png`);

      execFileSync(
        ffmpeg.path,
        [
          '-y',
          '-start_number',
          String(startNum),
          '-i',
          path.join(framesDir, 'qa_%04d.png'),
          '-frames:v',
          '1',
          '-vf',
          `select='lt(n,${chunkLen})',scale=${tileWidth}:-1,tile=${sheetCols}x${sheetRows}:padding=12:margin=12:color=0x1e293b`,
          outSheet
        ],
        { stdio: 'pipe' }
      );
      sheetPaths.push(outSheet);
    }

    if (!flags['keep-frames']) {
      fs.rmSync(framesDir, { recursive: true, force: true });
    }

    console.log('\nQA contact sheet selesai:');
    for (const sp of sheetPaths) {
      console.log(`  -> ${sp}`);
    }
    console.log(
      `Timestamps: ${samples.map((s) => `${formatSeconds(s.t)}(${s.sceneId || '-'})`).join(', ')}`
    );
  } finally {
    await browser.close();
    await studio.close();
  }
}

main().catch((err) => {
  console.error(`QA Error: ${err.message}`);
  process.exit(1);
});
