// Publisher editions and playback helpers for archived MP3s.
import { freeShow } from './free-show.js';
import { driveConditions } from './drive.js';
import { commute, commuteReady, MORNING_LEAVE } from './commute.js';
import { loadJSON } from './store.js';
import { weekdayHouston, houstonMinutes } from './util.js';
import { scoreboardAfter, transitionAt } from './transitions.js';

export function nextShowPhrase(weekendMode = 'light', date = new Date()) {
  const d = weekdayHouston(date);
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  if (weekendMode === 'off' && (d === 5 || d === 6)) return { when: 'Monday', today: names[d] };
  return { when: 'tomorrow', today: names[d] };
}

export const SECTION_ORDER = ['top', 'houston', 'politics', 'money', 'tech', 'culture', 'sports'];

export function mixGuide(interests = {}) {
  const label = { top: 'top news', politics: 'politics', houston: 'Houston', tech: 'tech & AI', money: 'money', culture: 'pop culture', sports: 'sports' };
  const e = Object.entries(interests).filter(([k]) => label[k]).sort((a, b) => b[1] - a[1]);
  const more = e.filter(([, v]) => v >= 4).slice(0, 2).map(([k]) => label[k]);
  const less = e.filter(([, v]) => v <= -4).slice(-2).map(([k]) => label[k]);
  const out = [];
  if (more.length) out.push(`She engages most with ${more.join(' and ')}: give those one extra story each.`);
  if (less.length) out.push(`She often skips ${less.join(' and ')}: keep to one strong story there.`);
  return out.join(' ');
}

export function smoothOrder(stories) {
  const heavy = (x) => x.tone === 'serious' && /crime|kill|dead|death|dies|died|murder|shoot|shot|stab|remains|bod(y|ies)|abuse|exploit|earthquake|crash|cancer|disaster|war\b|attack/i.test(`${x.headline} ${x.gist || ''}`);
  let i = 0;
  while (i < stories.length) {
    let j = i; while (j < stories.length && stories[j].cat === stories[i].cat) j++;
    const group = stories.slice(i, j).sort((a, b) => (b.importance || 5) - (a.importance || 5));
    for (let k = 1; k < group.length; k++) {
      if (heavy(group[k - 1]) && heavy(group[k])) {
        const m = group.findIndex((x, n) => n > k && !heavy(x));
        if (m > 0) group.splice(k, 0, group.splice(m, 1)[0]);
      }
    }
    stories.splice(i, j - i, ...group);
    i = j;
  }
  return stories;
}

