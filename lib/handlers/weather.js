import { nwsNow, nwsHourly } from '../nws.js';
import { json, todayKey } from '../util.js';

// GET /api/weather — live conditions for the Today card: the latest observation at
// Hobby Airport plus the National Weather Service's hourly forecast for the rest of the day.
export default async function handler(req, res) {
  const [now, hourly] = await Promise.allSettled([nwsNow(), nwsHourly()]);
  const hrs = hourly.value || [];
  const today = todayKey();
  const later = hrs.filter((p) => p.day === today && Date.parse(p.at) > Date.now() - 3600e3).slice(0, 18);
  const body = {
    ok: Boolean(now.value || hrs.length),
    now: now.value && Date.now() - Date.parse(now.value.at) < 2 * 3600e3
      ? { ...now.value, temp: now.value.temp ?? later[0]?.temp ?? null }
      : (hrs[0] ? { at: hrs[0].at, temp: hrs[0].temp, sky: hrs[0].sky, station: 'forecast' } : null),
    next: later.slice(0, 8).map((p) => ({ hour: p.hour, temp: p.temp, sky: p.sky, rain: p.rain })),
    high: later.length ? Math.max(...later.map((p) => p.temp)) : null,
    rainChance: later.length ? Math.max(...later.map((p) => p.rain)) : null,
    source: 'National Weather Service',
  };
  return json(res, 200, body, 'public, s-maxage=600, stale-while-revalidate=300');
}
