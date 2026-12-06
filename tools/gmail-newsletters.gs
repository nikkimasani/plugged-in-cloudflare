/**
 * Plugged In: send your newsletters from Gmail to the morning show.
 *
 * Runs in your own Google account (script.google.com), at about 1 AM and
 * 2 PM each day. It finds the newsletters listed in SENDERS from the last day, turns
 * each one into plain text and posts it to Plugged In. Nothing is changed in
 * your inbox except a "Plugged In" label on newsletters it has sent.
 *
 * Setup (one time):
 *   1. Open https://script.google.com, click New project, paste this file.
 *   2. Project Settings (gear) → Script properties → Add:
 *        INBOX_KEY = the inbox key Claude gave you
 *   3. Pick "setup" in the function menu and click Run. Approve the Gmail
 *      permission when Google asks (it's your own script).
 *   That's it. "sendNow" sends today's newsletters immediately if you want to test.
 */

const ENDPOINT = 'https://plugged-in-six.vercel.app/api/newsletters';

// Add or remove senders here. Anything Gmail search accepts works.
const SENDERS = [
  'crew@morningbrew.com',
  'news@daily.therundown.ai',
  'theaireport@mail.beehiiv.com',
  'lenny@substack.com',
  'techscoop@substack.com',
  'dailyskimm@morning7.theskimm.com',
  'skimmhq@theskimm.com',
  'nytdirect@nytimes.com',
  'todaysheadlines-noreply@nytimes.com',
  'breakingnews@nytimes.com',
  'ascensionbrief@mail2.robly.com',
  'plotdigest@customer.robly.com',
  'emsnownews@mail2.robly.com',
  'theathletic@e1.theathletic.com',
  'news@fanrecap.com',
  'thescene@substack.com',
  'dailyjokedrop@mx.robly.com',
  'dailydigest@email.join1440.com',
  'thetechbuzz@mail.beehiiv.com',
  'bayareatimes@bayareatimes.com',
  'post@substack.com',
  // Reddit's trending / digest emails (turn on in Reddit → Settings → Emails).
  'noreply@redditmail.com',
];

const LABEL = 'Plugged In';

function setup() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendNow').timeBased().everyDays(1).atHour(1).inTimezone('America/Chicago').create();
  // Again mid-afternoon, for the drive-home show.
  ScriptApp.newTrigger('sendNow').timeBased().everyDays(1).atHour(14).inTimezone('America/Chicago').create();
  sendNow();
}

function sendNow() {
  const key = PropertiesService.getScriptProperties().getProperty('INBOX_KEY');
  if (!key) throw new Error('Add INBOX_KEY under Project Settings → Script properties first.');
  const label = GmailApp.getUserLabelByName(LABEL) || GmailApp.createLabel(LABEL);
  const query = `from:(${SENDERS.join(' OR ')}) newer_than:2d -label:"${LABEL}"`;
  const threads = GmailApp.search(query, 0, 80);
  const items = [];
  threads.forEach((thread) => {
    thread.getMessages().forEach((m) => {
      if (Date.now() - m.getDate().getTime() > 2 * 86400e3) return;
      const from = m.getFrom();
      items.push({
        id: m.getId(),
        from: (from.match(/<([^>]+)>/) || [null, from])[1],
        fromName: from.replace(/<[^>]+>/, '').replace(/"/g, '').trim(),
        subject: m.getSubject(),
        date: m.getDate().toISOString(),
        text: toText(m.getBody()).slice(0, 8000),
      });
    });
  });
  if (!items.length) { console.log('No new newsletters.'); return; }
  const res = UrlFetchApp.fetch(ENDPOINT, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-inbox-key': key },
    payload: JSON.stringify({ items }),
    muteHttpExceptions: true,
  });
  console.log(res.getResponseCode(), res.getContentText());
  if (res.getResponseCode() === 200) threads.forEach((t) => t.addLabel(label));
}

