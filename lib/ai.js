// Free mode is enforced at the transport boundary, including old maintenance
// routes. Never read an OIDC token or fall back to a metered provider.
import { readPrivate } from './studio.js';
export const TEXT_MODEL='publisher-excerpts', DEFAULT_VOICE='device';
export const VOICES=['Maya','Theo'].map(name=>({id:name.toLowerCase(),label:name+' (device)'}));
export const HOSTS={maya:{name:'Maya'},theo:{name:'Theo'}};
export const gatewayToken=()=>'';
const profiles=new WeakMap();
export function jobProfile(req){
  if(!profiles.has(req)) profiles.set(req,readPrivate('profile').catch(()=>({})));
  return profiles.get(req);
}
const disabled='Free mode uses publisher reports and on-device voices.';
export async function chatJSON(){throw Error(disabled);}
export async function speakAs(){throw Object.assign(Error(disabled),{code:'FREE_VOICE_UNAVAILABLE'});}
export async function audition(){return {ok:false,error:disabled};}
export const probeVoice=audition;
