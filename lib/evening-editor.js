const ORDER = ['top', 'politics', 'houston', 'money', 'tech', 'culture', 'sports'];
const SPORTS = /\b(?:Houston (?:Texans|Rockets|Astros)|Texas Longhorns|(?:Texans|Rockets|Astros|Longhorns) (?:win|lose|beat|face|fall|defeat|host|visit)|NFL|NBA|WNBA|NCAA|MLB|NHL|MLS|college football|playoffs?|touchdowns?)\b/i;

export function eveningCategory(item) {
  const category = item.cat;
  return category === 'sports' || SPORTS.test(item.title || item.headline || '') ? 'sports' : category;
}

export function eveningLineup(entries, count) {
  const groups = new Map(ORDER.map((category) => [category, []]));
  const rank = (entry) => Number(entry.importance) || 5;
  for (const entry of entries) groups.get(eveningCategory(entry))?.push(entry);
  for (const group of groups.values()) group.sort((a, b) => rank(b) - rank(a));
  const selected = ORDER.slice(0, -1).map((category) => groups.get(category).shift()).filter(Boolean);
  const sports = groups.get('sports')[0];
  const limit = Math.max(0, count - (sports && count >= 7 ? 1 : 0));
  const lineup = selected.length > limit ? selected.sort((a, b) => rank(b) - rank(a)).slice(0, limit) : selected;
  const fillers = ORDER.slice(0, -1).flatMap((category) => groups.get(category).slice(0, 1))
    .sort((a, b) => rank(b) - rank(a));
  lineup.push(...fillers.slice(0, Math.max(0, limit - lineup.length)));
  if (sports && lineup.length < count) lineup.push(sports);
  return lineup.sort((a, b) => ORDER.indexOf(eveningCategory(a)) - ORDER.indexOf(eveningCategory(b)) || rank(b) - rank(a));
}

export function eveningOpening(body = '') {
  const clean = String(body).trim().replace(/^(?:good (?:morning|afternoon|evening)|hey|hello|hi)(?:[,!]?\s+(?:nikki|houston))?\s*[.!?:,]+\s*/i, '');
  return `Good evening, Nikki. ${clean && !/\bgood morning\b/i.test(clean) ? clean : "You're plugged in for the drive home. Here's what's changed today."}`;
}

export function eveningSportsUpdate(results, stories, longhorns = []) {
  // Longhorns game day: their result (or live score, or tonight's kickoff) always gets a line.
  const ut = longhorns?.[0];
  const coveredUT = stories.some((story) => /longhorn|\btexas\b/i.test(story.headline || ''));
  if (ut && !coveredUT) {
    const game = { league: ut.league, houston: true, state: ut.state === 'post' ? 'final' : 'upcoming', houstonTime: ut.time,
      teams: [{ name: 'Texas Longhorns', score: ut.utScore, won: ut.won === true, houston: true }, { name: ut.opponent, score: ut.oppScore, won: ut.won === false }] };
    const what = ut.sport === 'football' ? '' : ` in ${ut.sport}`;
    const script = ut.state === 'post'
      ? `Longhorns final${what}: Texas ${ut.won ? 'beat' : 'fell to'} ${ut.opponent}, ${Math.max(+ut.utScore, +ut.oppScore)} to ${Math.min(+ut.utScore, +ut.oppScore)}.`
      : ut.state === 'in'
        ? `The Longhorns are on right now${what}: Texas ${+ut.utScore >= +ut.oppScore ? (+ut.utScore === +ut.oppScore ? 'is tied with' : 'leads') : 'trails'} ${ut.opponent}, ${ut.utScore} to ${ut.oppScore}${ut.detail ? `, ${ut.detail.replace(/ - /g, ', ')}` : ''}.`
        : `Longhorns game day${what}: Texas ${ut.home ? 'hosts' : 'plays at'} ${ut.opponent} at ${ut.time}.`;
    return { game, script };
  }
  if (stories.some((story) => eveningCategory(story) === 'sports')) return null;
  const game = results.find((result) => result.houston && result.state === 'upcoming' && result.houstonTime && result.teams?.length === 2);
  if (!game) return null;
  const [away, home] = game.teams;
  return { game, script: `One game to watch. The ${away.name} play the ${home.name} at ${game.houstonTime} Houston time.` };
}

const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
const topicWords = (value) => new Set(clean(value).toLowerCase().match(/[a-z0-9]{3,}/g) || []);

export function repeatedHeadline(headline, previous) {
  const words = topicWords(headline);
  return previous.some((story) => {
    const earlier = topicWords(story.headline);
    let common = 0;
    for (const word of words) if (earlier.has(word)) common++;
    return common >= 4 && common / Math.max(words.size, earlier.size) >= 0.75;
  });
}

export function freshEvidence(excerpt, materials, since) {
  const quote = clean(excerpt);
  if (quote.length < 30 || quote.length > 220) return null;
  return materials.find((source) => Date.parse(source.published) >= since &&
    [source.summary, source.article].some((text) => clean(text).includes(quote))) || null;
}

export function eveningRundown(stories) {
  const news = stories.filter((story) => eveningCategory(story) !== 'sports');
  const ranked = [...news].sort((a, b) => Number(b.importance || 5) - Number(a.importance || 5));
  const leads = ranked.slice(0, 2);
  return [...leads, ...stories.filter((story) => !leads.includes(story))];
}
