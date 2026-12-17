import { transtar } from './transtar.js';
import { fetchWithTimeout, TZ } from './util.js';
import { loadJSON, saveJSON } from './store.js';

// Nikki's weekday commute: drive time with traffic, delays and incidents on
// her route, from TomTom (free tier). Home and work addresses live in env
// vars (COMMUTE_FROM, COMMUTE_TO), never in the code.
const KEY = () => process.env.TOMTOM_KEY;
const FROM = () => process.env.COMMUTE_FROM;
const TO = () => process.env.COMMUTE_TO;
export const MORNING_LEAVE = { h: 6, m: 30 };
export const commuteReady = () => Boolean(KEY() && FROM() && TO());

async function geocode(q) {
  const cache = (await loadJSON('commute/geo.json')) || {};
  if (cache[q]) return cache[q];
  const r = await fetchWithTimeout(`https://api.tomtom.com/search/2/geocode/${encodeURIComponent(q)}.json?key=${KEY()}&limit=1&countrySet=US`, {}, 8000);
  if (!r.ok) throw new Error(`geocode ${r.status}`);
  const p = (await r.json()).results?.[0]?.position;
  if (!p) throw new Error('Address not found');
  cache[q] = { lat: p.lat, lon: p.lon };
  await saveJSON('commute/geo.json', cache);
  return cache[q];
}

// Today at hh:mm Houston time, as an ISO string with the right offset.
function houstonTime(h, m) {
  const now = new Date();
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const off = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'shortOffset' }).formatToParts(now).find((x) => x.type === 'timeZoneName').value; // GMT-6
  const n = Number(off.replace('GMT', '')) || -6;
  const sign = n < 0 ? '-' : '+';
  return `${ymd}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00${sign}${String(Math.abs(n)).padStart(2, '0')}:00`;
}

const KIND = { 1: 'crash', 3: 'hazard', 6: 'heavy traffic', 7: 'lane closure', 8: 'road closure', 9: 'road work', 11: 'flooding', 14: 'broken-down vehicle' };

// Slowdowns, closures and road work on her exact route come from the route's
// own traffic sections; the incident feed only adds a description and road name.
const CAT = { JAM: 'heavy traffic', ROAD_WORK: 'road work', ROAD_CLOSURE: 'road closure' };
async function details(points) {
  const lats = points.map((p) => p.latitude), lons = points.map((p) => p.longitude);
  const bbox = [Math.min(...lons) - 0.01, Math.min(...lats) - 0.01, Math.max(...lons) + 0.01, Math.max(...lats) + 0.01].join(',');
  const fields = '{incidents{geometry{type,coordinates},properties{id,iconCategory,magnitudeOfDelay,events{description},from,to,roadNumbers,delay,endTime,lastReportTime}}}';
  const r = await fetchWithTimeout(`https://api.tomtom.com/traffic/services/5/incidentDetails?key=${KEY()}&bbox=${bbox}&fields=${encodeURIComponent(fields)}&language=en-US&timeValidityFilter=present`, {}, 8000);
  return r.ok ? (await r.json()).incidents || [] : [];
}
async function incidentsOn(route, points) {
  const secs = (route.sections || []).filter((x) => x.sectionType === 'TRAFFIC');
  if (!secs.length || !points.length) return [];
  const det = await details(points).catch(() => []);
  return secs.map((x) => {
    const pt = points[x.startPointIndex] || points[0];
    const d = det.find((inc) => {
      if (x.simpleCategory === 'ROAD_CLOSURE' && inc.properties?.iconCategory !== 8) return false;
      const c = inc.geometry?.coordinates || [];
      return (inc.geometry?.type === 'Point' ? [c] : c).some((q) => Math.abs(q[1] - pt.latitude) < 0.0012 && Math.abs(q[0] - pt.longitude) < 0.0012);
    });
    const p = d?.properties || {};
    return {
      id: p.id || null,
      kind: x.simpleCategory === 'ROAD_CLOSURE' ? CAT.ROAD_CLOSURE : KIND[p.iconCategory] || CAT[x.simpleCategory] || 'slowdown',
      road: p.roadNumbers?.[0] || null, from: p.from || null, to: p.to || null,
      estimatedEnd: Number.isFinite(Date.parse(p.endTime)) ? p.endTime : null,
      reportedAt: Number.isFinite(Date.parse(p.lastReportTime)) ? p.lastReportTime : null,
      detailSource: d ? 'TomTom incident report' : 'Route traffic data',
      delayMin: Math.round((x.delayInSeconds || 0) / 60), severity: x.magnitudeOfDelay || 0,
      text: p.events?.map((e) => e.description).join(', ') || '',
    };
  }).filter((i) => i.delayMin >= 1 || !['slowdown', 'heavy traffic'].includes(i.kind))
    .sort((a, b) => Number(b.kind === 'road closure') - Number(a.kind === 'road closure') ||
      b.delayMin - a.delayMin || b.severity - a.severity)
    .filter((item, i, all) => !item.id || all.findIndex((candidate) => candidate.id === item.id) === i)
    .slice(0, 4);
}

