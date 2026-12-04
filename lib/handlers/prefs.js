import { loadJSON, saveJSON } from '../store.js';
import { VOICES } from '../ai.js';
import { json } from '../util.js';

// GET/POST /api/prefs — settings the 3 AM build uses (stories per briefing, voice).
export default async function handler(req, res) {
  const current = (await loadJSON('prefs.json')) || { count: 14, voice: 'gemini-aoede' };
  if (req.method !== 'POST') return json(res, 200, { ok: true, prefs: current });
  const body = typeof req.body === 'object' && req.body ? req.body : {};
  const next = { ...current };
  if ([10, 14, 18, 22].includes(Number(body.count))) next.count = Number(body.count);
  if (VOICES.some((v) => v.id === body.voice)) next.voice = body.voice;
  next.updatedAt = new Date().toISOString();
  await saveJSON('prefs.json', next);
  return json(res, 200, { ok: true, prefs: next });
}
