import { fetchAll, articleFor } from '../feeds.js';
import { json, mapLimit } from '../util.js';

// GET /api/sources — how many items each feed returned right now.
// ?articles=1&key=CRON_SECRET also checks how much article text we can read
// for a sample of items from each outlet (and whether Google News links resolve).
export default async function handler(req, res) {
  const { items, report } = await fetchAll({ maxAgeHours: 48 });
  const out = { ok: true, total: items.length, report, sample: items.slice(0, 5).map((i) => ({ title: i.title, outlet: i.outlet, cat: i.cat })) };
  if (req.query?.articles === '1' && process.env.CRON_SECRET && req.query?.key === process.env.CRON_SECRET) {
    const byOutlet = new Map();
    const only = req.query?.cat;
    for (const it of items) if (!it.text && (!only || it.cat === only) && (byOutlet.get(it.outlet)?.length || 0) < 2) byOutlet.set(it.outlet, [...(byOutlet.get(it.outlet) || []), it]);
    const sample = [...byOutlet.values()].flat().slice(0, 40);
    out.articles = await mapLimit(sample, 8, async (it) => {
      const page = await articleFor(it.link, 4500).catch(() => ({ text: '', url: it.link }));
      return { outlet: it.outlet, title: it.title.slice(0, 80), google: /news\.google\.com/.test(it.link), resolved: page.url !== it.link ? page.url.slice(0, 100) : null, chars: page.text.length, feedChars: (it.summary || '').length };
    });
  }
  return json(res, 200, out);
}
