// Shared tools for the recorded show: fact and tone guards, the story lineup,
// and recording with the free Fish voices (Maya = Laura, Theo = Adrian). The
// conversation itself is written in showrunner.js.
import { readFile } from 'node:fs/promises';
import { chatJSON, speakAs, TEXT_MODEL } from './ai.js';
import { saveFile } from './store.js';
import { hash, mapLimit } from './util.js';
import { bigSports, starSports } from './specials.js';
import { joinMp3, mp3Info, mp3Frames } from './mp3.js';

// Stories where only calm, plain reading fits: no reactions or banter at all.
// Health, loss and legal harm: a light reaction or an upbeat frame is never right.
export const SOMBER = /\b(?:miscarr\w*|abortion\w*|pregnan\w*|stillb\w*|cancer|infect\w*|hospitals?|illness\w*|patients?|dementia|addict\w*|homeless\w*|evict\w*|layoffs?|survivors?|sex offender|sexual\w*|missing|starv\w*|refugees?|strikes)\b/i;
export const UPBEAT = /\b(?:good news|great news|happy to report|fun|exciting|awesome|wild|crazy|turned out okay|drama|juicy|really going through it)\b/i;
export const CROWD = /\b(?:you all|y[’']?all|everyone|everybody|folks|listeners|hope you guys)\b/i;
const ACRONYMS = new Set('AI CEO CFO CTO COO TV US UK EU UN GOP NFL NBA MLB NHL UT NASA FBI ATM PM AM'.split(' '));
export const TRAGIC = /\b(?:behead\w*|abduct\w*|kidnap\w*|massacre\w*|genocide|slaughter\w*|tortur\w*|executions?|hostages?|killed|kills?|killing|dead|deaths?|died|dies|murder\w*|shoot\w*|shot|stabb\w*|crash\w*|victims?|abuse\w*|assault\w*|rape\w*|disaster\w*|wars?|bomb\w*|terror\w*|hostages?|fires?|flood\w*|injur\w*|funeral|suicide|overdose\w*|missing child|kidnap\w*)\b/i;

// ---- writing ---------------------------------------------------------------
const words = (t) => String(t || '').trim().split(/\s+/).filter(Boolean).length;
const numbers = (t) => (String(t).match(/\d[\d,.]*\d|\d/g) || []).map((n) => n.replace(/[,.]+$/, '').replace(/,/g, ''));
const SAFE_NAMES = new Set('United States Washington House Senate Congress Representatives President Representative Senator Department I Maya Theo Nikki Houston Houstonians Texas Texans America American Americans US U.S. Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December Christmas Hanukkah New Year So And But Now Plus Also Okay Well Yes No Here There That This It Its It’s The A An If When While Meanwhile Still Then Next First And Oh Hey Wow Good Morning Evening'.split(' '));

// Every number and every proper name in the line must appear in the sources.
// Returns the first problem found, or '' when the line is grounded.
export function ungrounded(line, sources) {
  const src = String(sources).replace(/,/g, '');
  const badNum = numbers(line).find((n) => !src.includes(n));
  if (badNum) return 'number ' + badNum;
  const lower = src.toLowerCase();
  const names = String(line).split(/(?<=[.!?:;—–-])\s+|,\s+/).flatMap((part) =>
    part.split(/\s+/).slice(1).flatMap((w) => w.split(/[-–\/]/)).map((w) => w.replace(/^[“"‘'(*]+|[”"’'),.;:!?*]+$/g, '').replace(/[’']s$/, '')))
    .filter((w) => /^[A-Z][a-zA-Z.’'-]+$/.test(w) && !ACRONYMS.has(w) && !SAFE_NAMES.has(w) && !SAFE_NAMES.has(w.replace(/[’'].*$/, '')));
  const missing = names.find((w) => !lower.includes(w.toLowerCase().replace(/[’']/g, '’')) && !lower.includes(w.toLowerCase().replace(/[’']/g, "'")));
  return missing ? 'name ' + missing : '';
}
export const grounded = (line, sources) => !ungrounded(line, sources);

// Split on real sentence ends, not on "Gov." or "U.S.".
export const sentences = (t) => String(t).replace(/\s+/g, ' ').trim()
  .split(/(?<=[.!?]["”’]?)(?<!\b(?:Gov|Sen|Rep|Dr|Mr|Mrs|Ms|St|Jr|Sr|vs|No|Lt|Gen|Col|Capt|Inc|Co|[A-Z])\.)\s+(?=["“‘]?[A-Z0-9])/).filter(Boolean);
