const LIGHT_CATEGORIES = new Set(['houston', 'money', 'tech', 'culture', 'sports']);
const SERIOUS = /\b(?:accus\w*|alleg\w*|arrest\w*|charg(?:es|ed)|convict\w*|defendants?|indict\w*|offenders?|prison\w*|sentenced|sentencing|prison sentence|suspects?|verdicts?|trials?|lawsuits?|courts?|shoot\w*|rape|kidnap\w*|hostages?|bomb\w*|homicides?|trafficking|immigra\w*|deport\w*|elections?|politic\w*|republicans?|democrats?|partisan|liberals?|conservatives?|governors?|congress\w*|senat\w*|president\w*|legislat\w*|ballots?|campaigns?|vot(?:e|es|ed|ing)|city council|white house|mayors?|abuse|assaults?|casualt(?:y|ies)|crashes?|crimes?|deaths?|dead|died|disasters?|diseases?|execut(?:ed|ion)|fatal|fires?|flood(?:ing|s)?|fraud|genocide|gunfire|hospitali[sz]\w*|injur\w*|kill\w*|layoffs?|murder\w*|outbreaks?|shoot(?:er|ing|ings)|suicide|terror\w*|traged\w*|victims?|violen\w*|wars?)\b/i;

export function scoreboardAfter(stories) {
  const lastSports = stories.findLastIndex((s) => s.cat === 'sports');
  return lastSports < 0 ? stories.length - 1 : lastSports;
}

const TAKE = /\b(?:i (?:think|believe|feel)|we (?:think|believe|all know)|poor (?:guy|man|woman)|feel (?:bad|sorry) for|heart goes out|deserv\w*|had it coming|about time|common sense|obviously|of course they|what a joke|woke|radical|extremist|far[- ](?:left|right)|leftists?|maga|ridiculous|outrageous|disgrace\w*|shame on|give me a break|good riddance|unbelievable)\b/i;
// Stories where the hosts report and never react: government, parties, elections, war, and the issues people split on.
const POLITICAL = /\b(?:trump|biden|vance|obama|white house|presidents?|presidential|congress\w*|senat\w*|house speaker|lawmakers?|legislat\w*|republicans?|democrats?|democratic party|gop|partisan|governors?|gov\.|abbott|paxton|cruz|cornyn|mayors?|city council|commissioners court|attorney general|supreme court|elections?|ballots?|voters?|politic\w*|immigra\w*|migrants?|deport\w*|border|tariffs?|abortion|gun (?:control|laws?|rights)|transgender|lgbtq?\w*|dei|protest\w*|air ?strikes?|military|troops|pentagon|sanctions?|war|ceasefire|israel\w*|gaza|palestin\w*|ukrain\w*|russia\w*|iran\w*|cuban?s?|regime|federal reserve|prime ministers?|parliament|exiled?|ousted|governments?|uprising|coup|extradit\w*|dictator\w*|activists?|conservation groups?|environmental groups?|advocacy|advocates?|unions?|public land|state park|lawsuit|sues|sued|taxpayers?)\b|\bICE\b/i;
export const politicalWords = (text) => POLITICAL.test(text);
// The headline or summary says so, or the article keeps coming back to it.
export const politicalTopic = (story) => story?.cat === 'politics' || story?.beat === 'politics' || POLITICAL.test([story?.headline, story?.gist].join(' ')) ||
  new Set((String(story?.material || '').slice(0, 2500).toLowerCase().match(new RegExp(POLITICAL.source, 'gi')) || [])).size >= 3;
