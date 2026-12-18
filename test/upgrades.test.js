import {RIDDLES,MYSTERIES} from '../lib/game-bank.js';
import {POEMS} from '../lib/poems.js';
import {catalog} from '../lib/reading.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {selectNews} from '../lib/free-show.js';
import {extrasFor} from '../lib/free-library.js';
import {checkShow} from '../lib/showcheck.js';
import {context,handoffs} from '../lib/editor.js';

test('a rolling report can reopen with newer content, but a timestamp bump alone cannot',()=>{
  const old={headline:'Houston closes freeway for repairs',publishedAt:new Date(Date.now()-300000).toISOString(),sources:[{url:'https://news.example.com/live'}],description:'Freeway closed.'};
  const item={title:old.headline,link:old.sources[0].url,cat:'houston',outlet:'Local',published:new Date().toISOString(),summary:old.description};
  assert.equal(selectNews([item],[old],{},10).length,0);
  assert.equal(selectNews([{...item,title:'Houston freeway reopens after repairs'}],[old],{},10).length,1);
  assert.equal(selectNews([{...item,summary:'All lanes have reopened.'}],[old],{},10).length,1);
  assert.equal(selectNews([{...item,title:'Houston freeway reopens after repairs'}],[old],{muted:[{term:'freeway',until:Date.now()+60000}]},10).length,0);
});
test('context uses supported passages and humor stays off serious stories',()=>{
  const a=context(['Officials approved the plan.','Drivers can apply online.','The project is scheduled for June.']);
  assert.equal(a['Who is affected'],'Drivers can apply online.');
  assert.equal(a['What happens next'],'The project is scheduled for June.');
  assert.equal(a['Why it matters'],undefined);
  const s=[{id:'1',cat:'culture',tone:'light',headline:'Film festival'},{id:'2',cat:'top',tone:'serious',headline:'Police investigate'}];
  handoffs(s,42,'funny');assert.equal(s[0].toss,undefined);
  s[1]={id:'2',cat:'culture',tone:'light',headline:'Local concert'};
  handoffs(s,42,'funny');assert.equal(s[0].toss.toStoryId,'2');
  handoffs(s,42,'informative');assert.equal(s[0].toss,undefined);
});
test('headline-only and missing-game editions fail readiness',async()=>{
  const date='2026-12-18',prior={games:{spark:{book:{title:'Test'}}}};
  const b={date,freeMode:true,...await extrasFor(date,false,{},prior),drive:{script:'Weather',wx:{}},stories:Array(5).fill({script:'Headline',sources:[{url:'https://example.com'}]})};
  delete b.games.mystery; // a missing game the show needs
  assert.deepEqual(checkShow(b,{date}).map(x=>x.part),['depth','games']);
});
test('730 editions have fresh games, paired greetings and closing payoffs',async()=>{
  assert.equal(new Set(catalog.filter(x=>x[3].length>25).map(x=>x[0])).size,380);
  const values=Array.from({length:5},()=>new Set());let last,streak=0;
  for(let i=0;i<730;i++){
    const date=new Date(Date.UTC(2026,11,18+Math.floor(i/2))).toISOString().slice(0,10);
    const b=await extrasFor(date,Boolean(i%2),{},{games:{spark:{book:{title:'Test'}}}});
    const g=b.games;
    [g.joke.setup,g.word.answer,g.riddle.q,g.mystery.title,g.spark.poem?.title].forEach((x,k)=>{if(x)values[k].add(x);});
    assert.ok(b.outro.script.includes(g.joke.punchline));
    assert.ok(b.intro.script.startsWith(i%2?'Good evening, Nikki':'Good morning, Nikki'));
    for(const question of g.trivia.questions){
      assert.equal(new Set(question.options).size,4);
      assert.ok(question.options[question.answer]);
    }
    assert.match(g.word.answer,/^[a-z]{5}$/);
    const m=g.mystery;
    assert.ok(m.reveal.startsWith(m.suspects[m.culprit].name));
    streak=m.culprit===last?streak+1:1;last=m.culprit;
    assert.ok(streak<=2);
  }
  console.log('Distinct rotations',values.map(v=>v.size));
  // Riddles, murder mysteries and famous poems come from hand-picked banks, so they cycle.
  [500,730,RIDDLES.length,MYSTERIES.length,POEMS.length].forEach((n,k)=>assert.ok(values[k].size>=n));
});
