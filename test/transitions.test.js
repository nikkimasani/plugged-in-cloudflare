import assert from 'node:assert/strict';
import test from 'node:test';
import { playbackEdition, transitionAt, transitionsFor, transitionScript } from '../lib/transitions.js';

function story(id, host, cat = 'sports') {
  return { id, host, cat, tone: 'light', headline: 'Sports news', script: 'The teams open the season tonight.', audio: { url: id } };
}

test('bridges follow the actual next voiced story and stop at the scoreboard', () => {
  const first = story('first', 'maya');
  const second = story('second', 'theo');
  const third = story('third', 'maya', 'culture');
  assert.deepEqual(transitionsFor([first, second, third], { audio: { url: 'scoreboard' } }).map(({ id }) => id), ['toss-first-second']);
  first.toss = { script: 'That leaves time for dinner before kickoff.', toStoryId: second.id, audio: { url: 'toss' } };
  assert.equal(transitionAt([first, second, third], 0, -1), first.toss);
  assert.equal(transitionAt([first, third], 0, -1), null);
  assert.equal(transitionAt([first, second], 0, 0), null);
});

test('casual handoffs stay inside light blocks', () => {
  const first = story('first', 'maya');
  const second = story('second', 'theo');
  assert.equal(transitionsFor([first, { ...second, late: true }]).length, 0);
  assert.equal(transitionsFor([first, { ...second, host: 'maya' }]).length, 1);
  for (const attributes of [{tone:'serious'}, {cat:'politics'}, {headline:'A court issues a verdict'}, {script:'The city council voted today.'}, {tone:undefined}]) {
    const sensitive = {...first, ...attributes};
    assert.deepEqual(transitionsFor([sensitive, second]), []);
    assert.deepEqual(transitionsFor([second, sensitive]), []);
  }
  assert.equal(transitionsFor([first, second])[0].serious, false);
  assert.equal(transitionScript("Speaking of that, what's next?"), '');
  assert.equal(transitionScript('The schedule looks a little different for the Texans.'), 'The schedule looks a little different for the Texans.');
  assert.equal(transitionScript(Array(42).fill('word').join(' ')), '');
});

test('archived and rewritten reactions get the same tone check', () => {
  const a = story('a','maya'), b = story('b','theo');
  a.toss = {toStoryId:b.id, audio:{url:'clip'},script:'That leaves room for a late dinner.'};
  const episode = {stories:[a,b]};
  assert.equal(playbackEdition(episode).stories[0].toss, a.toss);
  for (const line of ['Poor guy, you have to feel sorry for him.', 'The radical left is at it again.', 'Those conservatives had it coming.', 'He deserved worse.', Array(23).fill('word').join(' ')]) {
    a.toss.script = line;
    assert.equal(transitionScript(line),'');
    assert.equal(playbackEdition(episode).stories[0].toss, undefined);
    assert.ok(a.toss);
  }
  a.toss.script = 'That leaves room for a late dinner.';
  b.tone = 'serious';
  assert.equal(transitionAt([a,b],0,-1),null);
  assert.equal(playbackEdition(episode).stories[0].toss,undefined);
});
