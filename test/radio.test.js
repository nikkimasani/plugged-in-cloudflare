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
