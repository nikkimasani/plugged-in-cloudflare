import { VOICES, DEFAULT_VOICE, TEXT_MODEL, gatewayToken } from '../ai.js';
import { probeVoice } from '../ai.js';
import { json } from '../util.js';

export default async function handler(req, res) {
  if (req.query?.tts && process.env.CRON_SECRET && req.query?.key === process.env.CRON_SECRET) {
    const out = {};
    for (const v of VOICES) out[v.id] = await probeVoice(req, v.id);
    return json(res, 200, { ok: true, tts: out });
  }
  return json(res, 200, {
    ok: true, app: 'plugged-in', version: '2.2.1',
    runtime: process.env.VERCEL ? 'vercel' : 'other',
    ai: { freeMode:true, paidRequests:false, gateway:false, textModel: TEXT_MODEL, defaultVoice: DEFAULT_VOICE, voices: VOICES.map((v) => ({ id: v.id, label: v.label })), credentials: Boolean(gatewayToken(req)) },
    storage: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
    cron: Boolean(process.env.CRON_SECRET),
    passcode: Boolean(process.env.APP_PASSCODE),
    push: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
    inbox: Boolean(process.env.INBOX_KEY),
    checkedAt: new Date().toISOString(),
  });
}
