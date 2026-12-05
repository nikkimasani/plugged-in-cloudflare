// Live "what people are searching": Google Trends' trending-now RSS (no key).
// Each trend carries an approximate search count, a picture and the news
// stories behind it; a quick editor pass writes a plain "what happened" line.
import { fetchWithTimeout } from './util.js';
import { chatJSON } from './ai.js';

const tag = (s, t) => { const m = new RegExp(`<${t}>([\\s\\S]*?)</${t}>`).exec(s); return m ? decode(m[1].replace(/^<!\[CDATA\[|\]\]>$/g, '').trim()) : ''; };
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");

async function rawTrends(geo) {
  const r = await fetchWithTimeout(`https://trends.google.com/trending/rss?geo=${geo}`, { headers: { 'user-agent': 'Mozilla/5.0 (PluggedIn personal news app)', accept: 'application/rss+xml,text/xml' } }, 9000).catch(() => null);
  if (!r?.ok) return [];
  const xml = await r.text();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => {
    const news = [...it.matchAll(/<ht:news_item>([\s\S]*?)<\/ht:news_item>/g)].map(([, n]) => ({
      title: tag(n, 'ht:news_item_title'), url: tag(n, 'ht:news_item_url'), image: tag(n, 'ht:news_item_picture'), source: tag(n, 'ht:news_item_source'),
    })).filter((n) => n.title && n.url);
    return { topic: tag(it, 'title'), traffic: tag(it, 'ht:approx_traffic'), image: tag(it, 'ht:picture') || news.find((n) => n.image)?.image || null, published: tag(it, 'pubDate'), news };
  }).filter((x) => x.topic && x.news.length);
}

export async function trendingSearches(req) {
  const [us, tx] = await Promise.all([rawTrends('US'), rawTrends('US-TX')]);
  const usTop = us.slice(0, 16);
  const seen = new Set(usTop.map((x) => x.topic.toLowerCase()));
  const txTop = tx.filter((x) => !seen.has(x.topic.toLowerCase())).slice(0, 8);
  const all = [...usTop.map((x) => ({ ...x, geo: 'us' })), ...txTop.map((x) => ({ ...x, geo: 'tx' }))];
  if (!all.length) return { us: [], tx: [] };
  let why = {};
  try {
    const out = await chatJSON(req, {
      system: 'You explain trending searches for a personal news app in plain, neutral words. Use only the headlines given; never invent facts.',
      user: `For each trending search, write "title": a clear name for what it is (2 to 6 words, e.g. "Chicago Med actor dies" rather than a bare name), and "why": one sentence (under 22 words) on what happened, from the headlines. Mark "skip": true for anything sexual, gory, or a crime story about a private person, and for any search whose headlines are mostly not in English. Return JSON {"items":[{"i":0,"title":"...","why":"...","skip":false}]}\n${JSON.stringify(all.map((x, i) => ({ i, search: x.topic, headlines: x.news.slice(0, 3).map((n) => n.title) })))}`,
      temperature: 0.2, maxTokens: 6000,
    });
    for (const it of out?.items || []) why[it.i] = it;
  } catch { why = {}; }
  const shaped = all.map((x, i) => (why[i]?.skip ? null : {
    topic: x.topic, title: why[i]?.title || x.topic, why: why[i]?.why || x.news[0].title, traffic: x.traffic, image: x.image, geo: x.geo, news: x.news.slice(0, 3),
  })).filter(Boolean);
  return { us: shaped.filter((x) => x.geo === 'us').slice(0, 12), tx: shaped.filter((x) => x.geo === 'tx').slice(0, 6) };
}
