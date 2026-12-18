import test from 'node:test';
import assert from 'node:assert/strict';
import {unheard,sportsSpoiler,cutExtras} from '../experience.js';
import {trafficChange} from '../lib/traffic-state.js';
import {balance} from '../lib/production.js';
test('spoilers preserve Texas civic news and catch team scores',()=>{
  assert.equal(sportsSpoiler({headline:'Texans vote on property taxes'}),false);
  assert.equal(sportsSpoiler({headline:'Texans win 27-20'}),true);
});
test('new facts and older stories can come back',()=>{
  const item={id:'a',headline:'Report'};
  const log=[{id:'a',at:10,title:'report',change:''}];
  assert.equal(unheard([item,{...item,id:'b'}],log,30).length,0);
  assert.equal(unheard([{...item,update:{change:'A vote passed'}}],log,30).length,1);
  assert.equal(unheard([item],log,8*86400000).length,1);
});
test('a short show reserves space for drive and complete features',()=>{
  const clip={audio:{url:'x',seconds:32}};
  assert.equal(cutExtras({drive:clip,spark:{parts:[clip,clip]}},300,false).length,3);
  assert.equal(cutExtras({drive:clip,spark:{parts:[clip,{}]}},300,false).length,1);
});
test('avoid duplicate headlines, including across sections',()=>{
  assert.equal(balance([{headline:'New transit plan'},{headline:'New transit plan!'}]).length,1);
});
test('traffic escalation, closure, confirmed recovery and new delay',()=>{
  const trip={minutes:45,delayMinutes:15};
  const a=trafficChange(null,trip);
  assert.ok(a.title);
  assert.ok(!trafficChange(a.state,trip).title);
  assert.ok(trafficChange(a.state,{...trip,minutes:54}).title);
  assert.ok(trafficChange(a.state,{...trip,incidents:[{kind:'road closure'}]}).title);
  const clear={minutes:31,delayMinutes:1};
  const b=trafficChange(a.state,clear);
  assert.ok(!b.title);
  const c=trafficChange(b.state,clear);
  assert.ok(c.title);
  assert.ok(trafficChange(c.state,trip).title);
});
import {dailyJoke,jokeLine} from '../experience.js';
import {bookends,continuity} from '../lib/production.js';
import {eveningOpening} from '../lib/evening-editor.js';
test('a complete, distinct joke survives missing providers and serious leads',()=>{
  const date='2026-12-17';
  assert.notDeepEqual(dailyJoke(date,true),dailyJoke(date,false));
  for(const evening of [false,true]){
    const joke=dailyJoke(date,evening,{setup:'Incomplete'});
    const bits=bookends({evening,joke,stories:[{headline:'A serious investigation',tone:'serious'}],out:{}});
    assert.ok(!bits.coldOpen.includes(joke.setup));
    assert.ok(bits.signoff.includes(jokeLine(joke)));
    const b={games:{joke:bits.joke},intro:{host:'maya',script:evening?eveningOpening(bits.coldOpen):bits.coldOpen},outro:{host:'maya',script:bits.signoff}};
    assert.ok(continuity(b,evening));
    b.outro.script='Goodbye.';
    assert.ok(!continuity(b,evening));
  }
});
import {nearbyReports} from '../lib/transtar.js';
test('nearby advisory only includes verified nearby traffic and omits coordinates',()=>{
  const item={lat:'29.7',lng:'-95.4',desc:'High Water',status:'Verified',location:'Houston'};
  const reports=nearbyReports([item,{...item,lat:29.8},{...item,status:'Detected'}],[{latitude:29.7,longitude:-95.4}]);
  assert.deepEqual(reports,[{location:'Houston',kind:'High Water',lanes:''}]);
});
import {levelClip} from '../experience.js';
test('optional short clip processing keeps inner pauses and headroom',()=>{
  const samples=new Float32Array(3000);
  samples[1000]=1;samples[1999]=-.9;
  const result=levelClip(samples,1000);
  assert.equal(result.offset,.75);
  assert.equal(result.buffer.byteLength,44+1500*2);
  assert.equal(new DataView(result.buffer).getUint32(40,true),3000);
  assert.ok(new DataView(result.buffer).getInt16(44+250*2,true)<32767);
  assert.equal(levelClip(new Float32Array(1000),1000),null);
});
import {jokeForDay} from '../experience.js';
test('the joke is available between midnight and the new morning build',()=>{
  const date='2026-12-18';
  const stale={date:'2026-12-17',games:{joke:{setup:'Earlier',punchline:'Yesterday'}}};
  assert.deepEqual(jokeForDay(stale,date,'auto').joke,dailyJoke(date));
  assert.deepEqual(jokeForDay(null,date,'pm').joke,dailyJoke(date,true));
  const today={...stale,date};
  assert.deepEqual(jokeForDay(today,date,'auto').joke,stale.games.joke);
  assert.notEqual(jokeForDay(null,date,'auto').key,jokeForDay(today,date,'auto').key);
});
import {episodeMetadata} from '../lib/store.js';
test('episode metadata drops audio byte arrays without losing links or changing the build',()=>{
  const audio={url:'https://example.test/voice.mp3',seconds:4};
  const original={stories:[{toss:{audio,_buf:{type:'Buffer',data:[10,20]}}}],intro:{audio,_buf:Buffer.from('sample')}};
  assert.deepEqual(episodeMetadata(original),{stories:[{toss:{audio}}],intro:{audio}});
  assert.equal(original.intro._buf.toString(),'sample');
  assert.equal(original.stories[0].toss._buf.data.length,2);
});
