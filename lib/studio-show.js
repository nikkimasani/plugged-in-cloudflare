// Turns a free (publisher-excerpt) show into a human-sounding two-host show:
//  1. writeConversation: ONE Flash-Lite call rewrites each story as natural
//     speech, adds a few co-host reactions and handoffs, an opening tease and a
//     closing thought. Anything with a number or name not in the sources is
//     thrown out and the publisher version is kept.
//  2. recordShow: records every segment with the free Fish voices (Maya = Laura,
//     Theo = Adrian) and joins them into one MP3 with chapters.
// Any failure falls back to the free script and the phone's voices.
import { readFile } from 'node:fs/promises';
import { chatJSON, speakAs, HOSTS, TEXT_MODEL, spendThisMonth } from './ai.js';
import { saveFile } from './store.js';
import { hash, mapLimit } from './util.js';
import { joinMp3, mp3Info, mp3Frames } from './mp3.js';
import { showOrder } from './briefing.js';
import { sensitiveTopic, opinionated, transitionScript } from './transitions.js';

// Stories where only calm, plain reading fits: no reactions or banter at all.
const TRAGIC = /\b(?:killed|kills?|killing|dead|deaths?|died|dies|murder\w*|shoot\w*|shot|stabb\w*|crash\w*|victims?|abuse\w*|assault\w*|rape\w*|disaster\w*|wars?|bomb\w*|terror\w*|hostages?|fires?|flood\w*|injur\w*|funeral|suicide|overdose\w*|missing child|kidnap\w*)\b/i;

// ---- writing ---------------------------------------------------------------
const words = (t) => String(t || '').trim().split(/\s+/).filter(Boolean).length;
const numbers = (t) => (String(t).match(/\d[\d,.]*\d|\d/g) || []).map((n) => n.replace(/[,.]+$/, '').replace(/,/g, ''));
const SAFE_NAMES = new Set('I Maya Theo Nikki Houston Houstonians Texas Texans America American Americans US U.S. Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December Christmas Hanukkah New Year So And But Now Plus Also Okay Well Yes No Here There That This It Its It’s The A An If When While Meanwhile Still Then Next First And Oh Hey Wow Good Morning Evening'.split(' '));

// Every number and every proper name in the line must appear in the sources.
// True when the answer just repeats five words in a row from the story.
function repeats(a, b, n = 5) {
  const w = (t) => String(t).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  const aw = w(a), bw = ' ' + w(b).join(' ') + ' ';
  for (let i = 0; i + n <= aw.length; i++) if (bw.includes(' ' + aw.slice(i, i + n).join(' ') + ' ')) return true;
  return false;
}
// Returns the first problem found, or '' when the line is grounded.
export function ungrounded(line, sources) {
  const src = String(sources).replace(/,/g, '');
  const badNum = numbers(line).find((n) => !src.includes(n));
  if (badNum) return 'number ' + badNum;
  const lower = src.toLowerCase();
  const names = String(line).split(/(?<=[.!?:;—–-])\s+|,\s+/).flatMap((part) =>
    part.split(/\s+/).slice(1).map((w) => w.replace(/^[“"‘'(*]+|[”"’'),.;:!?*]+$/g, '').replace(/[’']s$/, '')))
    .filter((w) => /^[A-Z][a-zA-Z.’'-]+$/.test(w) && !/^[A-Z]{2,4}s?$/.test(w) && !SAFE_NAMES.has(w) && !SAFE_NAMES.has(w.replace(/[’'].*$/, '')));
  const missing = names.find((w) => !lower.includes(w.toLowerCase().replace(/[’']/g, '’')) && !lower.includes(w.toLowerCase().replace(/[’']/g, "'")));
  return missing ? 'name ' + missing : '';
}
export const grounded = (line, sources) => !ungrounded(line, sources);

