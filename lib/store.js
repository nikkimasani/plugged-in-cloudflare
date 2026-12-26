// Small storage layer on Vercel Blob (public store). Briefings, live-feed
// snapshots and audio live here; filenames are stable so they overwrite.
import { put, head, list, del } from '@vercel/blob';
import { seal, open, isSealed } from './seal.js';

// Usage totals are read by address and studio files are already encrypted.
const PLAIN = /^(operations|studio)\//;

// Strip temporary MP3 assembly data even from older, nested host handoffs.
// Keep the original build objects intact for the next join.
export function episodeMetadata(value) {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(episodeMetadata);
  return Object.fromEntries(Object.entries(value)
    .filter(([key])=>key!=='_buf')
    .map(([key,child])=>[key,episodeMetadata(child)]));
}

export async function saveJSON(path, data) {
  const metadata = path.startsWith('briefings/') ? episodeMetadata(data) : data;
  const r = await put(path, JSON.stringify(PLAIN.test(path) ? metadata : seal(path, metadata)), {
    access: 'public', addRandomSuffix: false, allowOverwrite: true,
    contentType: 'application/json', cacheControlMaxAge: 60,
  });
  return r.url;
}

export async function saveFile(path, buf, contentType) {
  const r = await put(path, buf, {
    access: 'public', addRandomSuffix: false, allowOverwrite: true,
    contentType, cacheControlMaxAge: 60 * 60 * 24 * 30,
  });
  return r.url;
}

export async function fileUrl(path) {
  try { return (await head(path)).url; } catch { return null; }
}

export async function loadJSON(path) {
  const url = await fileUrl(path);
  if (!url) return null;
  const r = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) return null;
  const value = open(path, await r.json());
  return path.startsWith('briefings/') ? episodeMetadata(value) : value;
}

export async function listPaths(prefix, limit = 60) {
  const r = await list({ prefix, limit });
  return r.blobs.map((b) => ({ path: b.pathname, url: b.url, uploadedAt: b.uploadedAt }));
}

// Delete audio older than maxAgeDays under a prefix (keeps storage small).
export async function pruneOld(prefix, maxAgeDays, { only = null, skip = null } = {}) {
  const cutoff = Date.now() - maxAgeDays * 86400e3;
  let cursor; let removed = 0;
  do {
    const r = await list({ prefix, limit: 1000, cursor });
    const old = r.blobs.filter((b) => new Date(b.uploadedAt).getTime() < cutoff && !b.pathname.endsWith('.json') && (!only || only.test(b.pathname)) && (!skip || !skip.test(b.pathname))).map((b) => b.url);
    if (old.length) { await del(old); removed += old.length; }
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return removed;
}

// One-time upgrade: encrypt files saved before encryption was added. Safe to
// repeat; the marker is written only when nothing readable is left.
const MARK = 'status/sealed-v1.json';
let sealedCheck = null;
export function sealOldFiles() {
  sealedCheck ||= sealAll().catch((e) => { sealedCheck = null; console.warn('[store] encrypting old files:', e.message); return null; });
  return sealedCheck;
}
async function sealAll() {
  if (await loadJSON(MARK)) return { done: true, changed: 0 };
  let cursor; let changed = 0; let failed = 0;
  do {
    const page = await list({ limit: 1000, cursor });
    const files = page.blobs.filter((b) => b.pathname.endsWith('.json') && !PLAIN.test(b.pathname));
    for (let i = 0; i < files.length; i += 12) {
      await Promise.all(files.slice(i, i + 12).map(async (b) => {
        try {
          const r = await fetch(`${b.url}?t=${Date.now()}`, { cache: 'no-store' });
          if (!r.ok) throw new Error(`read ${r.status}`);
          const value = await r.json();
          if (isSealed(value)) return;
          // Skip a file that changed meanwhile, so a newer save is never undone.
          if (new Date((await head(b.pathname)).uploadedAt).getTime() !== new Date(b.uploadedAt).getTime()) { failed++; return; }
          await saveJSON(b.pathname, value);
          changed++;
        } catch { failed++; }
      }));
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  if (!failed) await saveJSON(MARK, { at: new Date().toISOString(), changed });
  console.log('[store] encrypted old files', { changed, failed });
  return { done: !failed, changed, failed };
}
