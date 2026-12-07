import { commute, commuteReady } from '../commute.js';
import { runBuild } from './build.js';
import { driveConditions } from '../drive.js';
import { notify } from '../notify.js';
import { loadJSON, saveJSON } from '../store.js';
import { json, todayKey, houstonMinutes, isWeekend } from '../util.js';

// Weather and commute checks have separate schedules. The latter runs in both
// candidate UTC hours, then gates on Houston time across daylight saving changes.
const WARN = /warning|emergency/i;
export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers?.authorization || '';
  if (!secret || (auth !== `Bearer ${secret}` && req.query?.key !== secret)) return json(res, 403, { ok: false });
  if (req.query?.traffic === '1') return checkTraffic(req, res);

  const day = todayKey();
  const path = `alerts/${day}.json`;
  const state = (await loadJSON(path)) || { weather: [] };
  const dc = await driveConditions().catch(() => null);
  let weather = 0;
  for (const a of dc?.alerts || []) {
    if (!WARN.test(a.event) || state.weather.includes(a.event)) continue;
    await notify(`Weather: ${a.event}`, a.headline || `${a.event} for Harris County.`, { tag: `wx-${a.event}` }).catch(() => {});
    state.weather.push(a.event); weather++;
  }
  if (weather) await saveJSON(path, state);
  return json(res, 200, { ok: true, weather });
}

async function checkTraffic(req, res) {
  const mins = houstonMinutes();
  if (isWeekend() || mins < 375 || mins > 390 || !commuteReady()) {
    return json(res, 200, { ok: true, skipped: true });
  }

  const path = `alerts/${todayKey()}-traffic`;
  const [alert, audio] = await Promise.all([loadJSON(`${path}-push.json`), loadJSON(`${path}-audio.json`)]);
  const state = { alertSent: Boolean(alert?.sent), audioRefreshed: Boolean(audio?.refreshed) };
  if (state.alertSent && state.audioRefreshed) return json(res, 200, { ok: true, ...state });
  const trip = await commute({ departAt: 'now' }).catch((e) => {
    console.warn('[commute] departure check failed:', e.message);
    return null;
  });
  if (!trip) return json(res, 502, { ok: false, error: 'Live traffic unavailable' });

  const incident = trip.incidents.find((i) => i.kind === 'road closure' || i.delayMin >= 5 || (i.severity >= 3 && i.delayMin >= 2));
  if (!state.alertSent && (trip.delayMinutes >= 8 || incident)) {
    const delay = trip.delayMinutes >= 3 ? ` (${trip.delayMinutes} min slower than usual)` : '';
    const detail = incident ? ` ${incident.kind[0].toUpperCase()}${incident.kind.slice(1)}${incident.road ? ` on ${incident.road}` : ''}.` : '';
    const result = await notify('Traffic on your drive', `${trip.minutes} min to work right now${delay}.${detail}`, { tag: 'traffic' }).catch(() => null);
    state.alertSent = result?.sent > 0;
    if (state.alertSent) await saveJSON(`${path}-push.json`, { sent: true });
  }

  if (!state.audioRefreshed) {
    const result = await runBuild(req, { mode: 'drive', trip });
    state.audioRefreshed = Boolean(result.body.driveRefreshed);
    if (state.audioRefreshed) await saveJSON(`${path}-audio.json`, { refreshed: true });
  }
  console.info('[commute] departure check', { checkedAt: trip.at, minutes: trip.minutes, usualMinutes: trip.usualMinutes, freeFlowMinutes: trip.freeFlowMinutes, usesTolls: trip.usesTolls, incidentCount: trip.incidents.length });
  return json(res, 200, { ok: true, ...state });
}
