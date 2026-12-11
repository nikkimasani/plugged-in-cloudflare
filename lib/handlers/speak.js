import { speakAs } from '../ai.js';
import { fileUrl, saveFile } from '../store.js';
import { hash, json } from '../util.js';
import { isOwner } from '../auth.js';
import { loadJSON, saveJSON } from '../store.js';
import { todayKey } from '../util.js';

// Listening to live items no longer needs the passcode. To protect the AI
// credit, phones without it get a daily cap on newly voiced items.
const OPEN_DAILY_CAP = 40;

// POST /api/speak {text, voice} — on-demand audio for a live-feed item. Cached by text.
export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Use POST' });
  const body = typeof req.body === 'object' && req.body ? req.body : {};
  const text = String(body.text || '').replace(/\s+/g, ' ').trim().slice(0, 900);
  if (text.length < 10) return json(res, 400, { ok: false, error: 'Nothing to read' });
  const key = `speak/${hash(`fish-maya|${text}`, 16)}`;
  for (const ext of ['mp3', 'wav']) {
    const url = await fileUrl(`${key}.${ext}`);
    if (url) return json(res, 200, { ok: true, url, cached: true });
  }
  if (!isOwner(req)) {
    const path = `speak/count-${todayKey()}.json`;
    const c = (await loadJSON(path).catch(() => null)) || { n: 0 };
    if (c.n >= OPEN_DAILY_CAP) return json(res, 429, { ok: false, error: 'That’s today’s limit for new live audio. Read it instead, or try tomorrow.' });
    await saveJSON(path, { n: c.n + 1 }).catch(() => {});
  }
  try {
    const { buf, type } = await speakAs(req, 'maya', text);
    const url = await saveFile(`${key}.${type === 'audio/wav' ? 'wav' : 'mp3'}`, buf, type);
    return json(res, 200, { ok: true, url, cached: false });
  } catch (e) {
    if (e.code === 'FREE_VOICE_UNAVAILABLE') return json(res, 503, { ok: false, error: e.message });
    return json(res, 500, { ok: false, error: e.message });
  }
}
