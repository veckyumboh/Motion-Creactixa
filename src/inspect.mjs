import { loadProjectBundle, parseCliArgs } from './env.mjs';
import { formatSeconds } from './srt.mjs';

function main() {
  const { positionals } = parseCliArgs(process.argv.slice(2));
  const projectArg = positionals[0] || 'demo-starter';
  const bundle = loadProjectBundle(projectArg);
  const { slug, projectConfig, brand, srtCues, timeline } = bundle;

  console.log(`=== Project Inspection: ${slug} ===`);
  console.log(`Title     : ${projectConfig.title || slug}`);
  console.log(
    `Brand     : ${brand.name || '(tidak diatur)'}${bundle.brandRef ? ` (Brand DNA: brands/${bundle.brandRef}/)` : ''}`
  );
  console.log(`Canvas    : ${timeline.width}x${timeline.height} @ ${timeline.fps} fps`);
  console.log(`Duration  : ${timeline.totalDuration.toFixed(3)}s (${timeline.totalFrames} frames)`);
  console.log(`SRT File  : ${bundle.srtPath || '(tidak ada)'}`);

  console.log(`\n--- SRT Cues (${srtCues.length}) ---`);
  for (const c of srtCues) {
    const tag = c.sceneTag ? ` [scene:${c.sceneTag}]` : '';
    console.log(
      `  #${String(c.index).padStart(2, '0')}  ${formatSeconds(c.start)} -> ${formatSeconds(c.end)} (${c.duration.toFixed(2)}s)${tag}  | ${c.text}`
    );
  }

  console.log(`\n--- Auto-Synced Scenes (${timeline.scenes.length}) ---`);
  for (const s of timeline.scenes) {
    const cuesStr = s.cueIndexes.length > 0 ? `cues [${s.cueIndexes.join(',')}]` : 'manual';
    console.log(
      `  ${s.id.padEnd(18)} ${formatSeconds(s.start)} -> ${formatSeconds(s.end)} (${s.duration.toFixed(2)}s)  | ${cuesStr.padEnd(14)} | ${s.label}`
    );
  }
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}
