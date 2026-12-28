import { loadJSON, saveJSON } from '../store.js';
import { todayKey, json, isWeekend } from '../util.js';
import { notify } from '../notify.js';
import { runBuild, PREF_DEFAULTS } from './build.js';
import { buildEvening, refreshEveningDrive, repairEveningClips, reviewShow } from '../briefing.js';
import { checkShow, fixesFor } from '../showcheck.js';

const MAX_ATTEMPTS = 3;
const statusPath = (date) => `status/${date}.json`;

export async function loadStatus(date = todayKey()) { return (await loadJSON(statusPath(date)).catch(() => null)) || {}; }
async function saveStatus(date, edition, value) {
  const all = await loadStatus(date);
  all[edition] = value;
  await saveJSON(statusPath(date), all);
  return all;
}

async function runFix(req, fix, prefs) {
  const [lh, lm] = String(prefs.homeTime || '17:00').split(':').map(Number);
  const leave = { h: lh, m: lm };
  if (fix === 'evening' || fix === 'evening-drive' || fix === 'evening-clips' || fix === 'evening-record') {
    const date = todayKey();
    const lockPath = `briefings/${date}-pm.lock.json`;
    const lock = await loadJSON(lockPath);
    if (lock && Date.now() - Date.parse(lock.startedAt) < 15 * 60e3) return { ok: false, busy: true };
    await saveJSON(lockPath, { startedAt: new Date().toISOString() });
    try {
      const b = fix === 'evening-record' ? await buildEvening(req, { leave, mode: 'record' }) : fix === 'evening-clips' ? await repairEveningClips(req, date) : fix === 'evening' ? await buildEvening(req, { leave, count: prefs.pmCount || 8 }) : await refreshEveningDrive(req, { leave });
      return { ok: true, briefing: b?.stories ? b : null };
    } catch (e) { return { ok: false, error: e.message }; }
    finally { await saveJSON(lockPath, { startedAt: new Date(0).toISOString() }); }
  }
  const out = await runBuild(req, { mode: fix, manual: true });
  return { ok: Boolean(out.body?.ok), busy: out.status === 409, error: out.body?.error, briefing: out.briefing || null };
}

// Check one edition, repair what's missing, and record the result for the app.
export async function checkAndRepair(req, edition = 'am', { repair = true, briefing = null, record = true } = {}) {
  const date = todayKey();
  const prefs = { ...PREF_DEFAULTS, ...((await loadJSON('prefs.json')) || {}) };
  if (edition === 'am' && isWeekend() && prefs.weekend === 'off') return { ok: true, skipped: 'weekend show is off' };
  if (edition === 'pm' && prefs.pmShow === false) return { ok: true, skipped: 'drive-home show is off' };
  const path = edition === 'pm' ? `briefings/${date}-pm.json` : `briefings/${date}.json`;
  let b = briefing || await loadJSON(path);
  let problems = checkShow(b, { date, edition });
  const prior = (await loadStatus(date))[edition] || {};
  const attempts = prior.attempts || 0;
  const ran = [];
  if (problems.length && repair && attempts < MAX_ATTEMPTS) {
    await saveStatus(date, edition, { ok: false, problems, retrying: true, attempts: attempts + 1, checkedAt: new Date().toISOString() });
    const started = Date.now();
    for (const fix of fixesFor(problems)) {
      // Leave room inside the function's time limit; the next pass picks up the rest.
      if (ran.length && Date.now() - started > 420e3) break;
      const r = await runFix(req, fix, prefs);
      ran.push({ fix, ok: r.ok, error: r.error?.slice(0, 160) });
      if (r.briefing) b = r.briefing;
      if (r.busy) break;
    }
    // Blob reads can lag a minute behind writes, so prefer the build's own result.
    if (!ran.some((x) => x.fix && x.ok) || !b) b = await loadJSON(path);
    problems = checkShow(b, { date, edition });
  }
  const tries = ran.length ? attempts + 1 : attempts;
  if (!record) return { ok: !problems.length, edition, problems, ran };
  const status = problems.length
    ? { ok: false, problems, retrying: tries < MAX_ATTEMPTS, attempts: tries, ran, checkedAt: new Date().toISOString() }
    : { ok: true, repaired: [...(prior.repaired || []), ...ran.filter((x) => x.ok).map((x) => x.fix)], checkedAt: new Date().toISOString() };
  await saveStatus(date, edition, status);
  if (problems.length && tries >= MAX_ATTEMPTS && !prior.notified) {
    await notify(edition === 'pm' ? 'Drive-home show: something’s missing' : 'Morning show: something’s missing',
      `${problems.map((x) => x.say).slice(0, 2).join('. ')}. I couldn’t fix it automatically.`, { tag: `health-${edition}` }).catch(() => {});
    await saveStatus(date, edition, { ...status, notified: true });
  }
  return { ok: !problems.length, edition, problems, ran };
}

// GET /api/watchdog[?edition=pm] — cron. Checks today's show and repairs it.
// ?dry=1 only reports.
export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers?.authorization || '';
  if (!secret || (auth !== `Bearer ${secret}` && req.query?.key !== secret)) return json(res, 403, { ok: false });
  const edition = req.query?.edition === 'pm' ? 'pm' : 'am';
  const dry = req.query?.dry === '1';
  const started = Date.now();
  const out = await checkAndRepair(req, edition, { repair: !dry, record: !dry });
  // Then the editor's listen, once per show, if there's time left in this run.
  if (!dry && out.ok && Date.now() - started < 360e3) out.review = await reviewShow(req, { edition, force: req.query?.review === 'force' }).catch((e) => ({ error: e.message }));
  return json(res, 200, out);
}
