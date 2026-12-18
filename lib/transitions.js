const LIGHT_CATEGORIES = new Set(['houston', 'money', 'tech', 'culture', 'sports']);
const SERIOUS = /\b(?:accus\w*|alleg\w*|arrest\w*|charg(?:es|ed)|convict\w*|defendants?|indict\w*|offenders?|prison\w*|sentenced|sentencing|prison sentence|suspects?|verdicts?|trials?|lawsuits?|courts?|shoot\w*|rape|kidnap\w*|hostages?|bomb\w*|homicides?|trafficking|immigra\w*|deport\w*|elections?|politic\w*|republicans?|democrats?|partisan|liberals?|conservatives?|governors?|congress\w*|senat\w*|president\w*|legislat\w*|ballots?|campaigns?|vot(?:e|es|ed|ing)|city council|white house|mayors?|abuse|assaults?|casualt(?:y|ies)|crashes?|crimes?|deaths?|dead|died|disasters?|diseases?|execut(?:ed|ion)|fatal|fires?|flood(?:ing|s)?|fraud|genocide|gunfire|hospitali[sz]\w*|injur\w*|kill\w*|layoffs?|murder\w*|outbreaks?|shoot(?:er|ing|ings)|suicide|terror\w*|traged\w*|victims?|violen\w*|wars?)\b/i;

export function scoreboardAfter(stories) {
  const lastSports = stories.findLastIndex((s) => s.cat === 'sports');
  return lastSports < 0 ? stories.length - 1 : lastSports;
}

const TAKE = /\b(?:i (?:think|believe|feel)|we (?:think|believe|all know)|poor (?:guy|man|woman)|feel (?:bad|sorry) for|heart goes out|deserv\w*|had it coming|about time|common sense|obviously|of course they|what a joke|woke|radical|extremist|far[- ](?:left|right)|leftists?|maga|ridiculous|outrageous|disgrace\w*|shame on|give me a break|good riddance|unbelievable)\b/i;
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
