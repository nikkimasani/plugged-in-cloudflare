import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {prepareEpisode,deviceURL,mediaPlayer} from '../device-player.js';
import {checkShow} from '../lib/showcheck.js';
import {chatJSON,speakAs,audition,gatewayToken} from '../lib/ai.js';

test('credentials and retries cannot enable paid speech or text',async t=>{
  const req={headers:{'x-vercel-oidc-token':'unused'}};
  const network=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected network');});
  assert.equal(gatewayToken(req),'');
  await assert.rejects(chatJSON(req,{}),/Free mode/);
  await assert.rejects(speakAs(req,'maya','Hi'),/Free mode/);
  assert.equal((await audition(req,{})).ok,false);
  assert.equal(network.mock.callCount(),0);
});

test('device player handles pause, next, pitch and stale completion',async t=>{
  const active=[];
  globalThis.window={speechSynthesis:{getVoices:()=>[{name:'Ava',lang:'en-US',localService:true},{name:'Alex',lang:'en-US',localService:true}],speak:x=>active.push(x),cancel(){}}};
  globalThis.document={querySelector:()=>null};
  globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
  t.after(()=>{delete globalThis.window;delete globalThis.document;delete globalThis.SpeechSynthesisUtterance;});
  const el=Object.assign(new EventTarget(),{pause(){}});
  const audio=mediaPlayer(el,assert.fail);
  audio.src=deviceURL('The first host speaks.');await audio.play();
  assert.equal(active[0].voice.name,'Ava');assert.equal(active[0].text,'The first host speaks.');
  audio.pause();audio.src=deviceURL('Second host.','theo');await audio.play();
  active[0].onend();assert.equal(audio.ended,false);assert.equal(active[1].voice.name,'Alex');
  active[1].onend();assert.equal(audio.ended,true);
});
test('morning and evening shows use sources and local games without a model',async t=>{
  const db=new Map();
  const rows=['Houston museum adds Friday hours','Technology company opens Dallas office','Island ferry service returns','City market opens early','Schools announce summer calendar','County parks add new trails','Concerts return to downtown stage','Theater adds new accessible seats','Gardens host free fall festival','Library launches reading groups','Downtown bakery wins regional award','Ballet company announces spring season'].map((title,i)=>({
    title,outlet:'News '+i,cat:i%2?'houston':'culture',link:'https://example.org/'+i,summary:'Local readers can find further details about the new schedule on Friday.',published:new Date().toISOString()}));
  let articles=0;
  mock.module('../lib/store.js',{exports:{loadJSON:async k=>db.get(k),saveJSON:async(k,v)=>db.set(k,structuredClone(v))}});
  mock.module('../lib/feeds.js',{exports:{fetchAll:async()=>({items:rows,report:[]}),articleFor:async()=>{articles++;return {text:''};}}});
  mock.module('../lib/scores.js',{exports:{houstonResults:async()=>[],longhornsToday:async()=>[]}});
  t.after(()=>mock.restoreAll());
  const {freeShow,selectNews,digest}=await import('../lib/free-show.js');
  const roads=async()=>({drive:{weather:{drive:{temp:70,sky:'sunny',rain:0}}}});
  const am=await freeShow({},{roads,count:6});
  assert.equal(am.stories.length,6);assert.equal(am.diagnostics.aiCalls,0);
  assert.deepEqual(checkShow(am,{date:am.date}),[]);
  assert.ok(am.outro.script.includes(am.games.joke.punchline));
  assert.ok(prepareEpisode(structuredClone(am)).stories[0].audio.url.startsWith('speech:'));
  assert.equal(selectNews(rows,[],{mix:{culture:0}},6).some(x=>x.cat==='culture'),false);
  assert.equal(digest(rows[0],'Subscribe to get all our other newsletter updates right now.').length,1);
  const before=articles;
  await freeShow({},{roads,mode:'games'}); assert.equal(articles,before);
  const refresh=await freeShow({},{roads,mode:'drive'});assert.equal(refresh.driveRefreshed,true);
  const morning=db.get('briefings/'+am.date+'.json');
  morning.builtAt=new Date(Date.now()-3600000).toISOString();
  const pm=await freeShow({},{pm:true,roads,count:4});
  assert.match(pm.intro.script,/^Good evening/);assert.notEqual(am.games.joke.setup,pm.games.joke.setup);
  assert.ok(pm.stories.every(s=>!am.stories.find(m=>s.id===m.id)));
  assert.deepEqual(checkShow(pm,{date:am.date,edition:'pm'}),[]);
  morning.full={url:'recording'};
  assert.equal((await freeShow({},{roads})).full.url,'recording');
});
