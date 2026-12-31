import { lightStory, opinionated, sensitiveTopic } from './transitions.js';
import { jokeLine } from '../experience.js';
// Keep the cast and every promised payoff outside generative editing.
const end = s => /[.!?]$/.test(s) ? s : s + '.';
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export const cast = 'Nikki is the listener. Maya is warm and curious. Theo is relaxed and practical. Speak like two friends catching up over coffee. Neither host takes a political side, assigns motives, lectures, mocks people or argues for effect. Keep humor for everyday, low-stakes subjects. Both cover any beat. Never invent personal experiences or quotes.';

export function bookends({ evening, joke, riddle, out, stories }) {
  const safe = s => typeof s === 'string' && !opinionated(s) && !/\b(?:nikki|maya|theo|good morning|good evening|riddle|punchline|coming up|stay tuned)\b/i.test(s)
    && !/^(?:hi|hello|hey|welcome)\b/i.test(s) && /[.!?]$/.test(s.trim()) ? s.trim() : '';
  const lead = stories[0];
  const useJoke = joke?.setup && joke.punchline && !evening && lightStory(lead)
    && !/\b(death|killed|war|abuse|dead|fatal|assault|shooting|epstein|tragedy)\b/i.test(lead?.headline);
  const coldOpen = [evening ? '' : 'Good morning, Nikki.', "I'm Maya, and Theo's here with me.",
    useJoke ? end(joke.setup) + ' ' + end(joke.punchline) + ' Now to the news.' : '',
    safe(out.coldOpen) || (!evening && lead ? end(lead.headline) : ''),
    riddle ? "Here's today's riddle. " + end(riddle.q) + " We'll give you the answer at the end." : '',
    "You're plugged in."].filter(Boolean).join(' ');
  const closer = !useJoke && joke?.setup && joke?.punchline;
  const signoff = [closer ? 'Before we go, a little comic relief. '+jokeLine(joke) : '', riddle && "The answer to today's riddle? " + end(riddle.a),
    safe(out.signoff) || (evening ? 'Enjoy your evening.' : 'Thanks for spending part of your day with us.')].filter(Boolean).join(' ');
  return { coldOpen, signoff, joke: useJoke ? joke : closer ? {...joke,placement:"outro"} : null };
}

export function continuity(b, pm) {
  const open = b.intro?.script, close = b.outro?.script;
  if (!open && !close) return true; // legacy metadata without transcripts
  const { joke, riddle } = b.games || {};
  const comedy = joke?.placement==='outro' ? close : open;
  const has = (s, part) => !!norm(part) && norm(s).includes(norm(part));
  return !!open && !!close && b.intro.host === 'maya' && b.outro.host === 'maya'
    && open.startsWith(pm ? 'Good evening, Nikki.' : 'Good morning, Nikki.')
    && (open.match(/\bNikki\b/gi) || []).length === 1
    && !/\bgood (?:morning|evening),? (theo|maya)\b/i.test(open)
    && (!joke || (has(comedy,joke.setup) && has(comedy,joke.punchline)))
    && (!riddle ? !/\briddle\b/i.test(open) : has([open, ...[b.spark, b.mystery].flatMap((x) => (x?.parts || []).map((p) => p.script))].join(' '),riddle.q) && has(close,riddle.a));
}

export function balance(stories, pm = false) {
  const seen = new Set(), beats = new Map(), kept = [];
  const beat = s => /\b(ai|artificial intelligence|openai|chatgpt|nvidia|data centers?)\b/i.test(s.headline) ? 'ai' : s.cat;
  for (const s of stories) {
    const topic = beat(s), count = beats.get(topic) || 0;
    if ((s.cat === 'sports' && kept.some(x=>x.cat==='sports')) || (topic==='ai' && count>=2) ||
        (!pm && count>=3 && (s.importance||5)<9) || (s.headline && kept.some(x=>norm(x.headline)===norm(s.headline)))) continue;
    beats.set(topic, count + 1);
    const term = norm(s.word?.term);
    if (term && seen.has(term)) s.word = null;
    if (term) seen.add(term);
    kept.push(s);
  }
  if (!pm) for (let i = 2; i < kept.length; i++) {
    const topic = beat(kept[i]);
    if (beat(kept[i-1]) !== topic || beat(kept[i-2]) !== topic || kept[i].importance >= 9) continue;
    const j = kept.findIndex((s,k) => k > i && beat(s) !== topic && s.cat !== 'sports');
    if (j > i) kept.splice(i,0,kept.splice(j,1)[0]);
  }
  return kept;
}

export function momentValid(lines) {
  if (!Array.isArray(lines) || lines.length < 4 || lines.length > 10) return false;
  const text = lines.join(' ');
  return text.split(/\s+/).length <= 85 && !/\d|\b(?:Nikki|Maya|Theo)\b|\.{3}/i.test(text)
    && lines.every(l => l.trim().split(/\s+/).length >= 3) && new Set(lines.map(norm)).size === lines.length
    && (text.match(/[.!?]/g)||[]).length >= 2 && /[.!?]$/.test(text);
}

export function classicMoment() {
  return { title: 'The Rainbow', form: 'poem', author: 'Christina Rossetti',
    lines: ['Boats sail on the rivers,', 'And ships sail on the seas;', 'But clouds that sail across the sky', 'Are prettier far than these.',
      'There are bridges on the rivers,', 'As pretty as you please;', 'But the bow that bridges heaven,', 'And overtops the trees,',
      'And builds a road from earth to sky,', 'Is prettier far than these.'] };
}

export function frameStories(stories, pm = false) {
  const used = new Set();
  const rotation = Math.floor(Date.now()/86400000)%3;
  for (const story of stories) {
    if (story.cat === 'politics' || story.tone === 'serious' || sensitiveTopic([story.headline,story.script].join(' '))) {
      delete story.feature;
      continue;
    }
    let title = story.update ? 'Whatever Happened To' : story.feature;
    if (!title && story.cat==='tech' && /\bAI\b|artificial intelligence/i.test(story.headline)) title='The AI Brief';
    if (!title && story.cat==='houston' && pm && /concert|opens|festival|show|event/i.test(story.headline)) title='Houston After Hours';
    if (!title && /researchers|discovery|scientists|study finds/i.test(story.headline)) title=['Did You Know','The Rabbit Hole','Science in Plain English'][rotation];
    if (!title && /restored|reunited|rescued|scholarships awarded/i.test(story.headline) && !/dead|death|fatal|missing/i.test(story.headline)) title='Good News';
    if (!title && story.cat === 'money' && story.script.split(/\s+/).length <= 185) title = 'Money Minute';
    if (!title && pm && story.cat === 'culture' && /concert|premiere|opens|streaming|festival/i.test(story.headline)) title = 'Tonight’s Pick';
    if (title && !used.has(title)) {
      used.add(title);
      story.feature = title;
      story.script = (title === 'Whatever Happened To' ? 'A follow-up to our earlier report.' : title + '.') + ' ' + story.script;
    } else delete story.feature;
  }
}