const LEAD_IN = /^(?:(?:alright|all right|okay|ok|so|well|now|and|plus)[,!.]?\s+)?(?:here'?s|here is|this one|this next one|we'?ve got|we have|time for|let'?s (?:talk|turn|look|head|switch)|get this|in (?:some )?(?:sad|good|big|exciting|other) news|heads up|big news)\b/i;
export function stripLeadIn(script) {
  const text = String(script || '').trim();
  const m = text.match(/^[^.!?]+[.!?]+\s*/);
  if (!m || !LEAD_IN.test(m[0]) || /\d/.test(m[0]) && !/^(?:alright|okay|so)/i.test(m[0])) return text;
  const rest = text.slice(m[0].length).trim();
  return rest.split(/\s+/).length >= 80 ? rest : text;
}

async function driveData(weekend, { home = false, leave = MORNING_LEAVE, liveTrip = null } = {}) {
  const label = `${((leave.h + 11) % 12) + 1}:${String(leave.m).padStart(2, '0')}`;
  const [drive, trip] = await Promise.all([
    driveConditions({ hour: leave.h, label }).catch(() => null),
    liveTrip || (!weekend && commuteReady() ? commute({ departAt: home && houstonMinutes() >= leave.h * 60 + leave.m - 20 ? 'now' : leave, home }).catch((e) => ({ error: e.message })) : null),
  ]);
  return { drive, trip: trip && !trip.error ? trip : null, tripError: trip?.error || null };
}

export const PUBLIC_SHOW = 'Plugged In Houston';
const PUBLIC_SEG_TITLE = { intro: 'Good morning, Houston', outro: 'See you tomorrow' };
export function publicStories(b) {
  return (b.stories || []).filter((s) => s.audio?.url && !(s.sources || []).some((x) => x.newsletter) && !/\bNikki\b/.test(s.script || ''));
}

function expand(seg) {
  if (!seg?.parts?.length) return seg?.audio ? [seg] : [];
  if (!seg.parts.some((p) => p.audio)) return [];
  return seg.parts.flatMap((p, i) => {
    if (p.pause) return { sting: p.pause, cont: i > 0 };
    p.cid = i === 0 ? seg.id : null; p.cont = i > 0;
    // A clock while she works out the mystery, and a low note before the answer.
    return p.audio ? [p.before && { sting: p.before, cont: true }, p, p.after && { sting: p.after, cont: true }] : null;
  }).filter(Boolean);
}

// Shows written as a conversation carry their own running order.
function conversationOrder(b) {
  const o = [], stories = Object.fromEntries(b.stories.map((s) => [s.id, s]));
  for (const { id, sting } of b.rundown) {
    const segs = stories[id] ? [stories[id]] : b[id]?.parts ? expand(b[id]) : [b[id]];
    // Only whole segments: half a mystery is worse than none.
    if (!segs.length || !segs.every((x) => x && (x.sting || x.audio?.url)) || b[id]?.parts?.some((p) => !p.pause && !p.audio?.url)) continue;
    if (sting) o.push({ sting });
    o.push(...segs);
  }
  return [...o, { sting: 'close' }];
}

export function showOrder(b) {
  if (b.rundown?.length) return conversationOrder(b);
  const o = [{ sting: 'open' }, b.intro];
  if (b.drive?.audio) o.push(b.drive);
  const stories = b.stories.filter((s) => s.audio?.url);
  const after = b.scoreboard?.audio?.url ? scoreboardAfter(stories) : -1;
  let hasToss = false;
  stories.forEach((s, i) => {
    // Music only marks a new section; within a section a short breath keeps it moving.
    const newSection = i === 0 || s.cat !== stories[i - 1].cat;
    // A co-host handoff is the transition by itself: no music after it.
    if (!hasToss) o.push({ sting: newSection ? 'between' : 'breath' });
    o.push(s);
    // The co-host's question and the answer, or a quick reaction, stay inside the story's chapter.
    if (s.exchange?.question?.audio?.url && s.exchange?.answer?.audio?.url)
      o.push({ ...s.exchange.question, cid: null, cont: true }, { ...s.exchange.answer, cid: null, cont: true });
    if (s.aside?.audio?.url) o.push({ ...s.aside, cid: null, cont: true });
    const toss = transitionAt(stories, i, after);
    hasToss = Boolean(toss);
    if (toss) o.push({ ...toss, cid: null, cont: true });
    if (i === after) o.push({ sting: 'between' }, b.scoreboard);
  });
  if (b.buzz) { const z = expand(b.buzz); if (z.length) o.push({ sting: 'segment' }, ...z); }
  if (b.spark) { const x = expand(b.spark); if (x.length) o.push({ sting: 'segment' }, ...x); }
  if (b.trivia) { const t = expand(b.trivia); if (t.length) o.push({ sting: 'segment' }, ...t); }
  if (b.lightning?.audio) o.push({ sting: 'segment' }, b.lightning);
  if (b.mystery) { const m = expand(b.mystery); if (m.length) o.push({ sting: 'mystery' }, ...m); }
  o.push({ sting: 'segment' }, b.outro, { sting: 'close' });
  return o;
}

export const DAY_THEMES = ['Sunday slow morning', 'Monday motivation: a fresh-start energy', 'Try-something-new Tuesday', 'Wonder Wednesday: curiosity about how the world works', 'Throwback Thursday: a nod to a moment from history', 'Fun Friday: weekend energy and a little celebration', 'Saturday unplugged'];

export async function buildBriefing(req, { mode = 'full', count = 14, interests = {}, weekend = false, weekendMode = 'light', liveTrip = null, drop = null, as = null } = {}) {
  return freeShow(req,{mode,count,weekend,interests,drop,as,roads:()=>driveData(weekend,{liveTrip})});
}

export async function buildEvening(req, { leave = { h: 17, m: 0 }, count = 8, liveTrip = null, mode = 'full' } = {}) {
  return freeShow(req,{pm:true,mode,count,roads:()=>driveData(false,{home:true,leave,liveTrip})});
}

export async function refreshEveningDrive(req, { leave = { h: 17, m: 0 }, liveTrip = null } = {}) {
  return (await freeShow(req,{pm:true,mode:'drive',roads:()=>driveData(false,{home:true,leave,liveTrip})})).driveRefreshed;
}

export async function reviewShow(req, { edition = 'am', force = false } = {}) {
  return {skipped:'Publisher excerpts use source checks during selection'};
}

export async function repairEveningClips(req, date) {
  return loadJSON('briefings/'+date+'-pm.json');
}
