import { buildEvening, refreshEveningDrive } from '../briefing.js';
import { commute, commuteReady } from '../commute.js';
import { notify } from '../notify.js';
import { loadJSON, saveJSON } from '../store.js';
import { json, todayKey, isWeekend, houstonMinutes } from '../util.js';
import { PREF_DEFAULTS } from './build.js';

// GET /api/evening — cron every 15 minutes on weekday afternoons.
// Around her usual leave time (Settings → Drive home):
//   leave − 75 min: build the drive-home show
//   leave − 25 to − 5 min: refresh its drive segment with live traffic, and
//   push one alert if the drive home is slow or blocked.
export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers?.authorization || '';
  if (!secret || (auth !== `Bearer ${secret}` && req.query?.key !== secret)) return json(res, 403, { ok: false });
  const prefs = { ...PREF_DEFAULTS, ...((await loadJSON('prefs.json')) || {}) };
  const force = req.query?.force;
  if ((isWeekend() || prefs.pmShow === false) && !force) return json(res, 200, { ok: true, skipped: 'off today' });
  const [lh, lm] = String(prefs.homeTime || '17:00').split(':').map(Number);
  const leave = { h: lh, m: lm };
  const leaveMin = lh * 60 + lm;
  const now = houstonMinutes();
  const date = todayKey();
  const state = (await loadJSON(`alerts/${date}-pm.json`)) || { built: false, refreshed: false, traffic: false };
  const out = { now, leaveMin };

  const lockPath = `briefings/${date}-pm.lock.json`;
  const lock = await loadJSON(lockPath);
  const locked = lock && Date.now() - Date.parse(lock.startedAt) < 15 * 60e3;
  const existing = await loadJSON(`briefings/${date}-pm.json`);

  if (!locked && (force === 'build' || (!existing && now >= leaveMin - 75 && now <= leaveMin + 60))) {
    await saveJSON(lockPath, { startedAt: new Date().toISOString() });
    try { const b = await buildEvening(req, { leave, count: prefs.pmCount || 8 }); out.built = { stories: b.stories.length, seconds: b.totalSeconds }; state.built = true; }
    catch (e) { out.error = e.message; await notify('Plugged In: drive-home show didn’t build', e.message.slice(0, 120), { tag: 'build-pm' }).catch(() => {}); }
    await saveJSON(lockPath, { startedAt: new Date(0).toISOString() });
  } else if (!locked && existing && (force === 'refresh' || (!state.refreshed && now >= leaveMin - 25 && now <= leaveMin + 30))) {
    await saveJSON(lockPath, { startedAt: new Date().toISOString() });
    try { await refreshEveningDrive(req, { leave }); out.refreshed = true; state.refreshed = true; } catch (e) { out.error = e.message; }
    await saveJSON(lockPath, { startedAt: new Date(0).toISOString() });
  }

  if (commuteReady() && !state.traffic && now >= leaveMin - 25 && now <= leaveMin + 15) {
    const t = await commute({ departAt: 'now', home: true }).catch(() => null);
    const big = t?.incidents?.find((i) => i.severity >= 3 || i.kind === 'road closure' || i.delayMin >= 5);
    if (t && (t.delayMinutes >= 8 || big)) {
      await notify('Traffic on your drive home', `${t.minutes} min home right now (${t.delayMinutes} slower than usual).${big ? ` ${big.kind[0].toUpperCase()}${big.kind.slice(1)}${big.road ? ` on ${big.road}` : ''}.` : ''}`, { tag: 'traffic-pm' }).catch(() => {});
    }
    state.traffic = true; out.traffic = t ? { minutes: t.minutes, delay: t.delayMinutes } : 'error';
  }
  await saveJSON(`alerts/${date}-pm.json`, state);
  return json(res, 200, { ok: true, ...out });
}
