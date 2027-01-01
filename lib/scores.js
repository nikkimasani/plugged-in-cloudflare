import { fetchWithTimeout, TZ } from './util.js';

// Scores from ESPN's public scoreboards. Houston teams come first.
const LEAGUES = [
  { sport: 'football', league: 'nfl', label: 'NFL' },
  { sport: 'basketball', league: 'nba', label: 'NBA' },
  { sport: 'baseball', league: 'mlb', label: 'MLB' },
  { sport: 'hockey', league: 'nhl', label: 'NHL' },
  { sport: 'basketball', league: 'wnba', label: 'WNBA' },
  { sport: 'soccer', league: 'usa.1', label: 'MLS' },
  { sport: 'soccer', league: 'eng.1', label: 'EPL' },
  { sport: 'soccer', league: 'uefa.champions', label: 'UCL' },
  { sport: 'football', league: 'college-football', label: 'CFB', extra: '&groups=80&limit=300' },
  { sport: 'basketball', league: 'mens-college-basketball', label: 'NCAAM', extra: '&groups=50&limit=400' },
  { sport: 'basketball', league: 'womens-college-basketball', label: 'NCAAW', extra: '&groups=50&limit=400' },
];
const PRO_HOU = /^(Houston Texans|Houston Rockets|Houston Astros|Houston Dynamo|Houston Dash)/;
const COLLEGE_HOU = /^(Houston Cougars|Rice Owls|Texas Southern Tigers|Houston Christian Huskies)/;
// Texas teams get a step up after Houston (UT, A&M and the state's pro teams).
const TEXAS = /^(Texas Longhorns|Texas A&M Aggies|Texas Tech Red Raiders|TCU Horned Frogs|Baylor Bears|SMU Mustangs|North Texas Mean Green|UTSA Roadrunners|Dallas Cowboys|Dallas Mavericks|San Antonio Spurs|Texas Rangers|Dallas Stars|FC Dallas|Austin FC|Dallas Wings)/;
const BIG = /championship|final|playoff|bowl|semifinal|cup/i;
// Teams Nikki follows like home teams (treated the same as Houston everywhere).
const FAVORITES = /^Texas Longhorns/;
const isHouston = (t, l) => FAVORITES.test(t.team?.displayName || '') || (l.label.startsWith('NC') || l.label === 'CFB' ? COLLEGE_HOU : PRO_HOU).test(t.team?.displayName || '');
const ymd = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).replace(/-/g, '');

function shape(ev, l) {
  const c = ev.competitions?.[0]; if (!c?.competitors?.length) return null;
  const teams = c.competitors.map((t) => ({ abbr: t.team?.abbreviation, name: t.team?.shortDisplayName || t.team?.displayName, full: t.team?.displayName, score: t.score, home: t.homeAway === 'home', winner: Boolean(t.winner), hou: isHouston(t, l), rank: t.curatedRank?.current && t.curatedRank.current < 26 ? t.curatedRank.current : null }));
  const st = ev.status?.type || c.status?.type || {};
  return {
    id: ev.id, league: l.label, state: st.state, detail: st.shortDetail || st.detail || '', date: ev.date,
    teams: teams.sort((a, b) => Number(a.home) - Number(b.home)), houston: teams.some((t) => t.hou), texas: c.competitors.some((t) => TEXAS.test(t.team?.displayName || '')), big: BIG.test(c.notes?.[0]?.headline || ''),
    ranked: teams.some((t) => t.rank), headline: c.notes?.[0]?.headline || null,
  };
}

// One slow answer once cost her the Rose Bowl, so a failed request gets a second try.
export async function board(l, day, { wait = 1500 } = {}) {
  const ask = async () => {
    const r = await fetchWithTimeout(`https://site.api.espn.com/apis/site/v2/sports/${l.sport}/${l.league}/scoreboard?dates=${day}${l.extra || ''}`, {}, 9000);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r;
  };
  const r = await ask().catch(async (e) => {
    console.warn('[scores] trying again:', l.label, day, e.message);
    await new Promise((done) => setTimeout(done, wait));
    return ask();
  });
  return ((await r.json()).events || []).map((e) => shape(e, l)).filter(Boolean);
}

// days: 0 = today, -1 = yesterday (Houston time)
export async function scores({ days = [0, -1], now = Date.now() } = {}) {
  const dates = days.map((d) => ymd(new Date(now + d * 86400e3)));
  const all = (await Promise.all(LEAGUES.flatMap((l) => dates.map((d) => board(l, d).catch(() => []))))).flat();
  const seen = new Set();
  return all.filter((g) => !seen.has(g.id) && seen.add(g.id));
}

