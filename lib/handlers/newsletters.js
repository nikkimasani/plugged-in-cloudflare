import { saveNewsletters, newsletterItems } from '../inbox.js';
import { json } from '../util.js';
import { waitUntil } from '@vercel/functions';

// POST /api/newsletters  (header x-inbox-key: INBOX_KEY) — the Gmail Apps Script
// sends {items:[{id, from, fromName, subject, date, text}]}.
// GET  /api/newsletters?key=INBOX_KEY — what the next build will see.
export default async function handler(req, res) {
  const key = process.env.INBOX_KEY;
  const given = String(req.headers?.['x-inbox-key'] || req.query?.key || '');
  if (!key || given !== key) return json(res, 403, { ok: false });
  if (req.method !== 'POST') {
    const items = await newsletterItems(req.query?.split ? req : undefined, { maxBatches: Number(req.query?.split) > 1 ? 40 : 3 });
    return json(res, 200, { ok: true, count: items.length, items: items.map((x) => ({ outlet: x.outlet, title: x.title, published: x.published, chars: x.text.length })) });
  }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const list = Array.isArray(body?.items) ? body.items.slice(0, 90) : [];
  const out = await saveNewsletters(list);
  // Split the new emails into separate stories in the background, so the
  // morning build finds them ready.
  if (out.added) waitUntil(newsletterItems(req, { maxBatches: 40 }).catch(() => {}));
  return json(res, 200, { ok: true, ...out });
}
