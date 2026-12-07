import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

test('a correction requires exact wording from both the episode and a cited source', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-07T12:15:00Z') });
  t.after(() => t.mock.timers.reset());
  const source = 'The port confirmed that the first ship entered the berth on Sunday. The latest operations bulletin lists a full schedule for the following day. Normal cargo service will continue for the rest of the week.';
  const before = 'The new berth opened on Monday.';
  const evidence = 'The port confirmed that the first ship entered the berth on Sunday.';
  let quote = 'A sentence that does not occur in the source at all.';
  mock.module('../lib/ai.js', { exports: { chatJSON: async () => ({ status: 'correction', before, after: 'The new berth opened on Sunday.', evidence: quote, index: 0 }) } });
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
  quote = evidence;
  const verified = await check('Date of first ship');
  assert.equal(verified.status, 'correction');
  assert.equal(verified.before, before);
  assert.equal(verified.evidence, evidence);
  assert.equal(verified.source.name, 'Port bulletin');
});
