import { audition } from '../ai.js';
import { saveFile } from '../store.js';
import { hash, json } from '../util.js';

// GET /api/audition?key=CRON_SECRET — sample clips of candidate voices so Nikki can compare.
const LINE = "Good morning! So here's the thing about today's jobs report: economists expected eighty-six thousand new jobs. Instead? We lost six thousand. Theo, I actually gasped.";
const CANDIDATES = [
  { id: 'current-openai-nova', model: 'openai/tts-1', voice: 'nova' },
  { id: 'fish-s3-pro-free', model: 'fish-audio/s3-pro-free' },
  { id: 'fish-s3-pro', model: 'fish-audio/s3-pro' },
  { id: 'gemini-flash-lite', model: 'google/gemini-3.8-flash-lite-tts', voice: 'Aoede' },
  { id: 'gemini-flash', model: 'google/gemini-3.8-flash-tts', voice: 'Aoede' },
  { id: 'microsoft-mai-voice-2-flash', model: 'microsoft/mai-voice-2-flash' },
  { id: 'elevenlabs-v3-conversational', model: 'elevenlabs/eleven-v3-conversational', voice: 'hpp4J3VqNfWAUOO0d1Us', text: "[cheerfully] Good morning! So here's the thing about today's jobs report: economists expected eighty-six thousand new jobs. Instead? [pause] We lost six thousand. [laughs] Theo, I actually gasped." },
];

export default async function handler(req, res) {
  if (!process.env.CRON_SECRET || req.query?.key !== process.env.CRON_SECRET) return json(res, 403, { ok: false });
  // Custom run: ?model=...&voices=a,b,c (use "none" for no voice) &text=...
  if (req.query?.model) {
    const voices = String(req.query.voices || 'none').split(',');
    const text = String(req.query.text || LINE).slice(0, 600);
    const results = await Promise.all(voices.map(async (vName) => {
      const voice = vName === 'none' ? undefined : vName;
      const r = await audition(req, { model: String(req.query.model), voice, text });
      if (!r.ok) return { voice: vName, ok: false, error: r.error };
      const url = await saveFile(`auditions/${hash(req.query.model + vName + text, 10)}.mp3`, r.buf, r.type);
      return { voice: vName, ok: true, kb: Math.round(r.buf.length / 1024), sha: hash(r.buf.toString('base64'), 8), warnings: r.warnings, url };
    }));
    return json(res, 200, { ok: true, results });
  }
  const results = await Promise.all(CANDIDATES.map(async (c) => {
    const r = await audition(req, { model: c.model, voice: c.voice, text: c.text || LINE, style: 'Warm, natural, conversational morning-radio host talking to one friend.' });
    if (!r.ok) return { id: c.id, model: c.model, ok: false, error: r.error };
    const ext = r.type === 'audio/wav' ? 'wav' : r.type === 'audio/ogg' ? 'ogg' : 'mp3';
    const url = await saveFile(`auditions/${c.id}-${hash(c.model + (c.text || LINE), 6)}.${ext}`, r.buf, r.type);
    return { id: c.id, model: c.model, ok: true, type: r.type, kb: Math.round(r.buf.length / 1024), url };
  }));
  return json(res, 200, { ok: true, results });
}