const SYSTEM = `You are the head writer for "Plugged In," a two-host morning radio show in Houston made for one listener, Nikki, on her commute.
Maya is the warm, quick-witted lead host. Theo is the relaxed co-host with dry humor and a skeptic's ear for what a story means for regular people.
They sound like two real friends who know the news, not like anyone reading: contractions, short sentences, plain words, natural rhythm, the occasional "so" or "honestly".
Hard rules:
- Use ONLY facts in the provided sources. Never add a fact, number, name, date, place, cause, quote or prediction that is not in them.
- Keep every name, number and date exactly as written in the sources.
- Credit the outlet naturally once per story ("The Chronicle is reporting...", "According to CNBC...").
- Serious stories (crime, death, disasters, illness, war): calm, plain, respectful. No jokes, no banter, no reactions.
- Never use the words "Nikki", "speaking of", "what's next" or "stay tuned" inside a story, aside or handoff.
Return JSON only.`;

function brief(b) {
  return b.stories.map((s, i) => {
    const next = b.stories[i + 1];
    const facts = [s.headline, s.script.replace(/^(?:[^.]{0,60} reports\. |From [^.]+\. |Here’s the latest from [^.]+\. )/, '')].join(' ');
    return {
      id: s.id, host: s.host, cohost: s.host === 'maya' ? 'theo' : 'maya', section: s.catLabel || s.cat,
      serious: s.tone === 'serious' || sensitiveTopic(facts), tragic: TRAGIC.test(facts), outlet: s.sources?.[0]?.name, facts,
      next: next ? { host: next.host, topic: next.headline, serious: next.tone === 'serious' || sensitiveTopic(next.headline) } : null,
    };
  });
}

