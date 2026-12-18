import { transitionScript } from './transitions.js';
export function validRewrite(line, original) {
  return !!transitionScript(line) && line.length <= Math.max(100, original.length * 1.15)
    && /[.!?]$/.test(line.trim()) && !/\b(good morning|good evening|maya|theo)\b/i.test(line)
    && (line.match(/\d+/g) || []).every(n => original.includes(n));
}
// The editor's listen: read the whole show in listening order, the way Nikki
// hears it, and fix what a listener would notice: the same news told twice,
// contradictions, lines that don't belong where they are, handoffs that don't
// match the next story, repeated titles or phrases. Not style nitpicks.
import { chatJSON } from './ai.js';

const MODEL = 'google/gemini-2.5-pro';
const clip = (t, n) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, n);

// Every spoken piece in order, with a stable key and a reference to edit in place.
export function showScript(b, order) {
  const out = [];
  for (const item of order) {
    if (!item || item.sting || !item.script) continue;
    if (item.kind === 'toss') {
      const story = b.stories.find((s) => s.id === item.fromStoryId);
      if (story?.toss) out.push({ key: `toss:${story.id}`, kind: 'handoff', host: story.toss.host, text: story.toss.script, ref: story.toss, story });
      continue;
    }
    if (b.stories.includes(item)) { out.push({ key: `story:${item.id}`, kind: 'story', host: item.host, text: item.script, headline: item.headline, ref: item }); continue; }
    const key = item.id || item.kind || `part-${out.length}`;
    out.push({ key, kind: item.kind || key.replace(/-\d+$/, ''), host: item.host, text: item.script, ref: item });
  }
  return out;
}

export async function editorListen(req, b, order, { weather = null, today = '' } = {}) {
  const pieces = showScript(b, order);
  const input = pieces.map((p) => ({ key: p.key, kind: p.kind, host: p.host, ...(p.headline ? { headline: p.headline } : {}), text: clip(p.text, p.kind === 'story' ? 1400 : 1200) }));
  const out = await chatJSON(req, {
    system: 'Nikki is the listener. Maya and Theo are hosts. Preserve the greeting to Nikki. You are the senior producer of a two-host news show doing a final listen before it airs. You fix only what a listener would actually notice as wrong or odd.',
    user: `Here is today's show, every spoken piece in the order it plays${weather ? `, plus the official forecast: ${JSON.stringify(weather)}` : ''}.
Today is ${today || b.date}. Your own background knowledge is out of date: who holds office, sports records, prices and anything else may have changed since you were trained. The stories were written from today's sources and already fact-checked, so NEVER judge whether a fact is true, or whether a year or date is "in the future", from your own knowledge. Only compare the pieces with each other and with the forecast.
Find real problems a listener would notice:
1. The same news, score or fact told twice (in two stories, or a story and the scoreboard, cold open, internet segment or sign-off). Teasers in the cold open are fine.
2. Contradictions: weather that disagrees between pieces or with the forecast, different numbers for the same thing, wrong day or date.
3. Lines that don't belong where they are: a greeting or "welcome back" mid-show, a sign-off phrase before the end, referring to something that wasn't said, talking to a host who isn't there.
4. A handoff that doesn't fit the story before it or the one after it, repeats the next story's opening, or makes a joke after a serious story.
5. The same title, phrase or sentence said twice in a row; a poem or riddle announced but not delivered.
Do NOT flag style, wording you'd merely prefer, or story choice.
For each problem pick one fix:
- "drop" for a handoff (removes it), or for a short part of the internet or spark segment. A story may be dropped ONLY when it tells the same news as an earlier story: then set "duplicateOf" to that earlier story's key. Never drop a story for any other reason.
- "rewrite" only for a handoff. Do not change the opening, closing, games, weather or reflection. For a handoff: give the full corrected text, same speaker, same length or shorter, changing only what's needed. Plain spoken words, no stage directions.
At most 6 fixes, most important first. If the show is clean, return an empty list.
Return JSON {"issues":[{"key":"piece key","problem":"one short sentence","action":"drop|rewrite","duplicateOf":"earlier story key, only for a dropped story","text":"full new text for rewrite"}]}
${JSON.stringify(input)}`,
    model: MODEL, temperature: 0.2, maxTokens: 12000,
  });
  const issues = Array.isArray(out?.issues) ? out.issues.slice(0, 6) : [];
  const changed = [];
  const applied = [];
  const dropStories = new Set();
  for (const issue of issues) {
    const piece = pieces.find((p) => p.key === issue?.key);
    if (!piece || ['intro','outro','drive','spark','trivia','mystery'].includes(piece.kind)) continue;
    if (issue.action === 'rewrite' && (piece.kind !== 'handoff' || !validRewrite(issue.text, piece.text))) continue;
    // The opening is never rewritten here: it carries the greeting and cold open.
    const rewritable = piece.kind !== 'story' && piece.key !== 'intro' && clip(issue.text, 2000).length > 10;
    const action = issue.action === 'rewrite' && rewritable ? 'rewrite' : issue.action === 'drop' ? 'drop' : null;
    if (!action) continue;
    if (action === 'drop') {
      if (piece.kind === 'handoff') delete piece.story.toss;
      else if (piece.kind === 'story') {
        // Only a true repeat of an earlier story that stays in the show, and at most one.
        const dupIdx = pieces.findIndex((p) => p.key === issue.duplicateOf && p.kind === 'story');
        if (dupIdx < 0 || dupIdx >= pieces.indexOf(piece) || dropStories.has(pieces[dupIdx].ref.id) || dropStories.size >= 1) continue;
        dropStories.add(piece.ref.id);
      }
      else if (/^(spark|buzz)-\d+$/.test(piece.key) && !/^(spark|buzz)-0$/.test(piece.key)) piece.ref.drop = true;
      else continue; // intro, weather, sign-off and the like are only ever rewritten
    } else {
      // Keep it no longer than the original, so a fix never bloats the show.
      piece.ref.script = issue.text.trim();
      delete piece.ref.audio;
      changed.push(piece.ref);
    }
    applied.push({ key: piece.key, problem: clip(issue.problem, 200), action });
  }
  if (dropStories.size) b.stories = b.stories.filter((s) => !dropStories.has(s.id));
  for (const seg of [b.spark, b.buzz]) if (seg?.parts) seg.parts = seg.parts.filter((p) => !p.drop);
  return { applied, changed, found: issues.length };
}
