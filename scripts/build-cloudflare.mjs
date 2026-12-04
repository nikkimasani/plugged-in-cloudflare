import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '.cloudflare-pages');
const skip = new Set(['.git', '.github', '.cloudflare-pages', 'api', 'lib', 'functions', 'node_modules', 'scripts',
  'package.json', 'package-lock.json', 'wrangler.jsonc', 'vercel.json', 'README.md', 'SYNC_POLICY.md']);

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const entry of await readdir(root, { withFileTypes: true })) {
  if (skip.has(entry.name) || entry.name.startsWith('.env')) continue;
  await cp(path.join(root, entry.name), path.join(out, entry.name), { recursive: true });
}
console.log(`Prepared Cloudflare Pages assets in ${out}`);