export async function writeConversation(req, b, { pm = false } = {}) {
  const items = brief(b);
  const user = `Today's ${pm ? 'drive-home' : 'morning'} stories, in order:
${JSON.stringify(items)}

Write:
{
 "opening": "Maya. ${pm ? '20 to 35 words: welcome Nikki back for the drive home and tease two stories in a relaxed, end-of-day way.' : '25 to 45 words: tease the top story, one Houston story and one lighter story, like a friend catching her up.'} Do not greet her (the greeting is already recorded).",
 "stories": [{
   "id": "story id",
   "script": "Spoken by that story's host. 60 to 130 words. Tell it the way you would tell a friend: lead with what happened, explain it plainly in your own words, and end on what it means or what happens next only if the sources say so. Never start with the headline word for word.",
   "question": "Optional, for 4 to 6 stories with enough facts: the cohost cuts in once with a plain, curious follow-up a listener would ask (under 15 words, ends with a question mark, no numbers, no opinion). On tragic stories keep it gentle and factual, like 'So what happens now?'",
   "answer": "Required when there is a question: the host answers in 15 to 60 words using facts from the sources that the script did not already say. When you use a question, end the script just before the part the answer covers.",
   "aside": "Optional. Spoken by the cohost after the story, under 16 words: a natural, warm or dry human reaction (no facts, no numbers, no opinion on politics or people). Never on tragic stories. Use on 4 to 6 stories in the whole show, not the same ones that have a question.",
   "toss": "Optional. Spoken by next.host to move into the next story, under 18 words, a smooth bridge in plain words. Never repeat the next headline. Leave empty if this story or the next is serious, or if there is no next story."
 }],
 "closing": "Maya, under 25 words: a warm, human closing thought before the riddle answer. No new facts."
}`;
  const out = await chatJSON(req, { system: SYSTEM, user, temperature: 0.7, maxTokens: 9000, purpose: 'show-conversation' });
  const report = { model: TEXT_MODEL, rewritten: 0, kept: 0, exchanges: 0, asides: 0, tosses: 0, rejected: [] };
  const byId = new Map((out.stories || []).map((x) => [x.id, x]));
  for (const [i, s] of b.stories.entries()) {
    const w = byId.get(s.id), info = items[i];
    const sources = info.facts + ' ' + (s.sources || []).map((x) => x.name).join(' ');
    const script = String(w?.script || '').trim();
    const why = !script ? 'missing' : words(script) < 28 ? 'too short' : words(script) > 170 ? 'too long' : ungrounded(script, sources);
    if (!why) { s.publisherScript = s.script; s.script = script; report.rewritten++; }
    else { report.kept++; report.rejected.push({ id: s.id, why, text: script.slice(0, 160) }); s.publisherScript = s.script; s.script = cleanFallback(s); }
    // A real exchange: the cohost asks, the host answers with more source facts.
    delete s.exchange;
    const question = String(w?.question || '').trim(), answer = String(w?.answer || '').trim();
    if (s.publisherScript && question && answer && report.exchanges < 6 && /\?$/.test(question) && words(question) <= 18 &&
        !/\d/.test(question) && !opinionated(question) && !ungrounded(question, sources) &&
        words(answer) >= 12 && words(answer) <= 70 && !ungrounded(answer, sources) && words(s.script) + words(answer) <= 190 &&
        !repeats(answer, s.script)) {
      s.exchange = { question: { id: 'ask-' + s.id, host: info.cohost, script: question, kind: 'question' },
        answer: { id: 'answer-' + s.id, host: s.host, script: answer, kind: 'answer' } };
      report.exchanges++;
    }
    const aside = String(w?.aside || '').trim();
    delete s.aside;
    if (aside && !info.tragic && !s.exchange && words(aside) <= 20 && !/\d/.test(aside) && !opinionated(aside) && !ungrounded(aside, sources) && report.asides < 6) {
      s.aside = { id: 'aside-' + s.id, host: info.cohost, script: aside, kind: 'aside' }; report.asides++;
    }
    const next = b.stories[i + 1];
    const toss = transitionScript(String(w?.toss || ''));
    if (next && toss && !info.serious && !info.next?.serious && !/\d/.test(toss) && grounded(toss, sources + ' ' + next.headline + ' ' + next.script)) {
      s.toss = { id: 'toss-' + s.id, kind: 'toss', toStoryId: next.id, fromStoryId: s.id, host: next.host, script: toss }; report.tosses++;
    }
  }
  const all = items.map((x) => x.facts).join(' ');
  const opening = String(out.opening || '').trim();
  if (b.intro && opening && words(opening) <= 60 && grounded(opening, all))
    b.intro.script = b.intro.script.replace(/(You’re plugged in with Maya and Theo\.)/, `$1 ${opening}`);
  const closing = String(out.closing || '').trim();
  if (b.outro && closing && words(closing) <= 35 && grounded(closing, all)) b.outro.script = closing + ' ' + b.outro.script;
  return report;
}

