import assert from 'node:assert/strict';
import test from 'node:test';
import { transitionAt, transitionsFor, transitionScript } from '../lib/transitions.js';

function story(id, host, cat = 'sports') {
  return { id, host, cat, tone: 'light', headline: 'Sports news', script: 'The teams open the season tonight.', audio: { url: id } };
}

test('bridges follow the actual next voiced story and stop at the scoreboard', () => {
  const first = story('first', 'maya');
  const second = story('second', 'theo');
  const third = story('third', 'maya', 'culture');
  assert.deepEqual(transitionsFor([first, second, third], { audio: { url: 'scoreboard' } }).map(({ id }) => id), ['toss-first-second']);
  first.toss = { toStoryId: second.id, audio: { url: 'toss' } };
  assert.equal(transitionAt([first, second, third], 0, -1), first.toss);
  assert.equal(transitionAt([first, third], 0, -1), null);
  assert.equal(transitionAt([first, second], 0, 0), null);
});

test('every boundary gets a co-host moment except across the late block; serious ones are flagged', () => {
  const first = story('first', 'maya');
  const second = story('second', 'theo');
  assert.equal(transitionsFor([first, { ...second, late: true }]).length, 0);
  assert.equal(transitionsFor([first, { ...second, host: 'maya' }]).length, 1);
  const [serious] = transitionsFor([{ ...first, tone: 'serious' }, second]);
  assert.equal(serious.serious, true);
  assert.equal(transitionsFor([first, second])[0].serious, false);
  assert.equal(transitionScript("Speaking of that, what's next?"), '');
  assert.equal(transitionScript('The schedule looks a little different for the Texans.'), 'The schedule looks a little different for the Texans.');
  assert.equal(transitionScript(Array(42).fill('word').join(' ')), '');
});
