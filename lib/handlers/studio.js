import { requireOwner } from '../auth.js';
import { json } from '../util.js';
import { readPrivate,writePrivate,totals } from '../studio.js';

export default async function handler(req,res) {
  if (!process.env.APP_PASSCODE) return json(res,403,{ok:false,error:'Set an owner passcode first.'});
  if (!requireOwner(req,res)) return;
  try {
    if(req.method==='GET' && req.query.ops==='1') return json(res,200,{ok:true,...await totals()});
    const name=req.query.slot==='progress'?'progress':'profile';
    if(req.method==='GET') return json(res,200,{ok:true,value:await readPrivate(name)});
    const value=req.body;
    if(req.method!=='POST'|| !value || typeof value!=='object'|| Array.isArray(value)||JSON.stringify(value).length>24000)
      return json(res,400,{ok:false});
    if(name==='progress' && (!/^\d{4}-\d\d-\d\d(-pm)?$/.test(value.date)||!Number.isFinite(value.time))) return json(res,400,{ok:false});
    await writePrivate(name,value);
    return json(res,200,{ok:true});
  } catch {return json(res,503,{ok:false,error:'Private storage unavailable'});}
}
