import { fetchAll } from '../feeds.js';
import { json } from '../util.js';

// GET /api/sources — how many items each feed returned right now.
export default async function handler(req, res) {
  if (req.query?.social) {
    const urls = ['https://public.api.bsky.app/xrpc/app.bsky.unspecced.getTrendingTopics?limit=5', 'https://public.api.bsky.app/xrpc/app.bsky.unspecced.getTrends?limit=5', 'https://public.api.bsky.app/xrpc/app.bsky.feed.getFeed?feed=' + encodeURIComponent('at://did:plc:qrz3lhbyuxbeilrc6nekdqme/app.bsky.feed.generator/4b3a86d32299') + '&limit=2', 'https://api.bsky.app/xrpc/app.bsky.unspecced.getTrendingTopics?limit=5'];
    const out = await Promise.all(urls.map(async (u) => { try { const r = await fetch(u, { headers: { accept: 'application/json', 'user-agent': 'PluggedIn/1.0' } }); return { u, status: r.status, body: (await r.text()).slice(0, 300) }; } catch (e) { return { u, err: e.message }; } }));
    return json(res, 200, { ok: true, out });
  }
  const { items, report } = await fetchAll({ maxAgeHours: 48 });
  return json(res, 200, { ok: true, total: items.length, report, sample: items.slice(0, 5).map((i) => ({ title: i.title, outlet: i.outlet, cat: i.cat })) });
}
