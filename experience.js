const FAVORITE = /\b(?:Texans|Rockets|Longhorns|Houston Rockets|Texas Longhorns|Houston Texans)\b/i;
const MATCHUP = /\b(?:nfl|nba|mlb|nhl|wnba|mls|ncaa|scoreboard|halftime|playoffs?|kickoff|touchdowns?|game[- ]winning)\b/i;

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
