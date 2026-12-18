import { json } from '../util.js';
// Old clients must never trigger metered speech, even with a valid passcode.
export default function handler(req,res) {
  return json(res,200,{ok:false,device:true,error:'Open the updated app for on-device speech.'});
}
