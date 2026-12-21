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
import { sensitiveTopic, transitionScript } from './transitions.js';

// ---- writing ---------------------------------------------------------------
const words = (t) => String(t || '').trim().split(/\s+/).filter(Boolean).length;
const numbers = (t) => (String(t).match(/\d[\d,.]*\d|\d/g) || []).map((n) => n.replace(/[,.]+$/, '').replace(/,/g, ''));
const SAFE_NAMES = new Set('I Maya Theo Nikki Houston Houstonians Texas Texans America American Americans US U.S. Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December Christmas Hanukkah New Year So And But Now Plus Also Okay Well Yes No Here There That This It Its It’s The A An If When While Meanwhile Still Then Next First And Oh Hey Wow Good Morning Evening'.split(' '));

// Every number and every proper name in the line must appear in the sources.
export function grounded(line, sources) {
  const src = String(sources).replace(/,/g, '');
  if (numbers(line).some((n) => !src.includes(n))) return false;
  const lower = src.toLowerCase();
  const names = String(line).split(/(?<=[.!?])\s+/).flatMap((sentence) =>
    sentence.split(/\s+/).slice(1).map((w) => w.replace(/^[“"‘'(]+|[”"’'),.;:!?]+$/g, '').replace(/[’']s$/, '')))
    .filter((w) => /^[A-Z][a-zA-Z.-]+$/.test(w) && !SAFE_NAMES.has(w));
  return names.filter((w) => !lower.includes(w.toLowerCase())).length === 0;
}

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
      serious: s.tone === 'serious' || sensitiveTopic(facts), outlet: s.sources?.[0]?.name, facts,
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
   "aside": "Optional. Spoken by the cohost right after the story, under 18 words: a natural reaction or the question a listener would ask. No facts, no numbers. Leave empty for serious stories. Use on 3 to 5 stories in the whole show.",
   "toss": "Optional. Spoken by next.host to move into the next story, under 18 words, a smooth bridge in plain words. Never repeat the next headline. Leave empty if this story or the next is serious, or if there is no next story."
 }],
 "closing": "Maya, under 25 words: a warm, human closing thought before the riddle answer. No new facts."
}`;
  const out = await chatJSON(req, { system: SYSTEM, user, temperature: 0.7, maxTokens: 9000, purpose: 'show-conversation' });
  const report = { model: TEXT_MODEL, rewritten: 0, kept: 0, asides: 0, tosses: 0, rejected: [] };
  const byId = new Map((out.stories || []).map((x) => [x.id, x]));
  for (const [i, s] of b.stories.entries()) {
    const w = byId.get(s.id), info = items[i];
    const sources = info.facts + ' ' + (s.sources || []).map((x) => x.name).join(' ');
    const script = String(w?.script || '').trim();
    if (script && words(script) >= 40 && words(script) <= 170 && grounded(script, sources)) {
      s.publisherScript = s.script; s.script = script; report.rewritten++;
    } else { report.kept++; if (script) report.rejected.push(s.id); }
    const aside = String(w?.aside || '').trim();
    delete s.aside;
    if (aside && !info.serious && words(aside) <= 22 && !/\d/.test(aside) && grounded(aside, sources) && report.asides < 5) {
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
  for (const s of b.stories) list.push(s, s.aside, s.toss);
  list.push(b.outro, b.scoreboard, ...parts(b.spark), ...parts(b.mystery), b.lightning, ...parts(b.buzz));
  return list.filter((x) => x?.script?.trim());
}

// The whole thing, inside the function's time limit.
export async function produceShow(req, b, { pm = false, started = Date.now() } = {}) {
  const studio = { voice: 'fish', writer: null, recording: null };
  try { studio.writer = await writeConversation(req, b, { pm }); }
  catch (e) { studio.writer = { error: e.message.slice(0, 200), code: e.code || null }; }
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
