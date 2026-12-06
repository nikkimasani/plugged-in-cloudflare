import { saveRedditTop, redditTop } from '../redditfeed.js';
import { json } from '../util.js';

// POST /api/reddit (header x-inbox-key) — the Gmail Apps Script sends
// {posts:[{title, permalink, subreddit, score, comments, thumbnail, selftext, url, created, over18, topComment}]}.
// GET /api/reddit?key=INBOX_KEY — what's stored.
export default async function handler(req, res) {
  const key = process.env.INBOX_KEY;
  const given = String(req.headers?.['x-inbox-key'] || req.query?.key || '');
  if (!key || given !== key) return json(res, 403, { ok: false });
  if (req.method !== 'POST') { const posts = await redditTop(); return json(res, 200, { ok: true, count: posts.length, posts: posts.slice(0, 10) }); }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  return json(res, 200, { ok: true, ...(await saveRedditTop(body?.posts)) });
}
