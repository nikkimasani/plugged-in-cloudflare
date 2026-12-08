import assert from 'node:assert/strict';
import test from 'node:test';
import { arrivalRecord, editionStories, sportsSpoiler } from '../experience.js';

const clip = (id, importance, seconds, content = {}) => ({
  id, importance, cat: 'top', audio: { url: id, seconds }, ...content,
});

test('short editions fit their time budget, prioritize unheard stories and retain rundown order', () => {
  const stories = [clip('first', 5, 120), clip('heard', 10, 135), clip('longer', 8, 150), clip('other', 6, 100)];
  const chosen = editionStories(stories, 5, { heard: new Set(['heard']) });
  assert.deepEqual(chosen.map((x) => x.id), ['longer', 'other']);
  assert.ok(chosen.reduce((sum, x) => sum + x.audio.seconds, 28) <= 300);
});

test('sports mode filters score stories even under Houston or another category', () => {
  const local = clip('local', 10, 55, { cat: 'houston', headline: 'Texans win the AFC South' });
  const business = clip('biz', 6, 90, { cat: 'money', headline: 'Port of Houston adds another shipping lane' });
  assert.equal(sportsSpoiler(local), true);
  assert.equal(sportsSpoiler(business), false);
  assert.deepEqual(editionStories([local, business], 5, { spoilers: true }).map((x) => x.id), ['biz']);
});

test('door-to-door times compare to the parking-adjusted estimate', () => {
  const start = { startedAt: 1_000, direction: 'home', estimate: 30, parking: 5 };
  const record = arrivalRecord(start, 1_000 + 34 * 60e3);
  assert.equal(record.actual, 34);
  assert.equal(record.difference, 4);
  assert.equal(arrivalRecord(start, 1_000 + 20_000), null);
  assert.equal(arrivalRecord({ ...start, estimate: null }, 1_000 + 26 * 60e3).difference, null);
});

test('commute history uses nearby Houston departures and the same direction', async () => {
  const { typicalCommute } = await import('../experience.js');
  const here = Date.parse('2026-12-08T12:25:00Z');
  const history = [
    ['2026-12-07T12:22:00Z', 'work', 31],
    ['2026-12-04T12:29:00Z', 'work', 35],
    ['2026-12-03T12:33:00Z', 'work', 32],
    ['2026-12-02T22:30:00Z', 'home', 80],
    ['2026-12-01T13:30:00Z', 'work', 65],
    ['2026-09-01T11:30:00Z', 'work', 90],
  ].map(([at, direction, actual]) => ({ startedAt: Date.parse(at), direction, actual }));
  assert.deepEqual(typicalCommute(history, 'work', here), { low: 31, high: 35, count: 3 });
  assert.equal(typicalCommute(history, 'home', here), null);
});
