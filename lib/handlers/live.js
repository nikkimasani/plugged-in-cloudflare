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

const FRESH_MS = 15 * 60e3;

// GET /api/live — the all-day feed. Rebuilt at most every 15 minutes.
export default async function handler(req, res) {
  const cached = await loadJSON('live/latest.json');
  const force = req.query?.refresh === '1' && isOwner(req) && (!cached || Date.now() - Date.parse(cached.builtAt) > 3 * 60e3);
  if (cached && !force && Date.now() - Date.parse(cached.builtAt) < FRESH_MS) {
    return json(res, 200, { ok: true, ...cached, cached: true });
  }
  try {
    const { items } = await fetchAll({ maxAgeHours: 18 });
    const pool = items.filter((it) => it.published).slice(0, 60);
    const input = pool.map((it, i) => ({ i, cat: it.cat, outlet: it.outlet, title: it.title, snippet: (it.summary || '').slice(0, 300) }));
    let gists = {};
    try {
      const out = await chatJSON(req, {
        system: 'You write concise context for news cards. Use plain words and only details supported by the title and snippet. Preserve uncertainty and attribution.',
        user: `Each card already shows its headline. Write one useful additional fact in at most 25 words, such as a date, a named source, who is affected or what happens next. Return an empty gist when the snippet adds nothing. Flag "skip": true for ads, deals, sponsored posts, horoscopes and duplicate coverage. Return JSON {"items":[{"i":0,"gist":"...","skip":false}]}\n${JSON.stringify(input)}`,
        temperature: 0.2, maxTokens: 5000,
      });
      for (const g of out.items || []) gists[g.i] = g;
    } catch (e) { console.error('[live] gist pass failed', e.message); }
    const feed = pool
      .map((it, i) => ({
        ...it,
        gist: distinctContext(gists[i]?.gist ?? it.summary?.match(/^.{1,160}(?:[.!?](?=\s|$)|$)/s)?.[0], it.title),
        skip: gists[i]?.skip,
      }))
      .filter((it) => !it.skip)
      .map(({ skip, summary, ...rest }) => rest)
      .slice(0, 45);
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
    const snapshot = { builtAt: new Date().toISOString(), items: feed, reddit, social, trends };
    await saveJSON('live/latest.json', snapshot);
    return json(res, 200, { ok: true, ...snapshot, cached: false });
  } catch (e) {
    if (cached) return json(res, 200, { ok: true, ...cached, cached: true, warning: e.message });
    return json(res, 500, { ok: false, error: e.message });
  }
}