// departAt: 'now' or {h, m} Houston time.
// home: true reverses the trip (work → home).
export function tollPolicy(policy) {
  return policy === 'avoid' || (policy !== 'fastest' && process.env.COMMUTE_AVOID_TOLLS === 'true');
}

export async function commute({ departAt = 'now', home = false, avoidTolls, map = false, forecastOnly = false } = {}) {
  if (avoidTolls == null) avoidTolls = tollPolicy((await loadJSON('prefs.json').catch(() => null))?.routePolicy);
  if (!commuteReady()) return null;
  const [a, b] = await Promise.all(home ? [geocode(TO()), geocode(FROM())] : [geocode(FROM()), geocode(TO())]);
  const planned = departAt === 'now' ? null : houstonTime(departAt.h, departAt.m);
  const when = planned && Date.parse(planned) > Date.now() ? planned : 'now';
  const url = `https://api.tomtom.com/routing/1/calculateRoute/${a.lat},${a.lon}:${b.lat},${b.lon}/json?key=${KEY()}&traffic=true&travelMode=car&routeType=fastest&computeTravelTimeFor=all&departAt=${encodeURIComponent(when)}&sectionType=traffic&instructionsType=text&language=en-US&maxAlternatives=1&sectionType=tollRoad${avoidTolls ? '&avoid=tollRoads' : ''}`;
  const r = await fetchWithTimeout(url, {}, 10000);
  if (!r.ok) throw new Error(`route ${r.status}`);
  const checkedAt = new Date().toISOString();
  const d = await r.json();
  const tolled = r => r.sections?.some(x => x.sectionType === 'TOLL_ROAD');
  const route = (avoidTolls && d.routes?.find(r => !tolled(r))) || d.routes?.[0];
  if (!route) throw new Error('No route');
  const s = route.summary;
  const minutes = (seconds) => Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds / 60) : null;
  const usual = s.historicTrafficTravelTimeInSeconds;
  if (minutes(s.travelTimeInSeconds) == null) throw new Error('Missing travel time');
  const roads = [...new Set((route.guidance?.instructions || [])
    .flatMap((i) => i.roadNumbers?.length ? i.roadNumbers : [i.street])
    .filter((x) => x && /^(I-|US-|TX-|SH-|SR-|Beltway|Sam Houston|Gulf|Eastex|Southwest|North|South|Katy|Main)/i.test(x)))];
  const via = roads.slice(0, 4);
  const highway288 = roads.find((road) => /^(?:TX|SH)[ -]?288(?:\s|$)/i.test(road));
  if (highway288 && !via.includes(highway288)) via[via.length - 1] = highway288;
  const alt = minutes(d.routes?.find(r => r !== route)?.summary?.travelTimeInSeconds);
  const points = route.legs.flatMap((l) => l.points);
  const incidents = forecastOnly ? [] : when === 'now' || Math.abs(Date.parse(when) - Date.now()) < 3 * 3600e3 ? await incidentsOn(route, points).catch(() => []) : [];
  const out = {
    at: checkedAt, departAt: when, mode: when === 'now' ? 'live' : 'forecast', predicted: when !== 'now',
    minutes: minutes(s.travelTimeInSeconds), usualMinutes: minutes(usual),
    delayMinutes: Number.isFinite(usual) ? Math.max(0, minutes(s.travelTimeInSeconds - usual) ?? 0) : null,
    freeFlowMinutes: minutes(s.noTrafficTravelTimeInSeconds),
    trafficDelayMinutes: minutes(s.trafficDelayInSeconds),
    usesTolls: (route.sections || []).some((x) => x.sectionType === 'TOLL_ROAD'),
    miles: Math.round((s.lengthInMeters / 1609.34) * 10) / 10, via, altMinutes: alt, incidents,
  };
  out.arrive = formatTrafficTime(s.arrivalTime);
  if (map) {
    out.nearby = await transtar(points).catch(()=>null);
    const stride = Math.max(1,Math.ceil(points.length/180));
    out.path = points.filter((_,i)=> i%stride === 0 || i===points.length-1).map(p=>[p.longitude,p.latitude]);
    out.sections = (route.sections || []).filter(x=>x.sectionType==='TRAFFIC').slice(0,12).map(x=>({
      delay: minutes(x.delayInSeconds), kind:x.simpleCategory || 'Traffic',
      at: Math.floor(x.startPointIndex/stride), end: Math.ceil(x.endPointIndex/stride)
    }));
  }
  out.home = home;
  out.line = `${out.minutes} min ${home ? 'home' : 'to work'}${out.via.length ? ` via ${out.via.slice(0, 2).join(' and ')}` : ''}${out.delayMinutes >= 3 ? `, ${out.delayMinutes} min slower than usual` : ''}${incidents[0] ? ` · ${incidents[0].kind}${incidents[0].road ? ` on ${incidents[0].road}` : ''}` : ''}`;
  return out;
}

