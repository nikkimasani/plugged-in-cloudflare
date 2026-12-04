import { fetchAll, articleText } from './feeds.js';
import { chatJSON, speak, DEFAULT_VOICE } from './ai.js';
import { saveJSON, saveFile, loadJSON } from './store.js';
import { CATEGORIES } from './sources.js';
import { todayKey, prettyDate, hash, mapLimit } from './util.js';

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
- Sound like a sharp friend, not a press release and not a robot.`;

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

async function writeStory(req, plan, items) {
  const picked = plan.items.map((i) => items[i]).filter(Boolean).slice(0, 4);
  if (!picked.length) return null;
  // Give the writer real article text, not just headlines.
  const material = await Promise.all(picked.map(async (it) => ({
    outlet: it.outlet, title: it.title, published: it.published, link: it.link,
    summary: it.summary.slice(0, 1500),
    article: it.summary.length > 900 ? '' : await articleText(it.link, 3000),
  })));
  const system = `You write stories for Plugged In. ${STYLE}`;
  const user = `Write one story (category: ${CAT_LABEL[plan.cat] || plan.cat}; angle: ${plan.angle || 'n/a'}) from this source material:
${JSON.stringify(material)}

Return JSON with exactly these fields:
{
 "headline": "max 12 words, specific, no clickbait",
 "teaser": "max 9 words, for a spoken rundown of the show",
 "gist": "2-3 sentences, max 50 words: what happened and why it matters",
 "full": "3-5 short paragraphs separated by \\n\\n, 150-230 words total: what happened, the key details, the context, what happens next",
 "whyItMatters": "one sentence, max 25 words, tied to everyday life where possible",
 "simpler": "the whole story explained to a 12-year-old in 2 sentences",
 "word": {"term": "one richer vocabulary word that genuinely fits this story (not jargon, not a name)", "definition": "plain-English meaning, max 14 words", "inContext": "a sentence from your story that uses the word"},
 "script": "what the host says out loud: 220-290 words. Open with a hook sentence, then the story in plain spoken English, use the level-up word once naturally and briefly say what it means, end with a line that starts 'Quick recap:' and restates the story in one sentence. No headings, no URLs, no emojis, spell out symbols (say 'percent', 'dollars')."
}
The level-up word must appear in "full" or "gist" too, exactly as spelled in "term".`;
  const s = await chatJSON(req, { system, user, temperature: 0.6, maxTokens: 2500 });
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
    script: scrub(s.script),
    sources: picked.map((p) => ({ name: p.outlet, url: p.link, newsletter: p.newsletter })),
    publishedAt: picked.map((p) => p.published).filter(Boolean).sort().pop() || null,
  };
}

async function voice(req, date, seg, voiceId) {
  const { buf, type, voice: used, fallbackFrom, fallbackError } = await speak(req, seg.script, voiceId);
  const ext = type === 'audio/wav' ? 'wav' : type === 'audio/ogg' ? 'ogg' : 'mp3';
  const url = await saveFile(`briefings/${date}/${seg.id}-${hash(seg.script, 8)}.${ext}`, buf, type);
  return { url, type, bytes: buf.length, voice: used, fallbackFrom: fallbackFrom || null, fallbackError: fallbackError ? String(fallbackError).slice(0, 300) : null, seconds: wordsToSeconds(seg.script) };
}

function introScript(stories, when) {
  const first = stories.slice(0, 4).map((s) => s.teaser.replace(/[.!]+$/, ''));
  const list = first.length > 1 ? `${first.slice(0, -1).join(', ')}, and ${first.at(-1)}` : first[0] || 'the news';
  return `Good morning, Nikki. It's ${when}, and you're plugged in. ${stories.length} stories on today's drive. Coming up: ${list}. If you zone out, tap back and I'll run that story again. Here we go.`;
}

function outroScript(stories) {
  const words = stories.map((s) => s.word?.term).filter(Boolean).slice(0, 5);
  const w = words.length ? ` Today's level-up words: ${words.join(', ')}. They're saved in your Words tab.` : '';
  return `That's your briefing.${w} The live feed will keep you posted through the day. Drive safe, and go get it.`;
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
    const written = (await mapLimit(plans, 4, (p) => writeStory(req, p, fresh))).filter((s) => s && !s.error);
    const known = new Set(existing.stories.map((s) => s.id));
    const added = written.filter((s) => !known.has(s.id)).map((s) => ({ ...s, late: true }));
    await mapLimit(added, 4, async (s) => { s.audio = await voice(req, date, s, voiceId); });
    const stories = [...existing.stories, ...added.filter((s) => s.audio?.url)];
    const outro = { id: 'outro', kind: 'outro', script: outroScript(stories) };
    outro.audio = await voice(req, date, outro, voiceId);
    const briefing = { ...existing, stories, outro, updatedAt: new Date().toISOString(), topup: { added: added.length } };
    briefing.totalSeconds = [briefing.intro, ...stories, outro].reduce((t, s) => t + (s?.audio?.seconds || 0), 0);
    await saveJSON(path, briefing);
    await saveJSON('briefings/latest.json', briefing);
    return briefing;
  }

  const t = { fetched: Date.now() - started };
  const plans = await planStories(req, items, { count });
  t.planned = Date.now() - started;
  const written = await mapLimit(plans, 6, (p) => writeStory(req, p, items));
  t.written = Date.now() - started;
  const writeErrors = written.map((w, i) => (w?.error ? `${plans[i]?.cat}: ${w.error}` : !w ? `${plans[i]?.cat}: empty` : null)).filter(Boolean);
  const stories = written.filter((s) => s && !s.error && s.headline);
  if (stories.length < 4) throw new Error(`Only ${stories.length} stories were written.`);

  const intro = { id: 'intro', kind: 'intro', script: introScript(stories, when) };
  const outro = { id: 'outro', kind: 'outro', script: outroScript(stories) };
  const segments = [intro, ...stories, outro];
  await mapLimit(segments, 3, async (seg) => {
    for (let attempt = 0; attempt < 3 && !seg.audio; attempt++) {
      try { seg.audio = await voice(req, date, seg, voiceId); delete seg.audioError; }
      catch (e) { seg.audioError = e.message; await new Promise((r) => setTimeout(r, /429|rate/i.test(e.message) ? 13000 : 2000)); }
    }
  });
  t.voiced = Date.now() - started;

  const briefing = {
    date, when, mode: 'full', voice: voiceId,
    builtAt: new Date().toISOString(),
    buildSeconds: Math.round((Date.now() - started) / 1000),
    intro, outro, stories,
    totalSeconds: segments.reduce((t, s) => t + (s.audio?.seconds || 0), 0),
    sourceReport: report,
    diagnostics: { plans: plans.length, written: stories.length, writeErrors, timingsMs: t },
  };
  await saveJSON(path, briefing);
  await saveJSON('briefings/latest.json', briefing);
  return briefing;
}
