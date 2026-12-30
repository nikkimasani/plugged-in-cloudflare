import { buildBriefing, buildEvening } from '../briefing.js';
import { loadJSON, saveJSON, pruneOld } from '../store.js';
import { todayKey, json, isWeekend } from '../util.js';
import { isOwner } from '../auth.js';
import { notify } from '../notify.js';

export const COUNTS = [10, 14, 18, 22];
export const PREF_DEFAULTS = { count: 14, weekend: 'light', interests: {}, homeTime: '17:00', pmShow: true, pmCount: 8 };

// Shared by the cron route, "Build now" and the 4 AM watchdog.
export async function runBuild(req, { mode = 'full', count, manual = false, trip } = {}) {
  const prefs = { ...PREF_DEFAULTS, ...((await loadJSON('prefs.json')) || {}) };
  const weekend = isWeekend();
  if (weekend && prefs.weekend === 'off' && !manual) return { status: 200, body: { ok: true, skipped: 'weekend show is off' } };
  let n = [Number(count), Number(prefs.count)].find((x) => COUNTS.includes(x)) || 14;
  if (weekend && prefs.weekend === 'light' && !manual) n = 10;

  const date = todayKey();
  const lockPath = `briefings/${date}.lock.json`;
  const lock = await loadJSON(lockPath);
  if (lock && Date.now() - Date.parse(lock.startedAt) < 15 * 60e3) {
    return { status: 409, body: { ok: false, error: 'A briefing is already being built. Give it a few minutes.' } };
  }
  await saveJSON(lockPath, { startedAt: new Date().toISOString(), mode });
  try {
    const briefing = await buildBriefing(req, { mode, count: n, interests: prefs.interests, weekend: weekend && prefs.weekend !== 'full', weekendMode: prefs.weekend, liveTrip: trip, drop: req.query?.drop || null });
    await saveJSON(lockPath, { startedAt: new Date(0).toISOString(), finishedAt: new Date().toISOString() });
    if (mode === 'drive') return { status: 200, body: { ok: Boolean(briefing.driveRefreshed), driveRefreshed: briefing.driveRefreshed }, briefing: briefing.briefing || null };
    const pruned = await Promise.all([pruneOld('briefings/', 7, { skip: /\/public[-/]/ }), pruneOld('briefings/', 45, { only: /\/public[-/]/ }), pruneOld('operations/', 8), pruneOld('speak/', 3), pruneOld('auditions/', 3), pruneOld('newsletters/', 7)]).catch(() => null);
    // Heads-up when something degraded, so it's not a surprise in the car.
    const segs = [briefing.intro, briefing.drive, ...(briefing.stories || []), briefing.lightning, briefing.outro].filter(Boolean);
    const backup = segs.filter((x) => x.audio && !String(x.audio.voice || '').startsWith('fish')).length;
    const silent = segs.filter((x) => !x.audio).length;
    if (mode === 'full' && !briefing.freeMode && !briefing.textOnly && (backup || silent || briefing.full?.error)) {
      await notify('Plugged In: heads up', [
        backup ? `${backup} segment${backup > 1 ? 's' : ''} used the backup voices.` : '',
        silent ? `${silent} segment${silent > 1 ? 's have' : ' has'} no audio.` : '',
        briefing.full?.error ? 'The single-file show failed, so it will play clip by clip.' : '',
      ].filter(Boolean).join(' '), { tag: 'build' }).catch(() => {});
    }
    return { briefing, status: 200, body: { ok: true, retained:briefing.retained, date, mode, public: briefing.public ? { seconds: briefing.public.seconds, stories: briefing.public.storyIds?.length, error: briefing.public.error } : null, stories: briefing.stories.length, totalSeconds: briefing.totalSeconds, topup: briefing.topup || null, retone: briefing.retone || null, tosses: briefing.tosses || undefined, restored: briefing.restored || undefined, mysteryDebug: mode === 'mystery' ? await loadJSON('games/minute-debug.json').catch(() => null) : undefined, pruned, backupVoices: backup } };
  } catch (e) {
    await saveJSON(lockPath, { startedAt: new Date(0).toISOString(), error: e.message });
    console.error('[build]', e);
    if (mode === 'full') await notify('Plugged In: show didn’t build', `${e.message.slice(0, 120)} I’ll try again before you wake up.`, { tag: 'build' }).catch(() => {});
    return { status: 500, body: { ok: false, error: e.message } };
  }
}

// GET  /api/build?mode=full|record  — Vercel Cron (Authorization: Bearer CRON_SECRET)
// POST /api/build {mode, count}    — "Build now" in Settings; passcode + rate limit.
export default async function handler(req, res) {
  const auth = req.headers?.authorization || '';
  const secret = process.env.CRON_SECRET;
  const isCron = Boolean(secret) && (auth === `Bearer ${secret}` || req.query?.key === secret);
  const body = typeof req.body === 'object' && req.body ? req.body : {};
  const mode = ['record', 'draft', 'rejoin', 'drop', 'drive', 'public', 'mystery', 'extras', 'word', 'spark', 'retone', 'buzz', 'scoreboard', 'games', 'rank', 'tosses', 'restore'].includes(String(req.query?.mode || body.mode)) ? String(req.query?.mode || body.mode) : 'full';

  if (!isCron) {
    if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Use POST' });
    if (!isOwner(req)) return json(res, 401, { ok: false, locked: true, error: 'Enter your passcode in Settings to rebuild.' });
    const current = await loadJSON(`briefings/${todayKey()}.json`);
    const last = Date.parse(current?.updatedAt || current?.builtAt || 0) || 0;
    if (Date.now() - last < 45 * 60e3) return json(res, 429, { ok: false, error: 'Today’s briefing was built less than 45 minutes ago.' });
  }
  // ?mode=draft writes a show and returns the script without saving or recording it.
  if (mode === 'draft') {
    if (!isCron) return json(res, 403, { ok: false });
    const pm = req.query?.edition === 'pm', file = `drafts/${pm ? 'pm' : 'am'}.json`;
    if (req.query?.read === '1') return json(res, 200, { ok: true, briefing: await loadJSON(file) });
    const b = pm ? await buildEvening(req, { mode }) : await buildBriefing(req, { mode, weekend: isWeekend(), as: Date.parse(String(req.query?.as || '')) || null });
    await saveJSON(file, b);
    return json(res, 200, { ok: true, studio: b.studio });
  }
  const out = await runBuild(req, { mode, count: body.count, manual: !isCron || req.query?.manual === '1' });
  return json(res, out.status, out.body);
}
