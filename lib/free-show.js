import { happyHourFor } from './happyhours.js';
import { fetchAll, articleFor } from './feeds.js';
import { loadJSON, saveJSON } from './store.js';
import { hash, prettyDate, mapLimit, todayKey } from './util.js';
import { CATEGORIES } from './sources.js';
import { eveningCategory, repeatedHeadline } from './evening-editor.js';
import { houstonResults, longhornsToday } from './scores.js';
import { spokenTraffic } from './commute.js';
import { sensitiveTopic, opinionated, lightStory, transitionScript } from './transitions.js';
import { continuity } from './production.js';
import { jobProfile } from './ai.js';
import { extrasFor, vocabulary } from './free-library.js';

const mix = {top:25,houston:15,tech:20,politics:5,money:10,culture:15,sports:10};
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
export function selectNews(items, previous, profile, count, since=0, interests={}) {
  const weights={...mix,...profile.mix};
  const muted=(profile.muted||[]).filter(x=>x.until>Date.now() && x.term).map(x=>norm(x.term));
  const topics=(profile.follow||[]).map(norm).filter(Boolean);
  const candidates=[];
  for (const item of items) {
    const cat=eveningCategory(item);
    const time=Date.parse(item.published);
    if(!weights[cat] || !valid(item.link) || item.inbox || item.reddit || !item.outlet || !item.title ||
      !(time>since && time<=Date.now()+300000) || ad.test(item.title) || opinionated(item.title) ||
      muted.some(m=>norm(item.title+' '+(item.summary||'')).includes(m))) continue;
    if(previous.some(s=>same(item.title,s.headline) || s.sources?.some(src=>src.url===item.link))) continue;
    const score=(topics.some(t=>norm(item.title).includes(t))?6:0)+
      Math.min(3,(item.summary||'').length/100)+5/(1+(item.rank||0))-
      (Date.now()-time)/14400000+Math.max(-2,Math.min(2,+interests[cat]||0));
    candidates.push({...item,cat,score});
  }
  const groups=[];
  for(const item of candidates.sort((a,b)=>b.score-a.score).slice(0,320)){
    const g=groups.find(x=>same(x.title,item.title));
    if(!g)groups.push({...item,others:[]});
    else if(g.others.length<2 && g.outlet!==item.outlet && !g.others.some(x=>x.outlet===item.outlet))g.others.push(item);
  }
  const picked=[], categories={}, publishers={};
  while(picked.length<count && groups.length){
    let best=-Infinity,index=-1;
    for(const [i,g] of groups.entries()){
      const n=categories[g.cat]||0;
      if(g.cat==='sports' && n) continue;
      const priority=g.score+2*g.others.length+weights[g.cat]/(1+2*n)-n*2-(publishers[g.outlet]||0)*2;
      if(priority>best){best=priority;index=i;}
    }
    if(index<0)break;
    const [g]=groups.splice(index,1);
    picked.push(g); categories[g.cat]=(categories[g.cat]||0)+1; publishers[g.outlet]=(publishers[g.outlet]||0)+1;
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
  const simple=[...lines].sort((a,b)=>a.length-b.length)[0]||g.title;
  return {id:hash(g.link,10),headline:g.title,teaser:g.title,cat:g.cat,catLabel:CATEGORIES.find(c=>c.id===g.cat)?.label,
    tone:sensitiveTopic(script)||['politics','top'].includes(g.cat)?'serious':'light',
    host:i%2?'maya':'theo',publishedAt:g.published,sources,importance:Math.max(3,10-i),image:valid(g.image)?g.image:null,
    script:script.trim(),gist:summary[0]||'',full:details.join('\n\n'),summary:[],whyItMatters:impact,simpler:simple,
    feature:summary.length?'Publisher excerpts':'Headline',word:vocabulary(script)};
}
export function roadSegment({drive,trip},pm,weekend){
  const wx=drive?.weather, d=wx?.drive;
  const script=[!weekend && spokenTraffic(trip),d && Number.isFinite(d.temp) && 'Houston forecast for the '+(pm?'evening':'morning')+'. '+d.temp+' degrees, '+d.sky+'.',
    Number.isFinite(d?.rain)&&d.rain+' percent chance of rain.',
    !pm&&Number.isFinite(wx?.high)&&'Today’s high is '+wx.high+' degrees.',
    pm&&Number.isFinite(wx?.tomorrow?.high)&&'Tomorrow’s high is '+wx.tomorrow.high+' degrees.',
    ...(drive?.alerts||[]).map(a=>a.headline||a.event)].filter(Boolean).join(' ');
  return {id:'drive',kind:'drive',host:'maya',home:pm,wx,trip,alerts:drive?.alerts||[],line:drive?.line,refreshedAt:new Date().toISOString(),script:script||'Weather and traffic are unavailable. Check Live for updates.'};
}
function scoreboard(results){
  const lines=results.filter(g=>!g.live && (g.houston||g.texas||g.big)).slice(0,4).map(g=>{
    const [a,b]=g.teams;
    if(!a||!b)return '';
    if(g.state==='final' && a.score!=null && b.score!=null)return 'Final score. '+a.name+', '+a.score+'. '+b.name+', '+b.score+'.';
    return g.houstonTime?a.name+' and '+b.name+' play at '+g.houstonTime+' Houston time.':'';
  }).filter(Boolean);
  return lines.length?{id:'scoreboard',kind:'scoreboard',host:'theo',script:lines.join(' ')}:null;
}
const duration=s=>Math.ceil((s?.script||'').split(/\s+/).length/2.55);
export async function freeShow(req,{pm=false,mode='full',count=14,weekend=false,interests={},roads,drop}){
  const date=todayKey(),tag=pm?'-pm':'',path='briefings/'+date+tag+'.json';
  const prior=await loadJSON(path);
  const save=async b=>{
    const all=[b.intro,b.drive,...b.stories.flatMap(s=>[s,s.toss]),b.scoreboard,b.lightning,...[b.spark,b.trivia,b.mystery,b.buzz].flatMap(x=>x?.parts||[]),b.outro].filter(Boolean);
    b.totalSeconds=all.reduce((t,s)=>t+duration(s),0);
    b.updatedAt=new Date().toISOString();
    if(!continuity(b,pm) || !b.stories.length)throw Error('Incomplete show');
    await saveJSON(path,b);await saveJSON('briefings/latest'+tag+'.json',b);return b;
  };
  if(mode==='drive'){
    if(!prior?.freeMode)return {driveRefreshed:false,briefing:prior};
    const drive=roadSegment(await roads(),pm,weekend);
    if(!drive.wx&&!drive.trip)return {driveRefreshed:false,briefing:prior};
    return {driveRefreshed:true,briefing:await save({...prior,drive})};
  }
  // Never overwrite an existing recording with a device edition.
  if(prior?.full?.url)return prior;
  if(prior?.freeMode && mode==='drop' && drop)return save({...prior,stories:prior.stories.filter(s=>s.id!==drop)});
  if(prior?.freeMode && !['full','topup'].includes(mode))return prior;
  const started=Date.now();
  const [profile,feed,road,results,am,yesterday,ut,recent,live]=await Promise.all([
    jobProfile(req),fetchAll({maxAgeHours:pm?16:30}),roads(),houstonResults().catch(()=>[]),
    pm?loadJSON('briefings/'+date+'.json'):null,
    loadJSON('briefings/'+todayKey(new Date(started-86400000))+'-pm.json').catch(()=>null),longhornsToday().catch(()=>[]),
    loadJSON('briefings/recent-free.json').catch(()=>null),loadJSON('live/latest.json').catch(()=>null)]);
  const week=(recent?.list||[]).filter(x=>x.date>=todayKey(new Date(started-7*86400000)) && x.date!==date);
  if(!feed.items.length && Date.parse(live?.builtAt)>Date.now()-6*3600000)
    feed.items=(live.items||[]).map(x=>({...x,summary:x.gist}));
  const history=[...(am?.stories||[]),...(yesterday?.stories||[]),...week];
  const since=pm?(Date.parse(am?.builtAt)||0):0;
  const selected=selectNews(feed.items,history,profile,count+5,since,interests);
  const drafts=await mapLimit(selected,5,async (g,i)=>{
    const reuse=prior?.freeMode && prior.stories.find(s=>s.sources[0]?.url===g.link && s.publishedAt===g.published && s.headline===g.title && s.gist);
    if(reuse)return reuse;
    const article=await articleFor(g.link,3500).catch(()=>null);
    const story=storyFrom(g,article?.text,i);
    if(!story.gist && g.others.length){
      const alt=g.others[0], backup=await articleFor(alt.link,2500).catch(()=>null);
      const line=digest(alt,backup?.text).find(x=>overlap(x,g.title)>=2);
      if(line){story.gist=alt.outlet+' reports, '+line;story.script+=' '+story.gist;story.feature='Publisher excerpts';story.simpler=line;}
    }
    // A related report is a link to context, never evidence of an unverified change.
    const previous=history.find(old=>old.headline && overlap(g.title,old.headline)>=4 && old.sources?.[0]);
    if(previous && story.gist)story.update={change:story.gist,sourceIndex:0,previous:{headline:previous.headline,source:previous.sources[0],publishedAt:previous.publishedAt}};
    return story;
  });
  const stories=drafts.filter(s=>s?.script).sort((a,b)=>Number(!a.gist)-Number(!b.gist)).slice(0,count);
  if(prior?.stories?.length>stories.length && prior.stories.every(s=>s.script && s.sources?.length) && continuity(prior,pm))return prior;
  if(!stories.length)throw Error('No current publisher reports. Keeping the last available show.');
  stories.forEach((s,i)=>{s.host=i%2?'maya':'theo';});
  // A brief, context-specific response only when both sides of the break are light.
  const reactions=[
    [/\bfree admission\b/i,'That leaves more room in the budget for snacks.'],
    [/\b(?:festival|concert|tour dates)\b/i,'That sounds like a good excuse to check the group chat.'],
    [/\b(?:cookbook|recipe)\b/i,'Now I’m curious how many dishes that leaves in the sink.'],
    [/\b(?:premiere|movie theater|box office)\b/i,'That brings us to the real question. Sweet or salty popcorn?'],
    [/\b(?:book club|novel|bookshelf)\b/i,'Time to make a little more space on the nightstand.'],
    [/\b(?:space telescope|meteor shower)\b/i,'Here’s hoping for clear skies.']
  ];
  for(const [i,story] of stories.entries()){
    delete story.toss;
    const next=stories[i+1];
    if(!lightStory(story)||!lightStory(next))continue;
    const match=reactions.findIndex(([re])=>re.test(story.headline));
    if(match<0)continue;
    const script=transitionScript(reactions.splice(match,1)[0][1]);
    if(script)story.toss={id:'toss-'+story.id,toStoryId:next.id,host:next.host,script};
  }
  const extras=await extrasFor(date,pm,profile,prior);
  if(pm)extras.games.happyHour=happyHourFor(new Date(date+'T12:00:00Z'));
  const spare=selected.filter(x=>!stories.some(s=>s.sources[0].url===x.link));
  const hits=spare.filter(x=>!sensitiveTopic(x.title)&&['culture','tech','houston'].includes(x.cat)).slice(0,3);
  const lightning=hits.length?{id:'lightning',host:'theo',items:hits.map(x=>({line:x.title,url:x.link,outlet:x.outlet})),
    script:'A few more headlines. '+hits.map(x=>x.outlet+' reports. '+x.title).join('. ')}:null;
  const trends=Date.parse(live?.builtAt)>Date.now()-6*3600000?(live.social||[]).filter(x=>
    x.topic && x.about && !sensitiveTopic(x.topic+' '+x.about) && !opinionated(x.about) &&
    /\b(?:album|song|festival|book|movie|music|game|concert|series|recipe|trailer)\b/i.test(x.about)).slice(0,2):[];
  const buzz=trends.length?{id:'buzz',topics:trends.map(x=>x.topic),parts:trends.map((x,i)=>({id:'buzz-'+i,host:i?'maya':'theo',script:(i?'Also on Bluesky, ':'Trending on Bluesky, ')+x.topic+'. '+x.about}))}:null;
  const b={...extras,lightning,buzz,date,when:prettyDate(),edition:pm?'pm':'am',freeMode:true,mode:'full',format:'show-v2',
    textOnly:!!profile.textOnly,voice:'device',weekend,hosts:{maya:'Maya',theo:'Theo'},
    builtAt:new Date().toISOString(),buildSeconds:Math.round((Date.now()-started)/1000),
    drive:roadSegment(road,pm,weekend),scoreboard:profile.mix?.sports===0?null:scoreboard(results),longhorns:ut,
    stories,sourceReport:feed.report,sourceHeadlines:spare.map(({title,cat,outlet,link,published})=>({title,cat,outlet,link,published})),
    diagnostics:{aiCalls:0,paidFallback:false,sourceMode:'publisher excerpts',candidates:feed.items.length,written:stories.length,
      detailed:stories.filter(s=>s.gist).length,multipleSources:stories.filter(s=>s.sources.length>1).length}};
  const saved=await save(b);
  const list=[...week,...(am?.stories||[]),...stories].map(x=>({date:x.date||date,headline:x.headline,publishedAt:x.publishedAt,sources:x.sources?.slice(0,1)}));
  await saveJSON('briefings/recent-free.json',{list:list.slice(-240)}).catch(()=>{});
  return saved;
}
