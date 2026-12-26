import { playbackEdition } from '../transitions.js';
import { isOwner } from '../auth.js';
import { publicEdition } from '../public-edition.js';
import { waitUntil } from '@vercel/functions';
import { loadJSON, sealOldFiles } from '../store.js';
import { todayKey, houstonMinutes, json } from '../util.js';
import { bannerText } from '../showcheck.js';

// A specifically requested edition never resolves to a different episode.
export default async function handler(req, res) {
  const today = todayKey();
  const edition = (b) => playbackEdition(isOwner(req) ? b : publicEdition(b));
  const date = String(req.query?.date || today);
  const ed = String(req.query?.edition || 'am');
  waitUntil(sealOldFiles());
  const [pm, am, status] = await Promise.all([
    loadJSON(`briefings/${date}-pm.json`).catch(() => null),
    loadJSON(`briefings/${date}.json`),
    loadJSON(`status/${date}.json`).catch(() => null),
  ]);
  // Problems the watchdog found and is fixing (or couldn't), for the app's banner.
  const health = Object.fromEntries(['am', 'pm'].map((k) => [k, status?.[k] && (status[k].ok || status[k].attempts > 0 || status[k].ran?.length) ? { ok: status[k].ok, retrying: status[k].retrying, text: bannerText(status[k]), checkedAt: status[k].checkedAt } : null]));
  for (const h of Object.values(health)) {
    if(h?.retrying && Date.now()-Date.parse(h.checkedAt)>15*60e3) {
      h.retrying=false;
      h.text='This episode is incomplete. You can still check the latest publisher headlines.';
    }
  }
  const editions = { am: Boolean(am), pm: pm?.edition === 'pm' };
  const afternoon = houstonMinutes() >= 12 * 60;
  const meta = { editions, today, morningBuiltAt: am?.builtAt || null, health };
  if (ed === 'pm' || (ed === 'auto' && afternoon && editions.pm)) {
    const lock = !editions.pm && date === today ? await loadJSON(`briefings/${today}-pm.lock.json`) : null;
    return json(res, 200, { ok: true, ...meta, briefing: editions.pm ? edition(pm) : null,
      building: Boolean(lock && Date.now() - Date.parse(lock.startedAt) < 15 * 60e3) });
  }
  const briefing = am || (!req.query?.date ? await loadJSON('briefings/latest.json') : null);
  const lock = await loadJSON(`briefings/${today}.lock.json`);
  return json(res, 200, { ok: true, ...meta, briefing: edition(briefing), stale: Boolean(!am && briefing),
    building: Boolean(lock && Date.now() - Date.parse(lock.startedAt) < 15 * 60e3) });
}
