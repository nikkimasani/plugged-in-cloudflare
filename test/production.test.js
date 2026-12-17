import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bookends, continuity, balance, momentValid, frameStories} from '../lib/production.js';
import {eveningOpening} from '../lib/evening-editor.js';
import {momentScript} from '../lib/games.js';
import {validRewrite} from '../lib/review.js';
import {spokenTraffic,tollPolicy} from '../lib/commute.js';
import {checkShow} from '../lib/showcheck.js';
import {showOrder} from '../lib/briefing.js';

const joke = {setup:'The Energizer Bunny was arrested...',punchline:'He was charged with battery.'};
const riddle = {q:'What helps you drink?',a:'A straw.'};
const stories = [{tone:'light',headline:'A park opens in Houston'}];
const out = {coldOpen:'Good morning, Theo.',signoff:'Good evening, Maya.'};
test('listener identity and complete payoffs survive invalid generated copy',()=>{
  for(const evening of [false,true]){
    const bits=bookends({evening,joke,riddle,stories,out});
    const b={intro:{host:'maya',script:evening ? eveningOpening(bits.coldOpen) : bits.coldOpen},
      outro:{host:'maya',script:bits.signoff}, games:{joke:bits.joke,riddle}};
    assert.equal(continuity(b,evening),true);
    assert.doesNotMatch(b.intro.script,/Good morning, Theo/);
    if(!evening){
      assert.ok(bits.coldOpen.includes(joke.punchline));
      assert.equal(continuity({...b,intro:{...b.intro,script:bits.coldOpen.replace(joke.punchline,'')}},false),false);
    }
    b.outro.script='Thanks.';
    assert.equal(continuity(b,evening),false);
  }
});
test('watchdog catches the Dec 17 failure with playable files',()=>{
  const a={audio:{url:'x'}};
  const b={date:'2026-12-17',intro:{...a,host:'maya',script:'Good morning, Theo.'},outro:{...a,host:'maya',script:'Thanks.'},stories:Array(7).fill(a)};
  assert.ok(checkShow(b,{date:b.date}).some(p=>p.part==='continuity'));
  assert.equal(validRewrite('Good morning, Theo.', 'Good morning, Nikki.'),false);
  assert.equal(validRewrite('This sentence is cut off','The last sentence.'),false);
});
test('a printed line break never inserts a comma in the middle of a thought',()=>{
  const lines=['I held the door','for a woman carrying groceries.','She smiled and said','I remember you.'];
  assert.equal(momentValid(lines),true);
  assert.match(momentScript({title:'The door',lines}),/door for a woman/);
  assert.equal(momentValid([...lines,'1983. 1997. 2004.']),false);
  assert.equal(momentValid(Array(5).fill('The same stray thought.')),false);
});
test('recognize AI across desks, one ordinary sports story, distinct terms and feature labels',()=>{
  const batch=['money','tech','houston','sports','sports','culture'].map((cat,i)=>({cat,headline:i<3?'AI news '+i:'Other news '+i,script:'This is a sentence.',word:{term:'scrutiny'}}));
  const kept=balance(batch);
  frameStories(kept);
  assert.equal(kept.length,4);
  assert.equal(kept.filter(x=>x.word).length,1);
  assert.equal(kept[0].feature,'Money Minute');
  assert.equal(balance([...kept,{cat:'sports',importance:10}]).length,4);
});
test('news precedes the reflection, with breaks only around complete segments',()=>{
  const a={audio:{url:'x'}};
  const order=showOrder({intro:{id:'intro'},outro:{id:'outro'},stories:[{id:'story',...a}],spark:{id:'spark',parts:[{id:'spark-0',...a}]}});
  assert.deepEqual(order.filter(s=>s.id).map(s=>s.id),['intro','story','spark-0','outro']);
});
test('traffic names tolls and keeps the measured ETA intact',()=>{
  assert.equal(tollPolicy('avoid'),true);
  assert.equal(tollPolicy('fastest'),false);
  assert.match(spokenTraffic({mode:'live',minutes:20,usesTolls:true}),/20 minutes.*tolls/);
});
