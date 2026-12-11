import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { compareTrafficWithTrips } from '../experience.js';
import { bookKey, preferredGenre } from '../lib/bookshelf.js';

test('news copy needs editorial approval and a matching excerpt from the source body', async (t) => {
  const evidence = 'The city opened the bridge to traffic at six on Friday morning.';
  const story = { id: 'bridge', headline: 'City opens bridge', gist: 'The bridge opened Friday.', script: evidence };
  let decision = { id: story.id, approved: true, sourceIndex: 0, excerpt: evidence };
  t.mock.module('../lib/ai.js', { exports: { chatJSON: async () => ({ reviews: [decision] }) } });
  const { verifyBriefingStories } = await import('../lib/source-review.js');
  const check = (summary) => verifyBriefingStories({}, [{ story, material: [{ title: evidence, summary }] }]);
  assert.deepEqual([...await check(evidence)], ['bridge']);
  assert.equal((await check('A bridge has been built.')).size, 0);
  decision = { ...decision, approved: false };
  assert.equal((await check(evidence)).size, 0);
});

test('live feed gives non-sports beats room while keeping a verified major story first', async () => {
  const { balanceLiveFeed } = await import('../lib/handlers/live.js');
  const sports = Array.from({ length: 20 }, (_, index) => ({ title: `Sports ${index}`, cat: 'sports' }));
  sports[3].breaking = true;
  const variety = ['houston', 'money', 'tech', 'culture', 'politics', 'top'].map((cat) => ({ cat, title: cat }));
  const candidates = [...sports, ...variety];
  const result = balanceLiveFeed(candidates, 10);
  assert.equal(result[0], sports[3]);
  assert.ok(variety.every((item) => result.includes(item)));
  assert.equal(new Set(result).size, result.length);
});

test('live excerpts use publisher sentences and skip repeated headlines and boilerplate', async () => {
  const { publisherExcerpt } = await import('../lib/handlers/live.js');
  const title = 'City opens new bridge';
  const sourceLine = 'The bridge will carry four lanes of traffic across the river.';
  assert.equal(publisherExcerpt(title, `${title}. Read more about this project. ${sourceLine}`), sourceLine);
  assert.equal(publisherExcerpt(title, `${title}. Subscribe to get the rest of this story.`), '');
});

test('commute card compares a forecast against actual same-direction departures at that time', () => {
  const makeTrip = (startedAt, actual, direction = 'home') => ({ startedAt: Date.parse(startedAt), actual, direction });
  const trips = [
    makeTrip('2026-12-01T22:00Z', 32),
    makeTrip('2026-12-02T22:00Z', 36),
    makeTrip('2026-12-03T22:00Z', 40),
    makeTrip('2026-12-02T20:00Z', 19),
    makeTrip('2026-12-05T22:00Z', 16, 'work'),
  ];
  const trip = { home: true, mode: 'forecast', at: '2026-12-10T20:00Z', departAt: '2026-12-10T22:00Z', minutes: 30 };
  assert.deepEqual(compareTrafficWithTrips(trip, trips, 4), { low: 32, high: 40, count: 3, doorToDoor: 34 });
  assert.equal(compareTrafficWithTrips({ ...trip, home: false }, trips, 4), null);
});

test('Book Pick normalizes titles and keeps rotating even when a genre is a favorite', () => {
  const id = bookKey('We’ll Always Have Summer', 'Jenny Han');
  assert.equal(id, bookKey("We'll always have summer", 'JENNY HAN'));
  assert.notEqual(id, bookKey('We’ll Always Have Summer', 'Another Author'));
  const feedback = { [id]: { action: 'more', genre: 'romance' } };
  assert.equal(preferredGenre(feedback, [], 0), 'romance');
  assert.notEqual(preferredGenre(feedback, ['romance', 'historical fiction', 'poetry'], 0), 'romance');
});

test('quote and fact links need matching text on an allowed source page', async (t) => {
  const { sparkSource } = await import('../lib/spark-sources.js');
  const quote = 'This quotation occurs in the original document.';
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response(`<main><p>${quote}</p></main>`));
  const trusted = 'https://www.loc.gov/item/123/';
  assert.equal((await sparkSource(trusted, quote, 16)).url, trusted);
  assert.equal(await sparkSource(trusted, 'This line does not appear on the page.', 16), null);
  assert.equal(await sparkSource('https://example.com/quote', quote, 16), null);
  assert.equal(fetchMock.mock.callCount(), 2);
});
