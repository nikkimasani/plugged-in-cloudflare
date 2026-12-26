import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { publicEdition } from '../lib/public-edition.js';

process.env.STUDIO_SECRET ||= 'test-only-secret';
const show = {
  date: '2026-12-22', edition: 'am', intro: { id: 'intro', script: 'Good morning.' }, stories: [{ id: 'a', headline: 'News' }],
  drive: { id: 'drive', host: 'maya', line: 'Leave at 6:30 on ROAD-X', script: 'Take ROAD-X, 26 minutes.', leave: '5:00', home: false, refreshedAt: 'x',
    audio: { url: 'https://files/drive-secret.mp3' }, trip: { at: 'x', minutes: 26, via: 'ROAD-X' }, alerts: [{ event: 'Fog Advisory' }],
    wx: { high: 71, rainChance: 20, drive: { temp: 58, sky: 'cloudy' } } },
  full: { url: 'https://files/full-secret.mp3', chapters: [{ id: 'drive', start: 9, end: 40 }] },
  public: { url: 'https://files/public.mp3' }, studio: { lineup: { driveMinutes: 26 } }, diagnostics: {},
};

test('a visitor gets news and weather but no travel details', () => {
  const text = JSON.stringify(publicEdition(show));
  assert.doesNotMatch(text, /ROAD-X|6:30|5:00|26 min|"minutes"|secret|trip|driveMinutes/);
  assert.equal(publicEdition(show).stories.length, 1);
  assert.equal(publicEdition(show).drive.wx.drive.temp, 58);
  assert.match(publicEdition(show).drive.script, /58 degrees/);
  assert.equal(publicEdition(null), null);
  assert.ok(show.drive.trip, 'the saved show is left alone');
});

test('stored files are encrypted, tied to their path, and old plain files still open', async () => {
  const { seal, open } = await import('../lib/seal.js');
  const saved = seal('briefings/a.json', show);
  assert.doesNotMatch(JSON.stringify(saved), /ROAD-X/);
  assert.deepEqual(open('briefings/a.json', saved), show);
  assert.throws(() => open('briefings/b.json', saved));
  assert.deepEqual(open('briefings/a.json', show), show);
});

test('the store encrypts new files and upgrades old ones once', async (t) => {
  const files = new Map([
    ['commute/geo.json', { body: JSON.stringify({ 'PLACE': { lat: 1 } }), uploadedAt: '2026-12-01T00:00:00Z' }],
    ['operations/x.json', { body: '{"calls":1}', uploadedAt: '2026-12-01T00:00:00Z' }],
  ]);
  const info = (p) => { if (!files.has(p)) throw new Error('missing'); return { pathname: p, url: 'https://blob/' + p, uploadedAt: files.get(p).uploadedAt }; };
  mock.module('@vercel/blob', { exports: {
    put: async (p, body) => { files.set(p, { body, uploadedAt: new Date().toISOString() }); return info(p); },
    head: async (p) => info(p), del: async () => {}, list: async () => ({ blobs: [...files.keys()].map(info), hasMore: false }),
  } });
  t.mock.method(globalThis, 'fetch', async (u) => new Response(files.get(new URL(u).pathname.slice(1)).body));
  t.after(() => mock.restoreAll());
  const store = await import('../lib/store.js?sealed');
  await store.saveJSON('briefings/today.json', show);
  assert.doesNotMatch(files.get('briefings/today.json').body, /ROAD-X/);
  assert.equal((await store.loadJSON('briefings/today.json')).drive.trip.via, 'ROAD-X');
  assert.deepEqual(await store.sealOldFiles(), { done: true, changed: 1, failed: 0 });
  assert.doesNotMatch(files.get('commute/geo.json').body, /PLACE/);
  assert.deepEqual(await store.loadJSON('commute/geo.json'), { PLACE: { lat: 1 } });
  assert.equal(files.get('operations/x.json').body, '{"calls":1}');
});
