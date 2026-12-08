import { loadJSON } from '../store.js';
import { todayKey, houstonMinutes, json } from '../util.js';

// A specifically requested edition never resolves to a different episode.
export default async function handler(req, res) {
  const today = todayKey();
  const date = String(req.query?.date || today);
  const ed = String(req.query?.edition || 'am');
  const [pm, am] = await Promise.all([
    loadJSON(`briefings/${date}-pm.json`).catch(() => null),
    loadJSON(`briefings/${date}.json`),
  ]);
  const editions = { am: Boolean(am), pm: pm?.edition === 'pm' };
  const afternoon = houstonMinutes() >= 12 * 60;
  const meta = { editions, today, morningBuiltAt: am?.builtAt || null };
  if (ed === 'pm' || (ed === 'auto' && afternoon && editions.pm)) {
    const lock = !editions.pm && date === today ? await loadJSON(`briefings/${today}-pm.lock.json`) : null;
    return json(res, 200, { ok: true, ...meta, briefing: editions.pm ? pm : null,
      building: Boolean(lock && Date.now() - Date.parse(lock.startedAt) < 15 * 60e3) });
  }
  const briefing = am || (!req.query?.date ? await loadJSON('briefings/latest.json') : null);
  const lock = await loadJSON(`briefings/${today}.lock.json`);
  return json(res, 200, { ok: true, ...meta, briefing, stale: Boolean(!am && briefing),
    building: Boolean(lock && Date.now() - Date.parse(lock.startedAt) < 15 * 60e3) });
}
