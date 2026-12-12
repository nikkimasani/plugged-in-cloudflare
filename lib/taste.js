import { loadJSON, saveJSON } from './store.js';

// Nikki's thumbs up and down on stories. The planner reads the recent ones
// to pick more of what she likes and less of what she doesn't.
const PATH = 'feedback/stories.json';
const clip = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

export async function loadVotes() { return (await loadJSON(PATH).catch(() => null)) || []; }

export async function saveVote({ id, vote, headline, cat, gist }) {
  const votes = (await loadVotes()).filter((v) => v.id !== id);
  if (vote === 1 || vote === -1) votes.push({ id, vote, headline: clip(headline, 160), cat: clip(cat, 20), gist: clip(gist, 200), at: new Date().toISOString() });
  await saveJSON(PATH, votes.slice(-200));
  return votes.length;
}

// A planner line from the last 45 days of votes.
export async function tasteLine() {
  const cutoff = Date.now() - 45 * 86400e3;
  const recent = (await loadVotes()).filter((v) => Date.parse(v.at) > cutoff);
  const up = recent.filter((v) => v.vote > 0).slice(-15).map((v) => v.headline);
  const down = recent.filter((v) => v.vote < 0).slice(-15).map((v) => v.headline);
  if (!up.length && !down.length) return '';
  return [
    up.length ? `She gave a thumbs-up to stories like: ${JSON.stringify(up)}. Pick more stories of that kind.` : '',
    down.length ? `She gave a thumbs-down to stories like: ${JSON.stringify(down)}. Avoid that kind of story unless it is major news.` : '',
    'Never drop major breaking news because of these preferences.',
  ].filter(Boolean).join(' ');
}
