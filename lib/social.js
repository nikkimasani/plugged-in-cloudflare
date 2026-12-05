// What people are talking about: Bluesky's trending topics (public AT Protocol
// API, no key), the top post for each, and that post's most-liked reply.
// X/Twitter has no free API, so Bluesky stands in for "trending tweets".
import { fetchWithTimeout } from './util.js';
import { chatJSON } from './ai.js';

const API = 'https://public.api.bsky.app/xrpc';
const BAD_LABELS = /porn|sexual|nudity|graphic|gore|nsfw|spam|rude|intolerant/i;
const get = (path) => fetchWithTimeout(`${API}/${path}`, { headers: { accept: 'application/json' } }, 8000).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const PROFANE = /\b(f+u+c+k|shit|bitch|cunt|dick|pussy|asshole|bastard|damn|slut|whore|nigg|fag|retard)/i;
const clean = (p) => !PROFANE.test(p?.record?.text || '') && p && !(p.labels || []).some((l) => BAD_LABELS.test(l.val)) && !(p.author?.labels || []).some((l) => BAD_LABELS.test(l.val));
const webUrl = (p) => `https://bsky.app/profile/${p.author.handle}/post/${p.uri.split('/').pop()}`;

function shape(p) {
  return { text: String(p.record?.text || '').slice(0, 400), author: p.author.displayName || p.author.handle, handle: p.author.handle, likes: p.likeCount || 0, reposts: p.repostCount || 0, replies: p.replyCount || 0, url: webUrl(p) };
}

export async function trendingSocial(req) {
  // Each trend links to its own feed (/profile/<did>/feed/<id>); the most-liked post there leads.
  const t = await get('app.bsky.unspecced.getTrends?limit=12');
  const topics = (t?.trends || []).slice(0, 10);
  if (!topics.length) return [];
  const withPosts = await Promise.all(topics.map(async (tp) => {
    const m = /\/profile\/([^/]+)\/feed\/([^/?]+)/.exec(tp.link || '');
    if (!m) return null;
    const f = await get(`app.bsky.feed.getFeed?feed=${encodeURIComponent(`at://${m[1]}/app.bsky.feed.generator/${m[2]}`)}&limit=30`);
    const post = (f?.feed || []).map((x) => x.post).filter(clean).filter((p) => (p.record?.text || '').length > 30).sort((a, b) => (b.likeCount || 0) - (a.likeCount || 0))[0];
    return post ? { topic: tp.displayName || tp.topic, desc: tp.description || '', post } : null;
  }));
  let list = withPosts.filter(Boolean);
  if (!list.length) return [];
  // Keep it clean and interesting: an editor pass picks up to 6 and writes a one-line "what's going on".
  try {
    const out = await chatJSON(req, {
      system: 'You curate a family-friendly "what people are talking about" list for a morning news app. No opinions of your own.',
      user: `From these trending topics and their top posts, pick up to 6 that are interesting and safe for work (skip anything crude, hateful, graphic, harassing, or only a fight between users). For each, write "about": one neutral line on what the topic is (under 18 words). Return JSON {"picks":[{"i":0,"about":"..."}]}\n${JSON.stringify(list.map((x, i) => ({ i, topic: x.topic, description: x.desc, post: x.post.record?.text?.slice(0, 300) })))}`,
      temperature: 0.2, maxTokens: 3000,
    });
    const picks = (out?.picks || []).filter((p) => list[p.i]).slice(0, 6);
    if (picks.length) list = picks.map((p) => ({ ...list[p.i], about: p.about }));
  } catch { list = list.slice(0, 5); }
  // The most-liked reply under each post ("top comment").
  return Promise.all(list.map(async (x) => {
    const th = await get(`app.bsky.feed.getPostThread?uri=${encodeURIComponent(x.post.uri)}&depth=1&parentHeight=0`);
    const reply = (th?.thread?.replies || []).map((r) => r.post).filter((p) => p && p.author?.did !== x.post.author?.did).filter(clean).filter((p) => (p.record?.text || '').length > 8).sort((a, b) => (b.likeCount || 0) - (a.likeCount || 0))[0];
    return { topic: x.topic, about: x.about || x.desc || '', post: shape(x.post), topReply: reply ? shape(reply) : null };
  }));
}
