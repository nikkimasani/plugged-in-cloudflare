import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkShow, fixesFor, bannerText } from '../lib/showcheck.js';
import { gameDayLine } from '../lib/scores.js';
import { eveningSportsUpdate } from '../lib/evening-editor.js';

const a = { audio: { url: 'x' } };
const good = (over = {}) => ({ date: '2026-12-12', stories: Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, ...a })), full: { url: 'f' }, drive: { ...a, wx: {} }, intro: a, outro: a, scoreboard: {}, spark: {}, trivia: {}, mystery: {}, buzz: {}, games: { word: {} }, ...over });

test('a complete morning show passes', () => {
  assert.deepEqual(checkShow(good(), { date: '2026-12-12' }), []);
});
test('missing show or old show asks for a full rebuild only', () => {
  assert.deepEqual(fixesFor(checkShow(null, { date: '2026-12-12' })), ['full']);
  assert.deepEqual(fixesFor(checkShow(good({ date: '2026-12-11' }), { date: '2026-12-12' })), ['full']);
});
test('missing pieces map to targeted repairs in order', () => {
  const p = checkShow(good({ full: null, games: {}, mystery: null, drive: null }), { date: '2026-12-12' });
  assert.deepEqual(fixesFor(p), ['rejoin', 'drive', 'games', 'word']);
  assert.match(bannerText({ ok: false, problems: p, retrying: true }), /fixing it now/);
});
test('drive-home show uses evening repairs', () => {
  assert.deepEqual(fixesFor(checkShow(null, { date: '2026-12-12', edition: 'pm' })), ['evening']);
  assert.deepEqual(fixesFor(checkShow(good({ drive: null }), { date: '2026-12-12', edition: 'pm' })), ['evening-drive']);
});
test('Longhorns game day lines', () => {
  const pre = { state: 'pre', home: true, opponent: 'Ohio State Buckeyes', oppRank: 3, time: '3:00 PM', sport: 'football' };
  assert.match(gameDayLine([pre]), /Texas hosts Ohio State Buckeyes \(No\. 3\) at 3:00 PM/);
  assert.equal(gameDayLine([]), '');
  const live = eveningSportsUpdate([], [], [{ ...pre, state: 'in', utScore: '21', oppScore: '24', detail: '3rd - 4:12', league: 'CFB' }]);
  assert.match(live.script, /Texas trails Ohio State Buckeyes, 21 to 24/);
  assert.equal(eveningSportsUpdate([], [{ headline: 'Texas Longhorns win big', cat: 'sports' }], [pre]), null);
});
