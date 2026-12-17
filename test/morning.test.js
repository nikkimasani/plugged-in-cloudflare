import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

test('failed and clear checks retry, continue checking after delivery without repeating the same alert', async (t) => {
  const date = new Date('2026-12-07T12:15:00Z');
  t.mock.timers.enable({ apis: ['Date'], now: date });
  t.after(() => t.mock.timers.reset());
  t.mock.method(console, 'info', () => {});
  t.mock.method(console, 'warn', () => {});
  const sample = { at: date.toISOString(), minutes: 21, delayMinutes: 0, incidents: [] };
  const commute = t.mock.fn(async () => {
    switch (commute.mock.callCount()) {
      case 0: throw new Error('provider timed out');
      case 1: return sample;
      default: return { ...sample, minutes: 34, delayMinutes: 13 };
    }
  });
  const storage = new Map();
  const notify = t.mock.fn(async () => ({ sent: 1 }));
  const runBuild = t.mock.fn(async () => ({ body: { driveRefreshed: true } }));
  mock.module('../lib/commute.js', { exports: { commute, commuteReady: () => true } });
  mock.module('../lib/notify.js', { exports: { notify } });
  mock.module('../lib/handlers/build.js', { exports: { runBuild } });
  mock.module('../lib/store.js', { exports: {
    loadJSON: async (key) => storage.get(key),
    saveJSON: async (key, value) => storage.set(key, value),
  } });
  t.after(() => mock.restoreAll());

  const { default: handler } = await import('../lib/handlers/morning.js');
  const secret = process.env.CRON_SECRET;
  process.env.CRON_SECRET = 'test-cron';
  t.after(() => {
    if (secret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = secret;
  });
  const check = async () => {
    const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(body) { return { code: this.code, ...body }; } };
    return handler({ headers: { authorization: 'Bearer test-cron' }, query: { traffic: '1' } }, res);
  };
  assert.equal((await check()).code, 502);
  t.mock.timers.tick(5 * 60e3);
  assert.deepEqual(await check(), { code: 200, ok: true, alertSent: false, audioRefreshed: true });
  t.mock.timers.tick(5 * 60e3);
  assert.deepEqual(await check(), { code: 200, ok: true, alertSent: true, audioRefreshed: true });
  t.mock.timers.tick(5 * 60e3);
  assert.deepEqual(await check(), { code: 200, ok: true, alertSent: true, audioRefreshed: true });
  assert.equal(commute.mock.callCount(), 4);
  assert.equal(runBuild.mock.callCount(), 1);
  assert.equal(notify.mock.callCount(), 1);
  assert.match(notify.mock.calls[0].arguments[1], /34 min.*13 min slower/);
});
