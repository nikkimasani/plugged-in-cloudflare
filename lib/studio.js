import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { loadJSON, saveJSON } from './store.js';
import { todayKey } from './util.js';

// The existing blob store is public. Keep private settings and playback encrypted.
const key = () => {
  const secret = process.env.STUDIO_SECRET || process.env.BLOB_READ_WRITE_TOKEN || process.env.CRON_SECRET;
  if (!secret) throw Error('No storage secret');
  return createHash('sha256').update('pi:studio:'+secret).digest();
};
export async function writePrivate(name,value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm',key(),iv);
  cipher.setAAD(Buffer.from(name));
  const body = Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()]);
  await saveJSON('studio/'+name+'.json',{data:Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64')});
}
export async function readPrivate(name) {
  const obj = await loadJSON('studio/'+name+'.json');
  if (!obj) return {};
  const b = Buffer.from(obj.data,'base64');
  const cipher = createDecipheriv('aes-256-gcm',key(),b.subarray(0,12));
  cipher.setAAD(Buffer.from(name));
  cipher.setAuthTag(b.subarray(12,28));
  return JSON.parse(Buffer.concat([cipher.update(b.subarray(28)),cipher.final()]).toString());
}
const requests = new WeakMap();
export function meter(req) {
  if (!requests.has(req)) requests.set(req,{calls:0,characters:0,tokens:0,failed:0,cost:0,priced:0,started:Date.now()});
  return requests.get(req);
}
export async function finish(req,name) {
  const data=requests.get(req);
  if (!data?.calls) return;
  await saveJSON('operations/'+todayKey()+'/'+randomUUID()+'.json',{...data,name,ms:Date.now()-data.started});
}
export async function totals() {
  const {listPaths}=await import('./store.js');
  const paths=await listPaths('operations/'+todayKey()+'/',101);
  const runs=(await Promise.all(paths.slice(0,100).map(p=>fetch(p.url).then(r=>r.json()).catch(()=>null)))).filter(Boolean);
  return {runs,partial:paths.length>runs.length};
}
