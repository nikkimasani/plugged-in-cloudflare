const FAVORITE = /\b(?:Houston (?:Texans|Rockets|Astros)|Texas Longhorns|(?:Texans|Rockets|Longhorns|Astros) (?:win|lose|beat|face|fall|defeat|host|score|rally|trade|draft|vs)\b)/i;
const MATCHUP = /\b(?:nfl|nba|mlb|nhl|wnba|mls|ncaa|scoreboard|halftime|playoffs?|kickoff|touchdowns?|game[- ]winning)\b/i;

export function distinctContext(text, ...earlier) {
  const normalize = (value) => String(value || '').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ') || '';
  const context = typeof text === 'string' ? text.trim() : '';
  const phrase = normalize(context);
  return phrase && !earlier.some((value) => ` ${normalize(value)} `.includes(` ${phrase} `)) ? context : '';
}

export function sportsSpoiler(item) {
  const text = [item.headline, item.title, item.gist, item.script].join(' ');
  return item.cat === 'sports' || FAVORITE.test(text) || /\b(?:Texans|Astros|Rockets|Longhorns)\b.{0,45}\b\d{1,3}\s*[-–]\s*\d{1,3}\b/i.test(text) || MATCHUP.test(text);
}

export function editionStories(stories, minutes, { heard = new Set(), spoilers = false } = {}) {
  let remaining = minutes * 60 - 28;
  const ranked = stories.map((story, index) => ({ story, index }))
    .filter(({ story }) => story.audio?.url && story.audio.seconds > 0 && (!spoilers || !sportsSpoiler(story)))
    .sort((a, b) => Number(heard.has(a.story.id)) - Number(heard.has(b.story.id)) ||
      (Number(b.story.importance) || 5) - (Number(a.story.importance) || 5) || a.index - b.index);
  return ranked.filter(({ story }) => {
    if (story.audio.seconds > remaining) return false;
    remaining -= story.audio.seconds;
    return true;
  }).sort((a, b) => a.index - b.index).map(({ story }) => story);
}

export function arrivalRecord(trip, arrivedAt) {
  const minutes = Math.round((arrivedAt - trip.startedAt) / 60e3);
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 240) return null;
  return { ...trip, arrivedAt, actual: minutes, difference: trip.estimate == null ? null : minutes - trip.estimate };
}

const commuteClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const minuteOfDay = (time) => {
  const [hour, minute] = commuteClock.format(new Date(time)).split(':').map(Number);
  return hour * 60 + minute;
};

export function typicalCommute(records, direction, now = Date.now()) {
  if (!Number.isFinite(now)) return null;
  const current = minuteOfDay(now);
  const center = Math.round(current / 30) * 30;
  const comparable = records.filter((trip) => trip.direction === direction &&
    Number.isFinite(trip.startedAt) && trip.startedAt < now && now - trip.startedAt <= 60 * 86400e3 &&
    Number.isFinite(trip.actual) && trip.actual >= 1 && trip.actual <= 240 &&
    Math.abs(minuteOfDay(trip.startedAt) - center) <= 15).map((trip) => trip.actual).sort((a, b) => a - b);
  if (comparable.length < 3) return null;
  const low = comparable[Math.floor((comparable.length - 1) * 0.2)];
  const high = comparable[Math.ceil((comparable.length - 1) * 0.8)];
  return { low, high, count: comparable.length };
}

export function compareTrafficWithTrips(trip, records, buffer) {
  if (!trip || !Number.isFinite(trip.minutes)) return null;
  const time = Date.parse(trip.mode === 'forecast' ? trip.departAt : trip.at);
  if (!Number.isFinite(time)) return null;
  const typical = typicalCommute(records, trip.home ? 'home' : 'work', time);
  if (!typical) return null;
  return { ...typical, doorToDoor: trip.minutes + Math.max(0, Number(buffer) || 0) };
}

export function unheard(items, history, now = Date.now()) {
  const known = history.filter(x=>x.at>now-7*86400000);
  return items.filter(item=>!known.some(x=>
    (item.id && x.id===item.id && x.change===(item.update?.change||'')) ||
    (!item.update?.change && x.title && x.title===(item.headline||item.title)?.trim().toLowerCase())));
}

export function cutExtras(b, seconds, hidden) {
  const valid = x=>x?.audio?.url && x.audio.seconds>0;
  const clips=[];
  const drive=b.drive;
  if (valid(drive) && drive.audio.seconds<seconds*.45 && (!hidden||!sportsSpoiler(drive))) clips.push({...drive,title:'Weather and roads'});
  const group=[b.spark,b.trivia,b.buzz].find(g=>g?.parts?.length && g.parts.every(x=>valid(x)&&(!hidden||!sportsSpoiler(x))) &&
    g.parts.reduce((n,x)=>n+x.audio.seconds,0)<seconds*.28);
  return clips.concat((group?.parts||[]).map(x=>({...x,title:group===b.spark?'Morning spark':group===b.trivia?'Trivia':'Trending'})));
}

