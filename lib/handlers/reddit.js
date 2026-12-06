import { saveRedditTop, redditTop } from '../redditfeed.js';
import { json } from '../util.js';

// POST /api/reddit (header x-inbox-key) — the Gmail Apps Script sends
// {posts:[{title, permalink, subreddit, score, comments, thumbnail, selftext, url, created, over18, topComment}]}.
// Also accepts Reddit's raw listing JSON as the body. GET /api/reddit?key=INBOX_KEY — what's stored.
export default async function handler(req, res) {
  const key = process.env.INBOX_KEY;
  const given = String(req.headers?.['x-inbox-key'] || req.query?.key || '');
  if (!key || given !== key) return json(res, 403, { ok: false });
  if (req.method !== 'POST') { const posts = await redditTop(); return json(res, 200, { ok: true, count: posts.length, posts: posts.slice(0, 10) }); }
  let body = req.body;
  if (body === undefined) { const chunks = []; for await (const c of req) chunks.push(c); body = Buffer.concat(chunks).toString('utf8'); }
  if (Buffer.isBuffer(body)) body = body.toString('utf8');
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  // Raw Reddit listing (e.g. an iPhone Shortcut forwarding /r/popular/top.json as-is).
  const listing = body?.data?.children ? body : body?.raw?.data?.children ? body.raw : null;
  const posts = listing
    ? listing.data.children.map((c) => c.data).filter(Boolean).map((p) => ({
      title: p.title, permalink: p.permalink, subreddit: p.subreddit, score: p.score, comments: p.num_comments,
      thumbnail: p.preview?.images?.[0]?.source?.url || p.thumbnail, selftext: (p.selftext || '').slice(0, 1200),
      url: p.url, created: p.created_utc, over18: p.over_18 || p.stickied,
    }))
    : body?.posts;
  return json(res, 200, { ok: true, ...(await saveRedditTop(posts)) });
}
