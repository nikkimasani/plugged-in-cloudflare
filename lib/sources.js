// Where Plugged In reads from. Each source is a public RSS/Atom feed.
// `newsletter: true` marks the newsletters Nikki already subscribes to by email;
// their public web feeds stand in for the inbox until Gmail is connected.
// The /api/sources route reports how many items each feed returned, so dead
// feeds are easy to spot and swap.

const gn = (topic) => `https://news.google.com/rss/headlines/section/topic/${topic}?hl=en-US&gl=US&ceid=US:en`;
const gnSearch = (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`;

export const CATEGORIES = [
  { id: 'top', label: 'Top Stories' },
  { id: 'politics', label: 'Politics' },
  { id: 'houston', label: 'Houston' },
  { id: 'tech', label: 'Tech & AI' },
  { id: 'money', label: 'Money' },
  { id: 'culture', label: 'Pop Culture' },
  { id: 'sports', label: 'Sports' },
];

export const SOURCES = [
  // Top / breaking
  { name: 'NPR News', cat: 'top', url: 'https://feeds.npr.org/1001/rss.xml' },
  { name: 'Google News', cat: 'top', url: 'https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en' },
  { name: 'BBC World', cat: 'top', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },

  // Politics
  { name: 'NPR Politics', cat: 'politics', url: 'https://feeds.npr.org/1014/rss.xml' },
  { name: 'Google News · Politics', cat: 'politics', url: gnSearch('US politics when:1d') },

  // Houston
  { name: 'Houston Public Media', cat: 'houston', url: 'https://www.houstonpublicmedia.org/feed/' },
  { name: 'Houston Chronicle', cat: 'houston', newsletter: true, url: gnSearch('site:houstonchronicle.com when:1d') },
  { name: 'KHOU 11', cat: 'houston', url: 'https://www.khou.com/feeds/syndication/rss/news/local' },
  { name: 'Google News · Houston', cat: 'houston', url: gnSearch('Houston when:1d -"Sam Houston" -basketball -football') },
  { name: 'ABC13 Houston', cat: 'houston', url: 'https://abc13.com/feed/' },
  { name: 'Click2Houston', cat: 'houston', url: 'https://www.click2houston.com/arc/outboundfeeds/rss/?outputType=xml' },
  { name: 'FOX 26 Houston', cat: 'houston', url: 'https://www.fox26houston.com/rss/category/news' },
  { name: 'Houston Landing', cat: 'houston', url: 'https://houstonlanding.org/feed/' },
  { name: 'Eater Houston', cat: 'houston', url: 'https://houston.eater.com/rss/index.xml' },
  { name: 'CultureMap Houston', cat: 'houston', url: 'https://houston.culturemap.com/feeds/feed.rss' },
  { name: 'Houstonia', cat: 'houston', url: 'https://www.houstoniamag.com/feed' },
  { name: 'Texas Tribune', cat: 'houston', url: gnSearch('site:texastribune.org when:2d') },

  // Health, science and consumer news (filed under Top Stories)
  { name: 'NPR Health', cat: 'top', url: 'https://feeds.npr.org/1128/rss.xml' },
  { name: 'NPR Science', cat: 'top', url: 'https://feeds.npr.org/1007/rss.xml' },

  // Tech & AI (incl. the AI newsletters in the inbox)
  { name: 'The Rundown AI', cat: 'tech', newsletter: true, url: 'https://www.therundown.ai/feed' },
  // The AI Report has no public feed; its stories arrive via the other AI sources.
  { name: "Lenny's Newsletter", cat: 'tech', newsletter: true, url: 'https://www.lennysnewsletter.com/feed' },
  { name: 'Tech Scoop', cat: 'tech', newsletter: true, url: 'https://techscoop.substack.com/feed' },
  { name: 'The Verge', cat: 'tech', url: 'https://www.theverge.com/rss/index.xml' },
  { name: 'TechCrunch', cat: 'tech', url: 'https://techcrunch.com/feed/' },

  { name: 'Google News · AI at work', cat: 'tech', url: gnSearch('("AI agents" OR Copilot OR ChatGPT OR Claude OR Gemini) (outage OR enterprise OR workplace OR governance OR rollout) when:1d') },

  // Money
  { name: 'Morning Brew', cat: 'money', newsletter: true, url: 'https://www.morningbrew.com/feed' },
  { name: 'CNBC', cat: 'money', url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html' },
  { name: 'CNBC · Personal finance', cat: 'money', url: 'https://www.cnbc.com/id/21324812/device/rss/rss.html' },
  { name: 'Google News · Business', cat: 'money', url: gn('BUSINESS') },

  // Reddit: the front page (r/popular, top of the day) and Houston's subreddit.
  // Reddit blocks anonymous server requests, so these use Reddit's API and only
  // run when REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET are set.
  { name: 'Reddit', cat: 'culture', reddit: 'popular', limit: 25 },
  { name: 'Reddit · r/houston', cat: 'houston', reddit: 'houston', limit: 12 },

  // Pop culture
  { name: 'Variety', cat: 'culture', url: 'https://variety.com/feed/' },
  { name: 'Google News · Entertainment', cat: 'culture', url: gn('ENTERTAINMENT') },

  { name: 'Rolling Stone', cat: 'culture', url: 'https://www.rollingstone.com/feed/' },
  // People, Entertainment Weekly and Smithsonian block readers like this one, so they aren't listed.
  { name: 'The A.V. Club', cat: 'culture', url: 'https://www.avclub.com/rss' },
  { name: 'Billboard', cat: 'culture', url: 'https://www.billboard.com/feed/' },

  // Living Well: health, food and everyday life, the magazine rack. These post less
  // often than the news does, so their stories stay fresh for three days.
  { name: "Women's Health", cat: 'culture', life: true, url: 'https://www.womenshealthmag.com/rss/all.xml' },
  { name: 'Prevention', cat: 'culture', life: true, url: 'https://www.prevention.com/rss/all.xml' },
  { name: 'Bon Appétit', cat: 'culture', life: true, url: 'https://www.bonappetit.com/feed/rss' },
  { name: 'Live Science', cat: 'culture', life: true, url: 'https://www.livescience.com/feeds/all' },
  { name: 'Mental Floss', cat: 'culture', life: true, url: 'https://www.mentalfloss.com/feed' },
  { name: 'Atlas Obscura', cat: 'culture', life: true, url: 'https://www.atlasobscura.com/feeds/latest' },
  { name: 'Good News Network', cat: 'culture', life: true, url: 'https://www.goodnewsnetwork.org/feed/' },
  { name: 'Popular Science', cat: 'culture', life: true, url: 'https://www.popsci.com/feed/' },

  // Sports
  { name: 'ESPN', cat: 'sports', url: 'https://www.espn.com/espn/rss/news' },
  { name: 'Google News · Sports', cat: 'sports', url: gn('SPORTS') },
  { name: 'ESPN · NFL', cat: 'sports', url: 'https://www.espn.com/espn/rss/nfl/news' },
  { name: 'Google News · NFL race', cat: 'sports', url: gnSearch('NFL playoff picture OR clinching when:2d') },
  { name: 'ESPN · NBA', cat: 'sports', url: 'https://www.espn.com/espn/rss/nba/news' },
  { name: 'Google News · Trades', cat: 'sports', url: gnSearch('blockbuster trade NBA OR NFL OR MLB when:2d') },
  { name: 'ESPN · MLB', cat: 'sports', url: 'https://www.espn.com/espn/rss/mlb/news' },
  { name: 'ESPN · NHL', cat: 'sports', url: 'https://www.espn.com/espn/rss/nhl/news' },
  { name: 'ESPN · College football', cat: 'sports', url: 'https://www.espn.com/espn/rss/ncf/news' },
  { name: 'ESPN · College basketball', cat: 'sports', url: 'https://www.espn.com/espn/rss/ncb/news' },
  { name: 'ESPN · Soccer', cat: 'sports', url: 'https://www.espn.com/espn/rss/soccer/news' },
  { name: 'CBS Sports', cat: 'sports', url: 'https://www.cbssports.com/rss/headlines/' },
  { name: 'Texas Longhorns', cat: 'sports', url: gnSearch('Texas Longhorns') },
];
