
import { requireOwner } from '../auth.js';
import { articleText } from '../feeds.js';
import { loadJSON } from '../store.js';
import { json } from '../util.js';

const normalize = (value) => String(value || '').replace(/\s+/g, ' ').trim();
const checked = new Map();
let lastRequest = 0;

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { ok: false });
  if (!requireOwner(req, res)) return;
  const { id = '', date = '', claim = '' } = req.body || {};
  if (typeof id !== 'string' || id.length > 80 || !/^\d{4}-\d{2}-\d{2}(?:-pm)?$/.test(date) || typeof claim !== 'string' || claim.length > 280) {
    return json(res, 400, { ok: false, error: 'A story and a short claim are required.' });
  }
  const b = await loadJSON(`briefings/${date}.json`).catch(() => null);
  const story = b?.stories?.find((s) => s.id === id);
  if (!story) return json(res, 404, { ok: false, error: 'This edition is no longer available to check.' });

  const key = JSON.stringify([date, id, claim]);
  const prior = checked.get(key);
  if (prior && Date.now() - prior.at < 30 * 60e3) return json(res, 200, prior.result);
  if (Date.now() - lastRequest < 15_000) return json(res, 429, { ok: false, error: 'Give the source checker a few seconds before trying again.' });
  lastRequest = Date.now();

  const links = [...new Map((story.sources || []).filter((s) => /^https:\/\//i.test(s.url) && !s.newsletter).map((s) => [s.url, s])).values()].slice(0, 3);
  const sources = (await Promise.all(links.map(async (s) => ({
    ...s, text: normalize(await articleText(s.url, 5000).catch(() => '')),
  })))).filter((s) => s.text.length >= 160);
  const inconclusive = { ok: true, status: 'inconclusive', message: 'The available source text does not establish a correction.' };
  if (!sources.length) return json(res, 200, inconclusive);


  const tokens=s=>normalize(s).toLowerCase().match(/[a-z0-9]+/g)||[];
  const requested=tokens(claim||story.gist||story.headline).filter(x=>x.length>=4||/\d/.test(x));
  const evidence=sources.flatMap(s=>s.text.split(/(?<=[.!?])\s+/)
    .filter(x=>x.length>=30 && x.length<280)
    .map(text=>({text,name:s.name,score:requested.filter(w=>tokens(text).includes(w)).length})))
    .sort((a,b)=>b.score-a.score);
  const match=evidence[0];
  const review=match?.score && match.score>=Math.min(2,requested.length)
    ? {ok:true,status:'excerpt',message:'Closest passage from '+match.name+': “'+match.text+'” Compare the original source before drawing a conclusion.'}
    : inconclusive;
  if(checked.size>=100)checked.delete(checked.keys().next().value);
  checked.set(key,{at:Date.now(),result:review});
  return json(res,200,review);
}
