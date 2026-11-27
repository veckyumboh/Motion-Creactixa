import { loadProjectBundle, parseCliArgs, startStudioServer } from './env.mjs';

async function main() {
  const { positionals, flags } = parseCliArgs(process.argv.slice(2));
  const projectArg = positionals[0] || 'demo-starter';
  const port = Number(flags.port || 4173);

  const bundle = loadProjectBundle(projectArg);
  const studio = await startStudioServer({ port });

  const previewUrl = `${studio.baseUrl}${bundle.relProjectUrl}/scene.html?preview=1`;
  console.log(`=== Motion Creactixa — Live Preview ===`);
  console.log(`Project : ${bundle.slug} (${bundle.timeline.width}x${bundle.timeline.height} @ ${bundle.timeline.fps}fps, ${bundle.timeline.totalDuration}s)`);
  console.log(`URL     : ${previewUrl}`);
  console.log('\nShortcut di browser: Space = Play/Pause | Left/Right = -1f/+1f | Shift+Arrow = ±10f');
  console.log('Edit file lalu Refresh browser untuk melihat perubahan instan. Tekan Ctrl+C untuk berhenti.');

  const shutdown = async () => {
    await studio.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
