import { requireOwner } from '../auth.js';
import { segmentVote, saveVote, loadVotes } from '../taste.js';
import { json } from '../util.js';

// POST /api/story-feedback {id, vote: 1 | -1 | 0, headline, cat, gist}
export default async function handler(req, res) {
  if (!requireOwner(req, res)) return;
  if (req.method === 'GET') return json(res, 200, { ok: true, votes: (await loadVotes()).slice(-60) });
  if (req.method !== 'POST') return json(res, 405, { ok: false });
  if (req.body?.kind) {
    const { id, kind, action } = req.body;
    const ok = typeof id === 'string' && typeof kind === 'string' && typeof action === 'string' && await segmentVote(id, kind, action);
    return json(res, ok ? 200 : 400, { ok });
  }
  const { id, vote, headline, cat, gist } = req.body || {};
  if (typeof id !== 'string' || !/^[a-z0-9-]{4,40}$/i.test(id) || ![1, -1, 0].includes(vote)) return json(res, 400, { ok: false, error: 'Choose a story and a vote.' });
  const total = await saveVote({ id, vote, headline, cat, gist });
  return json(res, 200, { ok: true, total });
}
