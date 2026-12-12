import { addSub, removeSub, notify, listSubs } from '../notify.js';
import { requireOwner } from '../auth.js';
import { json } from '../util.js';

// GET  /api/push            — public key for subscribing
// POST /api/push {subscription} | {unsubscribe: endpoint} | {test: true}
export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 200, { ok: true, publicKey: process.env.VAPID_PUBLIC_KEY || null, devices: (await listSubs()).length });
  if (!requireOwner(req, res)) return;
  const body = typeof req.body === 'object' && req.body ? req.body : {};
  if (body.unsubscribe) { await removeSub(body.unsubscribe); return json(res, 200, { ok: true }); }
  if (body.subscription) await addSub(body.subscription);
  if (body.test || body.subscription) {
    const r = await notify('Plugged In', body.subscription ? 'Alerts are on. I’ll tell you when each show is ready, and if something’s wrong with it.' : 'Test alert. Everything’s working.', { tag: 'test' });
    return json(res, 200, { ok: true, ...r });
  }
  return json(res, 400, { ok: false, error: 'Nothing to do' });
}
