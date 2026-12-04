import { loadJSON, saveJSON } from '../store.js';
import { storyImage } from '../feeds.js';
import { todayKey, json } from '../util.js';

// GET /api/images?key=CRON_SECRET — fill in photos for today's briefing without rebuilding it.
export default async function handler(req, res) {
  if (!process.env.CRON_SECRET || req.query?.key !== process.env.CRON_SECRET) return json(res, 403, { ok: false });
  const path = `briefings/${todayKey()}.json`;
  const b = await loadJSON(path);
  if (!b) return json(res, 404, { ok: false, error: 'No briefing today' });
  await Promise.all(b.stories.map(async (s) => { if (!s.image) s.image = await storyImage(s.sources); }));
  await saveJSON(path, b);
  await saveJSON('briefings/latest.json', b);
  return json(res, 200, { ok: true, withImages: b.stories.filter((s) => s.image).length, of: b.stories.length });
}
