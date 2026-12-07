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
