import { chatJSON } from './ai.js';
import { loadJSON, saveJSON } from './store.js';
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
  const user = `Solve this mystery using only what is given. Return JSON {"culprit": index, "reasoning": "one sentence", "difficulty": "too easy|good|unfair"}. "too easy" means the answer is obvious before the clues; "unfair" means the clues don't prove it.
${JSON.stringify({ scene: m.scene, suspects: m.suspects, clues: m.clues, question: m.question })}`;
  return chatJSON(req, { system: 'You are a sharp puzzle tester.', user, temperature: 0.2, maxTokens: 6000 }).catch(() => null);
}

export async function minuteMystery(req) {
  const past = ((await loadJSON('games/minute-past.json').catch(() => null)) || []).slice(-30);
  const user = `Write a two-minute whodunit for a weekend morning radio show, set somewhere specific in Houston (pick something fresh${past.length ? `; not these settings or plots used before: ${past.map((x) => x.title).join('; ')}` : ''}). Cozy, clever, nothing graphic; a theft, a sabotage or a prank gone wrong is as good as a death (keep any death off-page).
${CRAFT}
Return JSON:
{"title":"The ... (short, intriguing)",
 "scene":"Maya narrates as the storyteller (she and Theo are never characters in the story), 70-100 words: where we are, what happened, who found it. Start right in, no greeting.",
 "suspects":[{"name":"first and last name (never Maya or Theo)","who":"who they are, under 8 words","statement":"what they told the detective, first person, 1-2 sentences"}],
 "clues":["three to four short, concrete observations, under 20 words each; one is the red herring"],
 "question":"the exact question to put to the listener, one sentence",
 "culprit": index of the guilty suspect (exactly 3 suspects),
 "tell":"the single contradiction that proves it, one sentence",
 "reveal":"Maya, 60-90 words: names the culprit and walks through the tell so it clicks; mentions why the red herring was misleading"}
${RULES}`;
  let m = null;
  for (let attempt = 0; attempt < 2 && !m; attempt++) {
    const out = await chatJSON(req, { system: 'You write short, genuinely clever fair-play mysteries for radio.', user, model: MYSTERY_MODEL, temperature: 0.95, maxTokens: 16000 });
    if (!out?.scene || !out?.reveal || (out.suspects || []).length < 3 || (out.clues || []).length < 3) continue;
    const check = await solveCheck(req, out);
    if (check && Number(check.culprit) === Number(out.culprit) && check.difficulty !== 'unfair' && (check.difficulty !== 'too easy' || attempt === 1)) m = out;
    else if (attempt === 1) m = out;
  }
  if (!m) throw new Error('mystery incomplete');
  const suspects = m.suspects.slice(0, 3).map((x) => ({ name: clean(x.name), who: clean(x.who), statement: clean(x.statement) }));
  const clues = m.clues.slice(0, 4).map(clean);
  await saveJSON('games/minute-past.json', [...past, { title: clean(m.title), at: new Date().toISOString() }].slice(-60)).catch(() => {});
  const spoken = `Weekend two-minute mystery: ${clean(m.title)}. ${clean(m.scene)} Three suspects. ${suspects.map((x) => `${x.name}, ${x.who}, says: ${x.statement}`).join(' ')} Now the clues. ${clues.map((c, i) => `${['One', 'Two', 'Three', 'Four'][i]}: ${c}`).join(' ')} ${clean(m.question)} Think it over.`;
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