// ---- lineup -----------------------------------------------------------------
// One tiny call orders the candidates for Nikki and drops stale or niche picks.
// Returns the candidates in the new order; on any failure, the original order.
export async function rankLineup(req, pool, { pm = false, want = 14, likes = [], dislikes = [] } = {}) {
  if (pool.length <= want) return { list: pool, report: { skipped: 'small pool' } };
  const ids = pool.map((g, i) => 'c' + i);
  const items = pool.map((g, i) => ({ id: ids[i], title: g.title, outlet: g.outlet, section: g.cat,
    hoursOld: Math.round((Date.now() - Date.parse(g.published)) / 36e5), about: String(g.summary || '').slice(0, 160) }));
  const user = `Choose and order ${want} stories for today's ${pm ? 'drive-home' : 'morning'} show from these candidates:
${JSON.stringify(items)}

The listener: Nikki, a marketing lead at a streaming startup who lives in Houston and follows the Texas Longhorns closely.
Order by what she would most want to hear first:
1. Big stories everyone will be talking about today, national or world.
2. Houston and Texas news that affects daily life (at least two if available).
3. Texas Longhorns news when there is any.
4. Tech, AI, business and media that touch her work or wallet (at least one).
5. A lighter culture, sports or good-news story to round it out.
Drop: stale items (previews of events that already happened, old schedules, a season's "Week 1" late in the year), niche foreign legal or trade-industry stories, opinion essays, listicles, sponsored content, and near-duplicates. At most three sports stories.
${likes.length ? 'Stories she liked recently: ' + JSON.stringify(likes) + '. Lean toward similar topics.' : ''}
${dislikes.length ? 'Stories she disliked recently: ' + JSON.stringify(dislikes) + '. Lean away from similar topics.' : ''}
Return {"order": ["candidate ids, best first, exactly ${want} if possible"], "dropped": [{"id": "...", "why": "a few words"}]}`;
  const out = await chatJSON(req, { system: 'You are the news editor for a personal two-host radio show. You only choose and order; you never write stories. Return JSON only.',
    user, temperature: 0.2, maxTokens: 2000, purpose: 'show-lineup' });
  const order = [...new Set((out.order || []).filter((id) => ids.includes(id)))];
  if (order.length < Math.min(want, pool.length) * 0.6) throw Error('Lineup came back too short');
  const dropped = new Set((out.dropped || []).map((d) => d.id));
  // Breaking alerts always stay; the rest of the pool follows as spares.
  const breaking = pool.filter((g) => /\b(breaking|evacuation|shelter in place|flash flood warning)\b/i.test(g.title));
  const ranked = [...breaking, ...order.map((id) => pool[ids.indexOf(id)]).filter((g) => !breaking.includes(g)),
    ...pool.filter((g, i) => !order.includes(ids[i]) && !dropped.has(ids[i]) && !breaking.includes(g))];
  return { list: ranked, report: { model: TEXT_MODEL, ranked: order.length, dropped: (out.dropped || []).slice(0, 12).map((d) => ({ title: pool[ids.indexOf(d.id)]?.title, why: String(d.why || '').slice(0, 60) })) } };
}

// A clean version of the publisher excerpt for stories the writer couldn't redo:
// the outlet once, the headline once, then whole sentences up to about 90 words.
export function cleanFallback(s) {
  const outlet = s.sources?.[0]?.name || 'One outlet';
  const head = String(s.headline || '').replace(/([^.!?])$/, '$1.');
  const lines = [s.gist, ...String(s.full || '').split(/\n+/)].map((x) => String(x || '').trim()).filter(Boolean);
  const k = (t) => new Set(String(t).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3));
  const hk = k(head);
  const echoes = (t) => { const tk = k(t); const n = [...tk].filter((w) => hk.has(w)).length; return n >= 3 && n / Math.max(1, Math.min(tk.size, hk.size)) > 0.6; };
  const body = [];
  for (const line of lines) {
    if (echoes(line) || body.includes(line)) continue;
    if (words([head, ...body, line].join(' ')) > 95 && body.length) break;
    body.push(line);
  }
  return `${outlet} reports: ${head} ${body.join(' ')}`.trim();
}

// ---- recording -------------------------------------------------------------
async function sting(name, info) {
  const rate = [24000, 44100, 48000].includes(info?.rate) ? info.rate : 44100;
  const ch = info?.channels === 2 ? 2 : 1;
  const rates = rate === 24000 ? [64, 96, 128, 160] : [64, 96, 128, 160, 192, 256];
  const br = rates.reduce((a, c) => (Math.abs(c - (info?.kbps || 128)) < Math.abs(a - (info?.kbps || 128)) ? c : a));
  try { return await readFile(new URL(`../assets/sound/${name}-${rate}-${ch}-${br}.mp3`, import.meta.url)); } catch { return null; }
}

async function voiceOne(req, folder, seg) {
  const { buf, type, voice } = await speakAs(req, seg.host || 'maya', seg.script);
  const seconds = type === 'audio/mpeg' ? mp3Frames(buf).seconds : 0;
  if (!seconds || seconds < (words(seg.script) / 2.6) * 0.42) throw Error('Incomplete voice clip');
  const url = await saveFile(`${folder}/${seg.id}-${hash(seg.host + seg.script, 8)}.mp3`, buf, type);
  seg._buf = buf;
  return { url, type, bytes: buf.length, voice, seconds: Math.round(seconds) };
}

