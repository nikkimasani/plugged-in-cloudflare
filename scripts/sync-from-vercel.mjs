import { cp, lstat, mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';

const sourceRoot = path.resolve(process.argv[2] || '');
const targetRoot = path.resolve(process.cwd());

if (!process.argv[2]) {
  throw new Error('Usage: node scripts/sync-from-vercel.mjs <path-to-vercel-checkout>');
}

const protectedNames = new Set([
  '.git',
  '.github',
  '.cloudflare-pages',
  'CLOUDFLARE_MIGRATION.md',
  'SYNC_POLICY.md',
  'functions',
  'node_modules',
  'scripts',
  'vercel.json',
  'wrangler.jsonc',
]);

async function exists(file) {
  try {
    await lstat(file);
    return true;
  } catch {
    return false;
  }
}

const entries = await readdir(sourceRoot, { withFileTypes: true });
const mirrored = [];

for (const entry of entries) {
  if (protectedNames.has(entry.name) || entry.name.startsWith('.env')) continue;

  const source = path.join(sourceRoot, entry.name);
  const target = path.join(targetRoot, entry.name);

  // This script only replaces source-owned application paths. Cloudflare's
  // functions, Wrangler file, build script, and migration notes never enter
  // this loop and are therefore never overwritten.
  if (await exists(target)) await rm(target, { recursive: true, force: true });
  await mkdir(path.dirname(target), { recursive: true });
  await cp(source, target, { recursive: true });
  mirrored.push(entry.name);
}

console.log(`Mirrored shared Plugged In paths: ${mirrored.sort().join(', ')}`);
