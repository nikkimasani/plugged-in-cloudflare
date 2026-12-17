// Single Vercel function that serves every /api/<name> route (same pattern as WTM).
import { finish } from '../lib/studio.js';
const routes = {
  studio: () => import('../lib/handlers/studio.js'),
  briefing: () => import('../lib/handlers/briefing.js'),
  build: () => import('../lib/handlers/build.js'),
  live: () => import('../lib/handlers/live.js'),
  speak: () => import('../lib/handlers/speak.js'),
  prefs: () => import('../lib/handlers/prefs.js'),
  'book-feedback': () => import('../lib/handlers/book-feedback.js'),
  images: () => import('../lib/handlers/images.js'),
  audition: () => import('../lib/handlers/audition.js'),
  sources: () => import('../lib/handlers/sources.js'),
  health: () => import('../lib/handlers/health.js'),
  watchdog: () => import('../lib/handlers/watchdog.js'),
  push: () => import('../lib/handlers/push.js'),
  podcast: () => import('../lib/handlers/podcast.js'),
  show: () => import('../lib/handlers/podcast.js'),
  alexa: () => import('../lib/handlers/podcast.js'),
  newsletters: () => import('../lib/handlers/newsletters.js'),
  reddit: () => import('../lib/handlers/reddit.js'),
  commute: () => import('../lib/handlers/commute.js'),
  factcheck: () => import('../lib/handlers/factcheck.js'),
  ticker: () => import('../lib/handlers/ticker.js'),
  weather: () => import('../lib/handlers/weather.js'),
  'story-feedback': () => import('../lib/handlers/story-feedback.js'),
  morning: () => import('../lib/handlers/morning.js'),
  evening: () => import('../lib/handlers/evening.js'),
};

export default async function handler(req, res) {
  const name = String(req.query?.route || '').replace(/\.js$/, '');
  const load = Object.hasOwn(routes, name) ? routes[name] : null;
  if (!load) return res.status(404).json({ ok: false, error: 'Unknown API route' });
  if (req.query) { req.query.__route = name; delete req.query.route; }
  const mod = await load();
  try { return await mod.default(req, res); }
  finally { await finish(req,name).catch(()=>{}); }
}