// Newsletter HTML → readable text (drops styles, scripts, tracking and footers).
function toText(html) {
  let t = String(html)
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;|&ldquo;|&rdquo;/g, '"')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n');
  const cut = t.search(/unsubscribe|update your preferences|manage your subscription/i);
  if (cut > 800) t = t.slice(0, cut);
  return t.trim();
}
// ===== Plugged In: Reddit front page (paste below everything else) =====
// Fetches Reddit's top posts of the day (and each post's top comment) and
// sends them to Plugged In. Run "setupReddit" once; it then runs every 2 hours.

const REDDIT_ENDPOINT = 'https://plugged-in-six.vercel.app/api/reddit';

function setupReddit() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'sendReddit').forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendReddit').timeBased().everyHours(2).create();
  sendReddit();
}

function sendReddit() {
  const key = PropertiesService.getScriptProperties().getProperty('INBOX_KEY');
  const headers = { 'User-Agent': 'PluggedIn/1.0 (personal news digest)' };
  let posts = null;
  const urls = [
    'https://www.reddit.com/r/popular/top.json?t=day&limit=30&raw_json=1',
    'https://old.reddit.com/r/popular/top.json?t=day&limit=30&raw_json=1',
    'https://api.reddit.com/r/popular/top?t=day&limit=30&raw_json=1',
  ];
  for (const u of urls) {
    const r = UrlFetchApp.fetch(u, { headers, muteHttpExceptions: true });
    console.log('Reddit', r.getResponseCode(), u);
    if (r.getResponseCode() !== 200) continue;
    try { posts = JSON.parse(r.getContentText()).data.children.map((c) => c.data); break; } catch (e) { console.log('Not JSON'); }
  }
  if (!posts) {
    // Fallback: the RSS feed (titles and links only).
    const r = UrlFetchApp.fetch('https://www.reddit.com/r/popular/top/.rss?t=day&limit=30', { headers, muteHttpExceptions: true });
    console.log('Reddit RSS', r.getResponseCode());
    if (r.getResponseCode() !== 200) throw new Error('Reddit blocked the request (' + r.getResponseCode() + ').');
    const root = XmlService.parse(r.getContentText()).getRootElement();
    const ns = root.getNamespace();
    posts = root.getChildren('entry', ns).map((e) => {
      const link = e.getChild('link', ns).getAttribute('href').getValue();
      const cat = e.getChild('category', ns);
      return { title: e.getChildText('title', ns), permalink: link.replace('https://www.reddit.com', ''), subreddit: cat ? cat.getAttribute('term').getValue() : 'popular', score: null, num_comments: null };
    });
  }
  posts = posts.filter((p) => p && !p.over_18 && !p.stickied).slice(0, 25);

  // Top comment for the first 12 posts.
  const withId = posts.slice(0, 12).filter((p) => p.id);
  const replies = UrlFetchApp.fetchAll(withId.map((p) => ({ url: 'https://www.reddit.com/comments/' + p.id + '.json?limit=4&sort=top&depth=1&raw_json=1', headers, muteHttpExceptions: true })));
  replies.forEach((r, i) => {
    if (r.getResponseCode() !== 200) return;
    try {
      const c = JSON.parse(r.getContentText())[1].data.children.map((x) => x.data).find((d) => d && d.body && !d.stickied && d.author !== 'AutoModerator');
      if (c) withId[i].topComment = { body: c.body, author: c.author, score: c.score };
    } catch (e) {}
  });

  const out = posts.map((p) => ({
    title: p.title, permalink: p.permalink, subreddit: p.subreddit, score: p.score, comments: p.num_comments,
    thumbnail: p.preview && p.preview.images && p.preview.images[0] ? p.preview.images[0].source.url : p.thumbnail,
    selftext: (p.selftext || '').slice(0, 1200), url: p.url, created: p.created_utc, over18: p.over_18, topComment: p.topComment || null,
  }));
  const res = UrlFetchApp.fetch(REDDIT_ENDPOINT, { method: 'post', contentType: 'application/json', headers: { 'x-inbox-key': key }, payload: JSON.stringify({ posts: out }), muteHttpExceptions: true });
  console.log('Plugged In', res.getResponseCode(), res.getContentText());
}
