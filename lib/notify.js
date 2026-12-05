import webpush from 'web-push';
import { loadJSON, saveJSON } from './store.js';

// Web push to Nikki's phone (the installed app). Subscriptions live in Blob.
const PATH = 'push/subscriptions.json';
const SUBJECT = process.env.PUSH_SUBJECT || 'https://plugged-in-six.vercel.app';
let ready = false;
function setup() {
  if (ready) return true;
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv } = process.env;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(SUBJECT, pub, priv);
  ready = true;
  return true;
}

export async function listSubs() { return (await loadJSON(PATH)) || []; }

export async function addSub(sub) {
  if (!sub?.endpoint) throw new Error('Missing subscription');
  const subs = (await listSubs()).filter((s) => s.endpoint !== sub.endpoint);
  subs.push({ ...sub, addedAt: new Date().toISOString() });
  await saveJSON(PATH, subs.slice(-6));
  return subs.length;
}

export async function removeSub(endpoint) {
  const subs = (await listSubs()).filter((s) => s.endpoint !== endpoint);
  await saveJSON(PATH, subs);
}

// Sends to every saved device; drops subscriptions the browser has retired.
export async function notify(title, body, { url = '/', tag = 'plugged-in' } = {}) {
  if (!setup()) return { sent: 0, reason: 'push not configured' };
  const subs = await listSubs();
  let sent = 0; const dead = [];
  await Promise.all(subs.map(async (s) => {
    try { await webpush.sendNotification(s, JSON.stringify({ title, body, url, tag }), { TTL: 6 * 3600, urgency: 'high' }); sent++; }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) dead.push(s.endpoint); else console.error('[push]', e.statusCode, e.body || e.message); }
  }));
  if (dead.length) await saveJSON(PATH, subs.filter((s) => !dead.includes(s.endpoint)));
  return { sent, of: subs.length };
}
