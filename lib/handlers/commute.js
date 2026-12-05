import { commute, commuteReady } from '../commute.js';
import { isOwner } from '../auth.js';
import { json } from '../util.js';

// GET /api/commute — live drive time to work for the drive card (passcode).
let cache = null;
export default async function handler(req, res) {
  if (!isOwner(req)) return json(res, 401, { ok: false, locked: true });
  if (!commuteReady()) return json(res, 200, { ok: false, error: 'Commute isn’t set up yet.' });
  try {
    if (!cache || Date.now() - cache.t > 3 * 60e3) cache = { t: Date.now(), trip: await commute({ departAt: 'now' }) };
    return json(res, 200, { ok: true, trip: cache.trip });
  } catch (e) { return json(res, 502, { ok: false, error: e.message }); }
}
