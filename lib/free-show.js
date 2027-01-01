import {desk,context,handoffs} from './editor.js';
import { happyHourFor } from './happyhours.js';
import { fetchAll, articleFor } from './feeds.js';
import { loadJSON, saveJSON } from './store.js';
import { hash, prettyDate, mapLimit, todayKey } from './util.js';
import { CATEGORIES } from './sources.js';
import { eveningCategory, repeatedHeadline } from './evening-editor.js';
import { houstonResults, longhornsToday } from './scores.js';
import { spokenTraffic } from './commute.js';
import { politicalTopic, sensitiveTopic, opinionated, lightStory, transitionScript } from './transitions.js';
import { continuity } from './production.js';
import { jobProfile } from './ai.js';
import { extrasFor, vocabulary } from './free-library.js';
import { ROUNDUP, recordSegments, buildFullAudio, rankLineup, settleLineup, speakingOrder, unrecorded, nameWords } from './studio-show.js';
import { weekendPlans, longhornsStory, isHorns, sportsTable, bigSports, nflRace, isNflRace } from './specials.js';
import { writeShow, arrange, sectionOf, targetSeconds, storyCount } from './showrunner.js';
import { loadVotes } from './taste.js';
import { showOrder } from './briefing.js';

const mix = {top:20,houston:20,tech:15,politics:5,money:10,culture:10,sports:10,science:5,good:5,life:14};
const ad = /\b(?:advertisement|sponsored|opinion|editorial|promo code|coupon|podcast episode|subscribe|affiliate links|sign up for|read more|watch live|letters to the editor|click here|all rights reserved)\b/i;
const norm = t => String(t || '').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const keyWords = t => new Set(norm(t).split(' ').filter(w=>w.length>3 && !/^(this|that|after|before|says|with|from|have|their|about|into|what|will|over|they|been|when|there|more|than|were|could|would|first|your|some|which|year)$/.test(w)));
function overlap(a,b){
  const aa=keyWords(a),bb=keyWords(b);
  return [...aa].filter(x=>bb.has(x)).length;
}
function same(a,b){
  return norm(a)===norm(b) || repeatedHeadline(a,[{headline:b}]) ||
    (overlap(a,b)>=3 && overlap(a,b)/Math.min(keyWords(a).size,keyWords(b).size)>=.7);
}
const valid = url => /^https?:\/\/[^\s]+$/i.test(url);
// Shopping, dieting and bedroom advice fill magazine feeds and don't belong in the car.
export const LIFE_JUNK=/\b(?:deals?|sale|% off|amazon|shop(?:ping)?|gifts?|best (?:\w+ ){0,4}(?:brush|serums?|creams?|shoes|leggings|sneakers|mattress\w*|vacuums?|blenders?|supplements?|products?)|weight[- ]loss|lose weight|calories?|calorie|ozempic|wegovy|glp-1s?|detox|cleanse|fasting|belly fat|sex|sexual|orgasm\w*|libido|vagina\w*|lasers?|botox|fillers?|horoscopes?|zodiac|workout plan|recipes?|quiz|puzzle|crossword)\b/i;
export function selectNews(items, previous, profile, count, since=0, interests={}) {
  const weights={...mix,...profile.mix};
  const muted=(profile.muted||[]).filter(x=>x.until>Date.now() && x.term).map(x=>norm(x.term));
  const topics=(profile.follow||[]).map(norm).filter(Boolean);
  const candidates=[];
  for (const item of items) {
    const cat=eveningCategory(item);
    const time=Date.parse(item.published);
    if(item.life && LIFE_JUNK.test(item.title))continue;
    if(!weights[cat] || !valid(item.link) || item.inbox || item.reddit || !item.outlet || !item.title ||
      !(time>(item.life?Math.min(since||0,Date.now()-72*36e5):since) && time<=Date.now()+300000) || ad.test(item.title) || opinionated(item.title) ||
      muted.some(m=>norm(item.title+' '+(item.summary||'')).includes(m))) continue;
    const prior=previous.filter(s=>s.sources?.some(src=>src.url===item.link));
    const changed=prior.length && prior.every(s=>time>Date.parse(s.publishedAt) && (norm(item.title)!==norm(s.headline) ||
      (s.description && item.summary && norm(item.summary.slice(0,500))!==norm(s.description))));
    if(!changed && (prior.length || previous.some(s=>same(item.title,s.headline))))continue;
    const beat=desk({...item,cat});
    if(!weights[beat])continue;
    const score=(topics.some(t=>norm(item.title).includes(t))?6:0)+
      Math.min(3,(item.summary||'').length/100)+5/(1+(item.rank||0))-
      (Date.now()-time)/14400000+Math.max(-2,Math.min(2,+interests[cat]||0));
    candidates.push({...item,cat,beat,score,changed});
  }
  const groups=[];
  for(const item of candidates.sort((a,b)=>b.score-a.score).slice(0,320)){
    const g=groups.find(x=>x.link===item.link||same(x.title,item.title));
    if(!g)groups.push({...item,others:[]});
    else if(g.others.length<2 && g.outlet!==item.outlet && !g.others.some(x=>x.outlet===item.outlet))g.others.push(item);
  }
  const picked=[], categories={}, publishers={};
  while(picked.length<count && groups.length){
    let best=-Infinity,index=-1;
    for(const [i,g] of groups.entries()){
      const n=categories[g.beat]||0;
      if(g.cat==='sports' && n) continue;
      const priority=g.score+2*g.others.length+weights[g.beat]/(1+2*n)-n*2+(/\b(breaking|evacuation|shelter in place|flash flood warning)\b/i.test(g.title)?20:0)-(publishers[g.outlet]||0)*2;
      if(priority>best){best=priority;index=i;}
    }
    if(index<0)break;
    const [g]=groups.splice(index,1);
    picked.push(g); categories[g.beat]=(categories[g.beat]||0)+1; publishers[g.outlet]=(publishers[g.outlet]||0)+1;
  }
  return picked;
}

