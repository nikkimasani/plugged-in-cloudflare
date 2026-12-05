import { loadJSON } from '../store.js';
import { todayKey, houstonMinutes } from '../util.js';
import { json } from '../util.js';

// GET /api/briefing[?date=YYYY-MM-DD] — today's briefing, or the most recent one.
// ?edition=am|pm|auto — auto gives the drive-home show once it exists on a weekday afternoon.
export default async function handler(req, res) {
  const date = String(req.query?.date || todayKey());
  const ed = String(req.query?.edition || 'am');
  const pm = ed !== 'am' ? await loadJSON(`briefings/${date}-pm.json`) : null;
  const editions = { am: true, pm: Boolean(pm) || Boolean(await loadJSON(`briefings/${date}-pm.json`).catch(() => null)) };
  if (pm && (ed === 'pm' || (ed === 'auto' && houstonMinutes() >= 12 * 60))) return json(res, 200, { ok: true, briefing: pm, editions, today: todayKey() });
  let b = await loadJSON(`briefings/${date}.json`);
  let stale = false;
  if (!b && !req.query?.date) { b = await loadJSON('briefings/latest.json'); stale = Boolean(b); }
  const building = await loadJSON(`briefings/${todayKey()}.lock.json`);
  const isBuilding = building && Date.now() - Date.parse(building.startedAt) < 15 * 60e3;
  if (!b) return json(res, 200, { ok: true, briefing: null, building: Boolean(isBuilding), today: todayKey() });
  return json(res, 200, { ok: true, briefing: b, editions, stale, building: Boolean(isBuilding), today: todayKey() });
}
