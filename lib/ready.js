import { loadJSON, saveJSON } from './store.js';
import { checkShow } from './showcheck.js';
import { notify } from './notify.js';
import { todayKey } from './util.js';

// "Your show is ready" push, once per edition per day.
export async function notifyReady(edition = 'am') {
  const date = todayKey();
  const flag = `alerts/${date}-ready-${edition}.json`;
  if ((await loadJSON(flag))?.sent) return { sent: false, already: true };
  const b = await loadJSON(edition === 'pm' ? `briefings/${date}-pm.json` : `briefings/${date}.json`);
  if (!b?.stories?.length || b.date !== date) return { sent: false, reason: 'no show' };
  if(b.freeMode&&checkShow(b,{date,edition}).length)return {sent:false,reason:'incomplete'};
  const status = ((await loadJSON(`status/${date}.json`).catch(() => null)) || {})[edition];
  const mins = Math.max(1, Math.round((b.full?.seconds || b.totalSeconds || 0) / 60));
  const lead = [...b.stories].sort((x, y) => (y.importance || 5) - (x.importance || 5))[0]?.headline;
  const ut = b.longhorns?.[0];
  const title = edition === 'pm' ? 'Your drive-home show is ready' : b.weekend ? 'Your weekend show is ready' : 'Your morning show is ready';
  const body = [`${mins} min, ${b.stories.length} stories.`, lead ? `Top story: ${lead}.` : '',
    ut ? `Longhorns game day: ${ut.state === 'post' ? `${ut.won ? 'won' : 'lost'} ${ut.utScore}-${ut.oppScore}` : `vs ${ut.oppShort} at ${ut.time}`}.` : '',
    status && !status.ok ? 'Heads up: a part is still missing.' : ''].filter(Boolean).join(' ');
  const r = await notify(title, body, { tag: `ready-${edition}`, url: '/' }).catch(() => null);
  if (r?.sent > 0) await saveJSON(flag, { sent: true, at: new Date().toISOString() });
  return { sent: (r?.sent || 0) > 0 };
}
