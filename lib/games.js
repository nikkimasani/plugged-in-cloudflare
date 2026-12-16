import { chatJSON } from './ai.js';
import { BOOK_FEEDBACK_PREFIX, BOOK_GENRES, OWNED, FINISHED, TASTE, bookFeedbackPath, bookKey, bookPair, goodreadsShelf, preferredGenre } from './bookshelf.js';
import { SPARK_SOURCE_HOSTS, sparkSource } from './spark-sources.js';
import { fetchWithTimeout, mapLimit } from './util.js';
import { listPaths, loadJSON, saveJSON } from './store.js';
import { todayKey, weekdayHouston, TZ } from './util.js';

// Games for the show and the Play tab: news trivia (daily), a five-day case
// (weekdays) and a two-minute mystery (weekends). Every game works both ways:
// spoken with think pauses on the drive, and playable in the app.
// Mysteries need real reasoning: they use the stronger model.
const MYSTERY_MODEL = process.env.PLUGGED_MYSTERY_MODEL || 'google/gemini-2.5-pro';
const CRAFT = `What makes it good: the answer hinges on ONE specific, checkable contradiction (a suspect's own words clash with a physical clue or a fact a careful listener can work out: timing, weather, a detail they could only know if they were there, how something works). Never solvable by motive alone, by who seems shifty, or by a lucky guess. Every suspect has a believable reason to be suspected. Include one red-herring clue that points at an innocent person. The reveal should make the listener say "oh, of course". Avoid the tired clichés: snipped locks, muddy shoes, fingerprints, a dropped glove, a twin, a secret passage, the butler, "she was left-handed".`;
const RULES = `Plain text only, no markdown. Write for the ear: short sentences, contractions, natural rhythm. Family-friendly. Never say the listener's name. Spell out numbers the way a person says them.`;
const clean = (t) => String(t ?? '').replace(/[*_`#]/g, '').replace(/^\s*(Theo|Maya)\s*:\s*/i, '').replace(/^['"]|['"]$/g, '').replace(/\s+/g, ' ').trim();

// ---- Trivia: five fun general-knowledge questions a day (not news); three on air.
export async function writeTrivia(req) {
  const past = ((await loadJSON('games/trivia-past.json').catch(() => null)) || []).slice(-60);
  const user = `Make today's trivia round for a morning radio show: 5 fun general-knowledge questions, not about the news.
Mix the topics across the round: pop culture and music, movies and TV, science and nature, history, geography, food, sports, art and language. Medium difficulty: gettable while driving, with a satisfying "oh!" when the answer lands. No trick questions, nothing grim.
${past.length ? `Don't repeat these earlier questions: ${past.map((x) => x.q).join(' | ')}` : ''}
Return JSON:
{"questions":[{"q":"question, max 20 words","options":["A","B","C"],"answer":0,"why":"one fun sentence explaining the answer"}],
 "audio":["'Trivia time' line + question 1 read naturally with its three options (say 'A', 'B', 'or C')",
          "answer to question 1 with the fun fact in one sentence, then question 2 with options",
          "answer 2, then question 3 with options",
          "answer 3, then a quick score-yourself line ('three for three? you're plugged in'), max 12 words"]}
Exactly 5 questions with exactly 3 options each; the audio covers questions 1 to 3 only. Vary the answer position. Audio lines are exactly what Theo says: no speaker labels, no quotation marks. ${RULES}`;
  const out = await chatJSON(req, { system: 'You write a fun, fair daily trivia round for a two-host morning show. Theo, the dry co-host, runs it.', user, temperature: 0.8, maxTokens: 12000 });
  const questions = (out.questions || []).filter((q) => q?.q && Array.isArray(q.options) && q.options.length >= 2).slice(0, 5)
    .map((q) => ({ q: clean(q.q), options: q.options.slice(0, 4).map(clean), answer: Math.max(0, Math.min(q.options.length - 1, Number(q.answer) || 0)), why: clean(q.why) }));
  const audio = (out.audio || []).map(clean).filter(Boolean);
  if (questions.length < 3 || audio.length < 4) throw new Error('trivia incomplete');
  await saveJSON('games/trivia-past.json', [...past, ...questions.map((q) => ({ q: q.q }))].slice(-90)).catch(() => {});
  const parts = [];
  audio.slice(0, 4).forEach((script, i) => { if (i) parts.push({ pause: 'think' }); parts.push({ id: `trivia-${i}`, host: 'theo', script }); });
  return { id: 'trivia', kind: 'game', host: 'theo', questions, parts };
}

// ---- Weekday case: generated once a week, one chapter a day, reveal on the last day.
const weekdayDates = () => {
  // This week's remaining weekdays, today included (Houston time).
  const out = []; const now = Date.now();
  for (let i = 0; i < 7; i++) { const d = new Date(now + i * 86400e3); const w = weekdayHouston(d); if (w === 0 || w === 6) { if (i > 0) break; continue; } out.push(todayKey(d)); }
  return out;
};

async function newCase(req, dates) {
  const n = dates.length;
  const user = `Write a cozy murder mystery for a morning radio show, told over ${n} short daily chapters (${dates.join(', ')}).
Setting: anywhere in the world with character (a seaside hotel, a jazz club, a museum gala, a ski lodge, a cooking competition, a train across Europe); pick something fresh. Tone: Agatha Christie meets a local radio show: clever, warm, a little funny. No gore, no graphic violence, nothing sexual; the death happens off-page.
It must be fair-play and challenging: by the final chapter a careful listener can name the culprit by connecting at least two clues across different days. Every fact needed is stated somewhere in the chapters (nothing from outside knowledge or only in the reveal), clues are neutral observations rather than conclusions, no single clue points straight at the culprit, and each suspect has something suspicious that only checks out on reflection. Exactly 4 suspects; one is guilty. Never name a character Maya or Theo (those are the hosts). Give at least one red herring.
Return JSON:
{"title":"The Case of ...","setting":"one sentence","victim":"one sentence on who died and how it was discovered, non-graphic",
 "suspects":[{"name":"first and last name","role":"who they are","motive":"one sentence","alibi":"one sentence"}],
 "culprit": 0,
 "chapters":[{"title":"short chapter title","script":"Maya narrates, 110-160 words, ends with 'Today's clue:' and one clear clue, then a question to think about on the drive","clue":"the clue in one sentence"}],
 "reveal":"Maya, 90-130 words, for the end of the last chapter: names the culprit and walks through the clues that prove it",
 "solution":"two sentences for the app"}
Chapter 1 introduces the setting, victim and all four suspects. Chapters start right in with the story: no greetings. The last chapter's script ends with the line 'Who did it? Stay with me.' instead of a question (the reveal follows). ${RULES}`;
  const c = await chatJSON(req, { system: `You are a mystery writer who writes tight, clever, fair-play radio mysteries. ${CRAFT}`, user, model: MYSTERY_MODEL, temperature: 0.9, maxTokens: 20000 });
  if (!c?.suspects?.length || !Array.isArray(c.chapters) || c.chapters.length < n) throw new Error('case incomplete');
  return {
    id: `case-${dates[0]}`, title: clean(c.title), setting: clean(c.setting), victim: clean(c.victim),
    suspects: c.suspects.slice(0, 4).map((x) => ({ name: clean(x.name), role: clean(x.role), motive: clean(x.motive), alibi: clean(x.alibi) })),
    culprit: Math.max(0, Math.min(3, Number(c.culprit) || 0)),
    chapters: c.chapters.slice(0, n).map((x, i) => ({ date: dates[i], title: clean(x.title), script: clean(x.script), clue: clean(x.clue) })),
    reveal: clean(c.reveal), solution: clean(c.solution), createdAt: new Date().toISOString(),
  };
}

export async function weekdayCase(req) {
  const today = todayKey();
  const state = (await loadJSON('games/case-current.json')) || null;
  let cs = state && state.chapters.some((c) => c.date === today) ? state : null;
  if (!cs) {
    const dates = weekdayDates();
    if (!dates.length) return minuteMystery(req);
    cs = await newCase(req, dates); await saveJSON('games/case-current.json', cs);
  }
  const idx = cs.chapters.findIndex((c) => c.date === today);
  const ch = cs.chapters[idx];
  const final = idx === cs.chapters.length - 1;
  const parts = [{ id: 'mystery-0', host: 'maya', script: `${idx === 0 ? `A new case starts today: ${cs.title}.` : `Back to ${cs.title}, chapter ${idx + 1}.`} ${ch.script}` }];
  if (final) parts.push({ pause: 'think' }, { id: 'mystery-1', host: 'maya', script: cs.reveal });
  return {
    id: 'mystery', kind: 'case', host: 'maya', parts,
    // What the app may show today: chapters so far; the answer only after the reveal.
    game: { type: 'case', id: cs.id, title: cs.title, setting: cs.setting, victim: cs.victim, suspects: cs.suspects, day: idx + 1, days: cs.chapters.length, final,
      chapters: cs.chapters.slice(0, idx + 1).map((c) => ({ date: c.date, title: c.title, text: c.script, clue: c.clue })),
      ...(final ? { culprit: cs.culprit, solution: cs.solution, reveal: cs.reveal } : {}) },
  };
}

// ---- Weekend: a two-minute mystery solved in one sitting.
// Written by the stronger model, then checked by a second pass that must solve
// it from the clues alone (and say how hard it was) before it goes on air.
async function solveCheck(req, m) {
  const user = `You are testing a whodunit before it airs. Solve it using ONLY what is written below; do not assume any outside fact that isn't stated.
Return JSON {"culprit": index or -1 if it can't be proven, "steps": ["each inference you needed, quoting the clue or statement it uses"], "singleClueGiveaway": true if one clue or statement alone points straight at the culprit, "missingFacts": ["any fact the solution relies on that is NOT stated"], "logicHolds": true if the intended reveal below is airtight, "difficulty": "easy|medium|hard"}
PUZZLE: ${JSON.stringify({ scene: m.scene, suspects: m.suspects, clues: m.clues, question: m.question })}
INTENDED ANSWER: suspect ${m.culprit}. REVEAL: ${m.reveal}`;
  return chatJSON(req, { system: 'You are a meticulous puzzle tester. Be strict.', user, model: MYSTERY_MODEL, temperature: 0.1, maxTokens: 12000 }).catch(() => null);
}

export async function minuteMystery(req) {
  const past = ((await loadJSON('games/minute-past.json').catch(() => null)) || []).slice(-30);
  const base = `Write a two-minute whodunit for a weekend morning radio show, set somewhere specific and vivid anywhere in the world (a bakery in Paris, a ski lodge, a recording studio, a cruise ship, a science fair; pick something fresh${past.length ? `; not these settings or plots used before: ${past.map((x) => x.title).join('; ')}` : ''}). Cozy, clever, nothing graphic; a theft, a sabotage or a prank gone wrong is as good as a death (keep any death off-page).
Design it like a real puzzle-maker, solution first:
1. Decide the culprit and a solution that takes TWO OR THREE inference steps, each one combining a statement with a clue (e.g. a statement + a clue reveals a time, and that time + another clue breaks an alibi).
2. Every fact the solver needs must be stated in the scene, statements or clues. Nothing from outside knowledge, nothing only revealed in the answer.
3. No single clue or statement may point straight at the culprit, and the guilty person must not be the only one who mentions the key thing. Each suspect should have something that looks suspicious; only one breaks under the logic.
4. Include one red herring that points convincingly at an innocent person, and give the innocent suspects small details that sound suspicious but check out.
5. Clues are neutral observations (times, objects, weather, what was seen), never conclusions like "the soil was deliberately flooded".
6. Challenging: a careful listener can solve it, but not on a first, casual guess.
Hosts Maya and Theo are never characters in the story; Maya narrates.
${CRAFT}
Return JSON:
{"title":"The ... (short, intriguing)",
 "scene":"Maya narrates as the storyteller, 80-120 words: where we are, what happened, who found it, and any timing facts the puzzle needs. Start right in, no greeting.",
 "suspects":[{"name":"first and last name","who":"who they are, under 8 words","statement":"what they told the detective, first person, 2-3 sentences"}],
 "clues":["four to five short, concrete, neutral observations, under 22 words each; one is the red herring"],
 "question":"the exact question to put to the listener, one sentence",
 "culprit": index of the guilty suspect (exactly 3 suspects),
 "tell":"the chain of reasoning in one or two sentences",
 "reveal":"Maya, 80-120 words: names the culprit, walks step by step through how the clues and statements prove it, and explains why the red herring and the other suspects were innocent"}
${RULES}`;
  let m = null, best = null, fallback = null;
  const log = [];
  for (let attempt = 0; attempt < 3 && !m; attempt++) {
    const out = await chatJSON(req, { system: 'You write genuinely clever, airtight, fair-play mysteries for radio.', user: base, model: MYSTERY_MODEL, temperature: 0.95, maxTokens: 20000 }).catch((e) => { log.push({ attempt, error: e.message.slice(0, 200) }); return null; });
    if (!out?.scene || !out?.reveal || (out.suspects || []).length < 3 || (out.clues || []).length < 4) { log.push({ attempt, error: 'incomplete' }); continue; }
    const c = await solveCheck(req, out);
    log.push({ attempt, title: out.title, check: c });
    const solved = c && Number(c.culprit) === Number(out.culprit) && c.logicHolds !== false;
    const complete = solved && !(c.missingFacts || []).length;
    if (complete && !c.singleClueGiveaway && c.difficulty !== 'easy') m = out;
    else if (complete && !best) best = out;
    else if (solved && !fallback) fallback = out;
  }
  await saveJSON('games/minute-debug.json', { at: new Date().toISOString(), log }).catch(() => {});
  m = m || best || fallback;
  if (!m) throw new Error('mystery incomplete');
  const suspects = m.suspects.slice(0, 3).map((x) => ({ name: clean(x.name), who: clean(x.who), statement: clean(x.statement) }));
  const clues = m.clues.slice(0, 5).map(clean);
  await saveJSON('games/minute-past.json', [...past, { title: clean(m.title), at: new Date().toISOString() }].slice(-60)).catch(() => {});
  const spoken = `Weekend two-minute mystery: ${clean(m.title)}. ${clean(m.scene)} Three suspects. ${suspects.map((x) => `${x.name}, ${x.who}, says: ${x.statement}`).join(' ')} Now the clues. ${clues.map((c, i) => `${['One', 'Two', 'Three', 'Four', 'Five'][i]}: ${c}`).join(' ')} ${clean(m.question)} Think it over.`;
  return {
    id: 'mystery', kind: 'minute', host: 'maya',
    parts: [{ id: 'mystery-0', host: 'maya', script: spoken }, { pause: 'think' }, { id: 'mystery-1', host: 'maya', script: clean(m.reveal) }],
    game: { type: 'minute', v: 2, title: clean(m.title), scene: clean(m.scene), suspects, clues, question: clean(m.question), culprit: Math.max(0, Math.min(2, Number(m.culprit) || 0)), tell: clean(m.tell), reveal: clean(m.reveal) },
  };
}

// ---- Word puzzle: a five-letter word to guess in six tries, with a hint.
export async function writeWordPuzzle(req) {
  const past = ((await loadJSON('games/words-past.json').catch(() => null)) || []).slice(-120);
  const user = `Pick today's answer for a five-letter word guessing game (six tries, letters turn green or yellow as you go).
Choose a common, everyday English word an adult knows instantly once solved: no plurals ending in S, no proper nouns, no obscure or offensive words, no past tense ending in ED.${past.length ? ` Never use these earlier answers: ${past.map((x) => x.answer).join(', ')}.` : ''}
Return JSON {"answer":"five lowercase letters","hint":"a playful, fair hint under 12 words that doesn't give it away","why":"one fun fact or note about the word, under 25 words"}`;
  for (let i = 0; i < 2; i++) {
    const out = await chatJSON(req, { system: 'You run a daily word game.', user, temperature: 1, maxTokens: 4000 }).catch(() => null);
    const answer = String(out?.answer || '').toLowerCase().trim();
    if (/^[a-z]{5}$/.test(answer) && !past.some((x) => x.answer === answer)) {
      await saveJSON('games/words-past.json', [...past, { answer, at: new Date().toISOString() }].slice(-200)).catch(() => {});
      return { answer, hint: clean(out.hint || ''), why: clean(out.why || '') };
    }
  }
  return null;
}

// The script sometimes announces the poem ("Here's a little poem...") and skips the
// lines. Make sure every line is actually read, right where the poem is introduced.
const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function ensurePoemRead(turns, poem) {
  if (!poem?.lines?.length) return turns;
  const all = norm(turns.map((t) => t.text).join(' '));
  const missing = poem.lines.filter((l) => norm(l) && !all.includes(norm(l)));
  if (missing.length <= poem.lines.length / 3) return turns; // already read (allowing small edits)
  const spoken = poem.lines.map((l) => (/[.,;:!?—-]$/.test(l.trim()) ? l.trim() : `${l.trim()},`)).join(' ').replace(/,$/, '.');
  const title = poem.title ? `It's called "${poem.title.replace(/["“”]/g, '')}."` : '';
  const at = turns.findIndex((t) => /\bpoem\b/i.test(t.text));
  if (at >= 0) {
    // Say the title once: drop any sentence in the lead-in that names it ("This poem is called...").
    const titleWords = norm(poem.title);
    const intro = (turns[at].text.match(/[^.!?]+[.!?]*["'”’]?\s*/g) || [turns[at].text])
      .filter((sentence) => !/\b(called|titled|named)\b/i.test(sentence) && !(titleWords && norm(sentence).includes(titleWords)))
      .join('').trim();
    const lead = /\bpoem\b/i.test(intro) ? intro : `${intro} Here's today's poem.`;
    turns[at] = { ...turns[at], text: `${lead} ${title} ${spoken}`.replace(/\s+/g, ' ').trim() };
  } else {
    turns.push({ host: 'maya', text: `Here's a little poem for today. ${title} ${spoken}`.replace(/\s+/g, ' ').trim() });
  }
  return turns;
}

// A short original poem worth hearing: one specific human moment, no stock images.
// Drafts three, keeps the strongest. Recent subjects are avoided.
async function writePoem(req, theme, recent = []) {
  const out = await chatJSON(req, {
    system: 'You are a contemporary poet writing short poems to be read aloud on morning radio. Your poems are specific, emotionally true and quietly surprising, never greeting-card verse.',
    user: `Write today's poem for a morning show. Maya reads it aloud in about 30 seconds, so it must be easy to follow by ear.
Today's theme: ${theme}. Let it touch the theme lightly; it doesn't have to mention it.
- Build it on one real, particular moment from ordinary adult life: a named object, a place, a person doing something (a bus driver waving, a mug with a chipped handle, a voicemail from a grandmother). Details a listener can see.
- It should mean something: by the end, the moment opens onto a feeling or truth (love, time, work, courage, home, change) without ever stating a moral.
- Banned: seeds and soil, sunrise-as-hope, wings, journeys, "a story to be told", "new beginnings", "the world awaits", "let your light shine", and any line that could be on a greeting card.
- Free verse or a loose form. Rhyme only if it is effortless; never twist a sentence to rhyme.
- 8 to 12 short lines, under 90 words. The last two lines turn or deepen it.
- Can be tender, funny or wistful. Plain words, strong verbs.
- Different subject from recent poems: ${JSON.stringify(recent.slice(-20))}.
Draft three different poems in your head, judge them on specificity, feeling and the ending, and return only the strongest.
Return JSON {"title":"2-5 words, specific","form":"free verse or the actual form","about":"one short phrase on the subject","lines":["..."]}`,
    model: MYSTERY_MODEL, temperature: 0.95, maxTokens: 8000,
  });
  const lines = (out?.lines || []).map(clean).filter(Boolean).slice(0, 14);
  return lines.length >= 4 ? { title: clean(out.title || ''), form: clean(out.form || ''), about: clean(out.about || ''), lines } : null;
}

// ---- Morning spark: a quote, a fun fact, an original poem and a book pick.
async function recentBookFeedback() {
  const paths = await listPaths(BOOK_FEEDBACK_PREFIX, 1000);
  const recent = paths.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt)).slice(0, 40);
  const entries = await mapLimit(recent, 6, async ({ path }) => [
    path.slice(BOOK_FEEDBACK_PREFIX.length, -5), await loadJSON(path).catch(() => null),
  ]);
  return Object.fromEntries(entries.filter(([, vote]) => vote));
}

export async function writeSpark(req) {
  const [history, shelf, votes] = await Promise.all([
    loadJSON('games/spark-past.json').catch(() => null),
    goodreadsShelf(fetchWithTimeout).catch(() => []),
    recentBookFeedback().catch(() => ({})),
  ]);
  const past = { quotes: [], facts: [], books: [], genres: [], ...history };
  const feedback = votes || {};
  const day = Math.floor(Date.parse(todayKey() + 'T00:00:00Z') / 86400e3);
  const genre = preferredGenre(feedback, past.genres, day);
  const themes = ['a slow Sunday', 'Monday motivation: fresh starts and momentum', 'try-something-new Tuesday', 'Wonder Wednesday: how the world works', 'Throwback Thursday: history and classics', 'Fun Friday: joy and play', 'an unplugged Saturday'];
  const loved = shelf.filter((b) => b.rating >= 4).map((b) => `${b.title} — ${b.author}`).slice(0, 40);
  const haveRead = [...OWNED, ...shelf.map((b) => `${b.title} — ${b.author}`)];
  // Two or three days a week, suggest something she already owns and hasn't finished.
  const have = new Set(haveRead.map((entry) => bookKey(...bookPair(entry))));
  const excluded = new Set([
    ...[...past.books.slice(-60), ...FINISHED].map((entry) => bookKey(...bookPair(entry))),
    ...shelf.filter((book) => book.shelf === 'read').map((book) => bookKey(book.title, book.author)),
    ...Object.entries(feedback).filter(([, vote]) => vote.action === 'read' || vote.action === 'less').map(([id]) => id),
  ]);
  const shelfPicks = [...new Set([...OWNED, ...shelf.filter((book) => book.shelf !== 'read').map((book) => `${book.title} — ${book.author}`)])]
    .filter((entry) => !excluded.has(bookKey(...bookPair(entry))));
  const shelfIds = new Set(shelfPicks.map((entry) => bookKey(...bookPair(entry))));
  const fromShelf = shelfPicks.length > 0 && [1, 3, 5].includes(weekdayHouston(new Date()));
  const ownedPrompt = `Choose a book she owns from these unread titles: ${shelfPicks.slice(0, 35).join('; ')}. Prefer ${genre} if available.`;
  const newPrompt = `Recommend a real book in ${genre}. Her taste: ${TASTE}${loved.length ? ` Favorites: ${loved.join('; ')}.` : ''} Exclude books she owns: ${haveRead.slice(0, 120).join('; ')}.`;
  const bookFields = '{"title":"exact title","author":"author","year":"publication year","genre":"' + BOOK_GENRES.join(' | ') +
    '","blurb":"two or three spoiler-free sentences in 35-60 words. Describe the actual premise, characters and stakes, or the subject and reading experience. Do not mention her reading history or other books.","takeaway":"one sentence on a theme or reading experience specific to this book"}';
  const user = `Put together today's "Morning spark" for a morning show: a little enlightenment to start the day. Not news, not local; wide-ranging and uplifting. Today's theme is ${themes[weekdayHouston(new Date())]}: let the quote, fact, poem and book lean into it.
Return JSON:
{"quote":{"text":"a short, exact quotation from an identifiable published work or recorded speech. Choose a line whose wording and attribution you know. Vary authors and subjects across days.","by":"the author or speaker","source":"the work or speech, with the chapter, letter, essay or date if known","url":"direct page containing the exact quote, or empty if unknown","context":"one or two sentences about what the author was describing in the original work. Skip a generic life lesson or a paraphrase of the quote."},
 "fact":{"title":"3-6 words naming the subject","text":"two sentences giving one well-established fact and explaining how or why it works. Name the actual subject, location or period where relevant. Preserve qualifications. Use a different field from recent facts.","url":"direct page supporting the fact, or empty if unknown","evidence":"exact excerpt from that page supporting both sentences, or empty if unknown"},
 "poem":{"title":"a title specific to the scene","form":"the actual form","lines":["4-10 original lines built around one concrete scene, action or observation. Vary the setting, subject and form across days. End on an image or action rather than a lesson."]},
 "book":${bookFields},
 "script":"Maya and Theo, 120-180 words total, written as a light back-and-forth with lines starting 'Maya:' or 'Theo:'. Maya opens with 'Morning spark.' and shares the quote, who said it and where, and a thoughtful line on it; Theo jumps in with the fun fact and a dry reaction; Maya ends with one short, warm line leading into today's poem (don't say its title or any of its lines; the poem is added right after). The book pick is added separately, so leave it out of the script. Playful, warm, quick."}
Book brief: ${fromShelf ? ownedPrompt : newPrompt}
Use direct quote and fact source links from these hosts when known: ${SPARK_SOURCE_HOSTS}.
Avoid repeats: quotes already used ${JSON.stringify(past.quotes.slice(-40))}; facts already used ${JSON.stringify(past.facts.slice(-40))}; books already picked ${JSON.stringify(past.books.slice(-60))}.
${RULES}`;
  const out = await chatJSON(req, { system: 'You curate a daily dose of wonder: accurate, varied and genuinely interesting. Never invent quotes or books.', user, model: MYSTERY_MODEL, temperature: 0.9, maxTokens: 12000 });
  if (!out?.quote?.text || !out?.fact?.text) throw new Error('spark incomplete');
  const validBook = async (book, owned) => {
    const title = clean(book?.title), author = clean(book?.author), blurb = clean(book?.blurb);
    const id = bookKey(title, author);
    if (!id || !blurb || excluded.has(id) || (owned ? !shelfIds.has(id) : have.has(id))) return null;
    if (!owned && book.genre !== genre) return null;
    const vote = feedback[id] || await loadJSON(bookFeedbackPath(id)).catch(() => null);
    if (vote?.action === 'read' || vote?.action === 'less') return null;
    return { id, title, author, year: clean(book.year), genre: BOOK_GENRES.includes(book.genre) ? book.genre : null, owned, blurb, takeaway: clean(book.takeaway) };
  };
  let book = await validBook(out.book, fromShelf);
  const [quoteLink, factLink, retry, poem] = await Promise.all([
    sparkSource(out.quote.url, out.quote.text, 16),
    sparkSource(out.fact.url, out.fact.evidence, 30),
    book ? null : chatJSON(req, {
      system: 'You recommend real books and write spoiler-free descriptions.',
      user: `${newPrompt} Skip these previous picks: ${JSON.stringify(past.books.slice(-60))}. Also skip ${JSON.stringify(out.book?.title || '')}. Return {"book":${bookFields}}.`,
      model: MYSTERY_MODEL, temperature: 0.7, maxTokens: 3000,
    }).catch(() => null),
    writePoem(req, themes[weekdayHouston(new Date())], past.poems || []).catch(() => null),
  ]);
  if (!book) book = await validBook(retry?.book, false);
  const spark = {
    quote: { text: clean(out.quote.text), by: clean(out.quote.by), source: clean(out.quote.source || ''), context: clean(out.quote.context || ''), link: quoteLink },
    fact: { title: clean(out.fact.title || 'Fun fact'), text: clean(out.fact.text), link: factLink },
    poem: poem || (out.poem?.lines?.length ? { title: clean(out.poem.title || ''), form: clean(out.poem.form || ''), lines: out.poem.lines.map(clean).slice(0, 12) } : null),
    book,
  };
  await saveJSON('games/spark-past.json', {
    quotes: [...past.quotes, spark.quote.by + ': ' + spark.quote.text.slice(0, 50)].slice(-120),
    facts: [...past.facts, spark.fact.title].slice(-120),
    books: book ? [...past.books, `${book.title} (${book.author})`].slice(-200) : past.books,
    genres: book?.genre ? [...past.genres, book.genre].slice(-20) : past.genres,
    poems: [...(past.poems || []), spark.poem ? `${spark.poem.title}: ${spark.poem.about || spark.poem.lines[0]}` : null].filter(Boolean).slice(-60),
  }).catch(() => {});
  // Split the dialogue into host turns for voicing.
  const turns = String(out.script || '').split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = /^(Maya|Theo)\s*:\s*(.+)$/i.exec(l);
    return m ? { host: m[1].toLowerCase(), text: clean(m[2]) } : null;
  }).filter(Boolean);
  if (!turns.length) turns.push({ host: 'maya', text: `Morning spark. ${spark.quote.text}, said ${spark.quote.by}. ${spark.fact.text}` });
  ensurePoemRead(turns, spark.poem);
  if (book) turns.push({ host: 'maya', text: `Today's book pick is ${book.title} by ${book.author}. ${book.blurb}` });
  const merged = [];
  for (const t of turns) { const last = merged[merged.length - 1]; if (last && last.host === t.host) last.text += ` ${t.text}`; else merged.push({ ...t }); }
  const parts = merged.map((t, i) => ({ id: `spark-${i}`, host: t.host, script: t.text, cont: i > 0 }));
  return { id: 'spark', kind: 'spark', parts, spark };
}