// Keep whole sentences up to a word limit, and drop a later sentence that isn't
// backed by the source instead of losing the whole story.
export function tidy(script, sources, max) {
  const out = [];
  let removed = 0;
  for (const [i, line] of sentences(script).entries()) {
    if (i && ungrounded(line, sources)) { removed++; continue; }
    if (out.length && words([...out, line].join(' ')) > max) break;
    out.push(line);
  }
  return removed > 2 ? script : out.join(' ');
}

// ---- lineup -----------------------------------------------------------------
// One tiny call orders the candidates for Nikki and drops stale or niche picks.
// Returns the candidates in the new order; on any failure, the original order.
const COMMON = new Set('houston texas trump president christmas with from after before over into first year week says will this that their what when could more down break news report'.split(' '));
const plain = (t) => new Set(String(t).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !COMMON.has(w)).map((w) => w.replace(/s$/, '')));
const LOCAL = /\b(?:houston\w*|texas|texans?|harris county|fort bend|galveston|montgomery county|sugar land|pearland|the woodlands|tomball|baytown|conroe|austin|dallas|san antonio|hisd|ercot|centerpoint|astros|rockets)\b/i;
// Around here, whatever the outlet filed it under. Case matters: "spring" is not Spring.
const HERE = /\b(?:Houston(?!\s+(?:Rockets|Texans|Astros))\w*|HFD|HPD|HISD|Harris County|Fort Bend|Galveston|Montgomery County|Atascocita|Greenspoint|Acres Homes|Katy|Sugar Land|Pearland|Pasadena|The Woodlands|Tomball|Cypress|Humble|Kingwood|Baytown|Conroe|Missouri City|Buffalo Bayou|Third Ward|Montrose)\b/;
// Trade-press items only the industry cares about.
const NICHE = /\b(?:box office|international sales|boards? (?:sales|international|thriller|drama)|sales agent|(?:acquires?|lands?|nabs?|picks up) (?:\w+ )?rights|distribution (?:deal|rights)|executive produced|now shooting|body horror|joins? (?:the )?cast|festival (?:unveils|sets|lineup|slate)|documentary competition|markets wrap|first look)\b|\(exclusive\)|\. And, |\bnewsletter\b|^a timeline\b|horoscopes?|zodiac|square-foot|\btranscript\b|power outages —|\bbrokers\b|celebrates \d+ years|prediction came true|^op-ed|^(?:houston )?weather:|\bweather: |recap\b|price i[’']d|stocks? to (?:buy|sell|watch)|should you buy|buy the dip/i;
const SPORTY = /\b(?:warriors|wizards|lakers|celtics|knicks|clippers|nuggets|thunder|timberwolves|packers|steelers|patriots|ravens|chiefs|(?:rose|cotton bowl|orange bowl) parade|touchdown|head coach|\d-game (?:slide|streak|skid)|nfl|nba|mlb|ncaa|cowboys|texans (?:win|lose|beat|fall|host|face|vs)|rockets|astros|spurs|mavericks|longhorns|aggies|(?:alamo|cotton|rose|sugar|orange|peach|fiesta|texas) bowl|bowl game|quarterback|touchdowns?|playoffs?|wild-card)\b/i;
const NOT_LIGHT = /\b(?:controvers\w*|boycott\w*|backlash|lawsuits?|sues?|dies|dead|death|heartbreak\w*|fires?|killed|shooting|crash\w*|grief|trans|rowling|ex-(?:wife|husband|girlfriend|boyfriend)|divorce\w*|grisly|gory|nude|naked|rape|sexual\w*|remembers?|tribute|funeral|accus\w*|assault\w*|alleg\w*|affair|scandal\w*|nastiness)\b/i;
export const nameWords = (t) => new Set((String(t).match(/\b[A-Z][A-Za-z0-9]{3,}/g) || []).map((w) => w.toLowerCase()).filter((w) => !COMMON.has(w) && !/^(?:world|worlds|year|years|eve|next|global|first|last|week|america|americas?|national|state|states|news|report|reports|day|days|happy|holiday|holidays|january|20\d\d)$/.test(w)));
// Same event twice (two Starship launches) or a live blog that will be out of date by air time.
export function settleLineup(list) {
  const kept = [];
  for (const g of list) {
    if (/\blive (?:updates?|blog|coverage)\b/i.test(g.title) || NICHE.test(g.title)) continue;
    const n = nameWords(g.title);
    if (kept.some((k) => [...nameWords(k.title)].filter((w) => n.has(w)).length >= 2)) continue;
    const p = plain(g.title);
    if (kept.some((k) => [...plain(k.title)].filter((w) => p.has(w)).length >= 3)) continue;
    kept.push(g);
  }
  // Open with real news, not a poll or a trailer.
  const lead = kept.findIndex((g) => !['sports', 'culture', 'good', 'science'].includes(g.cat));
  if (lead > 0) kept.unshift(...kept.splice(lead, 1));
  return kept;
}

const WORKY = /\b(?:AI|A\.I\.|artificial intelligence|Copilot|ChatGPT|OpenAI|Claude|Anthropic|Gemini|agents?|models?|software|security|cyber\w*|hack\w*|breach\w*|outage|cloud|Microsoft|data|IT|automation)\b/i;
// Looks back, lists and advice are never the day's big news.
export const ROUNDUP = /\byear in\b|\byear ahead\b|\bwhat to (?:expect|watch)\b|\b(?:can|to) expect in 20\d\d\b|\bissues likely\b|\blooking ahead\b|\b(?:look(?:ing)? back|roundup|round-up|recap|review|guide|tips|here[’']s how|how to|what to know|explained|quiz|photos?)\b|^\W*20\d\d\s*:|^\W*(?:the )?\d+ /i;
const HEALTHY = /\b(?:nutrition\w*|dietitians?|breakfast|protein|vitamins?|cholesterol|blood pressure|dementia|gut health|sleep(?:ing)?|naps?|exercise|wellness|longevity|hydration|electrolytes?)\b/i;
// Essays about the year to come. There are dozens every January and none of them is news.
export const AHEAD = /\bwhat to (?:watch|expect|know)\b.{0,20}\bin 20\d\d\b|\b(?:year ahead|hinge year|in the year to come|20\d\d will be|(?:predictions?|outlook|resolutions?) for 20\d\d|what 20\d\d (?:holds|will bring))\b/i;
const GRIM = /\b(?:shoot\w*|shot|cop|killed by|stabb\w*|murder\w*|robber\w*)\b/i;
// The news event most outlets are on. Sports has its own table, so its names don't count here,
// and Cuba and Cuban are one subject. It has to be something the editor kept.
export function dayTopic(pool, kept = () => true) {
  const seen = {};
  for (const g of pool) if (g.cat !== 'sports' && g.section !== 'sports') for (const w of nameWords(g.title)) (seen[w] ||= new Set()).add(g);
  for (const w of Object.keys(seen)) if (seen[w + 'n']) { for (const g of seen[w + 'n']) seen[w].add(g); delete seen[w + 'n']; }
  const [topic, about] = Object.entries(seen).filter(([, l]) => [...l].some((g) => kept(g) && !GRIM.test(g.title) && !['sports', 'light'].includes(g.section))).sort((a, b) => b[1].size - a[1].size)[0] || [];
  return { topic, times: about?.size || 0 };
}
// Words nobody wants read out in the car.
export const CRASS = /\b(?:retard\w*|f[u*]+c?k\w*|sh[i*]+t\w*|bitch\w*|nudes?|naked|orgy|porn\w*|married his daughter)\b/i;
export async function rankLineup(req, pool, { pm = false, want = 14, likes = [], dislikes = [], aired = [] } = {}) {
  pool = pool.filter((g) => !CRASS.test(g.title) && !/\bmarket (?:outlook|size|share|report|research|forecast|analysis)\b|\bCAGR\b|\bfuture scope\b|\bpricing 20\d\d\b|\bplans compared\b|\bis it free\?/i.test(g.title) && !/^\W*(?:the )?\d+ (?:of the )?(?:most anticipated|best|worst|biggest)\b|^\W*the (?:worst|best) .*\b20\d\d\b/i.test(g.title));
  if (pool.length <= want) return { list: pool, report: { skipped: 'small pool' } };
  const ids = pool.map((g, i) => 'c' + i);
  const items = pool.map((g, i) => ({ id: ids[i], title: g.title, outlet: g.outlet, section: g.cat,
    ...(g.life ? { magazine: true } : {}),
    hoursOld: Math.round((Date.now() - Date.parse(g.published)) / 36e5), about: String(g.summary || '').slice(0, 160), ...(g.heat ? { outletsCoveringIt: g.heat } : {}) }));
  const user = `Choose and order ${want} stories for today's ${pm ? 'drive-home' : 'morning'} show from these candidates:
${JSON.stringify(items)}

The listener: someone who works in AI operations, lives in Houston and follows the Texas Longhorns closely.
Order by what she would most want to hear first:
1. Big stories everyone will be talking about today, national or world.
2. Houston and Texas news that affects daily life (at least two if available).
3. Texas Longhorns news when there is any.
4. Tech, AI, business and media that touch her work or wallet (at least one).
5. Lighter stories people will actually talk about: movies, TV, music, food, books, good news, a curious science find (at least four).
Drop: horoscopes, local business news from other cities, stale items (previews of events that already happened, old schedules, a season's "Week 1" late in the year), niche foreign legal or trade-industry stories, opinion essays, photo galleries, listicles, sponsored content. Also drop celebrity grief and gossip, and film-industry business news (box office tallies, sales deals, festival acquisitions, casting). For a big event choose the straight news report of what happened, not a timeline, reaction or analysis piece. For sports, the biggest story in the country comes first whoever it is about (a star traded, a title, a coach fired, a season-ending injury; outletsCoveringIt shows how big it is), then Houston and Texas teams. Skip routine out-of-town games and foreign soccer. Keep culture-war arguments out of the light section. Never pick two stories about the same event, bill, company or topic: one weather story at most. At most three sports stories, and no more than three war or crime stories. A huge number, a household name or something people will bring up at work is a big story, not a niche one.
${likes.length ? 'Stories she liked recently: ' + JSON.stringify(likes) + '. Lean toward similar topics.' : ''}
${dislikes.length ? 'Stories she disliked recently: ' + JSON.stringify(dislikes) + '. Lean away from similar topics.' : ''}
${aired.length ? 'Told on this week\'s shows: ' + JSON.stringify(aired) + '. If a candidate is a real development in one of these (a decision, a result, an arrest, a number), rank it higher, because she already knows the beginning. If it only repeats what was told, drop it.' : ''}
Also name up to three "work" stories, best first: the AI or tech candidates most useful to someone who keeps AI tools running for other people at a company. Think outages, security holes, new features or models people will ask about, rules, costs, or how teams are using it. Not stock moves, funding or gossip. Use an empty list if there are none.
Name the "lead": the one story to tell in depth at the top of the show. The most important hard news of the day, an event or decision with real consequences that people will still be talking about tomorrow. Never a roundup, a look back at the year, an opinion or how-to piece, culture, sports, or a single local crime or accident.
Give each a section: "big" (national and world news), "houston" (about Houston or Texas itself, whatever the outlet), "money" (tech, AI, business, money), "sports", "life" (Living Well: health, food, sleep, the home, nature, curious science), or "light" (movies, TV, music, books, good news). A story about a place in the Houston area is always "houston". Return all ${want}: about 7 big, 6 houston, 6 money, 3 sports, 4 life and 5 light. "life" is where the magazine stories go: pick ones with a real finding or a useful idea behind them, from different outlets, never a product pick, a diet or a celebrity routine; a magazine headline that sounds like a list is fine if the idea is good. Spread the whole show across outlets: no more than two stories from any one of them. For "light" choose things two friends would argue about over lunch, not gadget deals or product reviews. At most two shootings, crashes or fires in total. Only skip a candidate if it breaks a rule above.
Return {"order": [{"id": "candidate id", "section": "big"}, ... best first, exactly ${want} if possible], "lead": "candidate id", "work": ["candidate id", ...], "dropped": [{"id": "...", "why": "a few words"}]}`;
  const out = await chatJSON(req, { system: 'You are the news editor for a personal two-host radio show. You only choose and order; you never write stories. Return JSON only.',
    user, temperature: 0.2, maxTokens: 4000, purpose: 'show-lineup' });
  // The outlet's own name (FOX 26 Houston, Houston Chronicle) doesn't make a story local.
  const place = (g) => /\b(?:(?:Collin|Dallas|Tarrant|Denton|Travis|Bexar|El Paso|Hidalgo|Lubbock) County|HD \d+|House District \d+|California|Rose (?:Parade|Bowl)|Los Angeles)\b/.test(`${g.title} ${g.summary || ''}`) ? '' : `${g.title} ${g.summary || ''}`.replaceAll(g.outlet || '\u0000', ' ').replace(/\b(?:FOX 26|ABC13|KHOU(?: 11)?|KPRC(?: 2)?|Click2|CW39)\s*Houston\b|\bHouston (?:Chronicle|Public Media|Press)\b/gi, ' ');
  const chosen = (out.order || []).map((x) => (typeof x === 'string' ? { id: x } : x)).filter((x) => ids.includes(x?.id));
  for (const x of chosen) if (['big', 'houston', 'money', 'sports', 'light', 'life'].includes(x.section)) {
    const g = pool[ids.indexOf(x.id)];
    // A Houston station covering national news is still national news.
    g.section = g.cat === 'sports' || SPORTY.test(g.title) ? 'sports' : x.section === 'houston' && !LOCAL.test(place(g)) && !HERE.test(place(g)) ? (/\b(?:stock|futures|market|dollar|prices?)\b/i.test(g.title) ? 'money' : 'big') : x.section === 'big' && HERE.test(g.title) ? 'houston' : x.section;
  }
  const order = [...new Set(chosen.map((x) => x.id))];
  if (order.length < Math.min(10, pool.length * 0.6)) throw Error('Lineup came back too short');
  // "Didn't fit" is not a reason to lose a story when the show needs one more.
  const bad = (out.dropped || []).filter((d) => GRIM.test(pool[ids.indexOf(d.id)]?.title || '') || !/balance|not required|outside|limit|quota|section|space/i.test(d.why || ''));
  const dropped = new Set([...bad.map((d) => d.id), ...ids.filter((id, i) => (pool[i].section === 'light' || ['culture', 'good'].includes(pool[i].cat)) && !pool[i].life && NOT_LIGHT.test(pool[i].title))]);
  // Breaking alerts always stay; the rest of the pool follows as spares.
  const breaking = pool.filter((g) => /\b(breaking|evacuation|shelter in place|flash flood warning)\b/i.test(g.title));
  const weather = /\b(?:weather|\w*storms?|tornado\w*|hail|snow\w*|forecast|temperatures?|cold front|freez\w*|heat index|rain)\b/i;
  let ranked = [...breaking, ...order.filter((id) => !(NOT_LIGHT.test(pool[ids.indexOf(id)].title) && dropped.has(id))).map((id) => pool[ids.indexOf(id)]).filter((g) => !breaking.includes(g)),
    ...pool.filter((g, i) => !order.includes(ids[i]) && !dropped.has(ids[i]) && !breaking.includes(g))];
  // One weather story per show; the drive segment already has the forecast.
  const wet = ranked.filter((g) => weather.test(g.title));
  const keepWeather = wet.find((g) => g.cat === 'houston') || wet[0];
  ranked = ranked.filter((g) => !wet.includes(g) || g === keepWeather || breaking.includes(g));
  ranked = settleLineup(ranked).filter((g) => !/^(?:TMZ|Page Six|Daily Mail|The Sun|Us Weekly)/i.test(g.outlet || ''));
  // A Houston station's story about Hawaii isn't Houston news, whether or not the editor chose it.
  for (const g of ranked) if ((g.section || g.cat) === 'houston' && !HERE.test(place(g)) && !LOCAL.test(place(g))) g.section = 'big';
  for (const g of ranked) if (g.section !== 'light' && g.section !== 'money' && SPORTY.test(g.title)) g.section = 'sports';
  // Around Houston always has something in it: real local news the editor skipped fills the gap.
  const local = (g) => (HERE.test(place(g)) || LOCAL.test(place(g))) && !SPORTY.test(g.title) && g.cat !== 'sports';
  const have = ranked.slice(0, want + 4).filter((g) => (g.section || g.cat) === 'houston').length;
  if (have < 4) {
    const more = pool.filter((g) => local(g) && HERE.test(place(g)) && !ranked.slice(0, want + 4).includes(g) && !GRIM.test(g.title) && !/\b(?:killed|gunfire|injured|crash\w*|arrested|dies|dead)\b/i.test(g.title) && !NICHE.test(g.title)).slice(0, 5 - have);
    for (const g of more) g.section = 'houston';
    ranked = ranked.filter((g) => !more.includes(g)); ranked.splice(8, 0, ...more);
  }
  // Breakfast advice isn't business news, whichever outlet ran it.
  for (const g of ranked) if (!['houston', 'sports'].includes(g.section) && HEALTHY.test(g.title) && !g.work) g.section = 'life';
  // Houston's own forecast, from a Houston station, is Houston news.
  for (const g of ranked) if (g.cat === 'houston' && weather.test(g.title) && !/\b(?:California|Florida|Dallas|Austin|Midwest|Northeast|nationwide|U\.S\.)\b/.test(g.title)) g.section = 'houston';
  ranked = ranked.filter((g) => !AHEAD.test(g.title));
  // Living Well: magazine stories land there, one outlet at a time, early enough to be read in full.
  for (const g of ranked) if (g.life && g.section !== 'houston' && g.section !== 'big') g.section = 'life';
  const shelf = [], seenOutlet = new Set();
  for (const g of [...ranked, ...pool.filter((x) => x.life && !ranked.includes(x) && !dropped.has(ids[pool.indexOf(x)]))]) if ((g.section === 'life' || g.life) && !['houston', 'big'].includes(g.section) && !seenOutlet.has(g.outlet) && shelf.length < 5) { g.section = 'life'; seenOutlet.add(g.outlet); shelf.push(g); }
  ranked = ranked.filter((g) => g.section !== 'life');
  // The Lighter Side keeps its place too: up to four to choose from, near the top.
  const fun = [...ranked, ...pool.filter((g) => !ranked.includes(g) && !dropped.has(ids[pool.indexOf(g)]))].filter((g) => (g.section || g.cat) === 'light' || (!g.section && g.cat === 'culture' && !g.life)).filter((g) => !NOT_LIGHT.test(g.title) && !NICHE.test(g.title) && !CRASS.test(g.title) && !/\b(?:horoscope|top 10|best \w+ of 20\d\d|what to (?:watch|stream))\b/i.test(g.title)).slice(0, 4);
  fun.forEach((g) => { g.section = 'light'; });
  ranked = ranked.filter((g) => !fun.includes(g));
  const mixed = []; for (let i = 0; i < 5; i++) for (const l of [shelf, fun]) if (l[i]) mixed.push(l[i]);
  ranked.splice(7, 0, ...mixed);
  // No outlet gets more than two stories near the top; the rest wait at the back.
  const used = {};
  const extra = ranked.filter((g) => { const o = String(g.outlet || '').split(' · ')[0]; used[o] = (used[o] || 0) + 1; return used[o] > 2 && g.cat !== 'sports' && !breaking.includes(g); });
  ranked = [...ranked.filter((g) => !extra.includes(g)), ...extra];
  // A preview of a game that has already been played is old news.
  ranked = ranked.filter((g) => !((g.section || g.cat) === 'sports' && /\b(?:prepares?|gets? ready|previews?|set to|ahead of)\b/i.test(g.title) && Date.now() - Date.parse(g.published) > 5 * 36e5));
  // Out-of-town sports only when it's big; the scoreboard covers the rest.
  const mine = /\b(?:houston|texas|texans|rockets|astros|dynamo|cowboys|spurs|mavericks|rangers|longhorns|aggies|cougars|nfl|college football|playoffs?|super bowl)\b/i;
  const away = ranked.filter((g) => (g.section || g.cat) === 'sports' && !bigSports(g) && !mine.test(g.title + ' ' + (g.summary || '').slice(0, 200)));
  ranked = ranked.filter((g) => !away.includes(g));
  // The biggest sports story of the day is never left out.
  // Two of them, so a Longhorns win can't push out the trade everyone is talking about.
  const stars = starSports(pool);
  stars.forEach((g) => { g.section = 'sports'; g.star = true; });
  ranked = ranked.filter((g) => !stars.includes(g)); ranked.splice(5, 0, ...stars);
  // The one about her kind of work always gets in, early enough to be read in full.
  // Three candidates, because some articles can't be opened; the first readable one is used.
  const work = [out.work].flat().map((id) => pool[ids.indexOf(id)]).filter((g) => g && ['tech', 'money', 'top'].includes(g.cat) && !NICHE.test(g.title) && WORKY.test(`${g.title} ${g.summary || ''}`) && !ROUNDUP.test(g.title)).slice(0, 3);
  work.forEach((g, i) => { g.section = 'money'; g.work = i + 1; });
  ranked = ranked.filter((g) => !work.includes(g)); ranked.splice(3, 0, ...work);
  // When most outlets are on one story, it leads, told by its plainest report.
  let { topic, times } = dayTopic(pool, (g) => ranked.includes(g));
  // On a day without one runaway subject, the editor's choice leads.
  const lead = pool[ids.indexOf(out.lead)];
  const leads = lead && ranked.includes(lead) && !ROUNDUP.test(lead.title) && !GRIM.test(lead.title) && lead.cat !== 'sports' && ['big', 'houston', 'money'].includes(lead.section) ? lead : null;
  // Nor when the busiest word turns out to have no story behind it that she'd get to hear.
  const told = ranked.some((g) => g.cat !== 'sports' && !['sports', 'light', 'life'].includes(g.section) && (nameWords(g.title).has(topic) || nameWords(g.title).has(topic + 'n')) && !GRIM.test(g.title) && !NICHE.test(g.title) && !ROUNDUP.test(g.title));
  if (!told) times = 0;
  if (times < 4 && leads) {
    const hits = (w) => pool.filter((g) => g.cat !== 'sports' && nameWords(g.title).has(w)).length;
    topic = [...nameWords(lead.title)].sort((a, b) => hits(b) - hits(a))[0] || '';
  }
  let deep = null;
  if (topic && (times >= 4 || leads)) {
    const about = (list) => list.filter((g) => (nameWords(g.title).has(topic) || nameWords(g.title).has(topic + 'n')) && !GRIM.test(g.title) && !['sports', 'light', 'life'].includes(g.section) && g.cat !== 'sports' && !NICHE.test(g.title));
    const on = about(ranked);
    const main = (times < 4 && leads) || on.find((g) => !ROUNDUP.test(g.title) && !/^(?:what|why|how|who|analysis|opinion)\b|\?$/i.test(g.title)) || on[0];
    if (main) {
      // It becomes the Big Story, built from up to four outlets, and isn't repeated anywhere else.
      const named = new RegExp(`\\b${topic.replace(/[^a-z0-9]/gi, '')}`, 'i');
      const same = pool.filter((g) => g !== main && (nameWords(g.title).has(topic) || named.test(g.title)) && !NICHE.test(g.title));
      // Cuban, Castro's grandson: still the Big Story, so not told a second time further down.
      const echo = (g) => g !== main && g.cat !== 'sports' && named.test(`${g.title} ${g.summary || ''}`);
      const outlets = new Set([main.outlet]);
      deep = { topic, also: same.filter((g) => !outlets.has(g.outlet) && outlets.add(g.outlet)).slice(0, 3) };
      ranked = [{ ...main, section: 'deep', also: deep.also }, ...ranked.filter((g) => g !== main && !same.includes(g) && (g.work || !echo(g)))];
    }
  }
  return { list: ranked, report: { model: TEXT_MODEL, sports: pool.filter((g) => g.heat).slice(0, 8).map((g) => `${g.star ? '* ' : ''}${g.heat} ${Math.round(g.score)} ${g.outlet}: ${g.title}`), topic: deep?.topic, work: work.map((g) => g.title), ranked: order.length, dropped: (out.dropped || []).slice(0, 12).map((d) => ({ title: pool[ids.indexOf(d.id)]?.title, why: String(d.why || '').slice(0, 60) })) } };
}

// A clean version of the publisher excerpt for stories the writer couldn't redo:
// the outlet once, the headline once, then whole sentences up to about 90 words.
export function cleanFallback(s) {
  const outlet = s.sources?.[0]?.name || 'One outlet';
  const head = String(s.headline || '').replace(/([^.!?])$/, '$1.');
  const lines = [s.gist, ...String(s.full || '').split(/\n+/)].map((x) => String(x || '').trim()).filter(Boolean);
  const k = (t) => new Set(String(t).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3));
  const hk = k(head);
  const echoes = (t) => { const tk = k(t); const n = [...tk].filter((w) => hk.has(w)).length; return n >= 3 && n / Math.max(1, Math.min(tk.size, hk.size)) > 0.6; };
  const body = [];
  for (const line of lines) {
    if (echoes(line) || body.includes(line)) continue;
    if (words([head, ...body, line].join(' ')) > 95 && body.length) break;
    body.push(line);
  }
  return `${outlet} reports: ${head} ${body.join(' ')}`.trim();
}

// ---- recording -------------------------------------------------------------
async function sting(name, info) {
  const rate = [24000, 44100, 48000].includes(info?.rate) ? info.rate : 44100;
  const ch = info?.channels === 2 ? 2 : 1;
  const rates = rate === 24000 ? [64, 96, 128, 160] : [64, 96, 128, 160, 192, 256];
  const br = rates.reduce((a, c) => (Math.abs(c - (info?.kbps || 128)) < Math.abs(a - (info?.kbps || 128)) ? c : a));
  const file = (n) => readFile(new URL(`../assets/sound/${n}-${rate}-${ch}-${br}.mp3`, import.meta.url)).catch(() => null);
  // The section music is made for the format the voices record in; anything else gets the plain chime.
  return (await file(name)) || (['reveal', 'breath'].includes(name) ? null : file(['quick', 'poem'].includes(name) ? 'segment' : 'between'));
}

async function voiceOne(req, folder, seg) {
  const { buf, type, voice } = await speakAs(req, seg.host || 'maya', seg.script);
  const seconds = type === 'audio/mpeg' ? mp3Frames(buf).seconds : 0;
  if (!seconds || seconds < (words(seg.script) / 2.6) * 0.42) throw Error('Incomplete voice clip');
  const url = await saveFile(`${folder}/${seg.id}-${hash(seg.host + seg.script, 8)}.mp3`, buf, type);
  seg._buf = buf;
  return { url, type, bytes: buf.length, voice, seconds: Math.round(seconds) };
}

// A segment is one clip, or a list of turns recorded one by one and joined.
export const unrecorded = (segments) => segments.flatMap((s) => (s?.audio?.url || !s?.script?.trim() ? [] : s.turns?.length ? (s.turns.some((t) => !t.audio?.url) ? s.turns.filter((t) => !t.audio?.url) : [s]) : [s]));

async function assemble(folder, seg) {
  await Promise.all(seg.turns.map(async (t) => { t._buf ||= await fetchClip(t.audio.url); }));
  if (seg.turns.some((t) => !t._buf)) throw Error('A clip could not be read back');
  const { buf, seconds } = joinMp3(seg.turns.map((t) => ({ id: seg.id, buf: t._buf })));
  const url = await saveFile(`${folder}/${seg.id}-${hash(buf, 10)}.mp3`, buf, 'audio/mpeg');
  for (const t of seg.turns) delete t._buf;
  seg._buf = buf;
  seg.audio = { url, type: 'audio/mpeg', bytes: buf.length, voice: seg.turns[0].audio.voice, seconds: Math.round(seconds) };
}
async function fetchClip(url) {
  const r = await fetch(url).catch(() => null);
  return r?.ok ? Buffer.from(await r.arrayBuffer()) : null;
}

// Record in listening order until the deadline. What's left is picked up by the
// next pass: every finished clip is saved, so nothing is recorded twice.
export async function recordSegments(req, folder, segments, deadline) {
  const report = { voiced: 0, failed: 0, skipped: 0 };
  const clips = segments.flatMap((seg) => (seg?.audio?.url ? [] : seg?.turns?.length ? seg.turns.map((t, i) => { t.id = `${seg.id}-t${i}`; return t; }) : [seg]));
  await mapLimit(clips, 5, async (clip) => {
    if (!clip?.script?.trim() || clip.audio?.url) return;
    for (let attempt = 0; attempt < 2 && !clip.audio; attempt++) {
      if (Date.now() > deadline) { report.skipped++; return; }
      try { clip.audio = await voiceOne(req, folder, clip); delete clip.audioError; report.voiced++; }
      catch (e) {
        clip.audioError = e.message.slice(0, 200);
        if (e.code === 'FREE_VOICE_UNAVAILABLE') { report.failed++; return; }
        if (attempt) report.failed++;
      }
    }
  });
  await mapLimit(segments.filter((s) => s?.turns?.length && !s.audio?.url && s.turns.every((t) => t.audio?.url)), 4, async (seg) => {
    await assemble(folder, seg).catch((e) => { seg.audioError = e.message.slice(0, 200); });
  });
  return report;
}

export async function buildFullAudio(folder, order, { keep = false } = {}) {
  await mapLimit(order.filter((seg) => seg && !seg.sting && !seg._buf && seg.audio?.url), 6, async (seg) => {
    const buf = await fetchClip(seg.audio.url);
    if (buf) seg._buf = buf;
  });
  const fmt = (x) => { const i = mp3Info(x); return i ? `${i.rate}/${i.channels}` : '?'; };
  const counts = {};
  for (const seg of order) if (seg?._buf) counts[fmt(seg._buf)] = (counts[fmt(seg._buf)] || 0) + 1;
  const main = Object.entries(counts).sort((a, c) => c[1] - a[1])[0]?.[0];
  const info = order.map((x) => x?._buf).filter((x) => x && fmt(x) === main).map(mp3Info)[0];
  const clips = [];
  for (const seg of order) {
    if (!seg) continue;
    if (seg.sting) { const s = await sting(seg.sting, info); if (s) clips.push({ id: null, buf: s, cont: Boolean(seg.cont) }); continue; }
    if (seg._buf && fmt(seg._buf) === main) clips.push({ id: seg.cid === undefined ? seg.id : seg.cid, buf: seg._buf, cont: Boolean(seg.cont) });
  }
  if (!keep) for (const seg of order) if (seg) delete seg._buf;
  if (!clips.some((c) => c.id)) return null;
  const { buf, chapters, seconds } = joinMp3(clips);
  const url = await saveFile(`${folder}/full-${hash(buf, 10)}.mp3`, buf, 'audio/mpeg');
  return { url, seconds, chapters, bytes: buf.length, format: main };
}

const parts = (g) => (g?.parts || []).filter((p) => p.script?.trim());
export function speakingOrder(b) {
  return [b.intro, b.drive, b.weatherOnly, b.outro, ...b.stories, b.scoreboard, ...parts(b.spark), b.lightning, ...parts(b.mystery), ...parts(b.buzz)].filter((x) => x?.script?.trim());
}
