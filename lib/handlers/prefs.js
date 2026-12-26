import { loadJSON, saveJSON } from '../store.js';
import { isOwner, requireOwner } from '../auth.js';
import { json } from '../util.js';
import { COUNTS, PREF_DEFAULTS } from './build.js';

const CATS = ['top', 'politics', 'houston', 'tech', 'money', 'culture', 'sports'];

// GET/POST /api/prefs — settings the overnight build uses.
// {count, weekend: 'light'|'full'|'off', interests: {cat: score}, resetInterests: true}
export default async function handler(req, res) {
  const current = { ...PREF_DEFAULTS, ...((await loadJSON('prefs.json')) || {}) };
  delete current.voice;
  if (req.method !== 'POST') {
    // When she drives home and which roads she prefers stay private.
    const { homeTime, routePolicy, ...open } = current;
    return json(res, 200, { ok: true, prefs: isOwner(req) ? current : open });
  }
  if (!requireOwner(req, res)) return;
  const body = typeof req.body === 'object' && req.body ? req.body : {};
  const next = { ...current };
  if (COUNTS.includes(Number(body.count))) next.count = Number(body.count);
  if (['light', 'full', 'off'].includes(body.weekend)) next.weekend = body.weekend;
  if (/^(1[3-9]|20):(00|30)$/.test(String(body.homeTime || ''))) next.homeTime = body.homeTime;
  if (typeof body.pmShow === 'boolean') next.pmShow = body.pmShow;
  if ([6, 8, 10].includes(Number(body.pmCount))) next.pmCount = Number(body.pmCount);
  if (['default','fastest','avoid'].includes(body.routePolicy)) next.routePolicy = body.routePolicy;
  if (body.resetInterests) next.interests = {};
  if (body.interests && typeof body.interests === 'object') {
    next.interests = {};
    for (const c of CATS) { const v = Number(body.interests[c]); if (Number.isFinite(v)) next.interests[c] = Math.max(-20, Math.min(20, Math.round(v * 10) / 10)); }
  }
  next.updatedAt = new Date().toISOString();
  await saveJSON('prefs.json', next);
  return json(res, 200, { ok: true, prefs: next });
}
