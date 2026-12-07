import { tickerScores, upcomingFavorites } from '../scores.js';
import { loadJSON } from '../store.js';
import { json } from '../util.js';

// GET /api/ticker — live scores (Houston first) and the latest headlines.
let cache = null;
let upcoming = { at: 0, games: [] };
export default async function handler(req, res) {
  if (!cache || Date.now() - cache.t > 60e3) {
    const [games, live, next] = await Promise.all([
      tickerScores().catch(() => []),
      loadJSON('live/latest.json').catch(() => null),
      Date.now() - upcoming.at > 15 * 60e3 ? upcomingFavorites().catch(() => null) : null,
    ]);
    if (next) upcoming = { at: Date.now(), games: next };
    // One from each section in turn, so a burst of sports news doesn't take over.
    const byCat = {};
    for (const x of live?.items || []) (byCat[x.cat] ||= []).push(x);
    const mixed = [];
    for (let i = 0; mixed.length < 10 && i < 10; i++) for (const c of Object.keys(byCat)) if (byCat[c][i] && mixed.length < 10) mixed.push(byCat[c][i]);
    const headlines = mixed.map((x) => ({ title: x.title, cat: x.cat, outlet: x.outlet, link: x.link, published: x.published }));
    cache = { t: Date.now(), body: { ok: true, games, headlines, upcoming: upcoming.games, at: new Date().toISOString() } };
  }
  return json(res, 200, cache.body, 'public, max-age=30');
}
