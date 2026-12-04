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
    const summary = stripHtml(rawDesc).slice(0, 1800);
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
      cat: source.cat,
      newsletter: Boolean(source.newsletter),
      summary: /news\.google\.com/.test(source.url) ? '' : summary,
      published: published && !isNaN(published) ? published.toISOString() : null,
    });
  }
  return items;
}

export async function fetchSource(source) {
  const t0 = Date.now();
  try {
    const r = await fetchWithTimeout(source.url, {}, 9000);
    if (!r.ok) return { source, items: [], error: `HTTP ${r.status}`, ms: Date.now() - t0 };
    const xml = await r.text();
    return { source, items: parseFeed(xml, source), ms: Date.now() - t0 };
  } catch (e) {
    return { source, items: [], error: e?.name === 'AbortError' ? 'timeout' : (e?.message || 'error'), ms: Date.now() - t0 };
  }
}

export async function fetchAll({ maxAgeHours = 30 } = {}) {
  const results = await mapLimit(SOURCES, 8, fetchSource);
  const cutoff = Date.now() - maxAgeHours * 3600e3;
  const seenLinks = new Set();
  const seenTitles = new Set();
  const items = [];
  for (const res of results) {
    for (const it of res.items || []) {
      if (it.published && Date.parse(it.published) < cutoff && !it.newsletter) continue;
      const tkey = it.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 70);
      if (seenLinks.has(it.link) || seenTitles.has(tkey)) continue;
      seenLinks.add(it.link); seenTitles.add(tkey);
      items.push(it);
    }
  }
  items.sort((a, b) => (Date.parse(b.published || 0) || 0) - (Date.parse(a.published || 0) || 0));
  return { items, report: results.map((r) => ({ name: r.source.name, cat: r.source.cat, count: r.items?.length || 0, error: r.error || null, ms: r.ms })) };
}

// Pull readable text from an article page so stories aren't written from a headline alone.
export async function articleText(url, maxChars = 3500) {
  if (!url || /news\.google\.com/.test(url)) return '';
  try {
    const r = await fetchWithTimeout(url, { headers: { accept: 'text/html' } }, 6000);
    if (!r.ok) return '';
    const html = (await r.text()).slice(0, 600000);
    const body = html.match(/<article[\s\S]*?<\/article>/i)?.[0] || html;
    const paras = [...body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => stripHtml(m[1]))
      .filter((p) => p.length > 60 && !/cookie|subscribe|newsletter|sign up|all rights reserved/i.test(p));
    return paras.join('\n').slice(0, maxChars);
  } catch {
    return '';
  }
}
