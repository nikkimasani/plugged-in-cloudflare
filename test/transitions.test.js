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

test('same-host, serious, legacy, and late-edition boundaries get clean breaks', () => {
  const first = story('first', 'maya');
  const second = story('second', 'theo');
  for (const change of [{ host: 'maya' }, { tone: undefined }, { tone: 'serious' }, { late: true }, { script: 'A player was injured in a crash.' }]) {
    assert.deepEqual(transitionsFor([first, { ...second, ...change }]), []);
  }
  assert.equal(transitionScript("Speaking of that, what's next?"), '');
  assert.equal(transitionScript('The schedule looks a little different for the Texans.'), 'The schedule looks a little different for the Texans.');
});
