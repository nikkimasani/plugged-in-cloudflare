// Reddit's front page, delivered by the Gmail Apps Script (Google's servers can
// read Reddit; Vercel's can't). Stored as reddit/top.json.
import { loadJSON, saveJSON } from './store.js';

const SUB_CAT = [
  [/^(news|worldnews|upliftingnews|nottheonion)$/i, 'top'],
  [/^(politics|politicaldiscussion|law)$/i, 'politics'],
  [/^(technology|tech|futurology|science|space|gadgets|programming|artificial|openai|singularity)$/i, 'tech'],
  [/^(personalfinance|wallstreetbets|stocks|economics|investing|business)$/i, 'money'],
  [/^(sports|nfl|nba|mlb|nhl|soccer|cfb|collegebasketball|formula1|golf|tennis|longhorns|texans|rockets|astros)$/i, 'sports'],
  [/^(houston)$/i, 'houston'],
];
const catFor = (sub) => (SUB_CAT.find(([re]) => re.test(sub)) || [null, 'culture'])[1];
const clean = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

export async function saveRedditTop(posts) {
  const list = (Array.isArray(posts) ? posts : []).filter((p) => p && p.title && p.permalink && !p.over18).slice(0, 40).map((p) => ({
    title: clean(p.title, 300), sub: clean(p.subreddit, 40), link: `https://www.reddit.com${p.permalink}`,
    score: Number(p.score) || 0, comments: Number(p.comments) || 0,
    image: /^https:\/\//.test(p.thumbnail || '') ? p.thumbnail : null,
    text: clean(p.selftext, 900), url: /^https?:\/\//.test(p.url || '') && !/reddit\.com|redd\.it/.test(p.url) ? p.url : null,
    created: p.created ? new Date(Number(p.created) * 1000).toISOString() : null,
    topComment: p.topComment?.body ? { body: clean(p.topComment.body, 600), author: clean(p.topComment.author, 40), score: Number(p.topComment.score) || 0 } : null,
  }));
  if (!list.length) return { saved: 0 };
  await saveJSON('reddit/top.json', { at: new Date().toISOString(), posts: list });
  return { saved: list.length };
}

// Posts from the last 36 hours, or [] if the script hasn't sent any.
export async function redditTop() {
  const r = await loadJSON('reddit/top.json').catch(() => null);
  if (!r?.posts?.length || Date.now() - Date.parse(r.at) > 36 * 3600e3) return [];
  return r.posts;
}

// As story candidates for the show (judged like any other item).
export async function redditItems() {
  return (await redditTop()).slice(0, 25).map((p) => ({
    title: p.title, link: p.url || p.link, outlet: `Reddit · r/${p.sub}`, cat: catFor(p.sub), reddit: true, score: p.score,
    published: p.created, image: p.image,
    summary: clean([p.text, p.topComment ? `Top comment: ${p.topComment.body}` : ''].filter(Boolean).join(' '), 600),
  }));
}
