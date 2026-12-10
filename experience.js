const FAVORITE = /\b(?:Texans|Rockets|Longhorns|Houston Rockets|Texas Longhorns|Houston Texans)\b/i;
const MATCHUP = /\b(?:nfl|nba|mlb|nhl|wnba|mls|ncaa|scoreboard|halftime|playoffs?|kickoff|touchdowns?|game[- ]winning)\b/i;

export function distinctContext(text, ...earlier) {
  const normalize = (value) => String(value || '').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ') || '';
  const context = typeof text === 'string' ? text.trim() : '';
  const phrase = normalize(context);
  return phrase && !earlier.some((value) => ` ${normalize(value)} `.includes(` ${phrase} `)) ? context : '';
}

export function sportsSpoiler(item) {
  const text = [item.headline, item.title, item.gist, item.script].join(' ');
  return item.cat === 'sports' || FAVORITE.test(text) || MATCHUP.test(text);
}

export function editionStories(stories, minutes, { heard = new Set(), spoilers = false } = {}) {
  let remaining = minutes * 60 - 28;
  const ranked = stories.map((story, index) => ({ story, index }))
    .filter(({ story }) => story.audio?.url && story.audio.seconds > 0 && (!spoilers || !sportsSpoiler(story)))
    .sort((a, b) => Number(heard.has(a.story.id)) - Number(heard.has(b.story.id)) ||
      (Number(b.story.importance) || 5) - (Number(a.story.importance) || 5) || a.index - b.index);
  return ranked.filter(({ story }) => {
    if (story.audio.seconds > remaining) return false;
    remaining -= story.audio.seconds;
    return true;
  }).sort((a, b) => a.index - b.index).map(({ story }) => story);
}

export function arrivalRecord(trip, arrivedAt) {
  const minutes = Math.round((arrivedAt - trip.startedAt) / 60e3);
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 240) return null;
  return { ...trip, arrivedAt, actual: minutes, difference: trip.estimate == null ? null : minutes - trip.estimate };
}

const commuteClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const minuteOfDay = (time) => {
  const [hour, minute] = commuteClock.format(new Date(time)).split(':').map(Number);
  return hour * 60 + minute;
};

export function typicalCommute(records, direction, now = Date.now()) {
  if (!Number.isFinite(now)) return null;
  const current = minuteOfDay(now);
  const center = Math.round(current / 30) * 30;
  const comparable = records.filter((trip) => trip.direction === direction &&
    Number.isFinite(trip.startedAt) && trip.startedAt < now && now - trip.startedAt <= 60 * 86400e3 &&
    Number.isFinite(trip.actual) && trip.actual >= 1 && trip.actual <= 240 &&
    Math.abs(minuteOfDay(trip.startedAt) - center) <= 15).map((trip) => trip.actual).sort((a, b) => a - b);
  if (comparable.length < 3) return null;
  const low = comparable[Math.floor((comparable.length - 1) * 0.2)];
  const high = comparable[Math.ceil((comparable.length - 1) * 0.8)];
  return { low, high, count: comparable.length };
}

export function compareTrafficWithTrips(trip, records, buffer) {
  if (!trip || !Number.isFinite(trip.minutes)) return null;
  const time = Date.parse(trip.mode === 'forecast' ? trip.departAt : trip.at);
  if (!Number.isFinite(time)) return null;
  const typical = typicalCommute(records, trip.home ? 'home' : 'work', time);
  if (!typical) return null;
  return { ...typical, doorToDoor: trip.minutes + Math.max(0, Number(buffer) || 0) };
}