export function formatTrafficTime(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(time) : null;
}

export function spokenTraffic(trip) {
  if (!trip) return '';
  const time = formatTrafficTime(trip.mode === 'live' ? trip.at : trip.departAt);
  const when = trip.mode === 'live'
    ? (time ? `At the ${time} traffic check, the drive was estimated at` : 'The current estimate is')
    : (time ? `For a ${time} departure, the forecast is` : 'The forecast is');
  const via = trip.via?.find((road) => /^(?:TX|SH)[ -]?288(?:\s|$)/i.test(road));
  const road = via ? ` via ${via.replace(/^(?:TX|SH)[ -]?288/i, 'Highway 288').replace(/ N$/i, ' North').replace(/ S$/i, ' South')}` : '';
  const incident = trip.incidents?.[0];
  const comparison = trip.delayMinutes >= 3
    ? ` That's about ${trip.delayMinutes} minutes above the usual driving time for this route.`
    : trip.trafficDelayMinutes >= 3 && trip.mode === 'live'
      ? ` That's about ${trip.trafficDelayMinutes} minutes slower than free-flow traffic.` : '';
  const departure = formatTrafficTime(trip.mode === 'live' ? trip.at : trip.departAt);
  const budget = !trip.home && /^6:(1[5-9]|2\d|3[0-5]) AM$/.test(departure) && trip.minutes < 30
    ? ' For planning, you’ve reported about thirty minutes for this drive.' : '';
  const toll = trip.usesTolls ? ' That route includes tolls.' : '';
  const detail = incident ? ` There's ${incident.kind === 'heavy traffic' || incident.kind === 'road work' ? '' : 'a '}${incident.kind} ${incident.road ? `on ${incident.road}` : 'on the route'}${incident.delayMin > 0 ? `, adding about ${incident.delayMin} minutes` : ''}.` : '';
  // A heavy delay gets a plain call to action.
  const early = trip.mode === 'live' && !trip.home && trip.delayMinutes >= 8 ? ` If you can, leave about ${Math.ceil(trip.delayMinutes / 5) * 5} minutes early.` : '';
  return `${when} about ${trip.minutes} minutes ${trip.home ? 'home' : 'to work'}${road}.${toll}${comparison}${detail}${budget}${early}`;
}
