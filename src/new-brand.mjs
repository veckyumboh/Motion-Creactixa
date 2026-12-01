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
    console.error('Usage: npm run new-brand -- <slug-brand> [--name "NAMA BRAND"] [--primary "#1a56ff"] [--accent "#f97316"]');
    process.exit(1);
  }

  const slug = rawSlug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!slug || slug === '_template') {
    console.error('Error: slug brand tidak valid.');
    process.exit(1);
  }

  const templateDir = path.join(REPO_ROOT, 'brands', '_template');
  const targetDir = path.join(REPO_ROOT, 'brands', slug);

  if (!fs.existsSync(templateDir)) {
    console.error(`Error: template brand tidak ditemukan di ${templateDir}`);
    process.exit(1);
  }
  if (fs.existsSync(targetDir)) {
    console.error(`Error: brand "${slug}" sudah ada di ${targetDir}`);
    process.exit(1);
  }

  copyDirRecursive(templateDir, targetDir);

  const displayName = flags.name ? String(flags.name) : slug.toUpperCase();
  const brandJsonPath = path.join(targetDir, 'brand.json');
  const brandCfg = JSON.parse(fs.readFileSync(brandJsonPath, 'utf8'));
  brandCfg.slug = slug;
  brandCfg.name = displayName;
  if (flags.primary) brandCfg.colors.primary = String(flags.primary);
  if (flags.accent) brandCfg.colors.accent = String(flags.accent);
  if (flags.tagline) brandCfg.tagline = String(flags.tagline);
  fs.writeFileSync(brandJsonPath, JSON.stringify(brandCfg, null, 2) + '\n', 'utf8');

  const contextPath = path.join(targetDir, 'context.md');
  if (fs.existsSync(contextPath)) {
    const updatedCtx = fs
      .readFileSync(contextPath, 'utf8')
      .replace(/\[NAMA BRAND\]/g, displayName);
    fs.writeFileSync(contextPath, updatedCtx, 'utf8');
  }

  console.log(`Brand baru dibuat: brands/${slug}/`);
  console.log('\nLangkah selanjutnya:');
  console.log(`  1. Isi client context : brands/${slug}/context.md`);
  console.log(`  2. Isi Brand DNA/hex  : brands/${slug}/brand.json`);
  console.log(`  3. Taruh logo asli    : brands/${slug}/assets/`);
  console.log(`  4. Buat video baru    : npm run new -- <nama-video> --brand ${slug}`);
}

main();
