import { loadJSON } from '../store.js';
import { commute, tollPolicy, commuteReady } from '../commute.js';
import { isOwner } from '../auth.js';
import { json } from '../util.js';

// Owner-only current estimate. Compare routes on demand using the same endpoints.
const cache = {};
export default async function handler(req, res) {
  if (!isOwner(req)) return json(res, 401, { ok: false, locked: true });
  if (!commuteReady()) return json(res, 200, { ok: false, error: 'Commute isn’t set up yet.' });
  try {
    const home = req.query?.dir === 'home';
    const avoid = tollPolicy(req.query?.policy || (await loadJSON('prefs.json').catch(() => null))?.routePolicy);
    const get = async (avoidTolls) => {
      const key = `${home}:${avoidTolls}`;
      const cached = cache[key];
      if (cached && Date.now() - cached.t < 90000 && req.query?.fresh !== '1') return cached.trip;
      const trip = await commute({ departAt: 'now', home, avoidTolls });
      cache[key] = { t: Date.now(), trip };
      return trip;
    };
    const [trip, alternative] = await Promise.all([get(avoid), req.query?.compare === '1' ? get(!avoid).catch(() => null) : null]);
    return json(res, 200, { ok: true, trip, alternative });
  } catch (e) { return json(res, 502, { ok: false, error: e.message }); }
}
