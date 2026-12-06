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
