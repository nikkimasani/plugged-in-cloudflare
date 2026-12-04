import { fetchAll, articleText } from './feeds.js';
import { chatJSON, speak, DEFAULT_VOICE } from './ai.js';
import { saveJSON, saveFile, loadJSON } from './store.js';
import { CATEGORIES } from './sources.js';
import { todayKey, prettyDate, hash, mapLimit } from './util.js';
import { joinMp3 } from './mp3.js';

const CAT_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label]));

const STYLE = `House style for Plugged In (a personal news briefing for Nikki, a marketing lead in Houston who loses focus with wordy coverage):
- Lead with the point. Short sentences. Plain words. About an 8th–9th grade reading level.
- Explain any jargon in the same sentence, in everyday terms.
- Concrete beats abstract: names, numbers, places, what changes for real people.
- Neutral and fair on politics: report what happened and what each side says; no opinions.
- Never invent facts, quotes or numbers. Use only the source material given. If details are thin, say what is known and stop.
- Never add or change anyone's title or role (e.g. 'former', 'ex-'); use titles exactly as the sources do.
- Plain text only: no markdown, no asterisks, no backticks.
- Banned phrases: delve, landscape, navigate, tapestry, game-changer, "in today's fast-paced world", "it's worth noting", "buckle up", "in a shocking turn", "let's dive in".
- Sound like a sharp friend, not a press release and not a robot.
- Never address the listener by name and never say 'Nikki' in a story; the show's greeting already does that once.`;

