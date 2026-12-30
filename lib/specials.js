// Segments built for her rather than found in the headlines: weekend plans on Friday
// morning, and the Longhorns on game days and the morning after.
import { fetchWithTimeout } from './util.js';
import { articleFor } from './feeds.js';
import { longhornsGames } from './scores.js';

const TZ = 'America/Chicago';
const WTM = 'https://wtm-whats-the-move.vercel.app';
const part = (d, o) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...o }).format(d);
const dayKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
const words = (t) => String(t || '').split(/\s+/).filter(Boolean).length;
const clean = (t) => String(t || '').replace(/^copy of /i, '').replace(/\s*[([|-]\s*(?:21\+?|18\+?|ages? \d+\+?|18 and over|21 and over)[^)\]]*[)\]]?/gi, '').replace(/\s*[-|(]?\s*\b(?:sat|sun|fri)?\w*\.? ?\d{1,2}\/\d{1,2}\b\)?/gi, '').replace(/\s+/g, ' ').trim();

// Not what anyone means by weekend plans, or not something for a drive with company.
const SKIP = /\b(?:church|service|worship|blood drive|webinar|class|certification|career|job fair|sensual|burlesque|strip|lingerie|parking|vip upgrade|suite|new year'?s eve|nye|networking|seminar|workshop series|orientation)\b/i;
export function weekendEvents(list, now = new Date()) {
  // Friday evening through Sunday, Houston time.
  const days = [0, 1, 2].map((n) => dayKey(new Date(now.getTime() + n * 86400e3)));
  const seen = new Set(), out = [];
  for (const e of list || []) {
    const at = new Date(e?.date || NaN), key = Number.isNaN(at.getTime()) ? '' : dayKey(at);
    const title = clean(e?.title);
    if (!title || !e.venue || !days.includes(key) || SKIP.test(e.title) || title.length > 90) continue;
    // Listings without a real start time come through as noon.
    const vague = e.timeTba || /T18:00:00(?:\.000)?Z$/.test(e.date) && !/ticketmaster|athletics|followed/i.test(e.source || '');
    const hour = Number(part(at, { hour: 'numeric', hour12: false }));
    if (key === days[0] && !vague && hour < 16) continue;
    const id = title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').slice(0, 5).join(' ');
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ title, venue: String(e.venue).split(/ and |,/)[0].slice(0, 60), day: part(at, { weekday: 'long' }), time: vague ? '' : part(at, { hour: 'numeric', minute: '2-digit' }).replace(':00', ''), price: Number(e.priceMin) > 0 ? `from $${Math.round(e.priceMin)}` : '', kind: [e.category, e.sport].filter((x) => x && x !== 'Undefined').join(', '),
      about: String(e.description || '').replace(/<[^>]+>/g, ' ').replace(/https?:\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 260), url: e.url, source: String(e.source || '').replace(/ · .*/, ''), mine: /followed/i.test(e.source || ''), free: /\bfree\b/i.test(e.description || '') });
  }
  // Organizers she follows first, then a spread of kinds instead of six comedy shows.
  const score = (x) => (x.mine ? 6 : 0) + (x.about.length > 80 ? 2 : 0) + (x.free ? 1 : 0) + (/ticketmaster|athletics|discovery green|post houston|arboretum|visit houston/i.test(x.source) ? 1 : 0);
  const kinds = {}, venues = {}, picked = [];
  for (const x of out.sort((a, b) => score(b) - score(a))) {
    const k = x.kind || x.source;
    if ((kinds[k] || 0) >= 3 || (venues[x.venue] || 0) >= 1) continue;
    kinds[k] = (kinds[k] || 0) + 1; venues[x.venue] = 1; picked.push(x);
    if (picked.length === 12) break;
  }
  return picked;
}

