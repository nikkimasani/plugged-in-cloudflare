import { loadJSON } from '../store.js';
import { commute, tollPolicy, commuteReady } from '../commute.js';
import { isOwner } from '../auth.js';
import { json, houstonMinutes } from '../util.js';

// Owner-only current estimate. Compare routes on demand using the same endpoints.
const cache = {};
export default async function handler(req, res) {
  if (!isOwner(req)) return json(res, 401, { ok: false, locked: true });
  if (!commuteReady()) return json(res, 200, { ok: false, error: 'Commute isn’t set up yet.' });
  try {
    const home = req.query?.dir === 'home';
    const avoid = tollPolicy(req.query?.policy || (await loadJSON('prefs.json').catch(() => null))?.routePolicy);
    if (!process.env.APP_PASSCODE && (req.query?.map==='1'||req.query?.plan==='1')) return json(res,403,{ok:false,error:'Set an owner passcode first.'});
    if (req.query?.plan === '1') {
      const now = houstonMinutes();
      const bucket = Math.floor(now/15);
      const id = 'plan:'+home+':'+avoid;
      const prior = cache[id];
      if (prior && prior.bucket===bucket && Date.now()-prior.t < 300000) return json(res,200,prior.result);
      const slots = Array.from({length:6},(_,i)=>(bucket+1+i*2)*15).filter(n=>n<1440);
      const forecast = await Promise.all(slots.map(n=>commute({departAt:{h:Math.floor(n/60),m:n%60},home,avoidTolls:avoid,forecastOnly:true}).catch(()=>null)));
      const result = {ok:true,forecast:forecast.filter(x=>x?.mode==='forecast')};
      if (result.forecast.length) cache[id]={t:Date.now(),bucket,result};
      return json(res,200,result);
    }
    const get = async (avoidTolls) => {
      const map = req.query?.map === '1';
      const key = [home,avoidTolls,map].join(':');
      const cached = cache[key];
      if (cached && Date.now() - cached.t < 90000 && req.query?.fresh !== '1') return cached.trip;
      const trip = await commute({ departAt: 'now', home, avoidTolls, map });
      cache[key] = { t: Date.now(), trip };
      return trip;
    };
    const [trip, alternative] = await Promise.all([get(avoid), req.query?.compare === '1' ? get(!avoid).catch(() => null) : null]);
    return json(res, 200, { ok: true, trip, alternative });
  } catch (e) { return json(res, 502, { ok: false, error: e.message }); }
}