const segmenter=new Intl.Segmenter('en',{granularity:'sentence'});
// Select complete publisher sentences. Never splice claims, infer a cause or invent a quote.
export function digest(item,article=''){
  const seen=[item.title], sentences=[];
  const text=[item.summary,article].filter(Boolean).join('\n');
  for(const {segment} of segmenter.segment(text)){
    const line=segment.trim().replace(/\s+/g,' ');
    if(line.length<32 || line.length>320 || !/[.?!]["”’)]?$/.test(line) || ad.test(line) ||
       /https?:|[<>]|^\W*(?:by |photo|copyright|listen |advert|watch |sign in)/i.test(line) ||
       opinionated(line) || seen.some(x=>same(x,line)||norm(line).startsWith(norm(x)+' '))) continue;
    if(!sentences.length && !overlap(line,item.title) && !String(item.summary||'').includes(line))continue;
    if(sentences.length && !overlap(line,seen.join(' ')) && !/^(They|It|The|That|This|He|She|But|In|On) /i.test(line))continue;
    sentences.push(line);seen.push(line);
    if(sentences.length>=6 || sentences.join(' ').split(/\s+/).length>=145) break;
  }
  return sentences;
}
function storyFrom(g,article,i) {
  const lines=digest(g,article);
  const sources=[g,...g.others].map(x=>({name:x.outlet,url:x.link}));
  let other='';
  for(const alt of g.others){
    const detail=digest(alt).find(t=>overlap(g.title,t)>=2&&!lines.some(x=>same(x,t)));
    if(detail){other=alt.outlet+' also reports, '+detail;break;}
  }
  const summary=[...lines,other].filter(Boolean);
  const intro=[g.outlet+' reports. ','From '+g.outlet+'. ','Here’s the latest from '+g.outlet+'. '][i%3];
  const script=intro+g.title.replace(/([^.!?])$/,'$1.')+' '+summary.join(' ');
  const impact=lines.slice(1).find(line=>/\b(?:starts?|takes effect|deadline|opens?|will affect|will cost|expected to|eligible|will begin|applies to|must pay|will receive)\b/i.test(line));
  const details=summary.slice(1).filter(x=>x!==impact);
  const simple=[lines[0],impact].filter(Boolean).join(' ')||g.title;
  const info=context(lines);
  if(impact && !Object.values(info).includes(impact))info['Why it matters']=impact;
  return {id:hash(g.changed?g.link+g.published:g.link,10),context:info,beat:g.beat,description:g.summary?.slice(0,500),headline:g.title,teaser:g.title,cat:g.cat,catLabel:CATEGORIES.find(c=>c.id===g.cat)?.label,
    tone:sensitiveTopic(script)||['politics','top'].includes(g.cat)?'serious':'light',
    host:i%2?'maya':'theo',publishedAt:g.published,sources,importance:Math.max(3,10-i),image:valid(g.image)?g.image:null,
    script:script.trim(),gist:summary[0]||'',full:details.join('\n\n'),summary:[],whyItMatters:impact,simpler:simple,
    feature:summary.length?'Publisher excerpts':'Headline',word:vocabulary(script)};
}
function weatherLine(drive,pm){
  const wx=drive?.weather, d=wx?.drive;
  if(!d||!Number.isFinite(d.temp))return '';
  const rain=!Number.isFinite(d.rain)?'':d.rain<15?', with no rain to worry about':', with a '+d.rain+' percent chance of rain';
  return ['Outside, it’s looking like '+d.temp+' degrees and '+d.sky+(pm?' for the ride home':'')+rain+'.',
    !pm&&Number.isFinite(wx.high)&&'We’re headed for a high of '+wx.high+'.',
    pm&&Number.isFinite(wx.tomorrow?.high)&&'Tomorrow gets up to '+wx.tomorrow.high+'.',
    ...(drive?.alerts||[]).map(a=>end(alertLine(a)))].filter(Boolean).join(' ');
}
const end=t=>String(t||'').trim().replace(/([^.!?])$/,'$1.');
// The same moment without the commute, for a phone that hasn't been unlocked.
export function weatherOnly(drive,pm){
  return {id:'weather',kind:'drive',host:'maya',script:weatherLine(drive,pm)||'The forecast isn’t available right now, so take a look outside before you head out.'};
}
export function roadSegment({drive,trip},pm,weekend){
  const wx=drive?.weather;
  const script=[!weekend && spokenTraffic(trip),weatherLine(drive,pm)].filter(Boolean).join(' ');
  return {id:'drive',kind:'drive',host:'maya',home:pm,wx,trip,alerts:drive?.alerts||[],line:drive?.line,refreshedAt:new Date().toISOString(),script:script||'Weather and traffic are unavailable. Check Live for updates.'};
}
const LEAGUE={cfb:'In college football',ncaam:'In men’s college basketball',ncaaw:'In women’s college basketball',mls:'In soccer',epl:'In soccer',ucl:'In soccer',nfl:'In the NFL',nba:'In the NBA',mlb:'In baseball',nhl:'In hockey',wnba:'In the WNBA','usa.1':'In soccer','eng.1':'In soccer','college-football':'In college football','mens-college-basketball':'In men’s college basketball','womens-college-basketball':'In women’s college basketball'};
// Every game is said with its sport, so a 38 to 16 bowl game never becomes basketball.
export function scoreLines(results){
  const the=n=>/^the /i.test(n)?n:'the '+n;
  // Her Longhorns' football game comes first, then a big game still to be played, so neither is cut for length.
  const first=g=>(g.teams||[]).some(t=>/^Texas Longhorns/.test(t?.name||''))&&/^(?:cfb|college-football)$/i.test(g.league||'')?0:g.big&&g.state==='upcoming'&&(g.houston||g.texas)?1:2;
  return results.filter(g=>!g.live && (g.houston||g.texas||g.big)).sort((a,b)=>first(a)-first(b)).slice(0,4).map(g=>{
    const [a,b]=g.teams||[];
    if(!a||!b)return '';
    const sport=LEAGUE[String(g.league||'').toLowerCase()], say=t=>sport?sport+', '+t:t[0].toUpperCase()+t.slice(1);
    if(g.state==='final' && a.score!=null && b.score!=null){
      const [w,l]=+a.score>=+b.score?[a,b]:[b,a];
      return +w.score===+l.score?say(the(a.name)+' and '+the(b.name)+' tied, '+a.score+' to '+b.score+'.'):say(the(w.name)+' beat '+the(l.name)+', '+w.score+' to '+l.score+'.');
    }
    return g.houstonTime?say(the(a.name)+' play '+the(b.name)+' at '+g.houstonTime+' Houston time.'):'';
  }).filter(Boolean);
}
const weights=profile=>profile.mix?.sports??1;
function scoreboard(results){
  const lines=scoreLines(results);
  return lines.length?{id:'scoreboard',kind:'scoreboard',host:'theo',script:lines.join(' ')}:null;
}
// Record what's missing, then join the show twice: once with her commute, and once
// with just the weather for a phone that hasn't been unlocked. Both are one file.
async function recordShow(req,b,{pm,deadline}){
  const folder='briefings/'+b.date+(pm?'/pm':'');
  const report=await recordSegments(req,folder,speakingOrder(b),deadline);
  const order=showOrder(b);
  try{
    const full=await buildFullAudio(folder,order,{keep:true});
    if(full){b.full=full;b.totalSeconds=full.seconds;b.voice='fish';}
    const lite=b.weatherOnly?.audio?.url&&b.drive?.audio?.url?await buildFullAudio(folder,order.map(x=>x===b.drive?b.weatherOnly:x)):null;
    if(lite){lite.chapters.forEach(c=>{if(c.id==='weather')c.id='drive';});b.fullPublic=lite;}
  }catch(e){report.joinError=e.message.slice(0,200);}
  const pending=unrecorded(speakingOrder(b)).length;
  b.recording={pending,passes:(b.recording?.passes||0)+1,at:new Date().toISOString()};
  // Finished, or out of tries: either way this is the episode.
  b.ready=Boolean(b.full?.url)&&(!pending||b.recording.passes>=6);
  return report;
}
const duration=s=>Math.ceil((s?.script||'').split(/\s+/).length/2.55);
// The Big Story gets every outlet's reporting in one place. When no single event
// dominates the day, it's the national or Houston story with the most to tell.
async function pickBigStory(list,am){
  const story=list.find(s=>s.sectionKey==='deep') || list.filter(s=>['big','houston','money'].includes(s.sectionKey) && !s.work && !ROUNDUP.test(s.headline) && !/\b(?:shoot\w*|shot|crash\w*|fires?|robber\w*|killed|cop)\b|\b(?:worst|best|biggest|top \d+|most \w+)\b.*\b20\d\d\b|^\W*(?:the )?\d+ /i.test(s.headline))
    .slice(0,6).sort((a,b)=>String(b.material||'').length-String(a.material||'').length)[0];
  if(!story)return;
  story.sectionKey='deep';story.deep=true;
  const more=[...(story.also||[]),...(story.others||[])].filter(x=>x?.link && !story.sources.some(o=>o.url===x.link)).slice(0,3);
  const texts=await mapLimit(more,3,async x=>({x,text:(await articleFor(x.link,4000).catch(()=>null))?.text||''}));
  const extra=texts.filter(t=>t.text.split(/\s+/).length>80);
  story.material=['['+(story.sources[0]?.name||'Report')+'] '+(story.material||[story.gist,story.full].join(' ')).slice(0,4500),
    ...extra.map(t=>'['+t.x.outlet+'] '+t.text.slice(0,3000))].join('\n\n');
  for(const t of extra)if(!story.sources.some(o=>o.url===t.x.link))story.sources.push({name:t.x.outlet,url:t.x.link});
  delete story.also;delete story.others;
  // On the drive home, pick up from where the morning show left it.
  const names=t=>new Set((String(t).match(/\b[A-Z][a-z]{3,}/g)||[]).filter(w=>!/^(?:Trump|Houston|Texas|President|American|Americans)$/.test(w)));
  const mine=names(story.headline), told=am?.stories?.find(s=>s.deep&&[...names(s.headline)].some(w=>mine.has(w))) || am?.stories?.slice(0,3).find(s=>[...names(s.headline)].some(w=>mine.has(w)));
  if(told)story.earlier=String(told.script||'').slice(0,1800);
}
// "Dense Fog Advisory issued January 1 at 1:04AM CST until January 1 at 9:00AM CST by NWS" is for reading, not for saying.
export const alertLine=a=>{const until=String(a.headline||'').match(/until (?:\w+ \d+ at )?(\d+)(?::(\d\d))? ?([AP]M)/i);return a.event?`There’s a ${a.event.toLowerCase()}${until?` until ${until[1]}${until[2]&&until[2]!=='00'?':'+until[2]:''} ${until[3].toUpperCase()}`:''}`:String(a.headline||'');};
const words=t=>String(t||'').split(/\s+/).filter(Boolean).length;
// A story that is really the Big Story under another headline: its article keeps coming back to the subject.
export const sameSubject=(s,topic)=>Boolean(topic)&&!s.deep&&!s.special&&!s.work&&s.sectionKey!=='sports'&&(String(s.headline+' '+(s.material||'')).toLowerCase().split(topic.toLowerCase()).length-1)>=5;
// Friday's weekend plans and the Longhorns, as ordinary stories the rest of the app understands.
async function specialStories(items,{pm,am,week=[],started}){
  const friday=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',weekday:'short'}).format(new Date(started))==='Fri';
  const earlier=(am?.stories||[]).find(s=>s.special==='horns')||null, told=earlier?.hornsKey||'';
  const made=await Promise.all([
    nflRace(items,{told:[...week,...(am?.stories||[])].map(s=>s.headline),now:started}).catch(e=>{console.warn('nfl',e.message);return null;}),
    longhornsStory(items,{pm,told,earlier,now:started}).catch(e=>{console.warn('longhorns',e.message);return null;}),
    friday&&!pm?weekendPlans(new Date(started)).catch(e=>{console.warn('weekend plans',e.message);return null;}):null]);
  return made.filter(Boolean).map((x,i)=>{
    const base=storyFrom({link:x.link,title:x.headline,outlet:x.outlet,summary:x.gist,cat:x.cat,beat:x.cat,published:new Date(started).toISOString(),others:[]},'',i);
    return {...base,...x,tone:'light',link:undefined,outlet:undefined};
  });
}
// A story that picks up one she heard earlier in the week carries what she was told and when.
export function followUps(stories,week,date,max=3){
  let used=0;
  for(const s of stories){
    if(used>=max||s.special||s.earlier)continue;
    const place=t=>String(t||'').replace(/\b(?:Montgomery|Harris|Fort Bend|Galveston|County|Sheriff\w*|Office|North|South|East|West|Northwest|Northeast|Texas|American|White|Supreme|Court)\b/g,' ');
    const mine=nameWords(place(s.headline+'. '+(s.gist||'')));
    const old=[...week].reverse().find(x=>x.date&&x.date<date&&x.headline&&[...nameWords(place(x.headline))].filter(w=>mine.has(w)).length>=2&&overlap(s.headline,x.headline)>=2&&!same(s.headline,x.headline));
    if(!old)continue;
    s.heard={day:new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'long'}).format(new Date(old.date+'T12:00:00Z')),headline:old.headline,gist:String(old.gist||'').slice(0,300)};
    used++;
  }
  return stories;
}
export async function freeShow(req,{pm=false,mode='full',count=14,weekend=false,interests={},roads,drop,as=null}){
  const date=todayKey(),tag=pm?'-pm':'',path='briefings/'+date+tag+'.json';
  const prior=await loadJSON(path);
  const save=async b=>{
    const all=[b.intro,b.drive,...b.stories.flatMap(s=>[s,s.toss]),b.scoreboard,b.lightning,...[b.spark,b.trivia,b.mystery,b.buzz].flatMap(x=>x?.parts||[]),b.outro].filter(Boolean);
    b.totalSeconds=b.full?.seconds||all.reduce((t,s)=>t+duration(s),0);
    b.updatedAt=new Date().toISOString();
    b.stories.forEach(s=>{delete s.material;delete s.earlier;});
    if(!continuity(b,pm) || !b.stories.length)throw Error('Incomplete show');
    await saveJSON(path,b);await saveJSON('briefings/latest'+tag+'.json',b);return b;
  };
  if(mode==='drive'){
    if(!prior?.freeMode)return {driveRefreshed:false,briefing:prior};
    const road=await roads();
    const drive=roadSegment(road,pm,weekend);
    if(!drive.wx&&!drive.trip)return {driveRefreshed:false,briefing:prior};
    const next={...prior,drive};
    if(prior.voice==='fish' && !(await jobProfile(req)).textOnly){
      if(prior.rundown)next.weatherOnly=weatherOnly(road.drive,pm);
      const folder='briefings/'+date+(pm?'/pm':'');
      await recordSegments(req,folder,[drive,next.weatherOnly].filter(Boolean),Date.now()+120e3).catch(()=>null);
      // A drive update that couldn't be recorded never replaces one that was.
      if(!drive.audio?.url)return {driveRefreshed:false,briefing:prior};
      if(next.weatherOnly && !next.weatherOnly.audio?.url)next.weatherOnly=prior.weatherOnly;
      const order=showOrder(next), full=await buildFullAudio(folder,order,{keep:true}).catch(()=>null);
      if(!full)return {driveRefreshed:false,briefing:prior};
      next.full=full;
      const lite=next.weatherOnly?.audio?.url?await buildFullAudio(folder,order.map(x=>x===drive?next.weatherOnly:x)).catch(()=>null):null;
      if(lite){lite.chapters.forEach(c=>{if(c.id==='weather')c.id='drive';});next.fullPublic=lite;}
    }
    return {driveRefreshed:true,briefing:await save(next)};
  }
  // Pick up where the last pass stopped. Nothing is rewritten.
  if(mode==='record' && prior?.rundown){
    if(prior.ready)return {...prior,retained:'Already recorded.'};
    const b={...prior};
    b.studio={...b.studio,recording:await recordShow(req,b,{pm,deadline:Date.now()+650e3})};
    // The show was rebuilt or finished by another run while this one recorded: leave that one alone.
    const now=await loadJSON('briefings/'+date+(pm?'-pm':'')+'.json').catch(()=>null);
    if(now?.builtAt && now.builtAt!==b.builtAt)return {...now,retained:'A newer show took its place.'};
    return save(b);
  }
  if(mode==='record' && prior)return {...prior,retained:'Nothing to finish.'};
  const rebuild=['full','record','draft'].includes(mode);
  // A recorded show is only replaced by a full rebuild; quick modes keep it.
  if(prior?.full?.url && mode!=='drive' && (!prior.freeMode || !rebuild))return {...prior,retained:'Kept your existing recording.'};
  if(prior?.freeMode && mode==='drop' && drop)return save({...prior,stories:prior.stories.filter(s=>s.id!==drop)});
  if(prior?.freeMode && !rebuild){
    if(['games','word','mystery','extras','spark'].includes(mode))
      return save({...prior,...await extrasFor(date,pm,await jobProfile(req),prior)});
    return {...prior,retained:'This edition already exists. Use a full rebuild to refresh stories.'};
  }
  const started=Date.now();
  const [profile,feed,road,results,am,yesterday,ut,recent,live,votes]=await Promise.all([
    jobProfile(req),fetchAll({maxAgeHours:30}),roads(),houstonResults().catch(()=>[]),
    pm?loadJSON('briefings/'+date+'.json'):null,
    loadJSON('briefings/'+todayKey(new Date(started-86400000))+'-pm.json').catch(()=>null),longhornsToday().catch(()=>[]),
    loadJSON('briefings/recent-free.json').catch(()=>null),loadJSON('live/latest.json').catch(()=>null),loadVotes().catch(()=>[])]);
  // Fit the show to the drive. The free voices are slow, so it records over a few passes.
  const driveMin=Number(road?.trip?.minutes)||null;
  const target=targetSeconds(driveMin,pm);
  if(rebuild) count=profile.textOnly?(pm?8:10):storyCount(target);
  const week=(recent?.list||[]).filter(x=>x.date>=todayKey(new Date(started-7*86400000)) && x.date!==date);
  if(!feed.items.length && Date.parse(live?.builtAt)>Date.now()-6*3600000)
    feed.items=(live.items||[]).map(x=>({...x,summary:x.gist}));
  const history=[...(am?.stories||[]),...(yesterday?.stories||[]),...week];
  const since=pm?(Date.parse(am?.builtAt)||0):0;
  let reused=0,articleRequests=0;
  // A wider pool, ordered by one small editor call that knows her tastes; the simple ranking is the fallback.
  const readable=feed.items.filter(x=>!/\p{Extended_Pictographic}/u.test(x.title||'')&&!/newsletter|podcast/i.test(x.outlet||''));
  // Repeats and trade items go first, so the editor chooses from a full table of different stories.
  let picks=selectNews(readable,history,profile,count+80,since,interests);
  // Not much new since this morning: add what the morning show didn't get to.
  if(since && picks.length<count+25)picks=[...picks,...selectNews(readable,[...history,...picks.map(x=>({headline:x.title,sources:[{url:x.link}],publishedAt:x.published}))],profile,count+60,0,interests)];
  // Enough lighter stories always reach the editor, however heavy the news day is.
  const isLight=x=>!x.life&&['culture','good','science'].includes(x.cat);
  const settled=settleLineup(picks), pool=settled.slice(0,count+45);
  // The drive home doesn't retell this morning's stories; only the Big Story may continue.
  // A morning show that was rebuilt still counts what the first version told her.
  const today=pm?[...(am?.stories||[]),...(recent?.list||[]).filter(x=>x.date===date&&!x.pm)]:[];
  if(today.length){
    const links=new Set(today.flatMap(s=>(s.sources||[]).map(o=>o.url))), big=am?.stories?.find(s=>s.deep||s.section==='The Big Story'), names=nameWords(big?.headline||'');
    for(let i=pool.length-1;i>=0;i--)if((links.has(pool[i].link)||today.some(s=>s!==big&&s.headline!==big?.headline&&overlap(s.headline,pool[i].title)>=3))&&![...nameWords(pool[i].title)].some(w=>names.has(w)))pool.splice(i,1);
  }
  // Sports gets its own table: every outlet's headlines grouped, so the big story of the day is seen.
  if(!profile.textOnly && weights(profile)!==0){
    const table=sportsTable(readable.filter(x=>eveningCategory(x)==='sports'&&!x.inbox&&!x.reddit),history);
    for(let i=pool.length-1;i>=0;i--)if(eveningCategory(pool[i])==='sports')pool.splice(i,1);
    pool.push(...table);
  }
  if(!profile.textOnly)pool.push(...settled.slice(count+45).filter(isLight).slice(0,Math.max(0,14-pool.filter(isLight).length)));
  const recentVotes=(votes||[]).slice(-40);
  const likes=recentVotes.filter(v=>v.vote===1).map(v=>v.headline).filter(Boolean).slice(-12);
  const dislikes=recentVotes.filter(v=>v.vote===-1).map(v=>v.headline).filter(Boolean).slice(-12);
  let lineup={report:{skipped:'reading only'}},selected=pool.slice(0,count+6);
  if(!profile.textOnly){
    lineup=await rankLineup(req,pool,{pm,want:count+12,likes,dislikes,aired:week.slice(-60).map(x=>x.headline).filter(Boolean)}).catch(e=>({list:null,report:{error:e.message.slice(0,160)}}));
    if(lineup.list){
      selected=lineup.list.slice(0,count+18);
      const light=x=>(x.section||'')==='light'||(!x.section&&isLight(x));
      selected.push(...lineup.list.slice(count+18).filter(light).slice(0,Math.max(0,7-selected.filter(light).length)));
    }
  }
  const drafts=await mapLimit(selected,5,async (g,i)=>{
    articleRequests++;
    let article=await articleFor(g.link,4500).catch(()=>null);
    // A must-tell story whose page won't open is told from another outlet's report.
    if((g.star||g.section==='deep')&&words(article?.text)<150)for(const o of [...(g.also||[]),...(g.others||[])]){
      articleRequests++;
      const other=await articleFor(o.link,4500).catch(()=>null);
      if(words(other?.text)>=150){article=other;g={...g,link:o.link,title:o.title,outlet:o.outlet,summary:o.summary,published:o.published||g.published,others:(g.others||[]).filter(x=>x.link!==o.link),...(g.also?{also:g.also.filter(x=>x.link!==o.link)}:{})};break;}
    }
    const story=storyFrom(g,article?.text,i);
    story.sectionKey=sectionOf(g);if(g.work)story.work=g.work;if(g.heat)story.heat=g.heat;if(g.star)story.star=true;
    story.also=g.also;story.others=g.others;
    story.material=article?.text||''; // for the writer only; removed before saving
    if(!story.gist && g.others.length){
      articleRequests++;
      const alt=g.others[0], backup=await articleFor(alt.link,2500).catch(()=>null);
      const line=digest(alt,backup?.text).find(x=>overlap(x,g.title)>=2);
      if(line){story.gist=alt.outlet+' reports, '+line;story.script+=' '+story.gist;story.feature='Publisher excerpts';story.simpler=line;}
    }
    if((profile.muted||[]).some(m=>m.until>Date.now()&&m.term&&norm(story.script).includes(norm(m.term))))return null;
    const related=history.filter(old=>old.sources?.[0] && Date.parse(old.publishedAt)<Date.parse(g.published) &&
      (old.sources.some(src=>src.url===g.link)||overlap(g.title,old.headline)>=4))
      .sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt));
    if(g.changed && related.some(x=>x.gist && norm(x.gist)===norm(story.gist)&&norm(x.headline)===norm(g.title)))return null;
    if(related.length && story.gist){
      story.timeline=related.slice(0,5).map(x=>({headline:x.headline,source:x.sources[0],publishedAt:x.publishedAt,gist:x.gist}));
      if(g.changed)story.update={change:story.gist,sourceIndex:0,previous:story.timeline[0],history:story.timeline};
    }
    if(story.beat==='good'&&!sensitiveTopic(story.script))story.script='A good news break. '+story.script;
    return story;
  });
  // Stories with a readable article make a real conversation; thin ones only fill gaps.
  const thin=s=>String(s.material||'').split(/\s+/).length<150;
  const found=drafts.filter(s=>s?.gist), full=found.filter(s=>!thin(s)), usable=full.length>=count+2?full:[...full,...found.filter(thin)];
  if(!profile.textOnly)await pickBigStory(usable,am);
  // One story a day about her kind of work, right behind the Big Story so it always gets a place.
  const work=full.filter(s=>s.work&&s.sectionKey!=='deep').sort((a,b)=>a.work-b.work)[0];
  for(const s of usable)if(s.work&&s!==work)delete s.work;
  if(work)usable.unshift(...usable.splice(usable.indexOf(work),1));
  const specials=profile.textOnly?[]:await specialStories(feed.items,{pm,am,week,started:mode==='draft'&&as||started});
  const horns=specials.some(s=>s.special==='horns'), nfl=specials.some(s=>s.special==='nfl');
  usable.sort((a,b)=>Number(b.sectionKey==='deep')-Number(a.sectionKey==='deep'));
  const stories=arrange(usable.filter(s=>!(horns&&isHorns(s.headline))&&!(nfl&&isNflRace(s.headline))&&!sameSubject(s,lineup.report?.topic)).filter(s=>s.sectionKey!=='light'||!/\b(?:rape|bestiality|incest|testicles?|genitals?|child abuse|newborn baby dies|baby dies|lost baby|death of (?:their|her|his) (?:baby|child|newborn)|sexual (?:assault|abuse))\b/i.test([s.headline,s.gist,s.material].join(' '))).map(s=>({...s,section:s.sectionKey})),count,{loose:!!profile.textOnly}).map(({section,also,others,...s})=>({...s,sectionKey:section}));
  // Three sports stories at most, counting the Longhorns and the NFL race; the day's biggest always stays.
  const room=Math.max(1,3-specials.filter(s=>s.sectionKey==='sports').length);
  const extra=stories.filter(s=>s.sectionKey==='sports').sort((a,b)=>Number(!!b.star)-Number(!!a.star)).slice(room);
  for(const s of extra)stories.splice(stories.indexOf(s),1);
  // A game that moved today: no other story may still say it's on tonight.
  const change=specials.find(s=>s.change)?.change;
  if(change)for(const s of stories)if(/\bbowl\b|\brose parade\b/i.test(s.material||''))s.material='[Update, newer than the report below] '+change+'\n\n'+s.material;
  stories.push(...specials);
  followUps(stories,week,date);
  if(prior?.freeMode && stories.length<(pm?3:5)&&prior.stories.length>stories.length)
    return {...prior,retained:'Too few detailed reports. Kept the earlier show.'};
  if(!stories.length)throw Error('No detailed reports yet. Check Live for headlines.');
  stories.forEach((s,i)=>{s.host=i%2?'maya':'theo';});
  if(profile.textOnly)handoffs(stories,Math.floor(started/86400000)*2+Number(pm),profile.showMood);
  const extraHistory=recent?.books||[];
  const extras=await extrasFor(date,pm,{...profile,recentBooks:extraHistory},prior);
  if(pm)extras.games.happyHour=happyHourFor(new Date(date+'T12:00:00Z'));
  const spare=selected.filter(x=>drafts.some(s=>s?.sources?.[0]?.url===x.link)&&!stories.some(s=>s.sources[0].url===x.link));
  const hits=spare.filter(x=>!sensitiveTopic(x.title)&&!politicalTopic({headline:x.title})&&!/\bICE\b/.test(x.title)&&x.cat!=='sports'&&!/\p{Extended_Pictographic}|newsletter|podcast|Engines of Our Ingenuity|\bepisode \d/u.test(x.title+' '+x.outlet)).filter(x=>!/realtor|zillow|redfin|TMZ|Page Six|People\b/i.test(x.outlet)&&!/\b(?:unethical|police|shot|killed|dies|dead|prepare|preview|bowl|weather)\b/i.test(x.title)&&!/\[updated|\bparcel\b|\b[A-Z]{2} \d{5}\b|festival (?:unveils|sets|lineup)|unveils? .*(?:competition|slate)|first look|red carpet|markets wrap/i.test(x.title)).slice(0,4);
  const gistOf=x=>drafts.find(s=>s?.sources?.[0]?.url===x.link)?.gist||'';
  // Loose headlines aren't a segment, so they stay in the app's list and out of the recorded show.
  const lightning=hits.length&&profile.textOnly?{id:'lightning',host:'theo',items:hits.map(x=>({line:x.title,url:x.link,outlet:x.outlet,about:gistOf(x)})),
    script:'A few more headlines. '+hits.map(x=>x.outlet+' reports. '+x.title).join('. ')}:null;
  const trends=Date.parse(live?.builtAt)>Date.now()-6*3600000?(live.social||[]).filter(x=>
    x.topic && x.about && !(profile.muted||[]).some(m=>m.term&&m.until>Date.now()&&norm(x.topic+' '+x.about).includes(norm(m.term))) && !sensitiveTopic(x.topic+' '+x.about) && !opinionated(x.about) &&
    /\b(?:album|song|festival|book|movie|music|game|concert|series|recipe|trailer)\b/i.test(x.about)).slice(0,2):[];
  const buzz=trends.length?{id:'buzz',topics:trends.map(x=>x.topic),parts:trends.map((x,i)=>({id:'buzz-'+i,host:i?'maya':'theo',script:(i?'Also on Bluesky, ':'Trending on Bluesky, ')+x.topic+'. '+x.about}))}:null;
  const b={...extras,lightning,buzz,date,when:prettyDate(),edition:pm?'pm':'am',freeMode:true,mode:'full',format:'show-v2',
    textOnly:!!profile.textOnly,voice:'device',weekend,hosts:{maya:'Maya',theo:'Theo'},
    builtAt:new Date().toISOString(),buildSeconds:Math.round((Date.now()-started)/1000),
    drive:roadSegment(road,pm,weekend),weatherOnly:weatherOnly(road.drive,pm),scoreboard:profile.mix?.sports===0?null:scoreboard(results),longhorns:ut,
    stories,sourceReport:feed.report,sourceHeadlines:spare.map(({title,cat,outlet,link,published})=>({title,cat,outlet,link,published})),
    diagnostics:{reused,articleRequests,feedRequests:feed.report?.length||0,aiCalls:0,paidFallback:false,sourceMode:'publisher excerpts',candidates:feed.items.length,written:stories.length,
      detailed:stories.filter(s=>s.gist).length,multipleSources:stories.filter(s=>s.sources.length>1).length}};
  // Written as a conversation, then recorded with the free voices over as many passes as it takes.
  if(!profile.textOnly){
    const studio={writer:await writeShow(req,b,{pm,target}).catch(e=>({error:e.message.slice(0,200)}))};
    b.studio={...studio,spend:studio.writer.spend||null,lineup:{...lineup.report,driveMinutes:driveMin,pool:pool.length,chosen:selected.length,readable:found.length,targetMinutes:Math.round(target/60),stories:b.stories.length}};
    b.diagnostics.aiCalls=(b.studio.writer.sections?.length||0)+1+(lineup.report?.ranked?1:0);
    b.diagnostics.sourceMode=b.studio.writer.rewritten?'publisher facts, written as conversation':'publisher excerpts';
    if(b.rundown)b.buzz=null;
    if(mode==='draft')return b;
    b.studio.recording=await recordShow(req,b,{pm,deadline:started+650e3});
  }
  const saved=await save(b);
  const earlier=(recent?.list||[]).filter(x=>x.date===date);
  const list=[...week,...earlier,...(am?.stories||[]),...stories.map(x=>pm?{...x,pm:true}:x)].filter((x,i,a)=>a.findIndex(y=>y.headline===x.headline&&(y.date||date)===(x.date||date))===i).map(x=>({date:x.date||date,...(x.pm?{pm:true}:{}),headline:x.headline,description:x.description,gist:x.gist,publishedAt:x.publishedAt,sources:x.sources?.slice(0,1)}));
  await saveJSON('briefings/recent-free.json',{list:list.slice(-240),books:[...new Set([extras.games.spark.book?.id,...extraHistory].filter(Boolean))].slice(0,365)}).catch(()=>{});
  return saved;
}
