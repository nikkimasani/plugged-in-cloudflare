import { sensitiveTopic, opinionated } from './transitions.js';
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

function media(p) {
  const e = p.embed || {}; const m = e.media || e;
  const img = (m.images || [])[0];
  if (img) return { image: img.thumb || img.fullsize, alt: img.alt || '' };
  if (m.external?.thumb) return { image: m.external.thumb, link: { title: m.external.title, url: m.external.uri } };
  if (m.external?.uri) return { link: { title: m.external.title, url: m.external.uri } };
  return {};
}
function shape(p) {
  return { ...media(p), text: String(p.record?.text || '').slice(0, 400), author: p.author.displayName || p.author.handle, handle: p.author.handle, likes: p.likeCount || 0, reposts: p.repostCount || 0, replies: p.replyCount || 0, url: webUrl(p) };
}

export async function trendingSocial(req, { summarize = true } = {}) {
  // Each trend links to its own feed (/profile/<did>/feed/<id>); the most-liked post there leads.
  const t = await get('app.bsky.unspecced.getTrends?limit=12');
  const topics = (t?.trends || []).slice(0, 10);
  if (!topics.length) return [];
  const withPosts = await Promise.all(topics.map(async (tp) => {
    const m = /\/profile\/([^/]+)\/feed\/([^/?]+)/.exec(tp.link || '');
    if (!m) return null;
    const f = await get(`app.bsky.feed.getFeed?feed=${encodeURIComponent(`at://${m[1]}/app.bsky.feed.generator/${m[2]}`)}&limit=30`);
    const post = (f?.feed || []).map((x) => x.post).filter(clean).filter((p) => (p.record?.text || '').length > 30).sort((a, b) => ((b.likeCount || 0) * (b.embed ? 1.5 : 1)) - ((a.likeCount || 0) * (a.embed ? 1.5 : 1)))[0];
    return post ? { topic: tp.displayName || tp.topic, desc: tp.description || '', post } : null;
  }));
  let list = withPosts.filter(Boolean);
  if (!list.length) return [];
  // Keep it clean and interesting: an editor pass picks up to 6 and writes a one-line "what's going on".
  if (!summarize) {
    list = list.filter(({ topic, desc }) => !PROFANE.test(topic) && !PROFANE.test(desc)).slice(0, 6);
  } else try {
    const out = await chatJSON(req, {
      system: 'You curate a family-friendly "what people are talking about" list for a morning news app. No opinions of your own.',
      user: `Pick up to six distinct, safe-for-work topics from these posts. For each, write one sentence under 25 words that names the subject and explains the specific event, question or joke driving the discussion. Attribute claims to the post or its linked source when the claim is unconfirmed. Skip vague slogans, hostile threads and topics the supplied post cannot explain. Return JSON {"picks":[{"i":0,"about":"..."}]}\n${JSON.stringify(list.map((x, i) => ({ i, topic: x.topic, description: x.desc, post: x.post.record?.text?.slice(0, 300) })))}`,
      temperature: 0.2, maxTokens: 3000,
    });
    const selected = new Set();
    list = (out?.picks || []).flatMap(({ i, about }) => {
      if (!list[i] || selected.has(i) || typeof about !== 'string' || !about.trim()) return [];
      selected.add(i);
      return [{ ...list[i], about: about.trim() }];
    }).slice(0, 6);
  } catch { list = list.slice(0, 5); }
  // The most-liked reply under each post ("top comment").
  return Promise.all(list.map(async (x) => {
    const th = await get(`app.bsky.feed.getPostThread?uri=${encodeURIComponent(x.post.uri)}&depth=1&parentHeight=0`);
    const reply = (th?.thread?.replies || []).map((r) => r.post).filter((p) => p && p.author?.did !== x.post.author?.did).filter(clean).filter((p) => (p.record?.text || '').length > 8).sort((a, b) => (b.likeCount || 0) - (a.likeCount || 0))[0];
    return { topic: x.topic, about: x.about || x.desc || '', post: shape(x.post), topReply: reply ? shape(reply) : null };
  }));
}

// "What the internet's talking about": a short spoken bit where Theo runs
// through the day's top Bluesky trends and Reddit front-page posts, with a
// quick reaction from Maya. Returns a segment ready to voice, or null.
export async function writeBuzz(req, { reddit = [], evening = false } = {}) {
  const day = new Date().toLocaleDateString('en-US', { weekday: 'long', timeZone: 'America/Chicago' });
  const social = await trendingSocial(req).catch(() => []);
  const red = reddit.slice(0, 8).map((r) => ({ title: r.title, about: r.gist || r.summary || '' }));
  if (social.length + red.length < 2) return null;
  const input = {
    bluesky: social.map((s) => ({ topic: s.topic, about: s.about, topPost: s.post?.text, topReply: s.topReply?.text })),
    reddit: red,
  };
  const out = await chatJSON(req, {
    system: 'You write a short, fun segment for a two-host personal morning show. Theo is relaxed and practical. Maya is warm and curious. Stay diplomatic and stick to harmless everyday topics. No partisan commentary, mockery, moral judgments or staged arguments. Nikki is the listener in Houston.',
    user: `Write the segment "What the internet's talking about" (${evening ? 'drive home' : 'morning'} edition; today is ${day}). If the source posts contain two genuinely differing positions on the same light topic, open with The Internet Is Divided and have the hosts explain both sides fairly. Never manufacture disagreement. Otherwise pick the two most fun or most talked-about topics from the material (mix Bluesky and Reddit when both have good ones; skip politics, tragedies, crime and anything crude). For each: one plain sentence on what it is, then the best line people are posting about it, paraphrased, not quoted word for word, and never naming private users. Theo leads; Maya gets one or two short reactions. About 120 to 160 words total. No filler, no "buckle up", no hashtags or handles read aloud. This segment sits in the middle of the show: never greet, never say good morning or welcome back, and never use the listener's name; start straight with the first topic. Spoken words only: no stage directions, no parentheses, no sound cues like (laughs). Only mention the day if you name it correctly. Keep jokes about the posts clear and literal; don't invent details. End cleanly on the last detail. No handoff.

Return JSON {"lines":[{"host":"theo"|"maya","text":"..."}],"topics":["short topic name", ...]}.

Material: ${JSON.stringify(input)}`,
    temperature: 0.8, maxTokens: 4000,
  });
  const lines = (out?.lines || []).filter((l) => l?.text && /^(theo|maya)$/i.test(l.host));
  if (!lines.length || lines.some(l => sensitiveTopic(l.text) || opinionated(l.text))) return null;
  const merged = [];
  for (const l of lines) { const h = l.host.toLowerCase(); const last = merged[merged.length - 1]; if (last && last.host === h) last.text += ` ${l.text}`; else merged.push({ host: h, text: String(l.text).replace(/\([^)]*\)|\[[^\]]*\]|\*[^*]*\*/g, '').replace(/\s{2,}/g, ' ').trim() }); }
  for (let i = merged.length - 1; i >= 0; i--) if (!merged[i].text) merged.splice(i, 1);
  // Belt and braces: drop a greeting at the start of the segment ("Good morning, Nikki, and welcome back...").
  if (merged[0]) merged[0].text = String(merged[0].text || '').replace(/^\s*(?:good (?:morning|evening|afternoon)|hey|hi|welcome back)[^.!?]*[.!?]\s*/i, '').replace(/^\s*(?:it'?s \w+day,? and )?(?:time for|welcome to) ['"‘“]?what the internet'?s talking about[.!]?['"’”]?[.!]?\s*/i, '');
  const parts = merged.filter((t) => String(t.text || '').trim()).map((t, i) => ({ id: `buzz-${i}`, host: t.host, script: t.text, cont: i > 0 }));
  return { id: 'buzz', kind: 'buzz', parts, topics: out.topics || [], social: social.slice(0, 6) };
}
