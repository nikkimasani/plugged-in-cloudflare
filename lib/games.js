import { chatJSON } from './ai.js';
import { loadJSON, saveJSON } from './store.js';
import { todayKey, weekdayHouston, TZ } from './util.js';

// Games for the show and the Play tab: news trivia (daily), a five-day case
// (weekdays) and a two-minute mystery (weekends). Every game works both ways:
// spoken with think pauses on the drive, and playable in the app.
const RULES = `Plain text only, no markdown. Write for the ear: short sentences, contractions, natural rhythm. Family-friendly. Never say the listener's name. Spell out numbers the way a person says them.`;
const clean = (t) => String(t ?? '').replace(/[*_`#]/g, '').replace(/^\s*(Theo|Maya)\s*:\s*/i, '').replace(/^['"]|['"]$/g, '').replace(/\s+/g, ' ').trim();

// ---- Trivia: five fun general-knowledge questions a day (not news); three on air.
export async function writeTrivia(req) {
  const past = ((await loadJSON('games/trivia-past.json').catch(() => null)) || []).slice(-60);
  const user = `Make today's trivia round for a morning radio show: 5 fun general-knowledge questions, not about the news.
Mix the topics across the round: pop culture and music, movies and TV, science and nature, history, geography, food, sports, and one about Houston or Texas. Medium difficulty: gettable while driving, with a satisfying "oh!" when the answer lands. No trick questions, nothing grim.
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
Setting: somewhere in Houston (a real kind of place, like a Heights bungalow party, a Montrose art gallery, a Galveston ferry, a chili cook-off, a downtown office tower). Tone: Agatha Christie meets a local radio show: clever, warm, a little funny. No gore, no graphic violence, nothing sexual; the death happens off-page.
It must be fair-play: by the final chapter a careful listener can name the culprit from the clues. Exactly 4 suspects; one is guilty. Never name a character Maya or Theo (those are the hosts). Give at least one red herring.
Return JSON:
{"title":"The Case of ...","setting":"one sentence","victim":"one sentence on who died and how it was discovered, non-graphic",
 "suspects":[{"name":"first and last name","role":"who they are","motive":"one sentence","alibi":"one sentence"}],
 "culprit": 0,
 "chapters":[{"title":"short chapter title","script":"Maya narrates, 110-160 words, ends with 'Today's clue:' and one clear clue, then a question to think about on the drive","clue":"the clue in one sentence"}],
 "reveal":"Maya, 90-130 words, for the end of the last chapter: names the culprit and walks through the clues that prove it",
 "solution":"two sentences for the app"}
Chapter 1 introduces the setting, victim and all four suspects. Chapters start right in with the story: no greetings. The last chapter's script ends with the line 'Who did it? Stay with me.' instead of a question (the reveal follows). ${RULES}`;
  const c = await chatJSON(req, { system: 'You are a mystery writer who writes tight, fair-play radio mysteries.', user, temperature: 0.85, maxTokens: 16000 });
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
export async function minuteMystery(req) {
  const user = `Write a two-minute mystery for a weekend morning radio show, set somewhere in Houston. Fair-play, cozy, clever; nothing graphic.
Return JSON: {"title":"...","setup":"Maya, 140-190 words: the situation, three suspects with one detail each (never named Maya or Theo), and the key clues. Start right in with the story: no greeting, no 'good morning'. End with 'Who did it? Think it over.'","suspects":["name — who they are","name — who they are","name — who they are"],"culprit":0,"reveal":"Maya, 70-110 words: the answer and the one clue that gives it away"} ${RULES}`;
  const m = await chatJSON(req, { system: 'You write short fair-play mysteries for radio.', user, temperature: 0.85, maxTokens: 12000 });
  if (!m?.setup || !m?.reveal) throw new Error('mystery incomplete');
  const suspects = (m.suspects || []).slice(0, 3).map(clean);
  return {
    id: 'mystery', kind: 'minute', host: 'maya',
    parts: [{ id: 'mystery-0', host: 'maya', script: `Weekend two-minute mystery: ${clean(m.title)}. ${clean(m.setup)}` }, { pause: 'think' }, { id: 'mystery-1', host: 'maya', script: clean(m.reveal) }],
    game: { type: 'minute', title: clean(m.title), text: clean(m.setup), suspects, culprit: Math.max(0, Math.min(suspects.length - 1, Number(m.culprit) || 0)), reveal: clean(m.reveal) },
  };
}
