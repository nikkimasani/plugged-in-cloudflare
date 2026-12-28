import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {deviceURL,mediaPlayer} from '../device-player.js';
import {chatJSON,audition} from '../lib/ai.js';

test('only the show writer may spend, only on cheap models, and never paid voices',async t=>{
  const req={headers:{'x-vercel-oidc-token':'unused'}};
  const network=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected network');});
  // Any caller other than the once-per-show conversation writer is refused before the network.
  await assert.rejects(chatJSON(req,{system:'x',user:'y'}),/limited to the show conversation/);
  assert.equal((await audition(req,{})).ok,false);
  assert.equal(network.mock.callCount(),0);
  const ai=await import('../lib/ai.js');
  assert.ok(['google/gemini-3.5-flash-lite','google/gemini-3.8-flash'].includes(ai.TEXT_MODEL));
  assert.ok(ai.MONTHLY_CAP_USD<=5);
  assert.ok(ai.VOICES.every(v=>v.model==='fish-audio/s3-pro-free'));
});

test('rewritten lines must not add numbers or names missing from the sources',async()=>{
  const {grounded}=await import('../lib/studio-show.js');
  const src='Metro will add 12 new bus routes in Houston starting March 3, the Houston Chronicle reports. Mayor John Whitmire backed the plan.';
  assert.ok(grounded('So Metro is adding 12 new bus routes, and Mayor John Whitmire is on board.',src));
  assert.ok(!grounded('Metro is adding 15 new routes.',src));
  assert.ok(!grounded('Metro is adding routes, says Governor Greg Abbott.',src));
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
