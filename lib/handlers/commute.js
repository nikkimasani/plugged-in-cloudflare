import { commute, commuteReady } from '../commute.js';
import { isOwner } from '../auth.js';
import { json } from '../util.js';

// GET /api/commute — live drive time to work for the drive card (passcode).
const cache = {};
export default async function handler(req, res) {
  if (!isOwner(req)) return json(res, 401, { ok: false, locked: true });
  if (!commuteReady()) return json(res, 200, { ok: false, error: 'Commute isn’t set up yet.' });
  try {
    const home = req.query?.dir === 'home';
    const c = cache[home ? 'home' : 'work'];
    if (!c || Date.now() - c.t > 3 * 60e3) cache[home ? 'home' : 'work'] = { t: Date.now(), trip: await commute({ departAt: 'now', home }) };
    return json(res, 200, { ok: true, trip: cache[home ? 'home' : 'work'].trip });
  } catch (e) { return json(res, 502, { ok: false, error: e.message }); }
}
