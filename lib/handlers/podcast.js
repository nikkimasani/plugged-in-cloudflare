import { loadJSON } from '../store.js';
import { todayKey, hash, json } from '../util.js';
import { isOwner } from '../auth.js';

// Private podcast feed of the morning show, for Apple Podcasts (and CarPlay).
// GET /api/podcast?k=TOKEN  — the RSS feed (the token keeps it unguessable)
// GET /api/podcast?info=1   — passcode: the feed address to follow
const ORIGIN = 'https://plugged-in-six.vercel.app';
export const feedToken = () => hash(`${process.env.APP_PASSCODE || ''}|${process.env.CRON_SECRET || ''}|podcast`, 24);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const stamp = (sec) => { const s = Math.max(0, Math.round(sec)); const m = Math.floor(s / 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const SEG = { intro: 'Good morning', drive: 'Your drive', lightning: 'Lightning round', outro: 'Word game and sign-off' };

export default async function handler(req, res) {
  if (req.query?.info) {
    if (!isOwner(req)) return json(res, 401, { ok: false, locked: true, error: 'Enter your passcode first.' });
    const url = `${ORIGIN}/api/podcast?k=${feedToken()}`;
    return json(res, 200, { ok: true, url, apple: url.replace(/^https:/, 'podcast:') });
  }
  if (req.query?.k !== feedToken()) return json(res, 404, { ok: false });

  const days = Array.from({ length: 8 }, (_, i) => todayKey(new Date(Date.now() - i * 86400e3)));
  const shows = (await Promise.all(days.map((d) => loadJSON(`briefings/${d}.json`).catch(() => null)))).filter((b) => b?.full?.url);

  const items = shows.map((b) => {
    const byId = Object.fromEntries((b.stories || []).map((s) => [s.id, s]));
    const notes = (b.full.chapters || []).map((c) => `${stamp(c.start)} ${SEG[c.id] || byId[c.id]?.headline || ''}`).join('\n');
    const words = (b.stories || []).map((s) => s.word?.term).filter(Boolean).slice(0, 6).join(', ');
    const desc = `${b.stories.length} stories with Maya and Theo.${b.drive?.line ? ` Drive: ${b.drive.line}.` : ''}${words ? ` Level-up words: ${words}.` : ''}\n\n${notes}`;
    const pub = new Date(b.updatedAt || b.builtAt).toUTCString();
    return `<item>
  <title>${esc(b.weekend ? `${b.when}: weekend edition` : b.when)}</title>
  <description>${esc(desc)}</description>
  <itunes:summary>${esc(desc)}</itunes:summary>
  <enclosure url="${esc(b.full.url)}" length="${b.full.bytes || 0}" type="audio/mpeg"/>
  <guid isPermaLink="false">plugged-in-${esc(b.date)}-${esc(hash(b.full.url, 8))}</guid>
  <pubDate>${pub}</pubDate>
  <itunes:duration>${Math.round(b.full.seconds || 0)}</itunes:duration>
  <itunes:episodeType>full</itunes:episodeType>
  <itunes:explicit>false</itunes:explicit>
</item>`;
  }).join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>Plugged In</title>
  <link>${ORIGIN}</link>
  <atom:link href="${ORIGIN}/api/podcast?k=${feedToken()}" rel="self" type="application/rss+xml"/>
  <language>en-us</language>
  <description>Nikki’s private morning news show with Maya and Theo. Not listed publicly.</description>
  <itunes:author>Plugged In</itunes:author>
  <itunes:image href="${ORIGIN}/icons/podcast-cover.jpg"/>
  <itunes:category text="News"><itunes:category text="Daily News"/></itunes:category>
  <itunes:explicit>false</itunes:explicit>
  <itunes:type>episodic</itunes:type>
  <itunes:block>Yes</itunes:block>
  <ttl>30</ttl>
${items}
</channel>
</rss>`;
  res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  return res.status(200).send(xml);
}
