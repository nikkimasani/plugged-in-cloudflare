import { loadJSON, saveJSON } from './store.js';
import { todayKey } from './util.js';

// Newsletters from Nikki's Gmail, pushed nightly by the Google Apps Script in
// tools/gmail-newsletters.gs. Stored per day; the build reads the last two days.
export const SENDERS = [
  { match: /morningbrew\.com/i, name: 'Morning Brew', cat: 'money' },
  { match: /therundown\.ai/i, name: 'The Rundown AI', cat: 'tech' },
  { match: /theaireport/i, name: 'The AI Report', cat: 'tech' },
  { match: /lenny@substack|lennysnewsletter/i, name: "Lenny's Newsletter", cat: 'tech' },
  { match: /techscoop/i, name: 'Tech Scoop', cat: 'tech' },
  { match: /theskimm\.com/i, name: 'theSkimm', cat: 'top' },
  { match: /nytimes\.com/i, name: 'The New York Times', cat: 'top' },
  { match: /ascensionbrief@/i, name: 'The Daily Brief', cat: 'top' },
  { match: /plotdigest@/i, name: 'Your Plot Digest', cat: 'top' },
  { match: /emsnownews@/i, name: 'EMS Now News', cat: 'top' },
  { match: /theathletic\.com/i, name: 'The Athletic', cat: 'sports' },
  { match: /fanrecap\.com/i, name: 'Fan Recap (Texans and Rockets)', cat: 'sports' },
  { match: /join1440\.com/i, name: '1440 Daily Digest', cat: 'top' },
  { match: /thetechbuzz@/i, name: 'The Tech Buzz', cat: 'tech' },
  { match: /bayareatimes\.com/i, name: 'Bay Area Times', cat: 'tech' },
  { match: /post@substack\.com/i, name: 'The Substack Post', cat: 'culture' },
  { match: /thescene@substack/i, name: 'The Scene', cat: 'culture' },
  { match: /dailyjokedrop@/i, name: 'Daily Joke Drop', cat: 'joke', joke: true },
  // Reddit's trending and digest emails only; chat requests, replies and account mail are dropped.
  { match: /redditmail\.com/i, name: 'Reddit', cat: 'culture', skip: /chat|message|repl(y|ied)|mention|follow|upvote|award|verif|password|welcome|security|log ?in|sign ?in|code|birthday|account|moderat/i },
];

export async function saveNewsletters(list) {
  const day = todayKey();
  const path = `newsletters/${day}.json`;
  const have = (await loadJSON(path)) || [];
  const ids = new Set(have.map((x) => x.id));
  let added = 0;
  for (const n of list) {
    if (!n?.id || ids.has(n.id) || !n.text) continue;
    const s = SENDERS.find((x) => x.match.test(n.from || '')) || null;
    if (s?.skip && s.skip.test(String(n.subject || ''))) continue;
    have.push({
      id: String(n.id).slice(0, 40), from: String(n.from || '').slice(0, 120),
      outlet: s?.name || String(n.fromName || n.from || 'Newsletter').slice(0, 60), cat: s?.cat || 'top', joke: Boolean(s?.joke),
      subject: String(n.subject || '').slice(0, 200), date: n.date || new Date().toISOString(),
      text: String(n.text).replace(/\s+/g, ' ').slice(0, 12000),
    });
    ids.add(n.id); added++;
  }
  await saveJSON(path, have.slice(-90));
  return { added, total: have.length };
}

// Raw newsletters from the last 36 hours (jokes excluded).
async function recentNewsletters() {
  const days = [todayKey(), todayKey(new Date(Date.now() - 86400e3))];
  const lists = await Promise.all(days.map((d) => loadJSON(`newsletters/${d}.json`).catch(() => null)));
  const cutoff = Date.now() - 36 * 3600e3;
  return lists.flat().filter(Boolean).filter((n) => Date.parse(n.date) > cutoff && !n.joke);
}

const gmailLink = (id, k) => `https://mail.google.com/mail/u/0/${k ? `?s=${k}` : ''}#all/${id}`;

