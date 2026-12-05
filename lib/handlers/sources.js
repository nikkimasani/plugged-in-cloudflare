import { fetchAll } from '../feeds.js';
import { json } from '../util.js';

// GET /api/sources — how many items each feed returned right now.
export default async function handler(req, res) {
  const { items, report } = await fetchAll({ maxAgeHours: 48 });
  return json(res, 200, { ok: true, total: items.length, report, sample: items.slice(0, 5).map((i) => ({ title: i.title, outlet: i.outlet, cat: i.cat })) });
}
