import { loadJSON } from './store.js';
import { todayKey, houstonMinutes } from './util.js';

// Which show is "current" right now. One rule shared by the app, the podcast
// feed and Alexa: the drive-home show from noon on weekdays once it exists,
// otherwise today's morning show (or the latest one). Weekend drive-home
// files are test builds and are ignored.
export const isWeekendDate = (date) => [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());
export async function currentShow({ date = todayKey(), edition = 'auto' } = {}) {
  const pm = isWeekendDate(date) || edition === 'am' ? null : await loadJSON(`briefings/${date}-pm.json`).catch(() => null);
  if (pm && (edition === 'pm' || houstonMinutes() >= 12 * 60)) return { show: pm, hasPm: true };
  let show = await loadJSON(`briefings/${date}.json`).catch(() => null);
  let stale = false;
  if (!show) { show = await loadJSON('briefings/latest.json').catch(() => null); stale = Boolean(show); }
  return { show, hasPm: Boolean(pm), stale };
}
