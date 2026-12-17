import {fetchWithTimeout} from './util.js';

// Feed access is supplied by Houston TranStar. Do not send private route points.
// Nearby reports are advisory. They may be on another carriageway.
export function nearbyReports(incidents,points) {
  return incidents.filter(i=>i.status==='Verified' && i.location && i.desc &&
    points.some(p=>Math.hypot((p.latitude-Number(i.lat))*111000,(p.longitude-Number(i.lng))*96500)<125))
    .sort((a,b)=>Number(/flood|high water/i.test(b.desc))-Number(/flood|high water/i.test(a.desc)))
    .slice(0,5).map(i=>({location:String(i.location).slice(0,130),kind:String(i.desc).slice(0,70),lanes:String(i.lanes||'').slice(0,90)}));
}
let cache;
export async function transtar(points) {
  if (!process.env.TRANSTAR_INCIDENT_URL) return null;
  const url=new URL(process.env.TRANSTAR_INCIDENT_URL);
  if(url.protocol!=='https:' || !/(^|\.)houstontranstar\.org$/i.test(url.hostname)) return null;
  if(!cache || Date.now()-cache.at>60000){
    const r=await fetchWithTimeout(url,{headers:{accept:'application/json'},redirect:'error'},4000);
    if(!r.ok)return null;
    const body=await r.json();
    if(body.status!=='OK'||!Array.isArray(body.result?.incidents))return null;
    cache={at:Date.now(),items:body.result.incidents};
  }
  return nearbyReports(cache.items,points);
}