// Commentary and sarcasm that pick a side without saying so.
const SLANT = /\b(?:wash(?:es|ed|ing)? (?:his|her|their) hands|flip[- ]?flop\w*|(?:sharp|big|quick|convenient) (?:pivot|reversal|turnaround)|(?:strange|weird|bizarre|odd|wild|interesting) (?:turn|move|choice|decision)|let me guess|(?:severe|harsh|bold|wild|strong) (?:label|words?|claim|statement)|gets? to claim|kept in the dark|(?:arguing|fighting|at it) again|typical|power grab|chaos|chaotic|dysfunction\w*|circus|witch hunt|so-called|doubl(?:e|es|ed|ing) down|caved?|humiliat\w*|embarrass\w*|reckless\w*|absurd\w*|shameful\w*|cowardly?|heroic\w*|brave(?:ly)?|courageous\w*|sadly|thankfully|hopefully|unfortunately|fortunately|good for (?:him|her|them)|can(?:no|[’'])t blame|hard not to|you have to (?:wonder|feel|admire|hand it)|makes? you wonder|to (?:his|her|their) credit|rightly|wrongly|the right (?:call|thing|side)|(?:it|that)[’']s (?:about|high) time|no surprise|convenient(?:ly)?|sad (?:to|that|part)|scary|terrifying|heartbreaking|inspiring|i(?:[’']m| am) (?:glad|worried|relieved|hoping|with)|we should (?:all )?|(?:he|she|they|congress|the president) (?:should|needs? to|ought to) (?:have|just|really))\b/i;
export const slanted = (text) => SLANT.test(text);
// Verbs that hint a speaker is lying, losing or bragging become plain ones.
export const plainVerbs = (text) => text
  .replace(/\b(leaders|officials|lawmakers|Democrats|Republicans|they|They|critics|supporters) (?:insist|claim|boast|concede)\b/g, '$1 say')
  .replace(/\b(?:claimed|insisted|boasted|conceded)\b(?! (?:responsibility|victory|credit|(?:\w+[ -]){0,3}lives|(?:the )?(?:seat|race|election)))/g, 'said')
  .replace(/\b(?:claims|insists|boasts|concedes)\b(?= (?:that|the|it|he|she|they|there|his|her|their|its|Cuba|this)\b)/g, 'says')
  .replace(/\b(?:claiming|insisting|boasting|conceding)\b(?! (?:responsibility|victory|credit|(?:\w+ ){0,3}lives))/g, 'saying')
  .replace(/\b(?:slammed|blasted|ripped(?! off)|lashed out at|tore into)\b/g, 'criticized').replace(/\b(?:slams|blasts|rips(?! off))\b/g, 'criticizes');
export const sensitiveTopic = text => SERIOUS.test(text);
export const opinionated = text => TAKE.test(text);
export function lightStory(story) {
  return story?.tone === 'light' && (!story.cat || LIGHT_CATEGORIES.has(story.cat)) && story.beat !== 'politics' &&
    !SERIOUS.test([story.headline, story.gist, story.script].join(' '));
}

// Both adjacent stories must be clearly low stakes, including on archive playback.
const casualPair = (a,b) => Boolean(a?.cat && b?.cat && lightStory(a) && lightStory(b));
export function transitionsFor(stories, scoreboard) {
  const after = scoreboard?.audio?.url ? scoreboardAfter(stories) : -1;
  return stories.slice(0, -1).flatMap((from, i) => {
    const to = stories[i + 1];
    if (!casualPair(from,to) || i === after || Boolean(from.late) !== Boolean(to.late)) return [];
    return [{ from, to, id: `toss-${from.id}-${to.id}`, serious: false }];
  });
}

export function transitionScript(value) {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  if (!text || text.split(/\s+/).length > 22 || /\b(?:Nikki|speaking of|what's next)\b/i.test(text) || opinionated(text) || sensitiveTopic(text)) return '';
  return text;
}

export function transitionAt(stories, i, after) {
  const toss = stories[i]?.toss;
  return i !== after && casualPair(stories[i], stories[i+1]) && transitionScript(toss?.script) && toss?.audio?.url && toss.toStoryId === stories[i + 1]?.id ? toss : null;
}

// Filter individual clips delivered to the player without changing stored audio.
export function playbackEdition(episode) {
  const stories = episode?.stories;
  if (!Array.isArray(stories)) return episode;
  if (episode.freeMode) return {...episode,stories:stories.map((s,i)=>{
    if(!s.toss || (casualPair(s,stories[i+1]) && s.toss.toStoryId===stories[i+1]?.id && transitionScript(s.toss.script)))return s;
    const {toss,...story}=s;return story;
  })};
  const voiced = stories.filter(s => s.audio?.url);
  const keep = new Set(voiced.map((_, i) => transitionAt(voiced, i, -1)).filter(Boolean));
  return {...episode, stories: stories.map(story => {
    if (!story.toss || keep.has(story.toss)) return story;
    const {toss, ...rest} = story;
    return rest;
  })};
}
