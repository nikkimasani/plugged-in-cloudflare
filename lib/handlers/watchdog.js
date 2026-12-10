import { loadJSON } from '../store.js';
import { todayKey, json } from '../util.js';
import { notify } from '../notify.js';
import { runBuild } from './build.js';

// GET /api/watchdog — cron at 3:40 AM Houston time (4:40 in daylight saving time).
// If today's show isn't ready, say so and rebuild it on the spot.
export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers?.authorization || '';
  if (!secret || (auth !== `Bearer ${secret}` && req.query?.key !== secret)) return json(res, 403, { ok: false });
  const b = await loadJSON(`briefings/${todayKey()}.json`);
  if (b && (b.full?.url || b.stories?.some((s) => s.audio?.url) || b.sourceHeadlines?.length)) {
    // Show is there; finish the games pass if it didn't run or came up short.
    if (!b.mystery || !b.spark || !b.trivia || !b.buzz) { const g = await runBuild(req, { mode: 'games' }); return json(res, 200, { ok: true, ready: true, games: g.body }); }
    return json(res, 200, { ok: true, ready: true });
  }
  const prefs = (await loadJSON('prefs.json')) || {};
  const out = await runBuild(req, { mode: 'full' });
  // The games follow on the next cron pass (games cron, or this watchdog's second run).
  if (out.body?.skipped) return json(res, 200, { ok: true, ready: false, skipped: out.body.skipped, prefs: prefs.weekend });
  await notify(out.body.ok ? 'Plugged In: show rebuilt' : 'Plugged In: no show today',
    out.body.ok ? 'The overnight build missed, so I rebuilt it. Your show is ready.' : 'The show couldn’t be built this morning. The live feed still works.', { tag: 'build' }).catch(() => {});
  return json(res, out.status, { ok: out.body.ok, ready: out.body.ok, rebuilt: true, ...out.body });
}
