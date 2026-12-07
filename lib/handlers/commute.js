import { commute, commuteReady } from '../commute.js';
import { isOwner } from '../auth.js';
import { json } from '../util.js';

// Owner-only current estimate. Compare routes on demand using the same endpoints.
const cache = {};
export default async function handler(req, res) {
  if (!isOwner(req)) return json(res, 401, { ok: false, locked: true });
  if (!commuteReady()) return json(res, 200, { ok: false, error: 'Commute isn’t set up yet.' });
  try {
    const home = req.query?.dir === 'home';
    const c = cache[home ? 'home' : 'work'];
    if (!c || Date.now() - c.t > 3 * 60e3) cache[home ? 'home' : 'work'] = { t: Date.now(), trip: await commute({ departAt: 'now', home }) };
    const trip = cache[home ? 'home' : 'work'].trip;
    if (req.query?.compare !== '1') return json(res, 200, { ok: true, trip });

    const otherKey = home ? 'home-other' : 'work-other';
    const other = cache[otherKey];
    if (!other || Date.now() - other.t > 3 * 60e3) {
      const result = await commute({ departAt: 'now', home, avoidTolls: process.env.COMMUTE_AVOID_TOLLS !== 'true' }).catch(() => null);
      if (result) cache[otherKey] = { t: Date.now(), trip: result };
      else delete cache[otherKey];
    }
    return json(res, 200, { ok: true, trip, alternative: cache[otherKey]?.trip || null });
  } catch (e) { return json(res, 502, { ok: false, error: e.message }); }
}
