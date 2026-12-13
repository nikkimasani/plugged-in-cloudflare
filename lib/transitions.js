const LIGHT_CATEGORIES = new Set(['houston', 'money', 'tech', 'culture', 'sports']);
const SERIOUS = /\b(?:abuse|assaults?|casualt(?:y|ies)|crashes?|crimes?|deaths?|dead|died|disasters?|diseases?|execut(?:ed|ion)|fatal|fires?|flood(?:ing|s)?|fraud|genocide|gunfire|hospitali[sz]\w*|injur\w*|kill\w*|layoffs?|murder\w*|outbreaks?|shoot(?:er|ing|ings)|suicide|terror\w*|traged\w*|victims?|violen\w*|wars?)\b/i;

export function scoreboardAfter(stories) {
  const lastSports = stories.findLastIndex((s) => s.cat === 'sports');
  return lastSports < 0 ? stories.length - 1 : lastSports;
}

function lightStory(story) {
  return story.tone === 'light' && LIGHT_CATEGORIES.has(story.cat) &&
    !SERIOUS.test([story.headline, story.gist, story.script].join(' '));
}

// Every boundary between two voiced stories gets a chance at a co-host moment,
// except right before the scoreboard and across the late-breaking block.
export function transitionsFor(stories, scoreboard) {
  const after = scoreboard?.audio?.url ? scoreboardAfter(stories) : -1;
  return stories.slice(0, -1).flatMap((from, i) => {
    const to = stories[i + 1];
    if (i === after || Boolean(from.late) !== Boolean(to.late)) return [];
    return [{ from, to, id: `toss-${from.id}-${to.id}`, serious: !lightStory(from) }];
  });
}

export function transitionScript(value) {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  if (!text || text.split(/\s+/).length > 40 || /\b(?:Nikki|speaking of|what's next)\b/i.test(text) || SERIOUS.test(text)) return '';
  return text;
}

export function transitionAt(stories, i, after) {
  const toss = stories[i]?.toss;
  return i !== after && toss?.audio?.url && toss.toStoryId === stories[i + 1]?.id ? toss : null;
}