// Separate morning and evening rotations, stable through retries and offline playback.
const backupJokes = [
  ['Why did the calendar decline another meeting?', 'It already had too many dates.'],
  ['I started a book club for people who never finish books.', 'We meet every other chapter.'],
  ['Why did the coffee call tech support?', 'It kept getting filtered out.'],
  ['My GPS asked if I wanted to avoid traffic in Houston.', 'I said yes, and it told me to work from home.'],
  ['I told my suitcase there were no trips planned.', 'Now I’m dealing with emotional baggage.'],
  ['I asked my watch to count my steps around the bookstore.', 'It said I was making excellent progress in fiction.'],
  ['Why did the spreadsheet get promoted?', 'It knew how to excel under pressure.'],
  ['I bought a treadmill with a reading stand.', 'So far I’ve finished the instructions.'],
  ['Why did the librarian bring a ladder?', 'The next chapter was on a whole new level.'],
  ['My dog keeps sitting in on my video calls.', 'Apparently he’s the head of human treats.'],
  ['Why did the traffic light turn red?', 'You would too if everyone watched you change.'],
  ['I signed up for a class on procrastination.', 'I’ll tell you how it goes eventually.'],
  ['Why did the computer put on glasses?', 'It wanted to improve its web sight.'],
  ['I made a playlist for my commute called Shortcuts.', 'It’s somehow twelve minutes longer.'],
  ['How does a penguin build a house?', 'Igloos it together.'],
  ['I finally organized my craft supplies.', 'Now I have room for more craft supplies.'],
  ['What did one wall say to the other?', 'I’ll meet you at the corner.'],
  ['I asked my smart speaker for some peace and quiet.', 'It started a podcast about mindfulness.'],
  ['Why did the bicycle take a nap?', 'It was two tired.'],
  ['My phone said my screen time was down thirty percent.', 'I’ve been using my tablet.'],
  ['What do you call a factory that makes okay products?', 'A satisfactory.'],
  ['I tried to catch fog on my way to work.', 'I mist.'],
  ['Why don’t eggs tell each other secrets?', 'They crack under pressure.'],
  ['I bought a new planner to help me save money.', 'Unfortunately it came in three other colors.'],
  ['Why did the scarecrow win an award?', 'He was outstanding in his field.'],
  ['I joined a gym that offers a free trial.', 'So far the hardest exercise is finding the cancellation button.'],
  ['What does a cloud wear under its raincoat?', 'Thunderwear.'],
  ['I’ve been practicing my golf swing in the living room.', 'My lamp says I need to work on my follow-through.'],
  ['Why did the math book look stressed?', 'It had too many problems.'],
  ['The quickest route home went right past a taco truck.', 'My estimated arrival time is now a personal decision.'],
  ['What did the ocean say to the beach?', 'Nothing. It just waved.']
];
export function dailyJoke(date,pm=false,joke=null){
  if([joke?.setup,joke?.punchline].every(x=>typeof x==='string' && x.trim() && x.length<=220 && !/\b(?:Nikki|Theo|Maya)\b/i.test(x))) return joke;
  const day=Math.floor(Date.parse(date+'T12:00:00Z')/86400000)||0;
  const [setup,punchline]=backupJokes[Math.abs(day*2+Number(pm))%backupJokes.length];
  return {setup,punchline};
}
export function jokeLine(joke){
  return [joke.setup,joke.punchline].map(s=>s.trim().replace(/([^.!?])$/,'$1.')).join(' ');
}

// Prepare one mono clip at a time. Keep a quarter second around speech,
// preserve internal pauses, and limit gain to prevent clipped peaks.
export function levelClip(samples,rate) {
  const first=samples.findIndex(x=>Math.abs(x)>.003);
  if(first<0)return null;
  const last=samples.findLastIndex(x=>Math.abs(x)>.003);
  const start=Math.max(0,first-Math.floor(rate*.25));
  const end=Math.min(samples.length,last+1+Math.floor(rate*.25));
  let peak=0,sum=0,count=0;
  for(let i=first;i<=last;i++){
    const x=Math.abs(samples[i]);
    peak=Math.max(peak,x);
    if(x>.003){sum+=x*x;count++;}
  }
  const gain=Math.min(2,.95/peak,.14/Math.sqrt(sum/count));
  const bytes=(end-start)*2;
  const wav=new DataView(new ArrayBuffer(44+bytes));
  const tag=(at,s)=>[...s].forEach((v,i)=>wav.setUint8(at+i,v.charCodeAt(0)));
  tag(0,'RIFF');tag(8,'WAVE');tag(12,'fmt ');tag(36,'data');
  for(const [pos,n] of [[4,36+bytes],[16,16],[24,rate],[28,rate*2],[40,bytes]]) wav.setUint32(pos,n,true);
  for(const [pos,n] of [[20,1],[22,1],[32,2],[34,16]]) wav.setUint16(pos,n,true);
  for(let i=start;i<end;i++) wav.setInt16(44+(i-start)*2,Math.round(samples[i]*gain*32767),true);
  return {buffer:wav.buffer,offset:start/rate};
}

// An old episode may still be playable before today's scheduled build.
export function jokeForDay(episode, today, requested) {
  const current = episode?.date === today;
  const pm = current ? episode.edition === 'pm' : requested === 'pm';
  const joke = dailyJoke(today, pm, current ? episode.games?.joke : null);
  return {joke, key: today+(pm?'-pm':'')+'.'+joke.setup};
}
