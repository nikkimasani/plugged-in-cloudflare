import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
test('profile and progress do not expose plaintext or allow swapped blobs',async t=>{
  const storage=new Map();
  mock.module('../lib/store.js',{exports:{
    loadJSON:async path=>storage.get(path),
    saveJSON:async(path,value)=>storage.set(path,value),
  }});
  const old=process.env.STUDIO_SECRET;
  process.env.STUDIO_SECRET='test-only-encryption-secret';
  t.after(()=>{mock.restoreAll();if(old)process.env.STUDIO_SECRET=old;else delete process.env.STUDIO_SECRET;});
  const {writePrivate,readPrivate}=await import('../lib/studio.js');
  await writePrivate('profile',{follow:['reading']});
  const saved=storage.get('studio/profile.json');
  assert.ok(!JSON.stringify(saved).includes('reading'));
  assert.deepEqual(await readPrivate('profile'),{follow:['reading']});
  storage.set('studio/progress.json',saved);
  await assert.rejects(readPrivate('progress'));
});
