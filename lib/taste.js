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
  return [await feedbackGuide(),
    up.length ? `She gave a thumbs-up to stories like: ${JSON.stringify(up)}. Pick more stories of that kind.` : '',
    down.length ? `She gave a thumbs-down to stories like: ${JSON.stringify(down)}. Avoid that kind of story unless it is major news.` : '',
    'Never drop major breaking news because of these preferences.',
  ].filter(Boolean).join(' ');
}

// Only fixed labels and public chapter IDs. No free text, playback history or coordinates.
const actions = {
  more: 'Favor similar material', less: 'Reduce similar material',
  heard: 'Avoid repeats unless a material new fact is available',
  long: 'Keep this section shorter', confusing: 'Use simpler language and one example',
  transition: 'Skip forced links and unnecessary reactions',
  inaccurate: 'Require direct evidence for each claim and omit unsupported details',
  audio: 'Spell out unusual names and acronyms for speech and keep sentences short',
};

export async function segmentVote(id, kind, action) {
  if (!/^[a-z0-9-]{1,80}$/i.test(id) || !/^(intro|drive|spark|buzz|trivia|mystery|scoreboard|lightning|outro|story|quick|handoff)$/.test(kind)
    || !Object.hasOwn(actions, action)) return false;
  const path = 'feedback/segments.json';
  const prior = (await loadJSON(path)) || [];
  await saveJSON(path, [...prior.filter(v => v.id !== id || v.kind !== kind),
    { id, kind, action, at: Date.now() }].slice(-100));
  return true;
}

export async function feedbackGuide(kind) {
  const recent = ((await loadJSON('feedback/segments.json').catch(() => null)) || [])
    .filter(v => v.at >= Date.now() - 30*86400e3 && (!kind || v.kind === kind)).slice(-12);
  return [...new Set(recent.map(v => v.kind + ': ' + actions[v.action]))].join('. ');
}
