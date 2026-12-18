// Small storage layer on Vercel Blob (public store). Briefings, live-feed
// snapshots and audio live here; filenames are stable so they overwrite.
import { put, head, list, del } from '@vercel/blob';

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
  const r = await put(path, JSON.stringify(metadata), {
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
  const value = await r.json();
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
