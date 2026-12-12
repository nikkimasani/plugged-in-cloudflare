// National Weather Service (api.weather.gov, no key): the official forecast for
// Houston (from the HGX office that runs the local radar) and live observations
// from Hobby Airport, the station closest to both home and downtown.
import { fetchWithTimeout, TZ } from './util.js';

const LAT = 29.7536, LON = -95.3664;
const STATION = 'KHOU';
const H = { accept: 'application/geo+json', 'user-agent': 'PluggedIn news app (https://plugged-in-six.vercel.app)' };
const cToF = (c) => (c == null ? null : Math.round(c * 9 / 5 + 32));
const hourIn = (iso) => Number(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date(iso)));
const dayIn = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ });

let gridUrl = null;
async function hourlyUrl() {
  if (gridUrl) return gridUrl;
  const r = await fetchWithTimeout(`https://api.weather.gov/points/${LAT},${LON}`, { headers: H }, 8000);
  if (!r.ok) throw new Error(`nws points ${r.status}`);
  gridUrl = (await r.json()).properties.forecastHourly;
  return gridUrl;
}

// Next 36 hours: [{ at, hour, day, temp, sky, rain }]
export async function nwsHourly() {
  const r = await fetchWithTimeout(await hourlyUrl(), { headers: H }, 9000);
  if (!r.ok) throw new Error(`nws hourly ${r.status}`);
  return (await r.json()).properties.periods.slice(0, 36).map((p) => ({
    at: p.startTime, hour: hourIn(p.startTime), day: dayIn(p.startTime),
    temp: p.temperature, sky: String(p.shortForecast || '').toLowerCase(), rain: p.probabilityOfPrecipitation?.value ?? 0,
  }));
}

// Latest observation at Hobby: { at, temp, sky, station }
export async function nwsNow() {
  const r = await fetchWithTimeout(`https://api.weather.gov/stations/${STATION}/observations/latest`, { headers: H }, 8000);
  if (!r.ok) throw new Error(`nws obs ${r.status}`);
  const p = (await r.json()).properties;
  return { at: p.timestamp, temp: cToF(p.temperature?.value), sky: String(p.textDescription || '').toLowerCase(), station: 'Hobby Airport' };
}
