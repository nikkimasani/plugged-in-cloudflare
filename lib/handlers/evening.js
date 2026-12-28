import { buildEvening, refreshEveningDrive } from '../briefing.js';
import { commute, commuteReady } from '../commute.js';
import { notify } from '../notify.js';
import { notifyReady } from '../ready.js';
import { checkAndRepair } from './watchdog.js';
import { loadJSON, saveJSON } from '../store.js';
import { trafficChange } from '../traffic-state.js';
import { json, todayKey, isWeekend, houstonMinutes } from '../util.js';
import { PREF_DEFAULTS } from './build.js';

const WINDOW_START = 15 * 60;
const WINDOW_END = 18 * 60;

// Keep the recorded update current through the window without revoicing at
// every traffic check. React earlier when the ETA or closure status changes.
function refreshDue(previous, live) {
  if (previous?.mode !== 'live') return true;
  const age = (Date.parse(live.at) - Date.parse(previous.at)) / 60e3;
  const closed = (trip) => trip.incidents?.some((i) => i.kind === 'road closure') || false;
  const changed = Math.abs(previous.minutes - live.minutes) >= 8 || closed(previous) !== closed(live);
  return !Number.isFinite(age) || age >= 30 || (age >= 15 && changed);
}

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers?.authorization || '';
  if (!secret || (auth !== `Bearer ${secret}` && req.query?.key !== secret)) return json(res, 403, { ok: false });

  const prefs = { ...PREF_DEFAULTS, ...((await loadJSON('prefs.json')) || {}) };
  const force = req.query?.force;
  if (prefs.pmShow === false && !force) return json(res, 200, { ok: true, skipped: 'off today' });
  const [lh, lm] = String(prefs.homeTime || '17:00').split(':').map(Number);
  const leave = { h: lh, m: lm };
  const leaveMin = lh * 60 + lm;
  const now = houstonMinutes();
  const weekday = !isWeekend();
  const earliest = weekday ? Math.min(WINDOW_START, leaveMin) : leaveMin;
  const latest = weekday ? Math.max(WINDOW_END, leaveMin) : leaveMin;
  if (!force && (now < earliest - 75 || now > latest + 60)) {
    return json(res, 200, { ok: true, skipped: 'outside the drive-home window' });
  }

  const date = todayKey();
  const out = { now, leaveMin };
  const existing = await loadJSON(`briefings/${date}-pm.json`);
  const checkTraffic = weekday
    ? now >= earliest - 15 && now <= latest + 30
    : now >= leaveMin - 25 && now <= leaveMin + 15;
  const live = checkTraffic && commuteReady() ? await commute({ departAt: 'now', home: true }).catch((e) => {
    console.warn('[commute] drive-home check failed:', e.message);
    return null;
  }) : null;

  if (live) {
    out.traffic = { minutes: live.minutes, delay: live.delayMinutes };
    const alertPath = 'alerts/'+date+'-pm-traffic-push.json';
    const last = await loadJSON(alertPath);
    const {title, state, incident} = trafficChange(last,live);
    if (!title && state?.quiet !== last?.quiet && state) await saveJSON(alertPath,state);
    if (title) {
      const delay = live.delayMinutes >= 3 ? ` (${live.delayMinutes} min slower than usual)` : '';
      const detail = incident ? ` ${incident.kind[0].toUpperCase()}${incident.kind.slice(1)}${incident.road ? ` on ${incident.road}` : ''}.` : '';
      const result = await notify(title, `${live.minutes} min home right now${delay}.${detail}`, { tag: 'traffic-pm' }).catch(() => null);
      if (result?.sent > 0) await saveJSON(alertPath, state);
    }
  }

  // "Ready" push about 30 minutes before she leaves.
  if (existing && now >= leaveMin - 35 && now <= leaveMin + 30) out.ready = await notifyReady('pm').catch(() => null);

  const build = force === 'build' || (!existing && now >= earliest - 75 && now <= latest + 60);
  const refresh = existing && !existing.textOnly && (force === 'refresh' || (live && (weekday ? now >= WINDOW_START : now >= leaveMin - 25) && refreshDue(existing.drive?.trip, live)));
  // Keep recording a show the free voices haven't finished yet.
  const record = !build && existing?.rundown && !existing.ready && !existing.textOnly;
  if (!build && !refresh && !record) return json(res, 200, { ok: true, ...out });

  const lockPath = `briefings/${date}-pm.lock.json`;
  const lock = await loadJSON(lockPath);
  if (lock && Date.now() - Date.parse(lock.startedAt) < 15 * 60e3) return json(res, 200, { ok: true, ...out });
  await saveJSON(lockPath, { startedAt: new Date().toISOString() });
  try {
    if (record) {
      const b = await buildEvening(req, { leave, mode: 'record' });
      out.recorded = b.recording;
      out.health = await checkAndRepair(req, 'pm', { repair: false, briefing: b }).catch(() => null);
    } else if (build) {
      const b = await buildEvening(req, { leave, count: prefs.pmCount || 8, liveTrip: now >= earliest ? live : null });
      out.built = { stories: b.stories.length, seconds: b.totalSeconds };
      // Record the new show's health right away (no repair from inside this run).
      out.health = await checkAndRepair(req, 'pm', { repair: false, briefing: b }).catch(() => null);
    } else {
      out.refreshed = await refreshEveningDrive(req, { leave, liveTrip: live });
    }
  } catch (e) {
    out.error = e.message;
    if (build) await notify('Plugged In: drive-home show didn’t build', e.message.slice(0, 120), { tag: 'build-pm' }).catch(() => {});
  } finally {
    await saveJSON(lockPath, { startedAt: new Date(0).toISOString() });
  }
  return json(res, 200, { ok: true, ...out });
}
