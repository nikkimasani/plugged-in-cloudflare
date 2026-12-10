import { requireOwner } from '../auth.js';
import { BOOK_ACTIONS, BOOK_GENRES, bookFeedbackPath, bookKey } from '../bookshelf.js';
import { loadJSON, saveJSON } from '../store.js';
import { json } from '../util.js';

export default async function handler(req, res) {
  if (!requireOwner(req, res)) return;
  if (req.method === 'GET') {
    const id = String(req.query?.id || '');
    if (!/^[a-f0-9]{24}$/.test(id)) return json(res, 400, { ok: false });
    return json(res, 200, { ok: true, entry: await loadJSON(bookFeedbackPath(id)) });
  }
  if (req.method !== 'POST') return json(res, 405, { ok: false });
  const { title, author, genre, action } = req.body || {};
  const id = typeof title === 'string' && title.length <= 200 && typeof author === 'string' &&
    author.length <= 150 ? bookKey(title, author) : '';
  if (!id || !BOOK_ACTIONS.includes(action)) return json(res, 400, { ok: false, error: 'Choose a book and a feedback option.' });
  const entry = { action, genre: BOOK_GENRES.includes(genre) ? genre : null, at: new Date().toISOString() };
  await saveJSON(bookFeedbackPath(id), entry);
  return json(res, 200, { ok: true, entry });
}
