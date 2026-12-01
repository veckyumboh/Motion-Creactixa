import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, parseCliArgs } from './env.mjs';

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function main() {
  const { positionals, flags } = parseCliArgs(process.argv.slice(2));
  const rawSlug = positionals[0];

  if (!rawSlug) {
    console.error('Usage: npm run new -- <nama-project> [--brand "Nama Brand"] [--width 1080] [--height 1920] [--fps 30]');
    process.exit(1);
  }

  const slug = rawSlug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!slug) {
    console.error('Error: nama project tidak valid.');
    process.exit(1);
  }

  const templateDir = path.join(REPO_ROOT, 'templates', 'default');
  const targetDir = path.join(REPO_ROOT, 'projects', slug);

  if (!fs.existsSync(templateDir)) {
    console.error(`Error: template tidak ditemukan di ${templateDir}`);
    process.exit(1);
  }
  if (fs.existsSync(targetDir)) {
    console.error(`Error: project "${slug}" sudah ada di ${targetDir}`);
    process.exit(1);
  }

  copyDirRecursive(templateDir, targetDir);

  const projectJsonPath = path.join(targetDir, 'project.json');
  const brandJsonPath = path.join(targetDir, 'brand.json');

  const projectCfg = JSON.parse(fs.readFileSync(projectJsonPath, 'utf8'));
  projectCfg.title = flags.title || slug;
  projectCfg.outputName = `${slug}_9x16`;
  if (flags.width) projectCfg.width = Number(flags.width);
  if (flags.height) projectCfg.height = Number(flags.height);
  if (flags.fps) projectCfg.fps = Number(flags.fps);
  fs.writeFileSync(projectJsonPath, JSON.stringify(projectCfg, null, 2) + '\n', 'utf8');

  if (flags.brand) {
    const brandSlug = String(flags.brand).trim().toLowerCase();
    const sharedBrandJson = path.join(REPO_ROOT, 'brands', brandSlug, 'brand.json');
    if (fs.existsSync(sharedBrandJson)) {
      projectCfg.brandRef = brandSlug;
      fs.writeFileSync(projectJsonPath, JSON.stringify(projectCfg, null, 2) + '\n', 'utf8');
      // Keep local brand.json as clean optional override so changes in brands/<slug>/brand.json cascade automatically
      fs.writeFileSync(brandJsonPath, '{}\n', 'utf8');
    } else {
      const brandCfg = JSON.parse(fs.readFileSync(brandJsonPath, 'utf8'));
      brandCfg.name = String(flags.brand).toUpperCase();
      fs.writeFileSync(brandJsonPath, JSON.stringify(brandCfg, null, 2) + '\n', 'utf8');
    }
  }

  console.log(`Project baru dibuat: projects/${slug}/`);
  console.log('\nLangkah selanjutnya:');
  console.log(`  1. Tempel SRT kamu ke      : projects/${slug}/subtitles.srt`);
  console.log(`  2. Sesuaikan warna & nama  : projects/${slug}/brand.json`);
  console.log(`  3. Atur mapping scene SRT  : projects/${slug}/project.json`);
  console.log(`  4. Edit animasi HTML/SVG   : projects/${slug}/scene.html`);
  console.log(`  5. Cek timeline & preview  : npm run inspect -- ${slug} && npm run preview -- ${slug}`);
  console.log(`  6. QA contact sheet        : npm run qa -- ${slug}`);
  console.log(`  7. Render MP4 final        : npm run render -- ${slug}`);
}

main();
