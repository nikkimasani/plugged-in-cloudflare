import { speak, VOICES } from '../ai.js';
import { fileUrl, saveFile } from '../store.js';
import { hash, json } from '../util.js';

// POST /api/speak {text, voice} — on-demand audio for a live-feed item. Cached by text.
export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Use POST' });
  const body = typeof req.body === 'object' && req.body ? req.body : {};
  const text = String(body.text || '').replace(/\s+/g, ' ').trim().slice(0, 900);
  if (text.length < 10) return json(res, 400, { ok: false, error: 'Nothing to read' });
  const voiceId = VOICES.some((v) => v.id === body.voice) ? body.voice : undefined;
  const key = `speak/${hash(`${voiceId || 'default'}|${text}`, 16)}`;
  for (const ext of ['mp3', 'wav']) {
    const url = await fileUrl(`${key}.${ext}`);
    if (url) return json(res, 200, { ok: true, url, cached: true });
  }
  try {
    const { buf, type } = await speak(req, text, voiceId);
    const url = await saveFile(`${key}.${type === 'audio/wav' ? 'wav' : 'mp3'}`, buf, type);
    return json(res, 200, { ok: true, url, cached: false });
  } catch (e) {
    return json(res, 500, { ok: false, error: e.message });
  }
}