// ---- Joke of the day: real, proven jokes (dad jokes and clever one-liners)
// from public joke collections; the stronger model picks the funniest one.
async function jokeCandidates() {
  const out = [];
  const ua = { 'user-agent': 'PluggedIn (personal morning show)', accept: 'application/json' };
  await Promise.all([
    ...Array.from({ length: 8 }, () => fetchWithTimeout('https://icanhazdadjoke.com/', { headers: ua }, 6000)
      .then((r) => r.json()).then((d) => d?.joke && out.push({ src: 'dad', text: d.joke })).catch(() => {})),
    fetchWithTimeout('https://v2.jokeapi.dev/joke/Misc,Pun?safe-mode&blacklistFlags=nsfw,religious,political,racist,sexist,explicit&amount=10', { headers: ua }, 6000)
      .then((r) => r.json()).then((d) => (d?.jokes || []).forEach((j) => out.push({ src: 'jokeapi', text: j.type === 'twopart' ? `${j.setup} ${j.delivery}` : j.joke }))).catch(() => {}),
  ]);
  const seen = new Set();
  return out.filter((j) => j.text && j.text.length < 260 && !seen.has(j.text) && seen.add(j.text));
}

export async function writeJoke(req) {
  const past = ((await loadJSON('games/jokes-past.json').catch(() => null)) || []).slice(-150);
  const pastSet = new Set(past.map((x) => (x.setup || '').toLowerCase()));
  const cands = (await jokeCandidates()).filter((j) => !pastSet.has(j.text.toLowerCase()));
  const avoid = JSON.stringify(past.slice(-60).map((x) => x.setup));
  const user = `Pick today's joke to open a morning radio show. ${cands.length ? `Here are real jokes from joke collections:\n${JSON.stringify(cands.map((c, i) => ({ i, text: c.text })))}\nChoose the single funniest one: a great dad joke or a clever one-liner that gets a real laugh or a satisfying groan-then-grin. Skip anything mean, crude, confusing, or that needs a visual. If none of them is genuinely good, set "i": -1 and instead give a well-known, proven classic dad joke or one-liner that is not one of these earlier jokes: ${avoid}.` : `Give a well-known, proven classic dad joke or clever one-liner (the kind people actually retell), not one of these earlier jokes: ${avoid}.`}
Split it for the show: setup first, then the punchline (for a one-liner, the setup is the lead-in and the punchline is the twist).
Return JSON {"i": index or -1, "setup": "...", "punchline": "..."}`;
  const out = await chatJSON(req, { system: 'You have a great sense of humor and know which jokes actually land.', user, model: MYSTERY_MODEL, temperature: 0.4, maxTokens: 6000 });
  if (!out?.setup || !out?.punchline) return null;
  const joke = { setup: clean(out.setup), punchline: clean(out.punchline), source: '' };
  const raw = cands[Number(out.i)]?.text || joke.setup;
  await saveJSON('games/jokes-past.json', [...past, { setup: raw, at: new Date().toISOString() }].slice(-300)).catch(() => {});
  return joke;
}
