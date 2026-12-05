import { buildBriefing } from '../briefing.js';
import { loadJSON, saveJSON, pruneOld } from '../store.js';
import { todayKey, json } from '../util.js';
import { VOICES } from '../ai.js';

// GET  /api/build?mode=full|topup  — Vercel Cron (Authorization: Bearer CRON_SECRET)
// POST /api/build {mode, voice}    — "Build now" button in the app; rate-limited.
export default async function handler(req, res) {
  const auth = req.headers?.authorization || '';
  const secret = process.env.CRON_SECRET;
  const isCron = Boolean(secret) && (auth === `Bearer ${secret}` || req.query?.key === secret);
  const body = typeof req.body === 'object' && req.body ? req.body : {};
  const mode = String(req.query?.mode || body.mode || 'full') === 'topup' ? 'topup' : 'full';
  const prefs = (await loadJSON('prefs.json')) || {};
  const voiceId = [body.voice, prefs.voice].find((v) => VOICES.some((x) => x.id === v));
  const count = [Number(body.count), Number(prefs.count)].find((n) => [10, 14, 18, 22].includes(n)) || 14;

  if (!isCron && req.method !== 'POST') return json(res, 405, { ok: false, error: 'Use POST' });

  const date = todayKey();
  const lockPath = `briefings/${date}.lock.json`;
  const lock = await loadJSON(lockPath);
  if (lock && Date.now() - Date.parse(lock.startedAt) < 15 * 60e3) {
    return json(res, 409, { ok: false, error: 'A briefing is already being built. Give it a couple of minutes.' });
  }
  if (!isCron) {
    // Protects the AI budget: the app can rebuild at most once every 45 minutes.
    const current = await loadJSON(`briefings/${date}.json`);
    const last = Date.parse(current?.updatedAt || current?.builtAt || 0) || 0;
    if (Date.now() - last < 45 * 60e3) {
      return json(res, 429, { ok: false, error: 'Today’s briefing was built less than 45 minutes ago.' });
    }
  }

  await saveJSON(lockPath, { startedAt: new Date().toISOString(), mode });
  try {
    const briefing = await buildBriefing(req, { mode, voiceId, count });
    await saveJSON(lockPath, { startedAt: new Date(0).toISOString(), finishedAt: new Date().toISOString() });
    // Keep a week of show audio, three days of live-feed clips, and drop test clips.
    const pruned = await Promise.all([pruneOld('briefings/', 7), pruneOld('speak/', 3), pruneOld('auditions/', 3)]).catch(() => null);
    return json(res, 200, { ok: true, date, mode, stories: briefing.stories.length, totalSeconds: briefing.totalSeconds, topup: briefing.topup || null, pruned });
  } catch (e) {
    await saveJSON(lockPath, { startedAt: new Date(0).toISOString(), error: e.message });
    console.error('[build]', e);
    return json(res, 500, { ok: false, error: e.message });
  }
}
