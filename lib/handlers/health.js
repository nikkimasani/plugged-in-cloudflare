import { VOICES, DEFAULT_VOICE, TEXT_MODEL, gatewayToken } from '../ai.js';
import { json } from '../util.js';

export default async function handler(req, res) {
  return json(res, 200, {
    ok: true, app: 'plugged-in', version: '1.0.0',
    runtime: process.env.VERCEL ? 'vercel' : 'other',
    ai: { textModel: TEXT_MODEL, defaultVoice: DEFAULT_VOICE, voices: VOICES.map((v) => ({ id: v.id, label: v.label })), credentials: Boolean(gatewayToken(req)) },
    storage: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
    cron: Boolean(process.env.CRON_SECRET),
    checkedAt: new Date().toISOString(),
  });
}
