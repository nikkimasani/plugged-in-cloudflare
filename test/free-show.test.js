import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {prepareEpisode} from '../device-player.js';
import {checkShow} from '../lib/showcheck.js';
import * as store from '../lib/store.js';
import * as feeds from '../lib/feeds.js';
import * as scores from '../lib/scores.js';

// This test has its own file on purpose: its stand-ins only work if nothing
// has loaded lib/free-show.js yet (lib/studio-show.js loads it too).
test('morning and evening shows use sources and local games without a model',async t=>{
  const db=new Map();
  const rows=['Houston museum adds Friday hours','Technology company opens Dallas office','Island ferry service returns','City market opens early','Schools announce summer calendar','County parks add new trails','Concerts return to downtown stage','Theater adds new accessible seats','Gardens host free fall festival','Library launches reading groups','Downtown bakery wins regional award','Ballet company announces spring season','Aquarium adopts rescued turtles','Orchestra records debut album','Farmers plant heritage corn','Bridge repainting starts Tuesday','Swimmers get heated pool','Bookmobile visits rural towns','Potters share kiln space','Astronomy club lends telescopes','Bicycle workshop trains teenagers','Historic theater restores marquee','Volunteers clean bayou banks','Airport installs quiet rooms'].map((title,i)=>({
    title,outlet:'News '+i,cat:i%2?'houston':'culture',link:'https://example.org/'+i,summary:'Local readers can find further details about the new schedule on Friday.',published:new Date().toISOString()}));
  let articles=0;
  t.mock.method(globalThis,'fetch',async()=>{throw Error('network is off in tests');});
  mock.module('../lib/store.js',{exports:{...store,saveFile:async()=>{throw Error('no uploads in tests');},fileUrl:async()=>null,loadJSON:async k=>db.get(k),saveJSON:async(k,v)=>db.set(k,structuredClone(v))}});
  mock.module('../lib/feeds.js',{exports:{...feeds,fetchAll:async()=>({items:rows,report:[]}),articleFor:async()=>{articles++;return {text:''};}}});
  mock.module('../lib/scores.js',{exports:{...scores,houstonResults:async()=>[],longhornsToday:async()=>[]}});
  const secret=process.env.STUDIO_SECRET;
  process.env.STUDIO_SECRET='test-only-encryption-secret';
  t.after(()=>{mock.restoreAll();if(secret===undefined)delete process.env.STUDIO_SECRET;else process.env.STUDIO_SECRET=secret;});
  const {freeShow,selectNews,digest}=await import('../lib/free-show.js');
  // Reading-only mode, so nothing is recorded and no writer runs.
  const {writePrivate}=await import('../lib/studio.js');
  await writePrivate('profile',{textOnly:true});
  // A short drive gets the smallest show: 10 stories in the morning, 8 in the evening.
  const roads=async()=>({trip:{minutes:10},drive:{weather:{drive:{temp:70,sky:'sunny',rain:0}}}});
  const am=await freeShow({},{roads});
  assert.equal(am.stories.length,10);assert.equal(am.diagnostics.aiCalls,0);
  assert.deepEqual(checkShow(am,{date:am.date}),[]);
  assert.ok(am.outro.script.includes(am.games.joke.punchline));
  assert.equal(prepareEpisode(structuredClone(am)).stories[0].audio,undefined); // reading only stays silent
  assert.ok(prepareEpisode({...structuredClone(am),textOnly:false}).stories[0].audio.url.startsWith('speech:'));
  assert.equal(selectNews(rows,[],{mix:{culture:0}},6).some(x=>x.cat==='culture'),false);
  assert.equal(digest(rows[0],'Subscribe to get all our other newsletter updates right now.').length,1);
  const before=articles;
  await freeShow({},{roads,mode:'games'}); assert.equal(articles,before);
  const refresh=await freeShow({},{roads,mode:'drive'});assert.equal(refresh.driveRefreshed,true);
  const morning=db.get('briefings/'+am.date+'.json');
  morning.builtAt=new Date(Date.now()-3600000).toISOString();
  const pm=await freeShow({},{pm:true,roads});
  assert.equal(pm.stories.length,8);
  assert.match(pm.intro.script,/^Good evening/);assert.notEqual(am.games.joke.setup,pm.games.joke.setup);
  assert.ok(pm.stories.every(s=>!am.stories.find(m=>s.id===m.id)));
  assert.deepEqual(checkShow(pm,{date:am.date,edition:'pm'}),[]);
  morning.full={url:'recording'};
  // Quick modes keep a finished recording; a full rebuild replaces it.
  assert.equal((await freeShow({},{roads,mode:'games'})).full.url,'recording');
  assert.equal((await freeShow({},{roads})).full,undefined);
});
