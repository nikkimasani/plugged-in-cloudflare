import { tickerScores } from '../scores.js';
import { loadJSON } from '../store.js';
import { json } from '../util.js';

// GET /api/ticker — live scores (Houston first) and the latest headlines.
let cache = null;
export default async function handler(req, res) {
  if (!cache || Date.now() - cache.t > 60e3) {
    const [games, live] = await Promise.all([tickerScores().catch(() => []), loadJSON('live/latest.json').catch(() => null)]);
    const headlines = (live?.items || []).slice(0, 10).map((x) => ({ title: x.title, cat: x.cat, outlet: x.outlet, link: x.link, published: x.published }));
    cache = { t: Date.now(), body: { ok: true, games, headlines, at: new Date().toISOString() } };
  }
  return json(res, 200, cache.body, 'public, max-age=30');
}