const stripRecap = (t) => String(t ?? '').replace(/\s*(Quick recap|Recap|In short|To recap)\s*[:,][\s\S]*$/i, '').replace(/^(Hey|Hi|Good morning),?\s+Nikki[.,!]?\s*/i, '').replace(/,?\s*Nikki([.,!?])/g, '$1').trim();
const scrub = (t) => String(t ?? '').replace(/\*\*|__|`/g, '').replace(/^#+\s*/gm, '').trim();

function wordsToSeconds(text) {
  return Math.round((String(text).split(/\s+/).filter(Boolean).length / 155) * 60);
}

async function planStories(req, items, { count = 14, exclude = [] } = {}) {
  const list = items.slice(0, 170).map((it, i) => ({
    i, cat: it.cat, outlet: it.outlet, newsletter: it.newsletter || undefined,
    title: it.title, snippet: (it.summary || '').slice(0, 220), published: it.published,
  }));
  const system = `You are the editor of a spoken morning news briefing. ${STYLE}`;
  const user = `Pick ${count} stories for today's briefing from these feed items (JSON array below).
Rules:
- Merge items about the same event into one story (list all their indexes).
- Mix: about 2 top/breaking world or national, 2 politics, 2 Houston local, 2-3 tech & AI, 2 money/markets/business, 2 pop culture, 2 sports. Adjust if a category has nothing worthwhile.
- Prefer what is new in the last day, important, or genuinely interesting. Skip ads, sponsored posts, listicles, deals, horoscopes, and items with only a vague title.
- Items marked newsletter:true come from newsletters she subscribes to — include their best story when it is real news.
${exclude.length ? `- Do NOT pick anything about these already-covered stories: ${exclude.join(' | ')}` : ''}
- Order them for listening on a drive: strongest story first, alternate heavy and light, end on something fun.
Return JSON: {"stories":[{"cat":"top|politics|houston|tech|money|culture|sports","items":[indexes],"angle":"one line on what the story is"}]}

ITEMS:
${JSON.stringify(list)}`;
  const out = await chatJSON(req, { system, user, temperature: 0.3, maxTokens: 4000 });
  return (out.stories || []).filter((s) => Array.isArray(s.items) && s.items.length).slice(0, count);
}

const STORY_FIELDS = `{
 "headline": "max 12 words, specific, no clickbait",
 "teaser": "max 9 words, for a spoken rundown of the show",
 "gist": "2-3 sentences, max 50 words: what happened and why it matters",
 "full": "3-5 short paragraphs separated by \\n\\n, 150-230 words total: what happened, key details, context, what happens next",
 "whyItMatters": "one sentence, max 25 words, tied to everyday life where possible",
 "simpler": "the whole story explained to a 12-year-old in 2 sentences",
 "word": {"term": "one genuinely advanced but useful vocabulary word an educated adult would like to own (think precarious, tenuous, galvanize, candor, ubiquitous). Never a common word (no headline, superstar, milestone, strain), never jargon or a name", "definition": "plain-English meaning, max 14 words", "inContext": "a sentence from your story that uses the word"},
 "script": "what the host says out loud: 330-420 words (about two and a half minutes). Open with a hook sentence, then the story in plain spoken English with the useful context a listener needs (who the players are, how we got here, what it means for her day, wallet or city, what to watch next), use the level-up word once naturally and briefly say what it means and finish with a natural closing sentence about what to watch next. Do NOT add a recap or summary line, and do not greet the listener. No headings, URLs or emojis; spell out symbols (say 'percent', 'dollars')."
}`;

async function gatherMaterial(plan, items) {
  const picked = plan.items.map((i) => items[i]).filter(Boolean).slice(0, 4);
  const material = await Promise.all(picked.map(async (it) => ({
    outlet: it.outlet, title: it.title, published: it.published,
    summary: it.summary.slice(0, 1200),
    article: it.summary.length > 900 ? '' : await articleText(it.link, 2200),
  })));
  return { picked, material };
}

function toStory(plan, picked, s) {
  if (!s?.headline || !s?.script) return null;
  return {
    id: hash(picked.map((p) => p.link).join('|'), 10),
    cat: plan.cat,
    catLabel: CAT_LABEL[plan.cat] || plan.cat,
    headline: scrub(s.headline),
    teaser: scrub(s.teaser || s.headline),
    gist: scrub(s.gist),
    full: scrub(s.full),
    whyItMatters: scrub(s.whyItMatters),
    simpler: scrub(s.simpler),
    word: s.word && s.word.term ? { term: scrub(s.word.term).toLowerCase(), definition: scrub(s.word.definition), inContext: scrub(s.word.inContext) } : null,
    script: stripRecap(scrub(s.script)),
    sources: picked.map((p) => ({ name: p.outlet, url: p.link, newsletter: p.newsletter })),
    publishedAt: picked.map((p) => p.published).filter(Boolean).sort().pop() || null,
  };
}

// Writes several stories in one request (fewer calls = fits free-tier rate limits).
async function writeBatch(req, plans, items) {
  const packs = await Promise.all(plans.map((p) => gatherMaterial(p, items)));
  const system = `You write stories for Plugged In. ${STYLE}`;
  const user = `Write ${plans.length} separate stories, one per entry below, in the same order.
Each level-up word must appear in that story's "full" or "gist" exactly as spelled in "term". Use a different level-up word for every story; no word may repeat across the briefing.
${plans.map((p, i) => `### STORY ${i + 1} (category: ${CAT_LABEL[p.cat] || p.cat}; angle: ${p.angle || 'n/a'})\n${JSON.stringify(packs[i].material)}`).join('\n\n')}

Return JSON: {"stories":[ ...${plans.length} objects, each shaped like ${STORY_FIELDS} ]}`;
  const out = await chatJSON(req, { system, user, temperature: 0.6, maxTokens: 16000 });
  return plans.map((p, i) => toStory(p, packs[i].picked, out.stories?.[i]));
}

async function voice(req, date, seg, voiceId) {
  const { buf, type, voice: used, fallbackFrom, fallbackError } = await speak(req, seg.script, voiceId);
  const ext = type === 'audio/wav' ? 'wav' : type === 'audio/ogg' ? 'ogg' : 'mp3';
  const url = await saveFile(`briefings/${date}/${seg.id}-${hash(seg.script, 8)}.${ext}`, buf, type);
  seg._buf = buf;
  return { url, type, bytes: buf.length, voice: used, fallbackFrom: fallbackFrom || null, fallbackError: fallbackError ? String(fallbackError).slice(0, 300) : null, seconds: wordsToSeconds(seg.script) };
}

function introScript(stories, when) {
  const first = stories.slice(0, 4).map((s) => s.teaser.replace(/[.!]+$/, ''));
  const list = first.length > 1 ? `${first.slice(0, -1).join(', ')}, and ${first.at(-1)}` : first[0] || 'the news';
  return `Good morning, Nikki. It's ${when}, and you're plugged in. ${stories.length} stories on today's drive. Coming up: ${list}. Lost the thread? Press back and I'll replay the story. Here we go.`;
}

function outroScript(stories) {
  const words = stories.map((s) => s.word?.term).filter(Boolean).slice(0, 5);
  const w = words.length ? ` Today's level-up words: ${words.join(', ')}. They're saved in your Words tab.` : '';
  return `That's your briefing.${w} The live feed will keep you posted through the day. Drive safe, and go get it.`;
}

// One continuous MP3 for the whole show, with chapter times for each segment.
async function buildFullAudio(date, segments) {
  const clips = [];
  for (const seg of segments) {
    if (!seg?.audio?.url || seg.audio.type !== 'audio/mpeg') continue;
    let buf = seg._buf;
    if (!buf) { const r = await fetch(seg.audio.url); if (r.ok) buf = Buffer.from(await r.arrayBuffer()); }
    if (buf) clips.push({ id: seg.id, buf });
  }
  for (const seg of segments) if (seg) delete seg._buf;
  if (!clips.length) return null;
  const { buf, chapters, seconds } = joinMp3(clips);
  const url = await saveFile(`briefings/${date}/full-${hash(chapters.map((c) => c.id).join('|') + buf.length, 10)}.mp3`, buf, 'audio/mpeg');
  return { url, seconds, chapters, bytes: buf.length };
}