// Record in listening order until the deadline; anything left keeps the phone voice.
export async function recordSegments(req, folder, segments, deadline) {
  const report = { voiced: 0, failed: 0, skipped: 0 };
  await mapLimit(segments, 3, async (seg) => {
    if (!seg?.script?.trim() || seg.audio?.url) return;
    for (let attempt = 0; attempt < 2 && !seg.audio; attempt++) {
      if (Date.now() > deadline) { report.skipped++; return; }
      try { seg.audio = await voiceOne(req, folder, seg); report.voiced++; }
      catch (e) {
        seg.audioError = e.message.slice(0, 200);
        if (e.code === 'FREE_VOICE_UNAVAILABLE') { report.failed++; return; }
        if (attempt) report.failed++;
      }
    }
  });
  return report;
}

export async function buildFullAudio(folder, order) {
  for (const seg of order) {
    if (!seg || seg.sting || seg._buf || !seg.audio?.url) continue;
    const r = await fetch(seg.audio.url).catch(() => null);
    if (r?.ok) seg._buf = Buffer.from(await r.arrayBuffer());
  }
  const fmt = (x) => { const i = mp3Info(x); return i ? `${i.rate}/${i.channels}` : '?'; };
  const counts = {};
  for (const seg of order) if (seg?._buf) counts[fmt(seg._buf)] = (counts[fmt(seg._buf)] || 0) + 1;
  const main = Object.entries(counts).sort((a, c) => c[1] - a[1])[0]?.[0];
  const info = order.map((x) => x?._buf).filter((x) => x && fmt(x) === main).map(mp3Info)[0];
  const clips = [];
  for (const seg of order) {
    if (!seg) continue;
    if (seg.sting) { const s = await sting(seg.sting, info); if (s) clips.push({ id: null, buf: s, cont: Boolean(seg.cont) }); continue; }
    if (seg._buf && fmt(seg._buf) === main) clips.push({ id: seg.cid === undefined ? seg.id : seg.cid, buf: seg._buf, cont: Boolean(seg.cont) });
  }
  for (const seg of order) if (seg) delete seg._buf;
  if (!clips.some((c) => c.id)) return null;
  const { buf, chapters, seconds } = joinMp3(clips);
  const url = await saveFile(`${folder}/full-${hash(buf, 10)}.mp3`, buf, 'audio/mpeg');
  return { url, seconds, chapters, bytes: buf.length, format: main };
}

const parts = (g) => (g?.parts || []).filter((p) => p.script?.trim());
export function speakingOrder(b) {
  const list = [b.intro, b.drive];
  for (const s of b.stories) list.push(s, s.exchange?.question, s.exchange?.answer, s.aside, s.toss);
  list.push(b.outro, b.scoreboard, ...parts(b.spark), ...parts(b.mystery), b.lightning, ...parts(b.buzz));
  return list.filter((x) => x?.script?.trim());
}

// The whole thing, inside the function's time limit.
export async function produceShow(req, b, { pm = false, started = Date.now() } = {}) {
  const studio = { voice: 'fish', writer: null, recording: null };
  try { studio.writer = await writeConversation(req, b, { pm }); }
  catch (e) {
    studio.writer = { error: e.message.slice(0, 200), code: e.code || null };
    for (const s of b.stories) { s.publisherScript = s.script; s.script = cleanFallback(s); }
  }
  studio.spend = await spendThisMonth().catch(() => null);
  const folder = `briefings/${b.date}${pm ? '/pm' : ''}`;
  studio.recording = await recordSegments(req, folder, speakingOrder(b), started + 700e3);
  try {
    const full = await buildFullAudio(folder, showOrder(b));
    if (full) { b.full = full; b.totalSeconds = full.seconds; b.voice = 'fish'; }
  } catch (e) { studio.recording.joinError = e.message.slice(0, 200); }
  b.studio = studio;
  return b;
}

export { HOSTS };
