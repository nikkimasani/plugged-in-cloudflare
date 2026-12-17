import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { mock, test } from 'node:test';
import { houstonMinutes } from '../lib/util.js';

test('afternoon cron covers the whole flexible commute window in both seasons', async () => {
  const { crons } = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url)));
  const { schedule } = crons.find((job) => job.path === '/api/evening');
  const [minuteStep, hourRanges] = schedule.split(' ');
  const step = Number(minuteStep.split('/')[1]);
  const hours = hourRanges.split(',').flatMap((range) => {
    const [first, last] = range.split('-').map(Number);
    return Array.from({ length: last - first + 1 }, (_, i) => first + i);
  });
  for (const day of ['2026-07-06', '2026-12-07']) {
    const scheduled = hours.flatMap((h) => Array.from({ length: 60 / step }, (_, i) =>
      houstonMinutes(new Date(`${day}T${String(h).padStart(2, '0')}:${String(i * step).padStart(2, '0')}:00Z`))));
    assert.ok(scheduled.includes(13 * 60 + 45));
    assert.deepEqual(scheduled.filter((m) => m >= 885 && m <= 1080).sort((a, b) => a - b),
      Array.from({ length: 14 }, (_, i) => 885 + i * 15));
  }
});

test('drive-home build starts early, late traffic can alert, and the recorded update refreshes', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-07T19:45:00Z') });
  t.after(() => t.mock.timers.reset());
  const episode = 'briefings/2026-12-07-pm.json';
  const storage = new Map([['prefs.json', { homeTime: '17:30' }]]);
  const buildEvening = t.mock.fn(async () => {
    const b = { stories: [1, 2, 3], totalSeconds: 300 };
    storage.set(episode, b);
    return b;
  });
  const refreshEveningDrive = t.mock.fn(async (_req, { liveTrip }) => {
    storage.get(episode).drive = { trip: liveTrip };
    return true;
  });
  const commute = t.mock.fn(async () => ({
    mode: 'live', at: new Date().toISOString(),
    minutes: houstonMinutes() >= 1050 ? 42 : 29,
    delayMinutes: houstonMinutes() >= 1050 ? 13 : 0,
    incidents: [],
  }));
  const notify = t.mock.fn(async () => ({ sent: 1 }));
  mock.module('../lib/briefing.js', { exports: { buildEvening, refreshEveningDrive, repairEveningClips: async () => ({}), reviewShow: async () => ({}) } });
  mock.module('../lib/commute.js', { exports: { commute, commuteReady: () => true } });
  mock.module('../lib/notify.js', { exports: { notify } });
  mock.module('../lib/handlers/build.js', { exports: { PREF_DEFAULTS: {}, runBuild: async () => ({}) } });
  mock.module('../lib/store.js', { exports: {
    loadJSON: async (key) => storage.get(key),
    saveJSON: async (key, value) => storage.set(key, value),
  } });
  t.after(() => mock.restoreAll());

  const { default: handler } = await import('../lib/handlers/evening.js');
  const secret = process.env.CRON_SECRET;
  process.env.CRON_SECRET = 'test-cron';
  t.after(() => {
    if (secret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = secret;
  });
  const check = async () => handler({ headers: { authorization: 'Bearer test-cron' } }, {
    setHeader() {}, status() { return this; }, json(body) { return body; },
  });

  assert.equal((await check()).built.stories, 3);
  assert.deepEqual(buildEvening.mock.calls[0].arguments[1].leave, { h: 17, m: 30 });
  t.mock.timers.setTime(Date.parse('2026-12-07T21:00:00Z'));
  assert.equal((await check()).refreshed, true);
  assert.equal(notify.mock.callCount(), 0);
  t.mock.timers.setTime(Date.parse('2026-12-07T21:15:00Z'));
  assert.equal((await check()).refreshed, undefined);
  t.mock.timers.setTime(Date.parse('2026-12-07T23:15:00Z'));
  assert.equal((await check()).refreshed, true);
  t.mock.timers.setTime(Date.parse('2026-12-07T23:30:00Z'));
  assert.equal((await check()).refreshed, true);
  t.mock.timers.setTime(Date.parse('2026-12-08T00:00:00Z'));
  assert.equal((await check()).traffic.minutes, 42);
  assert.equal(notify.mock.callCount(), 1);
  assert.ok(commute.mock.calls.every((call) => call.arguments[0].home));
});