export async function buildBriefing(req, { mode = 'full', voiceId = DEFAULT_VOICE, count = 14 } = {}) {
  const started = Date.now();
  const date = todayKey();
  const when = prettyDate();
  const path = `briefings/${date}.json`;
  const existing = await loadJSON(path);

  const { items, report } = await fetchAll({ maxAgeHours: 30 });
  if (items.length < 10) throw new Error(`Only ${items.length} feed items came back; not enough to build a briefing.`);

  // Top-up: add only what broke (or landed in newsletters) after the main build.
  if (mode === 'topup' && existing?.stories?.length) {
    const builtAt = Date.parse(existing.builtAt);
    const usedLinks = new Set(existing.stories.flatMap((s) => s.sources.map((x) => x.url)));
    const fresh = items.filter((it) => !usedLinks.has(it.link) && (!it.published || Date.parse(it.published) > builtAt - 15 * 60e3));
    if (fresh.length < 3) return { ...existing, topup: { added: 0, reason: 'nothing new' } };
    const plans = await planStories(req, fresh, { count: 4, exclude: existing.stories.map((s) => s.headline) });
    const written = (await writeBatch(req, plans, fresh)).filter(Boolean);
    const known = new Set(existing.stories.map((s) => s.id));
    const added = written.filter((s) => !known.has(s.id)).map((s) => ({ ...s, late: true }));
    await mapLimit(added, 4, async (s) => { s.audio = await voice(req, date, s, voiceId); });
    const stories = [...existing.stories, ...added.filter((s) => s.audio?.url)];
    const outro = { id: 'outro', kind: 'outro', script: outroScript(stories) };
    outro.audio = await voice(req, date, outro, voiceId);
    const full = await buildFullAudio(date, [existing.intro, ...stories, outro]).catch((e) => ({ error: e.message }));
    const briefing = { ...existing, stories, outro, full, updatedAt: new Date().toISOString(), topup: { added: added.length } };
    briefing.totalSeconds = [briefing.intro, ...stories, outro].reduce((t, s) => t + (s?.audio?.seconds || 0), 0);
    [briefing.intro, ...briefing.stories, briefing.outro].forEach((x) => x && delete x._buf);
    await saveJSON(path, briefing);
    await saveJSON('briefings/latest.json', briefing);
    return briefing;
  }

  const t = { fetched: Date.now() - started };
  const plans = await planStories(req, items, { count });
  t.planned = Date.now() - started;
  const chunks = [];
  for (let i = 0; i < plans.length; i += 5) chunks.push(plans.slice(i, i + 5));
  const writeErrors = [];
  const batches = await mapLimit(chunks, 3, async (c, ci) => {
    try { return await writeBatch(req, c, items); }
    catch (e) { writeErrors.push(`batch ${ci + 1}: ${e.message.slice(0, 200)}`); return []; }
  });
  const written = batches.flat();
  t.written = Date.now() - started;
  written.forEach((w, i) => { if (!w) writeErrors.push(`story ${i + 1}: empty`); });
  const seenIds = new Set();
  const stories = written.filter((s) => s && s.headline && !seenIds.has(s.id) && seenIds.add(s.id));
  if (stories.length < 4) throw new Error(`Only ${stories.length} stories were written.`);

  const intro = { id: 'intro', kind: 'intro', script: introScript(stories, when) };
  const outro = { id: 'outro', kind: 'outro', script: outroScript(stories) };
  const segments = [intro, ...stories, outro];
  await mapLimit(segments, 6, async (seg) => {
    for (let attempt = 0; attempt < 3 && !seg.audio; attempt++) {
      try { seg.audio = await voice(req, date, seg, voiceId); delete seg.audioError; }
      catch (e) { seg.audioError = e.message; await new Promise((r) => setTimeout(r, /429|rate/i.test(e.message) ? 13000 : 2000)); }
    }
  });
  t.voiced = Date.now() - started;

  t.full = Date.now();
  const full = await buildFullAudio(date, segments).catch((e) => ({ error: e.message }));
  t.full = Date.now() - t.full;

  const briefing = {
    date, when, mode: 'full', voice: voiceId, full,
    builtAt: new Date().toISOString(),
    buildSeconds: Math.round((Date.now() - started) / 1000),
    intro, outro, stories,
    totalSeconds: segments.reduce((t, s) => t + (s.audio?.seconds || 0), 0),
    sourceReport: report,
    diagnostics: { plans: plans.length, written: stories.length, writeErrors, timingsMs: t },
  };
  segments.forEach((x) => delete x._buf);
  await saveJSON(path, briefing);
  await saveJSON('briefings/latest.json', briefing);
  return briefing;
}
