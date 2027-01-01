// Segments built for her rather than found in the headlines: weekend plans on Friday
// morning, and the Longhorns on game days and the morning after.
import { fetchWithTimeout } from './util.js';
import { articleFor } from './feeds.js';
import { longhornsGames, nflWeek } from './scores.js';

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

const HORNS = /\blonghorns\b|\b(?:texas|ut)\b(?!\s*(?:a&m|tech|state|southern)).{0,60}\b(?:rose bowl|cfp|playoff|sarkisian|arch manning|schaefer|sean miller|moody center|dkr)\b|\b(?:rose|sugar|orange|cotton|peach|fiesta) bowl\b.{0,60}\b(?:texas(?! (?:a&m|tech|state))|longhorns)\b/i;
const MOVED = /\b(?:postpon\w*|moved|rescheduled|delayed|pushed)\b/i;
export const isHorns = (title) => HORNS.test(String(title || ''));
export function hornsFacts(g) {
  const vs = `${g.opponent}${g.oppRank ? ` (ranked No. ${g.oppRank})` : ''}`, us = `The Texas Longhorns${g.utRank ? `, ranked No. ${g.utRank},` : ''}`;
  const note = g.note ? ` The game is listed as ${g.note}.` : '';
  if (g.state === 'post') return `${us} ${g.won ? 'beat' : 'lost to'} ${vs} ${g.won ? `${g.utScore} to ${g.oppScore}` : `${g.oppScore} to ${g.utScore}`} in ${g.sport} ${g.when}.${note}`;
  if (g.state === 'in') return `${us} are playing ${vs} in ${g.sport} right now.${note}`;
  return `${us} play ${vs} in ${g.sport} ${g.when} at ${g.time} Houston time, ${/bowl|playoff|championship|neutral/i.test(g.note || '') ? 'at a neutral site' : g.home ? 'at home' : 'on the road'}.${note}`;
}
// `told` is what the last show already covered, so nothing is said twice.
// `earlier` is the morning show's story, so a game that has moved since then is told as news.
export async function longhornsStory(items, { pm = false, told = '', earlier = null, now = Date.now() } = {}) {
  const games = (await longhornsGames(pm ? [0, 1] : [-1, 0], now)).sort((a, b) => Number(a.when === 'tomorrow') - Number(b.when === 'tomorrow') ||  Number(b.sport === 'football') - Number(a.sport === 'football') || Number(b.state === 'pre') - Number(a.state === 'pre'));
  const key = games.map((g) => `${g.id}:${g.state}`).join(',');
  // A bowl or playoff game that kicks off tonight is worth hearing about on the way home too.
  const tonight = pm && games[0]?.sport === 'football' && games[0].state === 'pre' && /bowl|playoff|championship/i.test(games[0].note || '');
  if (!games.length || (told && key === told && !tonight)) return null;
  // A postponed game beats a basketball score.
  const moved = pm && earlier ? games.find((x) => x.when === 'tomorrow' && String(told).includes(`${x.id}:pre`) && /\btoday\b/.test(earlier.gist || '')) : null;
  if (moved) games.unshift(...games.splice(games.indexOf(moved), 1));
  const football = games[0].sport === 'football';
  // Rose Bowl news doesn't belong in a story about a basketball game, or the other way round.
  const sameSport = (x) => /\b(?:football|bowl|quarterback|touchdowns?|Manning|Sarkisian|CFP|playoff)\b/i.test(`${x.title} ${x.summary || ''} ${x.link || ''}`) === football;
  const about = items.filter((x) => (isHorns(x.title) || (moved && MOVED.test(x.title) && /\bbowl\b/i.test(x.title) && !/parade/i.test(x.title))) && sameSport(x) && !/\b(?:tickets?|how to watch|odds|picks?|betting|promo|live stream|recruit\w*|transfer portal)\b/i.test(x.title))
    .filter((x, i, all) => !moved || MOVED.test(x.title) || !all.some((y) => MOVED.test(y.title))).slice(0, 5);
  const texts = (await Promise.all(about.map(async (x) => ({ x, text: (await articleFor(x.link, 3000).catch(() => null))?.text || '' })))).filter((t) => words(t.text) > 90).slice(0, 3);
  // A Tuesday basketball final with nothing written about it is already in the scores.
  if (!texts.length && !football) return null;
  const facts = games.map(hornsFacts), g = games[0];
  const change = moved ? `This game was due to be played today and has been moved to tomorrow at ${g.time} Houston time. Any report that says it is being played today is out of date.` : '';
  if (change) facts.splice(1, 0, change);
  return { special: 'horns', hornsKey: key, sectionKey: 'sports', cat: 'sports', change: change && `${String(g.note || 'The Texas Longhorns game').replace(/^College Football Playoff \w+ at the /, '').replace(/ Pres(?:\.|ented) by.*$/, '')}: ${change}`,
    headline: change ? `Texas and ${g.opponent} moved to tomorrow at ${g.time}` : g.when === 'tomorrow' ? `Longhorns tomorrow: Texas and ${g.opponent}` : g.state === 'post' ? `Texas ${g.won ? 'beats' : 'falls to'} ${g.opponent}` : `Longhorns game day: Texas and ${g.opponent}`, outlet: 'ESPN',
    link: `https://www.espn.com/#horns-${key}`, gist: facts[0], material: `[ESPN schedule and scores] ${facts.join(' ')}\n\n${texts.map((t) => `[${t.x.outlet}] ${t.text}`).join('\n\n')}`,
    sources: texts.length ? texts.map((t) => ({ name: t.x.outlet, url: t.x.link })) : [{ name: 'ESPN', url: 'https://www.espn.com/' }],
    brief: `${change ? 'The news is that this game has been moved. Say that first, with the new day and time, then why, and what the wait means for the teams. This morning’s show told her it was tonight, so make the correction plain. ' : told && tonight ? 'This morning’s show already previewed this game, so keep it short and lead with whatever is newest: the weather, who is playing, the kickoff time. ' : ''}She follows the Texas Longhorns closely, so this is her team and both hosts can enjoy it. The basic score may have just been read, so don't stop there: ${g.state === 'post' ? 'how the game was won or lost, who stood out, and what it means next' : 'what is at stake, who to watch, the matchup that decides it, and exactly when it starts'}. The other host may needle. Never predict the result as if it were known.` };
}