const PRO = ['NFL', 'NBA', 'MLB', 'NHL', 'WNBA', 'MLS', 'EPL', 'UCL'];

// What the ticker shows: Houston games, then live games, then ranked or pro finals.
export async function tickerScores() {
  const games = await scores();
  const pro = (g) => PRO.includes(g.league);
  const recent = (g) => Date.now() - Date.parse(g.date) < 30 * 3600e3 && Date.parse(g.date) - Date.now() < 18 * 3600e3;
  const score = (g) => (g.houston ? 0 : g.texas || g.big ? 5 : 10) + (g.state === 'in' ? 0 : g.state === 'post' ? 2 : 4) + (pro(g) || g.big ? 0 : g.ranked ? 1 : 6);
  return games.filter(recent).filter((g) => g.houston || g.texas || g.big || pro(g) || g.ranked).sort((a, b) => score(a) - score(b)).slice(0, 30);
}

// Results for the spoken scoreboard: Houston games from the last day (and
// today's Houston games), then notable finals around the leagues: every pro
// final plus college games with a ranked team, so the hosts can pick the big ones.
const asResult = (g) => ({ league: g.league, houston: g.houston, texas: g.texas || undefined, big: g.big || undefined, state: g.state === 'post' ? 'final' : 'upcoming', houstonTime: g.state === 'pre' ? new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(g.date)) : null, teams: g.teams.map((t) => ({ name: t.full, score: t.score, won: t.winner, rank: t.rank || undefined, houston: t.hou })), note: g.headline });
export async function houstonResults() {
  const games = await scores({ days: [-1, 0] });
  const fresh = (g) => Date.now() - Date.parse(g.date) < 30 * 3600e3;
  const hou = games.filter((g) => g.houston && (g.state === 'post' || g.state === 'in' || (g.state === 'pre' && Date.parse(g.date) - Date.now() < 20 * 3600e3)));
  const around = games.filter((g) => !g.houston && g.state === 'post' && fresh(g) && (PRO.includes(g.league) || g.ranked))
    .sort((a, b) => (PRO.includes(a.league) ? 0 : 1) - (PRO.includes(b.league) ? 0 : 1)).slice(0, 30);
  // Big games still to come today: championships, Texas teams, top-10 matchups.
  const top10 = (g) => g.teams.filter((t) => t.rank && t.rank <= 10).length >= 2;
  const coming = games.filter((g) => !g.houston && g.state !== 'post' && Date.parse(g.date) - Date.now() < 16 * 3600e3 && Date.now() - Date.parse(g.date) < 5 * 3600e3 && (g.big || g.texas || top10(g)))
    .sort((a, b) => Number(b.big) - Number(a.big) || Number(b.texas) - Number(a.texas)).slice(0, 8);
  // Texas finals always count as notable.
  const texFinals = games.filter((g) => !g.houston && g.texas && g.state === 'post' && fresh(g) && !around.includes(g));
  return [...hou, ...texFinals, ...around, ...coming].map((g) => ({ ...asResult(g), live: g.state === 'in' ? g.detail : undefined }));
}

const WATCH_TEAMS = [
  { key: 'hou', name: 'Houston Texans', leagues: ['NFL'] },
  { key: 'hou', name: 'Houston Rockets', leagues: ['NBA'] },
  { key: '251', name: 'Texas Longhorns', leagues: ['CFB', 'NCAAM', 'NCAAW'] },
];