// Digest newsletters (theSkimm, 1440, Morning Brew...) carry many stories each.
// Split every newsletter into its separate stories with one AI call per batch,
// cached per newsletter id so each email is only split once.
async function splitNewsletters(req, list, { maxBatches = 4 } = {}) {
  const { chatJSON } = await import('./ai.js');
  const path = `newsletters/split-${todayKey()}.json`;
  const cache = (await loadJSON(path).catch(() => null)) || {};
  const prev = (await loadJSON(`newsletters/split-${todayKey(new Date(Date.now() - 86400e3))}.json`).catch(() => null)) || {};
  for (const [k, v] of Object.entries(prev)) if (!cache[k]) cache[k] = v;
  const todo = list.filter((n) => !cache[n.id]);
  const batches = [];
  for (let i = 0; i < todo.length && batches.length < maxBatches; i += 3) batches.push(todo.slice(i, i + 3));
  const save = async () => {
    const keep = {}; for (const n of list) if (cache[n.id]) keep[n.id] = cache[n.id];
    await saveJSON(path, keep).catch(() => {});
  };
  for (const batch of batches) {
    const user = `Below are ${batch.length} email newsletters. Pull out every distinct real news story in each one.
Rules:
- One entry per story. Skip ads, sponsors, promos, referral asks, polls, jokes, quotes of the day, deals, job boards, housekeeping and sign-offs.
- Most newsletters hold 2 to 8 stories (at most 8); a single-topic essay is one story.
- title: a specific news headline, max 14 words (not the email subject line).
- summary: 2 to 3 sentences with the key facts, names and numbers from the email.
- detail: up to 60 words of the email's own facts about this story, in plain prose.
- cat: one of top, politics, houston, tech, money, culture, sports.
Return JSON: {"newsletters":[{"id":"...","stories":[{"title":"","summary":"","detail":"","cat":""}]}]}

NEWSLETTERS:
${JSON.stringify(batch.map((n) => ({ id: n.id, outlet: n.outlet, subject: n.subject, text: n.text.slice(0, 6000) })))}`;
    try {
      const out = await chatJSON(req, { system: 'You extract news stories from newsletters accurately. Never invent facts.', user, temperature: 0.1, maxTokens: 16000 });
      for (const n of out?.newsletters || []) {
        if (!batch.some((b) => b.id === n.id)) continue;
        cache[n.id] = (n.stories || []).filter((x) => x?.title && x?.summary).slice(0, 10);
      }
      await save();
    } catch (e) { console.error('splitNewsletters', e.message); }
  }
  return cache;
}

const CATS = new Set(['top', 'politics', 'houston', 'tech', 'money', 'culture', 'sports']);

// Feed items in the same shape lib/feeds.js returns. With a request (AI
// access), each newsletter becomes one item per story it contains.
export async function newsletterItems(req, opts = {}) {
  const list = await recentNewsletters();
  const split = req ? await splitNewsletters(req, list, opts).catch(() => ({})) : {};
  return list.flatMap((n) => {
    const base = { outlet: n.outlet, newsletter: true, inbox: true, published: new Date(n.date).toISOString(), image: null };
    const stories = split[n.id];
    if (stories?.length) {
      return stories.map((s, k) => ({
        ...base, title: String(s.title).slice(0, 160), link: gmailLink(n.id, k + 1),
        cat: CATS.has(s.cat) ? s.cat : n.cat, summary: String(s.summary).slice(0, 600),
        text: `${s.summary}\n\n${s.detail || ''}`.trim(),
      }));
    }
    return [{ ...base, title: n.subject, link: gmailLink(n.id), cat: n.cat, summary: n.text.slice(0, 600), text: n.text }];
  });
}

// Today's joke from Daily Joke Drop, for Maya's sign-off.
export async function todaysJoke() {
  const days = [todayKey(), todayKey(new Date(Date.now() - 86400e3))];
  const lists = await Promise.all(days.map((d) => loadJSON(`newsletters/${d}.json`).catch(() => null)));
  const j = lists.flat().filter((n) => n?.joke).sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
  return j ? { subject: j.subject, text: j.text.slice(0, 1200) } : null;
}
