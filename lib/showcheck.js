import { continuity } from './production.js';
// What's wrong with a show, and which build mode fixes each problem.
// Used by the watchdog after every build pass and shown in the app as a banner.
const has = (seg) => Boolean(seg?.audio?.url);
const PRIORITY = ['full', 'evening', 'record', 'evening-record', 'rejoin', 'extras', 'drive', 'scoreboard', 'games', 'word'];

export function checkShow(b, { date, edition = 'am' }) {
  const p = [];
  const add = (part, fix, say) => p.push({ part, fix, say });
  if (!b) { add('show', edition === 'pm' ? 'evening' : 'full', edition === 'pm' ? 'The drive-home show hasn’t been built' : 'Today’s show hasn’t been built'); return p; }
  if (b.date !== date) { add('date', edition === 'pm' ? 'evening' : 'full', 'The show is from an earlier day'); return p; }
  const stories = b.stories || [];
  const min = edition === 'pm' ? 3 : 5;
  if (stories.length < min) { add('stories', edition === 'pm' ? 'evening' : 'full', `Only ${stories.length} stories made it in`); return p; }
  if (b.freeMode) {
    const fix=edition==='pm'?'evening':'full';
    if(stories.filter(s=>s.gist?.trim() && s.gist!==s.headline && s.sources?.some(x=>/^https?:\/\//.test(x.url))).length<min)
      add('depth',fix,'Waiting for detailed publisher reports');
    // The games are the joke, riddle, five-letter word and mystery; trivia is no longer in the show.
    if(!b.games?.word?.answer || !b.games?.riddle?.q || !b.games?.joke?.setup || !b.games?.mystery?.reveal ||
       [b.spark,b.mystery].some(g=>!g?.parts?.length||g.parts.some(p=>!p.script?.trim())))
      add('games',fix,'Missing games or spoken segments');
    if (!continuity(b,edition==='pm') || !b.intro?.script || !b.outro?.script || !b.games?.joke || stories.some(s=>!s.script||!s.sources?.length))
      add('script',edition==='pm'?'evening':'full','Missing story or show text');
    if (!b.drive?.script || (!b.drive?.wx && !b.drive?.trip)) add('weather',edition==='pm'?'evening-drive':'drive','Weather and traffic unavailable');
    // A show meant for the hosts' voices has to exist as one finished file.
    if (!b.textOnly && b.rundown && !b.ready) add('recording', edition === 'pm' ? 'evening-record' : 'record', b.full?.url ? 'The hosts are still recording part of the show' : 'The show hasn’t been recorded yet');
    return p;
  }
  if (b.textOnly) return p;
  const silent = stories.filter((s) => !has(s)).length;
  if (silent) add('story audio', edition === 'pm' ? 'evening-clips' : 'clips', `${silent} stories have no audio`);
  if (!b.full?.url) add('full audio', 'rejoin', 'The show couldn’t be joined into one file');
  if (!has(b.drive) || !b.drive?.wx) add('weather', edition === 'pm' ? 'evening-drive' : 'drive', 'The weather segment is missing');
  if (!continuity(b, edition === 'pm') || !has(b.intro) || !has(b.outro)) add('continuity', edition === 'pm' ? 'evening' : 'extras', 'Opening, closing or promised answer needs repair');
  if (edition === 'pm') return p;
  if (b.spark?.parts?.some(x => x.script && !has(x))) add('reflection', 'spark', 'Part of the morning reflection is missing');
  if (!b.spark || !b.trivia || !b.mystery) add('games', 'games', `Missing: ${['spark', 'trivia', 'mystery'].filter((k) => !b[k]).map((k) => ({ spark: 'morning spark', trivia: 'trivia', mystery: 'mystery', buzz: 'internet rundown' })[k]).join(', ')}`);
  if (!b.games?.word) add('word game', 'word', 'The word game is missing');
  return p;
}

// The fixes to run, in order. A full rebuild makes the others pointless.
export function fixesFor(problems) {
  const fixes = [...new Set(problems.map((x) => x.fix))].sort((a, b) => (PRIORITY.indexOf(a) + 1 || 99) - (PRIORITY.indexOf(b) + 1 || 99));
  return fixes.includes('full') ? ['full'] : fixes.includes('evening') ? ['evening'] : fixes;
}

// Short banner text for the app.
export function bannerText(status) {
  if (!status || status.ok) return '';
  const list = (status.problems || []).map((x) => x.say).slice(0, 2).join('. ');
  return `${list}. ${status.retrying ? 'I’m fixing it now.' : 'I tried to fix it and couldn’t, so some parts may be missing.'}`;
}
