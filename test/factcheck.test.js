import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

test('the source check quotes a cited source word for word and never claims a correction', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-07T12:15:00Z') });
  t.after(() => t.mock.timers.reset());
  const source = 'The port confirmed that the first ship entered the berth on Sunday. The latest operations bulletin lists a full schedule for the following day. Normal cargo service will continue for the rest of the week.';
  const before = 'The new berth opened on Monday.';
  const evidence = 'The port confirmed that the first ship entered the berth on Sunday.';
  mock.module('../lib/ai.js', { exports: { chatJSON: async () => { throw Error('the source check must not use a model'); } } });
  mock.module('../lib/feeds.js', { exports: { articleText: async () => source } });
  mock.module('../lib/store.js', { exports: { loadJSON: async () => ({ stories: [{ id: 'berth', gist: before, sources: [{ name: 'Port bulletin', url: 'https://example.com/source' }] }] }) } });
  mock.module('../lib/auth.js', { exports: { requireOwner: () => true } });
  t.after(() => mock.restoreAll());

  const { default: handler } = await import('../lib/handlers/factcheck.js');
  const check = (claim) => handler({ method: 'POST', body: { id: 'berth', date: '2026-12-07', claim } }, {
    setHeader() {}, status() { return this; }, json(body) { return body; },
  });
  assert.equal((await check('Opening date')).status, 'inconclusive');
  t.mock.timers.tick(16_000);
  const found = await check('Date of first ship');
  assert.equal(found.status, 'excerpt');
  assert.ok(found.message.includes('Port bulletin'));
  assert.ok(found.message.includes('“' + evidence + '”'));
  assert.equal(found.after, undefined);
});
