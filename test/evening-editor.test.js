import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { eveningCategory, eveningLineup, eveningOpening, eveningSportsUpdate } from '../lib/evening-editor.js';

test('the evening show covers distinct news beats first and caps sports even when mislabeled', () => {
  const plans = [
    { cat: 'top', headline: 'National headline', importance: 7 },
    { cat: 'houston', headline: 'Rockets win in overtime', importance: 10 },
    { cat: 'sports', headline: 'Local team loses', importance: 7 },
    { cat: 'culture', headline: 'Film festival begins', importance: 4 },
    { cat: 'money', headline: 'Inflation report', importance: 6 },
    { cat: 'top', headline: 'International talks', importance: 6 },
    { cat: 'politics', headline: 'Council votes', importance: 5 },
    { cat: 'tech', headline: 'Reusable rockets land', importance: 7 },
    { cat: 'houston', headline: 'Houston schools expand enrollment', importance: 3 },
    { cat: 'money', headline: 'Bank merger', importance: 4 },
  ];
  const lineup = eveningLineup(plans, 8);
  assert.deepEqual(lineup.map(eveningCategory), ['top', 'top', 'politics', 'houston', 'money', 'tech', 'culture', 'sports']);
  const game = { houston: true, state: 'upcoming', houstonTime: '8 PM', teams: [{ name: 'Texans' }, { name: 'Bills' }] };
  assert.equal(eveningSportsUpdate([game], lineup), null);
  assert.match(eveningSportsUpdate([game], plans.filter((story) => eveningCategory(story) !== 'sports')).script, /Texans play the Bills at 8 PM/);
});

test('the recorded evening opening owns the daypart and corrects any generated greeting', () => {
  assert.equal(eveningOpening('Good morning, Nikki. Today the council voted.'), 'Good evening, Nikki. Today the council voted.');
  assert.equal(eveningOpening('The council voted.'), 'Good evening, Nikki. The council voted.');
  assert.match(eveningOpening(), /^Good evening, Nikki\./);
});

test('an explicit evening audio request never substitutes the morning episode', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-08T21:35:00Z') });
  t.after(() => t.mock.timers.reset());
  const am = { date: '2026-12-08', builtAt: '2026-12-08T08:00:00Z' };
  const pm = { date: '2026-12-08', edition: 'pm', full: { url: 'evening.mp3' } };
  const storage = new Map([['briefings/2026-12-08.json', am]]);
  mock.module('../lib/store.js', { exports: { loadJSON: async (path) => storage.get(path), sealOldFiles: async () => null } });
  t.after(() => mock.restoreAll());
  const { default: handler } = await import('../lib/handlers/briefing.js');
  const get = (edition) => handler({ query: { edition } }, { setHeader() {}, status() { return this; }, json(body) { return body; } });
  assert.equal((await get('pm')).briefing, null);
  assert.equal((await get('auto')).briefing, am);
  storage.set('briefings/2026-12-08-pm.json', pm);
  assert.equal((await get('pm')).briefing, pm);
  assert.equal((await get('auto')).briefing, pm);
  assert.equal((await get('am')).briefing, am);
});

test('the strongest evening developments lead, then the remaining news stays grouped', async () => {
  const { eveningRundown } = await import('../lib/evening-editor.js');
  const stories = [{ cat: 'top', importance: 8 }, { cat: 'houston', importance: 5 },
    { cat: 'tech', importance: 9 }, { cat: 'culture', importance: 4 }, { cat: 'sports', importance: 10 }];
  assert.deepEqual(eveningRundown(stories).map((story) => story.cat), ['tech', 'top', 'houston', 'culture', 'sports']);
});

test('evening evidence requires a recent exact quote and repeats are flagged', async () => {
  const { freshEvidence, repeatedHeadline } = await import('../lib/evening-editor.js');
  const quote = 'The city council approved the new route on Tuesday.';
  const since = Date.parse('2026-12-08T12:00:00Z');
  const good = { summary: quote, published: '2026-12-08T17:00:00Z' };
  assert.equal(freshEvidence(quote, [{ ...good, published: '2026-12-07T17:00:00Z' }], since), null);
  assert.equal(freshEvidence('The city council delayed the vote until next Tuesday.', [good], since), null);
  assert.equal(freshEvidence(quote, [good], since), good);
  assert.equal(repeatedHeadline('Houston city council approves transit plan', [{ headline: 'City council approves Houston transit plan' }]), true);
});
