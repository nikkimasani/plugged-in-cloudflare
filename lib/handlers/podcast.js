import { loadJSON } from '../store.js';
import { todayKey, hash, json } from '../util.js';
import { isOwner } from '../auth.js';
import { PUBLIC_SHOW } from '../briefing.js';
import { currentShow } from '../current.js';

// Private podcast feed of the morning show, for Apple Podcasts (and CarPlay).
// GET /api/podcast?k=TOKEN  — the RSS feed (the token keeps it unguessable)
// GET /api/podcast?info=1   — passcode: the feed address to follow
const ORIGIN = 'https://plugged-in-six.vercel.app';
export const feedToken = () => hash(`${process.env.APP_PASSCODE || ''}|${process.env.CRON_SECRET || ''}|podcast`, 24);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const stamp = (sec) => { const s = Math.max(0, Math.round(sec)); const m = Math.floor(s / 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const SEG = { intro: 'Hello', drive: 'Your drive', lightning: 'Quick hits', outro: 'Riddle answer and sign-off', trivia: 'Trivia', spark: 'Before You Go: riddle and poem', buzz: "What the internet's talking about", scoreboard: 'The Sports Desk: scores', mystery: 'Mystery' };

// Public edition for Spotify: GET /api/show (no key). See publicFeed below.
// Alexa Flash Briefing feed: GET /api/alexa?k=TOKEN. Newest show first
// (drive-home edition after it's built, otherwise the morning show).
async function alexaFeed(req, res) {
  if (req.query?.k !== feedToken()) return json(res, 404, { ok: false });
  const { show: b } = await currentShow();
  if (!b?.full?.url) return json(res, 200, []);
  const pm = b.edition === 'pm';
  const item = {
    uid: `plugged-in-${b.date}${pm ? '-pm' : ''}-${hash(b.full.url, 8)}`,
    updateDate: new Date(b.updatedAt || b.builtAt || Date.now()).toISOString().replace(/\.\d{3}Z$/, '.0Z'),
    titleText: `Plugged In, ${pm ? 'drive home' : 'morning show'} for ${b.when}`,
    mainText: '',
    streamUrl: b.full.url,
    redirectionUrl: ORIGIN,
  };
  res.setHeader('cache-control', 'no-store');
  return json(res, 200, [item]);
}

// "Cuba After the Strike & Bing Crosby's Comeback", with the date where it helps.
const episodeTitle = (b) => {
  const day = b.edition === 'pm' ? `${b.when}: drive home` : b.weekend ? `${b.when}: weekend edition` : b.when;
  return b.title ? `${b.title} (${day.replace(/^(\w{3})\w*, (\w{3})\w* /, '$1, $2 ')})` : day;
};
// GET /episode/TOKEN/2026-12-28.mp3 (or -pm, or latest): sends the player to the
// newest recording of that show. "latest" is what a Siri shortcut plays.
const episodeURL = (ep) => `${ORIGIN}/episode/${feedToken()}/${ep}.mp3`;
async function episodeFile(req, res) {
  const ep = String(req.query.ep).replace(/\.mp3$/, '');
  let b = null;
  if (ep === 'latest') b = (await currentShow()).show;
  else if (/^\d{4}-\d{2}-\d{2}(-pm)?$/.test(ep)) b = await loadJSON(`briefings/${ep}.json`).catch(() => null);
  if (!b?.full?.url) return json(res, 404, { ok: false, error: 'No recording for that show' });
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Location', b.full.url);
  return res.status(302).end();
}

export default async function handler(req, res) {
  if (req.query?.__route === 'alexa') return alexaFeed(req, res);
  if (req.query?.__route === 'show' || req.query?.public === '1') return publicFeed(req, res);
  if (req.query?.info) {
    if (!isOwner(req)) return json(res, 401, { ok: false, locked: true, error: 'Enter your passcode first.' });
    const url = `${ORIGIN}/api/podcast?k=${feedToken()}&s=2`;
    return json(res, 200, { ok: true, url, apple: url.replace(/^https:/, 'podcast:'), latest: episodeURL('latest'), alexa: `${ORIGIN}/api/alexa?k=${feedToken()}` });
  }
  if (req.query?.k !== feedToken()) return json(res, 404, { ok: false });
  if (req.query?.ep) return episodeFile(req, res);

  const days = Array.from({ length: 8 }, (_, i) => todayKey(new Date(Date.now() - i * 86400e3)));
  const shows = (await Promise.all(days.flatMap((d) => [`briefings/${d}-pm.json`, `briefings/${d}.json`]).map((p) => loadJSON(p).catch(() => null)))).filter((b) => b?.full?.url && b.ready !== false && !(b.edition === 'pm' && [0, 6].includes(new Date(`${b.date}T12:00:00Z`).getUTCDay())));

  // Only the newest show is listed. With older ones in the feed, asking Siri to play
  // Plugged In could pick up a half-heard episode from another day, mid-story.
  shows.sort((a, c) => Date.parse(c.builtAt) - Date.parse(a.builtAt)).splice(1);
  const items = shows.map((b) => {
    const byId = Object.fromEntries((b.stories || []).map((s, i, l) => [s.id, { ...s, headline: s.section && s.section !== l[i - 1]?.section && !(s.section === 'The Sports Desk' && b.scoreboard) ? `${s.section}: ${s.headline}` : s.headline }]));
    const notes = (b.full.chapters || []).map((c) => `${stamp(c.start)} ${SEG[c.id] || byId[c.id]?.headline || ''}`).join('\n');
    const words = (b.stories || []).map((s) => s.word?.term).filter(Boolean).slice(0, 6).join(', ');
    const desc = `${b.stories.length} stories with Maya and Theo.${b.drive?.line ? ` Drive: ${b.drive.line}.` : ''}${words ? ` Level-up words: ${words}.` : ''}\n\n${notes}`;
    const ep = b.date + (b.edition === 'pm' ? '-pm' : '');
    // One show is one episode for good. A traffic update swaps the file behind the
    // same address instead of looking like a new episode that has to be fetched.
    const steady = b.date >= '2026-12-28';
    const pub = new Date(steady ? b.builtAt : b.updatedAt || b.builtAt).toUTCString();
    return `<item>
  <title>${esc(episodeTitle(b))}</title>
  <description>${esc(desc)}</description>
  <itunes:summary>${esc(desc)}</itunes:summary>
  <enclosure url="${esc(steady ? `${episodeURL(ep)}?b=${hash(String(b.builtAt), 6)}` : b.full.url)}" length="${b.full.bytes || 0}" type="audio/mpeg"/>
  <guid isPermaLink="false">plugged-in-${esc(ep)}-${esc(steady ? hash(String(b.builtAt), 6) : hash(b.full.url, 8))}</guid>
  <pubDate>${pub}</pubDate>
  <itunes:duration>${Math.round(b.full.seconds || 0)}</itunes:duration>
  <itunes:episodeType>full</itunes:episodeType>
  <itunes:explicit>false</itunes:explicit>
</item>`;
  }).join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${req.query?.s ? 'Plugged In with Maya and Theo' : 'Plugged In'}</title>
  <link>${ORIGIN}</link>
  <atom:link href="${ORIGIN}/api/podcast?k=${feedToken()}${req.query?.s ? '&amp;s=2' : ''}" rel="self" type="application/rss+xml"/>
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

// ---- Public feed (Spotify and any podcast app) ----
// Nothing personal: generic intro and sign-off, no newsletter-sourced stories,
// only Plugged In's own artwork, sources credited, AI voices disclosed.
const OWNER = () => process.env.PODCAST_EMAIL || 'nikkimasani@gmail.com';
async function publicFeed(req, res) {
  const days = Array.from({ length: 40 }, (_, i) => todayKey(new Date(Date.now() - i * 86400e3)));
  const shows = (await Promise.all(days.map((d) => loadJSON(`briefings/${d}.json`).catch(() => null)))).filter((b) => b?.public?.url);
  const items = shows.map((b) => {
    const byId = Object.fromEntries((b.stories || []).map((s) => [s.id, s]));
    const chapters = (b.public.chapters || []).map((c) => `${stamp(c.start)} ${byId[c.id]?.headline || (c.id === 'intro' ? 'Good morning, Houston' : 'See you tomorrow')}`).join('\n');
    const credits = (b.public.storyIds || []).map((id) => byId[id]).filter(Boolean)
      .map((s) => `${s.headline}: ${[...new Set((s.sources || []).map((x) => x.name))].join(', ')}`).join('\n');
    const desc = `Houston's morning news in plain English: ${b.public.storyIds.length} stories with Maya and Theo.\n\n${chapters}\n\nSources (each story is summarized in our own words from their reporting):\n${credits}\n\nMaya and Theo are AI voices. Stories are researched and written with AI from public news reports.`;
    return `<item>
  <title>${esc(b.when)}</title>
  <description>${esc(desc)}</description>
  <itunes:summary>${esc(desc)}</itunes:summary>
  <enclosure url="${esc(b.public.url)}" length="${b.public.bytes || 0}" type="audio/mpeg"/>
  <guid isPermaLink="false">plugged-in-houston-${esc(b.date)}</guid>
  <pubDate>${new Date(b.builtAt).toUTCString()}</pubDate>
  <itunes:duration>${Math.round(b.public.seconds || 0)}</itunes:duration>
  <itunes:episodeType>full</itunes:episodeType>
  <itunes:explicit>false</itunes:explicit>
</item>`;
  }).join('\n');
  const self = `${ORIGIN}/api/show`;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${PUBLIC_SHOW}</title>
  <link>${ORIGIN}/api/show</link>
  <atom:link href="${self}" rel="self" type="application/rss+xml"/>
  <language>en-us</language>
  <copyright>© ${new Date().getFullYear()} ${PUBLIC_SHOW}</copyright>
  <description>Houston's morning news in plain English. Every morning, Maya and Theo walk through the stories that matter in Houston, the country and the world, plus tech, money, sports and pop culture, in 10 to 30 minutes. Maya and Theo are AI voices; stories are written with AI from public news reports, with sources in every episode's notes.</description>
  <itunes:author>${PUBLIC_SHOW}</itunes:author>
  <itunes:owner><itunes:name>${PUBLIC_SHOW}</itunes:name><itunes:email>${esc(OWNER())}</itunes:email></itunes:owner>
  <itunes:image href="${ORIGIN}/icons/podcast-public.jpg"/>
  <image><url>${ORIGIN}/icons/podcast-public.jpg</url><title>${PUBLIC_SHOW}</title><link>${ORIGIN}/api/show</link></image>
  <itunes:category text="News"><itunes:category text="Daily News"/></itunes:category>
  <itunes:explicit>false</itunes:explicit>
  <itunes:type>episodic</itunes:type>
${items}
</channel>
</rss>`;
  res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=600');
  return res.status(200).send(xml);
}
