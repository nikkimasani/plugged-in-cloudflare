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
    have.push({
      id: String(n.id).slice(0, 40), from: String(n.from || '').slice(0, 120),
      outlet: s?.name || String(n.fromName || n.from || 'Newsletter').slice(0, 60), cat: s?.cat || 'top',
      subject: String(n.subject || '').slice(0, 200), date: n.date || new Date().toISOString(),
      text: String(n.text).replace(/\s+/g, ' ').slice(0, 12000),
    });
    ids.add(n.id); added++;
  }
  await saveJSON(path, have.slice(-40));
  return { added, total: have.length };
}

// Feed items in the same shape lib/feeds.js returns.
export async function newsletterItems() {
  const days = [todayKey(), todayKey(new Date(Date.now() - 86400e3))];
  const lists = await Promise.all(days.map((d) => loadJSON(`newsletters/${d}.json`).catch(() => null)));
  const cutoff = Date.now() - 36 * 3600e3;
  return lists.flat().filter(Boolean).filter((n) => Date.parse(n.date) > cutoff).map((n) => ({
    title: n.subject, link: `https://mail.google.com/mail/u/0/#all/${n.id}`, outlet: n.outlet, cat: n.cat,
    newsletter: true, inbox: true, published: new Date(n.date).toISOString(),
    summary: n.text.slice(0, 600), text: n.text, image: null,
  }));
}
