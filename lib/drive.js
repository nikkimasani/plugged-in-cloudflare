import { fetchWithTimeout, todayKey, TZ } from './util.js';
import { parseFeed } from './feeds.js';
import { nwsHourly } from './nws.js';

// Houston conditions for the morning drive: Open-Meteo (no key), National
// Weather Service alerts for Harris County, and overnight road headlines.
// Weather is taken at her destination: downtown Houston (1300 Main Street area).
const LAT = 29.7536, LON = -95.3664;
const WMO = { 0: 'clear', 1: 'mostly clear', 2: 'partly cloudy', 3: 'cloudy', 45: 'foggy', 48: 'foggy', 51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 56: 'freezing drizzle', 57: 'freezing drizzle', 61: 'light rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'freezing rain', 71: 'light snow', 73: 'snow', 75: 'heavy snow', 77: 'sleet', 80: 'scattered showers', 81: 'showers', 82: 'heavy showers', 85: 'snow showers', 86: 'snow showers', 95: 'thunderstorms', 96: 'thunderstorms with hail', 99: 'severe thunderstorms' };
const UA = { 'user-agent': 'PluggedIn news app (https://plugged-in-six.vercel.app)' };

async function weather({ hour = 6 } = {}) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m,apparent_temperature&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=${encodeURIComponent(TZ)}&forecast_days=2`;
  const r = await fetchWithTimeout(url, { headers: UA }, 8000);
  if (!r.ok) throw new Error(`weather ${r.status}`);
  const d = await r.json();
  const day = todayKey();
  const at = (h) => d.hourly.time.findIndex((t) => t === `${day}T${String(h).padStart(2, '0')}:00`);
  const pick = (i) => (i < 0 ? null : {
    temp: Math.round(d.hourly.temperature_2m[i]), feels: Math.round(d.hourly.apparent_temperature[i]),
    rain: d.hourly.precipitation_probability[i], wind: Math.round(d.hourly.wind_speed_10m[i]),
    sky: WMO[d.hourly.weather_code[i]] || 'mixed skies',
  });
  const di = Math.max(0, d.daily.time.indexOf(day));
  return {
    drive: (() => { const a = pick(at(hour)), b = pick(at(hour + 1)); if (!a) return b; if (b) a.rain = Math.max(a.rain, b.rain); return a; })(),
    evening: pick(at(Math.min(23, hour + 3))),
    afternoon: pick(at(17)),
    tomorrow: Number.isFinite(d.daily.temperature_2m_max[di+1]) ? { high: Math.round(d.daily.temperature_2m_max[di+1]), rainChance: d.daily.precipitation_probability_max[di+1], sky: WMO[d.daily.weather_code[di+1]] } : null,
    high: Math.round(d.daily.temperature_2m_max[di]), low: Math.round(d.daily.temperature_2m_min[di]),
    rainChance: d.daily.precipitation_probability_max[di], sky: WMO[d.daily.weather_code[di]] || 'mixed skies',
  };
}

async function alerts() {
  const r = await fetchWithTimeout('https://api.weather.gov/alerts/active?zone=TXC201', { headers: { accept: 'application/geo+json', ...UA } }, 8000);
  if (!r.ok) return [];
  const d = await r.json();
  return (d.features || []).map((f) => ({ event: f.properties.event, headline: f.properties.headline, severity: f.properties.severity })).slice(0, 3);
}

async function roads() {
  const q = encodeURIComponent('Houston (freeway OR highway OR I-45 OR I-10 OR I-69 OR 610 OR "Beltway 8") (closure OR crash OR closed OR lanes OR construction) when:1d');
  const r = await fetchWithTimeout(`https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`, { headers: UA }, 8000);
  if (!r.ok) return [];
  return parseFeed(await r.text(), { name: 'Google News', cat: 'houston' }).slice(0, 5).map((it) => ({ title: it.title, link: it.link }));
}

// hour/label: when she drives (6 and '6:30' in the morning; her leave time in the evening).
export async function driveConditions({ hour = 6, label = '6:30' } = {}) {
  const [w, a, rd, nh] = await Promise.allSettled([weather({ hour }), alerts(), roads(), nwsHourly()]);
  const out = { weather: w.value || null, alerts: a.value || [], roads: rd.value || [] };
  // Prefer the National Weather Service's official forecast for sky and rain chance
  // (Open-Meteo's model can miss local rain); Open-Meteo fills any gaps.
  if (nh.value?.length) {
    const today = todayKey();
    const hrs = nh.value.filter((p) => p.day === today);
    const atH = (h) => hrs.find((p) => p.hour === h);
    const merge = (base, p, p2) => (p ? { ...(base || {}), temp: p.temp, sky: p.sky, rain: Math.max(p.rain, p2?.rain || 0) } : base);
    const x = out.weather || {};
    x.drive = merge(x.drive, atH(hour), atH(hour + 1));
    x.evening = merge(x.evening, atH(Math.min(23, hour + 3)));
    x.afternoon = merge(x.afternoon, atH(17));
    const rest = hrs.filter((p) => p.hour >= Math.min(hour, 6));
    if (rest.length) {
      x.rainChance = Math.max(...rest.map((p) => p.rain));
      x.high = Math.max(x.high ?? -99, ...rest.map((p) => p.temp));
    }
    x.source = 'National Weather Service';
    out.weather = x;
  }
  if (!out.weather && !out.alerts.length && !out.roads.length) return null;
  const x = out.weather;
  out.line = x?.drive ? `${x.drive.temp}° and ${x.drive.sky} at ${label} · high ${x.high}° · ${x.rainChance}% chance of rain` : null;
  return out;
}
