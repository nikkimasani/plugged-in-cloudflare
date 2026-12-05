import { commute, commuteReady } from '../commute.js';
import { driveConditions } from '../drive.js';
import { notify } from '../notify.js';
import { loadJSON, saveJSON } from '../store.js';
import { json, todayKey, TZ } from '../util.js';

// GET /api/morning — cron every 20 minutes early on weekday mornings.
// Weather warnings for Harris County push right away (once each). Between
// 5:30 and 6:20 AM Houston time, a slow or blocked drive to work pushes once.
const WARN = /warning|emergency/i;
export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers?.authorization || '';
  if (!secret || (auth !== `Bearer ${secret}` && req.query?.key !== secret)) return json(res, 403, { ok: false });
  const day = todayKey();
  const state = (await loadJSON(`alerts/${day}.json`)) || { weather: [], traffic: false };
  const out = { weather: 0, traffic: null };

  const dc = await driveConditions().catch(() => null);
  for (const a of dc?.alerts || []) {
    if (!WARN.test(a.event) || state.weather.includes(a.event)) continue;
    await notify(`Weather: ${a.event}`, a.headline || `${a.event} for Harris County.`, { tag: `wx-${a.event}` }).catch(() => {});
    state.weather.push(a.event); out.weather++;
  }

  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(':').map(Number);
  const mins = h * 60 + m;
  const weekday = !['Sat', 'Sun'].includes(new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(new Date()));
  if (weekday && commuteReady() && !state.traffic && mins >= 330 && mins <= 380) {
    const t = await commute({ departAt: 'now' }).catch(() => null);
    out.traffic = t ? { minutes: t.minutes, delay: t.delayMinutes, incidents: t.incidents.length } : 'error';
    const big = t?.incidents?.find((i) => i.severity >= 3 || i.kind === 'road closure' || i.delayMin >= 5);
    if (t && (t.delayMinutes >= 8 || big)) {
      const leaveBy = t.delayMinutes >= 8 ? ` Leave about ${Math.ceil(t.delayMinutes / 5) * 5} minutes early.` : '';
      await notify('Traffic on your drive', `${t.minutes} min to work right now (${t.delayMinutes} slower than usual).${big ? ` ${big.kind[0].toUpperCase()}${big.kind.slice(1)}${big.road ? ` on ${big.road}` : ''}${big.from ? ` near ${big.from}` : ''}.` : ''}${leaveBy}`, { tag: 'traffic' }).catch(() => {});
    }
    state.traffic = true;
  }
  await saveJSON(`alerts/${day}.json`, state);
  return json(res, 200, { ok: true, ...out });
}
