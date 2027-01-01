import { SOURCES } from './sources.js';
import { fetchWithTimeout, stripHtml, decodeEntities, mapLimit, hash } from './util.js';

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1] : '';
}
function attr(block, name, attrName) {
  const m = block.match(new RegExp(`<${name}\\b[^>]*\\b${attrName}=["']([^"']+)["']`, 'i'));
  return m ? m[1] : '';
}

export function parseFeed(xml, source) {
  const items = [];
  const blocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) || xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
  for (const b of blocks.slice(0, 25)) {
    const title = stripHtml(tag(b, 'title'));
    let link = stripHtml(tag(b, 'link')) || attr(b, 'link', 'href');
    if (!link) link = stripHtml(tag(b, 'guid'));
    const rawDesc = tag(b, 'content:encoded') || tag(b, 'description') || tag(b, 'summary') || tag(b, 'content');
    let summary = stripHtml(rawDesc).slice(0, 1800);
    const image = decodeEntities(
      attr(b, 'media:content', 'url') || attr(b, 'media:thumbnail', 'url') ||
      (/<enclosure\b[^>]*type=["']image/i.test(b) ? attr(b, 'enclosure', 'url') : '') ||
      (rawDesc.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] || '')
    ).replace(/^http:/, 'https:')
      .replace(/(ichef\.bbci\.co\.uk\/ace\/standard)\/\d+\//, '$1/800/')
      .replace(/-\d{2,4}x\d{2,4}(\.(?:jpe?g|png|webp))/i, '$1');
    const dateStr = stripHtml(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date'));
    const published = dateStr ? new Date(dateStr) : null;
    // Google News titles end in " - Publisher"
    let outlet = source.name;
    let cleanTitle = decodeEntities(title);
    if (/news\.google\.com/.test(source.url)) {
      const src = stripHtml(tag(b, 'source'));
      if (src) { outlet = src; cleanTitle = cleanTitle.replace(new RegExp(`\\s+-\\s+${src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), ''); }
    }
    if (!cleanTitle || !link) continue;
    items.push({
      id: hash(link),
      title: cleanTitle,
      link,
      outlet,
      feed: source.name,
      rank: items.length, // position in the feed (Google News top stories are ranked)
      cat: source.cat,
      newsletter: Boolean(source.newsletter),
      ...(source.life ? { life: true } : {}),
      summary: /news\.google\.com/.test(source.url) ? '' : summary,
      image: /^https:\/\//.test(image) && !/news\.google\.com|1x1|pixel|spacer/i.test(image) ? image : null,
      published: published && !isNaN(published) ? published.toISOString() : null,
    });
  }
  return items;
}

// Reddit's API (app-only OAuth). Returns feed-shaped items.
let redditToken = null;
async function redditItems(source) {
  const id = process.env.REDDIT_CLIENT_ID, secret = process.env.REDDIT_CLIENT_SECRET;
  if (!id || !secret) return { skip: 'not configured' };
  const ua = 'web:plugged-in:1.0 (personal news briefing)';
  if (!redditToken || redditToken.exp < Date.now()) {
    const r = await fetchWithTimeout('https://www.reddit.com/api/v1/access_token', { method: 'POST', headers: { authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, 'content-type': 'application/x-www-form-urlencoded', 'user-agent': ua }, body: 'grant_type=client_credentials' }, 8000);
    const d = await r.json().catch(() => ({}));
    if (!d.access_token) throw new Error(`Reddit auth ${r.status}`);
    redditToken = { v: d.access_token, exp: Date.now() + (d.expires_in - 60) * 1000 };
  }
  const r = await fetchWithTimeout(`https://oauth.reddit.com/r/${source.reddit}/top?t=day&limit=${source.limit || 20}&raw_json=1`, { headers: { authorization: `Bearer ${redditToken.v}`, 'user-agent': ua } }, 9000);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const d = await r.json();
  return (d.data?.children || []).map((c) => c.data).filter((p) => p && !p.over_18 && !p.stickied).map((p) => ({
    title: decodeEntities(p.title), link: `https://www.reddit.com${p.permalink}`, outlet: source.reddit === 'popular' ? `Reddit · r/${p.subreddit}` : source.name,
    cat: source.cat, reddit: true, score: p.score, comments: p.num_comments,
    published: new Date(p.created_utc * 1000).toISOString(), summary: String(p.selftext || '').slice(0, 1200),
    image: /^https:\/\/(i\.redd\.it|i\.imgur\.com)\//.test(p.url || '') ? p.url : (p.preview?.images?.[0]?.source?.url || null),
  }));
}

export async function fetchSource(source) {
  const t0 = Date.now();
  if (source.reddit) {
    try {
      const out = await redditItems(source);
      if (out.skip) return { source, items: [], error: out.skip, ms: 0 };
      return { source, items: out, ms: Date.now() - t0 };
    } catch (e) { return { source, items: [], error: e.message, ms: Date.now() - t0 }; }
  }
  try {
    const r = await fetchWithTimeout(source.url, {}, 9000);
    if (!r.ok) return { source, items: [], error: `HTTP ${r.status}`, ms: Date.now() - t0 };
    const xml = await r.text();
    return { source, items: parseFeed(xml, source), ms: Date.now() - t0 };
  } catch (e) {
    return { source, items: [], error: e?.name === 'AbortError' ? 'timeout' : (e?.message || 'error'), ms: Date.now() - t0 };
  }
}

export async function fetchAll({ maxAgeHours = 30, extra = [] } = {}) {
  // Newsletters already in the inbox replace the same outlet's public feed.
  const inboxOutlets = new Set(extra.map((x) => x.outlet));
  const results = await mapLimit(SOURCES.filter((s) => !inboxOutlets.has(s.name)), 8, fetchSource);
  if (extra.length) results.unshift({ source: { name: 'Gmail newsletters', cat: 'mixed' }, items: extra, ms: 0 });
  const cutoff = Date.now() - maxAgeHours * 3600e3, slow = Math.min(cutoff, Date.now() - 72 * 3600e3);
  const seenLinks = new Set();
  const seenTitles = new Set();
  const items = [];
  for (const res of results) {
    for (const it of res.items || []) {
      if (it.published && Date.parse(it.published) < (it.life ? slow : cutoff) && !it.newsletter) continue;
      const tkey = it.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 70);
      if (seenLinks.has(it.link) || seenTitles.has(tkey)) continue;
      seenLinks.add(it.link); seenTitles.add(tkey);
      items.push(it);
    }
  }
  items.sort((a, b) => (Date.parse(b.published || 0) || 0) - (Date.parse(a.published || 0) || 0));
  return { items, report: results.map((r) => ({ name: r.source.name, cat: r.source.cat, count: r.items?.length || 0, error: r.error || null, ms: r.ms })) };
}

// Google News feed links are redirects (news.google.com/rss/articles/...). Ask
// Google News for the publisher's URL, the same lookup its own page does.
const resolved = new Map();
// Three lookups at a time, so Google doesn't rate-limit a build.
let active = 0; const waiting = [];
const slot = () => (active < 3 ? (active++, Promise.resolve()) : new Promise((r) => waiting.push(r)));
const release = () => { const next = waiting.shift(); if (next) next(); else active--; };
export async function resolveLink(url) {
  const m = String(url || '').match(/news\.google\.com\/(?:rss\/)?articles\/([^?/#]+)/);
  if (!m) return url;
  if (resolved.has(m[1])) return resolved.get(m[1]);
  await slot();
  try { return await decodeGoogle(url, m[1]); } finally { release(); }
}
async function decodeGoogle(url, id) {
  const m = [null, id];
  if (resolved.has(id)) return resolved.get(id);
  let out = null;
  try {
    const page = await fetchWithTimeout(`https://news.google.com/articles/${m[1]}`, { headers: { accept: 'text/html' } }, 6000);
    const html = page.ok ? await page.text() : '';
    const sig = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
    const ts = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
    if (sig && ts) {
      const inner = JSON.stringify(['garturlreq', [['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1], 'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], m[1], Number(ts), sig]);
      const body = `f.req=${encodeURIComponent(JSON.stringify([[['Fbv4je', inner, null, 'generic']]]))}`;
      const r = await fetchWithTimeout('https://news.google.com/_/DotsSplashUi/data/batchexecute', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8', accept: '*/*' }, body }, 6000);
      const text = r.ok ? await r.text() : '';
      const chunk = text.split('\n\n')[1];
      const url2 = chunk ? JSON.parse(JSON.parse(chunk)[0][2])[1] : null;
      if (/^https?:\/\//.test(url2 || '') && !/news\.google\.com/.test(url2)) out = url2;
    }
  } catch { /* keep the Google link */ }
  resolved.set(m[1], out || url);
  return out || url;
}

// Many news sites put the whole article in their structured data (JSON-LD).
function ldArticleBody(html) {
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data; try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const stack = [data];
    while (stack.length) {
      const x = stack.pop();
      if (!x || typeof x !== 'object') continue;
      if (typeof x.articleBody === 'string' && x.articleBody.length > 300) return decodeEntities(stripHtml(x.articleBody));
      stack.push(...(Array.isArray(x) ? x : Object.values(x)));
    }
  }
  return '';
}

// Pull readable text from an article page so stories aren't written from a
// headline alone. Returns the text and the real article URL.
export async function articleFor(url, maxChars = 4500) {
  const real = await resolveLink(url);
  if (!real || /news\.google\.com/.test(real)) return { text: '', url: real || url };
  try {
    const r = await fetchWithTimeout(real, { headers: { accept: 'text/html' } }, 7000);
    if (!r.ok) return { text: '', url: real };
    const html = (await r.text()).slice(0, 1500000);
    const ld = ldArticleBody(html);
    const grab = (part) => [...part.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => stripHtml(m[1]))
      .filter((p) => p.length > 60 && !/cookie|subscribe|newsletter|sign up|all rights reserved|download the app|follow us/i.test(p));
    // Prefer the <article> block, but some sites wrap promos in <article> too.
    const inArticle = grab(html.match(/<article[\s\S]*?<\/article>/i)?.[0] || '');
    const paras = inArticle.join(' ').length > 600 ? inArticle : grab(html);
    const text = ld.length > paras.join(' ').length * 0.8 ? ld : paras.join('\n');
    return { text: text.slice(0, maxChars), url: real };
  } catch {
    return { text: '', url: real };
  }
}

export async function articleText(url, maxChars = 3500) {
  return (await articleFor(url, maxChars)).text;
}

// The article's share image (og:image), for stories whose feed item had none.
export async function ogImage(url) {
  if (!url || /news\.google\.com/.test(url)) return null;
  try {
    const r = await fetchWithTimeout(url, { headers: { accept: 'text/html' } }, 6000);
    if (!r.ok) return null;
    const head = (await r.text()).slice(0, 200000);
    const m = head.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)(?::src)?["'][^>]*content=["']([^"']+)["']/i)
      || head.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)["']/i);
    const img = m ? decodeEntities(m[1]).replace(/^http:/, 'https:') : null;
    return img && /^https:\/\//.test(img) && !/default|placeholder|logo|fallback|blank/i.test(img) ? img : null;
  } catch { return null; }
}

export async function storyImage(sources = [], picked = []) {
  for (const p of picked) if (p?.image) return p.image;
  for (const s of sources.slice(0, 3)) { const img = await ogImage(s.url); if (img) return img; }
  return null;
}
