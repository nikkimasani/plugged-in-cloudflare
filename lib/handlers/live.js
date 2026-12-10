import { waitUntil } from '@vercel/functions';
import { fetchAll, ogImage } from '../feeds.js';
import { newsletterItems } from '../inbox.js';
import { trendingSocial } from '../social.js';
import { trendingSearches } from '../trends.js';
import { redditTop } from '../redditfeed.js';
import { mapLimit } from '../util.js';
import { chatJSON } from '../ai.js';
import { loadJSON, saveJSON } from '../store.js';
import { json } from '../util.js';
import { isOwner } from '../auth.js';
import { distinctContext } from '../../experience.js';
import { supportsExcerpt } from '../source-review.js';
import { eveningCategory } from '../evening-editor.js';

const FRESH_MS = 15 * 60e3;
const FEED_VERSION = 2;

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
  const candidates = items.filter((it) => it.published).map((it) => ({ ...it, cat: eveningCategory(it) }));
  const pool = balanceLiveFeed(candidates, 60).sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
  const input = pool.map((it, i) => ({ i, cat: it.cat, outlet: it.outlet, title: it.title, snippet: (it.summary || '').slice(0, 500) }));
  let gists = {};
  try {
    const out = await chatJSON(req, {
      system: 'You write concise context for news cards. Use plain words and only details supported by the title and snippet. Preserve uncertainty and attribution.',
      user: `Each card already shows its headline. Write one useful additional fact in at most 25 words, such as a date, a named source, who is affected or what happens next. Give an exact snippet excerpt that supports every detail in the gist, or return an empty gist. Flag "skip": true for ads, deals, sponsored posts, horoscopes and duplicate coverage; keep the newest report with substantive details. Set "breaking": true only for a major developing event with clear regional or national impact, including major championships or exceptional sports developments, and only when the excerpt establishes that significance. Return JSON {"items":[{"i":0,"gist":"...","excerpt":"exact snippet text","skip":false,"breaking":false}]}\n${JSON.stringify(input)}`,
      temperature: 0.2, maxTokens: 5000,
    });
    for (const g of out.items || []) gists[g.i] = g;
  } catch (e) { console.error('[live] gist pass failed', e.message); }
  const feed = balanceLiveFeed(pool.flatMap(({ summary, ...it }, i) => {
    const draft = gists[i];
    if (draft?.skip === true) return [];
    const supported = supportsExcerpt(draft?.excerpt, input[i].snippet);
    return [{
      ...it,
      gist: distinctContext(supported ? draft.gist : summary?.match(/^.{1,200}?(?:[.!?](?=\s|$)|$)/s)?.[0], it.title),
      breaking: supported && draft.breaking === true,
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
    const inbox = await newsletterItems(req, { maxBatches: 1 }).catch(() => []);
    reddit = inbox.filter((it) => it.outlet === 'Reddit').slice(0, 8)
      .map((it) => ({ title: it.title, link: `https://www.reddit.com/search/?q=${encodeURIComponent(it.title)}`, outlet: 'Reddit', score: null, comments: null, image: null }));
  }
  const [social, trends] = await Promise.all([
    trendingSocial(req).catch((e) => { console.error('[social]', e.message); return []; }),
    trendingSearches(req).catch((e) => { console.error('[trends]', e.message); return { us: [], tx: [] }; }),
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