export async function weekendPlans(now = new Date()) {
  const r = await fetchWithTimeout(`${WTM}/api/feed`, {}, 15000);
  if (!r.ok) return null;
  const events = weekendEvents((await r.json()).events, now);
  if (events.length < 3) return null;
  const lines = events.map((x) => `${x.title}. ${[x.kind, `${x.day}${x.time ? ` at ${x.time}` : ''}`, `at ${x.venue}`, x.price, x.mine && 'from an organizer she already follows'].filter(Boolean).join('; ')}.${x.about ? ` ${x.about}` : ''}`);
  return { special: 'weekend', sectionKey: 'weekend', cat: 'culture', headline: 'What’s on around Houston this weekend', outlet: 'What’s the Move', link: `${WTM}/#weekend-${dayKey(now)}`,
    gist: `${events.length} picks for this weekend, from Friday night through Sunday.`, material: `Houston events this weekend, from the What's the Move listings:\n${lines.join('\n')}`,
    sources: [{ name: 'What’s the Move', url: WTM }, ...events.slice(0, 4).filter((x) => /^https?:/.test(x.url || '')).map((x) => ({ name: x.source || 'Listing', url: x.url }))],
    brief: `This is a list of events, not one story. Choose the two or three that sound most fun and least alike, preferring one from an organizer she already follows if there is one, and forget the rest. For each: what it is, the day and time if given, and where, plus the one detail that sells it. Tell it like a friend texting ideas, never like a calendar. Don't say how the list was made.` };
}

const HORNS = /\blonghorns\b|\b(?:texas|ut)\b(?!\s*(?:a&m|tech|state|southern)).{0,60}\b(?:rose bowl|cfp|playoff|sarkisian|arch manning|schaefer|sean miller|moody center|dkr)\b/i;
export const isHorns = (title) => HORNS.test(String(title || ''));
export function hornsFacts(g) {
  const vs = `${g.opponent}${g.oppRank ? ` (ranked No. ${g.oppRank})` : ''}`, us = `The Texas Longhorns${g.utRank ? `, ranked No. ${g.utRank},` : ''}`;
  const note = g.note ? ` The game is listed as ${g.note}.` : '';
  if (g.state === 'post') return `${us} ${g.won ? 'beat' : 'lost to'} ${vs} ${g.won ? `${g.utScore} to ${g.oppScore}` : `${g.oppScore} to ${g.utScore}`} in ${g.sport} ${g.when}.${note}`;
  if (g.state === 'in') return `${us} are playing ${vs} in ${g.sport} right now.${note}`;
  return `${us} play ${vs} in ${g.sport} ${g.when} at ${g.time} Houston time, ${/bowl|playoff|championship|neutral/i.test(g.note || '') ? 'at a neutral site' : g.home ? 'at home' : 'on the road'}.${note}`;
}
// `told` is what the last show already covered, so nothing is said twice.
export async function longhornsStory(items, { pm = false, told = '', now = Date.now() } = {}) {
  const games = (await longhornsGames(pm ? [0] : [-1, 0], now)).sort((a, b) => Number(b.sport === 'football') - Number(a.sport === 'football') || Number(b.state === 'pre') - Number(a.state === 'pre'));
  const key = games.map((g) => `${g.id}:${g.state}`).join(',');
  if (!games.length || (told && key === told)) return null;
  const about = items.filter((x) => isHorns(x.title) && !/\b(?:tickets?|how to watch|odds|picks?|betting|promo|live stream|recruit\w*|transfer portal)\b/i.test(x.title)).slice(0, 5);
  const texts = (await Promise.all(about.map(async (x) => ({ x, text: (await articleFor(x.link, 3000).catch(() => null))?.text || '' })))).filter((t) => words(t.text) > 90).slice(0, 3);
  const football = games[0].sport === 'football';
  // A Tuesday basketball final with nothing written about it is already in the scores.
  if (!texts.length && !football) return null;
  const facts = games.map(hornsFacts), g = games[0];
  return { special: 'horns', hornsKey: key, sectionKey: 'sports', cat: 'sports', headline: g.state === 'post' ? `Texas ${g.won ? 'beats' : 'falls to'} ${g.opponent}` : `Longhorns game day: Texas and ${g.opponent}`, outlet: 'ESPN',
    link: `https://www.espn.com/#horns-${key}`, gist: facts[0], material: `[ESPN schedule and scores] ${facts.join(' ')}\n\n${texts.map((t) => `[${t.x.outlet}] ${t.text}`).join('\n\n')}`,
    sources: texts.length ? texts.map((t) => ({ name: t.x.outlet, url: t.x.link })) : [{ name: 'ESPN', url: 'https://www.espn.com/' }],
    brief: `She follows the Texas Longhorns closely, so this is her team and both hosts can enjoy it. The basic score may have just been read, so don't stop there: ${g.state === 'post' ? 'how the game was won or lost, who stood out, and what it means next' : 'what is at stake, who to watch, the matchup that decides it, and exactly when it starts'}. The other host may needle. Never predict the result as if it were known.` };
}
