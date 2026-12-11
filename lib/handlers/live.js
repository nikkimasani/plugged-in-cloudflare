import { waitUntil } from '@vercel/functions';
import { fetchAll, ogImage } from '../feeds.js';
import { newsletterItems } from '../inbox.js';
import { trendingSocial } from '../social.js';
import { trendingSearches } from '../trends.js';
import { redditTop } from '../redditfeed.js';
import { mapLimit } from '../util.js';
import { loadJSON, saveJSON } from '../store.js';
import { json } from '../util.js';
import { isOwner } from '../auth.js';
import { distinctContext } from '../../experience.js';
import { eveningCategory } from '../evening-editor.js';

const FRESH_MS = 15 * 60e3;
const FEED_VERSION = 3;
const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
const PROMOTION = /^(?:sponsored(?: content)?|advertisement|paid post|advertorial)\b/i;

export function publisherExcerpt(title, summary) {
  for (const { segment } of sentences.segment(String(summary || '').slice(0, 800))) {
    const detail = distinctContext(segment, title);
    if (detail.length >= 30 && detail.length <= 200 && /[.!?]["'”’)]?$/.test(detail) &&
        !/^(?:read more|continue reading|the post |subscribe|sign up|click here|watch now)\b/i.test(detail) &&
        !detail.toLowerCase().startsWith(title.toLowerCase().replace(/[.!?]+$/, ''))) return detail;
  }
  return '';
}

export function balanceLiveFeed(items, limit) {
  const beats = ['top', 'houston', 'politics', 'tech', 'money', 'culture', 'sports'];
  const buckets = new Map(beats.map((beat) => [beat, []]));
  for (const item of items) (buckets.get(item.cat) || buckets.get('top')).push(item);
  const urgent = items.find((item) => item.breaking);
  const front = urgent ? [urgent] : [];
  for (let round = 0; round < 2; round++) {
    for (const bucket of buckets.values()) {
      const next = bucket.find((item) => !front.includes(item));
      if (next) front.push(next);
    }
  }
  return [...front, ...items.filter((item) => !front.includes(item))].slice(0, limit);
}

async function buildLive(req) {
  const { items } = await fetchAll({ maxAgeHours: 18 });
  const feed = balanceLiveFeed(items.flatMap(({ summary, ...it }) => {
    if (!it.published || !it.title || PROMOTION.test(it.title) || PROMOTION.test(summary || '')) return [];
    return [{
      ...it,
      cat: eveningCategory(it),
      gist: publisherExcerpt(it.title, summary),
      breaking: /^(?:breaking(?: news)?\s*[:|]|news alert\s*:)/i.test(it.title),
    }];
  }), 45);
  // Photos for items whose feed had none (the article's share image).
  await mapLimit(feed.filter((it) => !it.image).slice(0, 30), 10, async (it) => { it.image = await ogImage(it.link); });
  // Reddit's front page, ranked by votes (only when the Reddit API is configured).
  let reddit = items.filter((it) => it.reddit && it.outlet !== 'Reddit · r/houston').sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 8)
    .map((it) => ({ title: it.title, link: it.link, outlet: it.outlet, score: it.score, comments: it.comments, image: it.image || null }));
  // Without the API: posts the Gmail script fetched from Reddit (with top comments).
  if (!reddit.length) {
    reddit = (await redditTop()).slice(0, 15).map((p) => ({ title: p.title, link: p.link, outlet: `r/${p.sub}`, score: p.score, comments: p.comments, image: p.image, topComment: p.topComment }));
  }
  // Last resort: Reddit's trending email (split into posts like any newsletter).
  if (!reddit.length) {
    const inbox = await newsletterItems().catch(() => []);
    reddit = inbox.filter((it) => it.outlet === 'Reddit').slice(0, 8)
      .map((it) => ({ title: it.title, link: `https://www.reddit.com/search/?q=${encodeURIComponent(it.title)}`, outlet: 'Reddit', score: null, comments: null, image: null }));
  }
  const [social, trends] = await Promise.all([
    trendingSocial(req, { summarize: false }).catch((e) => { console.error('[social]', e.message); return []; }),
    trendingSearches().catch((e) => { console.error('[trends]', e.message); return { us: [], tx: [] }; }),
  ]);
  const snapshot = { version: FEED_VERSION, builtAt: new Date().toISOString(), items: feed, reddit, social, trends };
  await saveJSON('live/latest.json', snapshot);
  return snapshot;
}

let refreshInProgress;
function refreshLive(req) {
  refreshInProgress ||= buildLive(req).finally(() => { refreshInProgress = null; });
  return refreshInProgress;
}

// GET /api/live — show the last snapshot while refreshing it.
export default async function handler(req, res) {
  const cached = await loadJSON('live/latest.json');
  const age = cached ? Date.now() - Date.parse(cached.builtAt) : Infinity;
  const force = req.query?.refresh === '1' && isOwner(req) && age > 3 * 60e3;
  if (cached?.version === FEED_VERSION && !force && age < FRESH_MS) {
    return json(res, 200, { ok: true, ...cached, cached: true });
  }
  if (cached) {
    waitUntil(refreshLive(req).catch((error) => console.warn('[live] refresh:', error.message)));
    const items = cached.version === FEED_VERSION ? cached.items : balanceLiveFeed((cached.items || [])
      .map((item) => ({ ...item, cat: eveningCategory(item), gist: '' })), 45);
    return json(res, 200, { ok: true, ...cached, items, cached: true, refreshing: true });
  }
  try {
    const snapshot = await refreshLive(req);
    return json(res, 200, { ok: true, ...snapshot, cached: false });
  } catch (error) {
    return json(res, 500, { ok: false, error: error.message });
  }
}