async function nextMatch(team, league) {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const season = league.sport === 'football' ? year - Number(month < 2) : year + Number(month >= 7);
  const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${league.sport}/${league.league}/teams/${team.key}/schedule?season=${season}`, {
    signal: AbortSignal.timeout(7500),
  });
  if (!r.ok) return null;
  const events = ((await r.json()).events || []).map((event) => shape(event, league)).filter(Boolean);
  return events.filter((g) => g.state === 'pre' && Date.parse(g.date) > Date.now())
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0] || null;
}

export async function upcomingFavorites() {
  const favorites = await Promise.all(WATCH_TEAMS.map(async (team) => {
    const results = await Promise.all(LEAGUES.filter((l) => team.leagues.includes(l.label))
      .map((l) => nextMatch(team, l).catch(() => null)));
    const next = results.filter(Boolean).sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0];
    const opponent = next?.teams.find((t) => t.full !== team.name);
    return opponent ? { team: team.name, opponent: opponent.full, league: next.league, date: next.date } : null;
  }));
  return favorites.filter(Boolean);
}

// Longhorns game day: today's Texas Longhorns games in any sport we track
// (football, men's and women's basketball), with the opponent and score.
const UT = /^Texas Longhorns/;
export async function longhornsToday() {
  const games = await scores({ days: [0] });
  // Football schedules come by the week: keep only today's games (or one that's live).
  const day = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(d));
  const today = day(Date.now());
  return games.filter((g) => g.teams.some((t) => UT.test(t.full || '')) && (g.state === 'in' || day(g.date) === today)).map((g) => {
    const ut = g.teams.find((t) => UT.test(t.full || ''));
    const opp = g.teams.find((t) => t !== ut);
    return {
      league: g.league, sport: g.league === 'CFB' ? 'football' : g.league === 'NCAAW' ? "women's basketball" : "men's basketball",
      state: g.state, date: g.date, detail: g.detail, note: g.headline, big: g.big,
      time: new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(g.date)),
      home: ut.home, opponent: opp?.full || 'TBA', oppShort: opp?.name || opp?.full || 'TBA', utRank: ut.rank, oppRank: opp?.rank,
      utScore: ut.score, oppScore: opp?.score, won: g.state === 'post' ? ut.winner : null,
    };
  }).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

// This week in the NFL: results so far and what's still to play, with records and Houston times.
export async function nflWeek() {
  const r = await fetchWithTimeout('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard', {}, 8000);
  if (!r.ok) return null;
  const j = await r.json(), fmt = (d, o) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...o }).format(new Date(d));
  const games = (j.events || []).map((ev) => {
    const c = ev.competitions?.[0], team = (side) => { const t = c?.competitors?.find((x) => x.homeAway === side); return t && { name: t.team?.displayName, record: (t.records || []).find((x) => /overall|total/i.test(x.name || x.type || ''))?.summary || t.records?.[0]?.summary || '', score: Number(t.score), won: Boolean(t.winner) }; };
    return { id: ev.id, date: ev.date, state: ev.status?.type?.state || c?.status?.type?.state, away: team('away'), home: team('home'), day: fmt(ev.date, { weekday: 'long' }), time: fmt(ev.date, { hour: 'numeric', minute: '2-digit' }).replace(':00', ''), note: c?.notes?.[0]?.headline || '' };
  }).filter((g) => g.away?.name && g.home?.name);
  return { week: j.week?.number, playoffs: j.season?.type === 3, games };
}

// Texas games from the days asked for (0 today, -1 yesterday), said the way a person would.
export async function longhornsGames(days = [0], now = Date.now()) {
  const games = await scores({ days, now });
  const key = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(d));
  const names = new Map(days.map((n) => [key(now + n * 86400e3), n > 0 ? 'tomorrow' : n ? 'yesterday' : 'today']));
  return games.filter((g) => g.teams.some((t) => UT.test(t.full || '')) && names.has(key(g.date))).map((g) => {
    const ut = g.teams.find((t) => UT.test(t.full || '')), opp = g.teams.find((t) => t !== ut);
    return { id: g.id, when: names.get(key(g.date)), sport: g.league === 'CFB' ? 'football' : g.league === 'NCAAW' ? 'women’s basketball' : 'men’s basketball', state: g.state, date: g.date, note: g.headline,
      time: new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(g.date)), home: ut.home, opponent: opp?.full || 'an opponent to be named',
      utRank: ut.rank, oppRank: opp?.rank, utScore: ut.score, oppScore: opp?.score, won: g.state === 'post' ? ut.winner : null };
  // This morning's show leaves yesterday's unplayed or postponed games out.
  }).filter((g) => g.when === 'today' || g.state === 'post' || (g.when === 'tomorrow' && g.sport === 'football'));
}

// One planner line for game days, so the show leads sports with the Longhorns.
export function gameDayLine(games, { evening = false } = {}) {
  if (!games?.length) return '';
  const g = games[0];
  if (g.state === 'post') return `Longhorns game day: Texas ${g.won ? 'beat' : 'lost to'} ${g.opponent} ${g.utScore}-${g.oppScore} today (${g.sport}${g.note ? `, ${g.note}` : ''}). Lead sports with that result.`;
  if (g.state === 'in') return `Longhorns game day: Texas is playing ${g.opponent} right now (${g.sport}${g.note ? `, ${g.note}` : ''}). Lead sports with it.`;
  return `Longhorns game day: Texas ${g.home ? 'hosts' : 'visits'} ${g.opponent}${g.oppRank ? ` (No. ${g.oppRank})` : ''} at ${g.time} Houston time (${g.sport}${g.note ? `, ${g.note}` : ''}). ${evening ? 'Mention it is coming up tonight.' : 'Lead sports with a Longhorns preview story (matchup, stakes, what to watch) if any item covers it.'}`;
}
