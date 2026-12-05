import { loadJSON } from '../store.js';
import { todayKey } from '../util.js';
import { json } from '../util.js';

// GET /api/briefing[?date=YYYY-MM-DD] — today's briefing, or the most recent one.
export default async function handler(req, res) {
  const date = String(req.query?.date || todayKey());
  let b = await loadJSON(`briefings/${date}.json`);
  let stale = false;
  if (!b && !req.query?.date) { b = await loadJSON('briefings/latest.json'); stale = Boolean(b); }
  const building = await loadJSON(`briefings/${todayKey()}.lock.json`);
  const isBuilding = building && Date.now() - Date.parse(building.startedAt) < 15 * 60e3;
  if (!b) return json(res, 200, { ok: true, briefing: null, building: Boolean(isBuilding), today: todayKey() });
  return json(res, 200, { ok: true, briefing: b, stale, building: Boolean(isBuilding), today: todayKey() });
}