// ---- the sports table ------------------------------------------------------
const JUNK = /\b(?:odds|picks?|best bets?|betting|parlay|promo|bonus|fantasy|start 'em|dfs|how to watch|where to watch|live stream|tv channel|mock draft|power rankings?|grades?|predictions?|expert|tickets?|live (?:updates?|blog)|highlights|reacts?|rumors?|ranking|every team|schedule)\b/i;
const SOCCER = /\b(?:soccer|premier league|man(?:chester)? (?:united|utd|city)|arsenal|chelsea|liverpool|tottenham|la liga|bundesliga|serie a|real madrid|barcelona|transfer window)\b/i;
const MOVE = /\b(?:trade[ds]?|traded|acquire[ds]?|signs?|signed|fired|fires|hired|retire[sd]?|out for (?:the )?season|torn|acl|suspended|champions?|title|clinch\w*|upset|record|walk-off|perfect game|dies)\b/i;
const LOCAL_TEAM = /\b(?:houston|texans|rockets|astros|dynamo|texas|longhorns|cowboys|mavericks|spurs)\b/i;
const NOISE = new Set('after before with from this that what when their they will over into game games team teams season week sunday monday tuesday wednesday thursday friday saturday night star stars report reports sources source news sports live first last year years coach player players trade traded trades playoff playoffs football basketball baseball league national conference state city college university deal blockbuster acquire acquires acquiring'.split(' '));
const marks = (t) => new Set(String(t).replace(/[’']s\b/g, '').toLowerCase().match(/[a-z]{4,}/g)?.filter((w) => !NOISE.has(w)) || []);
// Every outlet's sports headlines, grouped by story. The more outlets on it, the bigger it is,
// whether or not the team is from here.
export function sportsTable(items, previous = [], max = 8) {
  const groups = [];
  for (const x of items) {
    if (!x?.title || !x.link || !x.outlet || JUNK.test(x.title)) continue;
    const m = marks(x.title);
    const g = groups.find((k) => [...m].filter((w) => k.marks.has(w)).length >= 2);
    if (g) { g.items.push(x); if (g.items.length < 5) for (const w of m) g.marks.add(w); } else groups.push({ marks: m, items: [x] });
  }
  const told = previous.map((s) => marks(s.headline));
  return groups.map((g) => {
    const outlets = new Set(g.items.map((x) => x.outlet)).size;
    // The headline that says what the whole group is about, not the side story about the helmets.
    const said = {};
    for (const x of g.items) for (const w of marks(x.title)) said[w] = (said[w] || 0) + 1;
    const side = (t) => /\?|^(?:why|how|what|where)\b|\b(?:helmets?|uniforms?|jerseys?|outfits?|mascots?|menu|halftime|anthem)\b/i.test(t) ? 1 : 0;
    const core = (t) => { const m = [...marks(t)]; return m.length ? m.reduce((n, w) => n + said[w] - 1, 0) / Math.sqrt(m.length) : 0; };
    const plain = [...g.items].sort((a, b) => side(a.title) - side(b.title) || core(b.title) - core(a.title) || (b.summary || '').length - (a.summary || '').length);
    const main = plain[0], seen = new Set([main.outlet]);
    const move = g.items.some((x) => MOVE.test(x.title));
    const score = outlets * 2 + Math.min(4, g.items.length / 2) + (move ? 2 : 0) + (LOCAL_TEAM.test(main.title) ? 3 : 0);
    return { ...main, cat: 'sports', beat: 'sports', heat: outlets, move, score, others: plain.filter((x) => !seen.has(x.outlet) && seen.add(x.outlet)).slice(0, 2) };
  }).filter((x) => !told.some((t) => [...marks(x.title)].filter((w) => t.has(w)).length >= 3)).sort((a, b) => b.score - a.score).slice(0, max);
}
// Big enough that people will bring it up at work.
export const bigSports = (g) => (g.heat || 0) >= 4 || ((g.heat || 0) >= 3 && Boolean(g.move || MOVE.test(g.title)));

// The stories that must be told: the biggest one in the country, then the next biggest, wherever the teams are from.
export const isNflRace = (t) => /\b(?:nfl|week 1[5-8]|afc|nfc)\b/i.test(t) && /\b(?:playoffs?|clinch\w*|seeds?|seeding|wild[- ]card)\b/i.test(t);
export const starSports = (pool) => {
  // The NFL race has a story of its own, so it never uses up one of these.
  const big = pool.filter((g) => g.heat && bigSports(g) && !SOCCER.test(`${g.title} ${g.outlet || ''}`) && !isNflRace(g.title)).sort((a, b) => b.score - a.score);
  const national = big.find((g) => !LOCAL_TEAM.test(g.title)), first = big[0];
  return [...new Set([national, first, big[1]].filter(Boolean))].slice(0, 2);
};

const RACE = /\b(?:playoff (?:picture|race|scenarios?|bracket|berth|spot)|clinch\w*|wild[- ]card|no\. ?1 seed|seeding|win and in|eliminated|division title|super bowl)\b/i;
export function nflFacts(w) {
  const side = (t) => `the ${t.name}${t.record ? ` (${t.record})` : ''}`;
  const done = w.games.filter((g) => g.state === 'post' && g.home.score !== g.away.score).map((g) => { const [a, b] = g.home.score > g.away.score ? [g.home, g.away] : [g.away, g.home]; return `${g.day}: ${side(a)} beat ${side(b)} ${a.score} to ${b.score}.`; });
  const next = w.games.filter((g) => g.state === 'pre').map((g) => `${g.day} at ${g.time} Houston time: ${side(g.away)} at ${side(g.home)}${g.note ? `, ${g.note}` : ''}.`);
  return `${w.playoffs ? 'NFL playoffs' : `NFL Week ${w.week}`}. ${done.length ? `Results so far this week: ${done.join(' ')}` : ''} ${next.length ? `Still to play: ${next.join(' ')}` : ''}`.trim();
}
// December to the Super Bowl: one piece on the race, whenever something about it has changed.
export async function nflRace(items, { told = [], now = Date.now() } = {}) {
  const [m, d] = part(now, { month: 'numeric', day: 'numeric' }).split('/').map(Number);
  if (!(m === 12 || m === 1 || (m === 2 && d <= 14))) return null;
  const w = await nflWeek();
  if (!w?.games.length) return null;
  const last = w.games.filter((g) => g.state === 'post').sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
  const stage = w.playoffs ? 'NFL playoffs' : `NFL playoff race, Week ${w.week}`;
  const headline = last ? `${stage}: where it stands after ${last.day}’s games` : `${stage}: who’s in and what’s at stake`;
  if (told.includes(headline)) return null;
  const about = items.filter((x) => /\bnfl\b|\bafc\b|\bnfc\b|week 1[5-8]/i.test(`${x.title} ${x.summary || ''}`) && RACE.test(x.title) && !/\b(?:odds|bets?|fantasy|college|cfp|nba)\b/i.test(x.title)).slice(0, 7);
  const texts = (await Promise.all(about.map(async (x) => ({ x, text: (await articleFor(x.link, 4000).catch(() => null))?.text || '' })))).filter((t) => words(t.text) > 120).slice(0, 3);
  if (!texts.length && !last) return null;
  const facts = nflFacts(w);
  return { special: 'nfl', sectionKey: 'sports', cat: 'sports', headline, outlet: 'ESPN', link: `https://www.espn.com/nfl/#race-${w.playoffs ? 'post' : w.week}-${last?.id || 'open'}`,
    gist: last ? `Results are in from ${last.day}, and the playoff picture has moved.` : `${stage}, with the games that decide it still to come.`, material: `[ESPN schedule and scores] ${facts}\n\n${texts.map((t) => `[${t.x.outlet}] ${t.text.slice(0, 2600)}`).join('\n\n')}`,
    sources: texts.length ? texts.map((t) => ({ name: t.x.outlet, url: t.x.link })) : [{ name: 'ESPN', url: 'https://www.espn.com/nfl/' }],
    brief: `This is the NFL playoff race, explained to a fan who hasn't had time to keep up. ${last ? 'Start with the result that changed the most.' : 'Start with what is still up for grabs.'} Then the one or two games this week that matter most, who plays, when in Houston time, and what each team gets by winning. Say where the Texans stand if the reporting says. Use records and clinching claims exactly as the reporting has them. Never go through every team.` };
}
