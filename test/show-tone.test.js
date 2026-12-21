import test from 'node:test';
import assert from 'node:assert/strict';
import { writeConversation, cleanFallback } from '../lib/studio-show.js';
import { VOICES } from '../lib/ai.js';

const src = 'Austin-area hospitals were cleared in a federal miscarriage investigation. The review found shortcomings in monitoring patients. The complaint came from Lynn Callaway, who developed an infection.';
const make = () => ({ date: '2026-12-21', intro: { script: 'Good evening, Nikki. You’re plugged in with Maya and Theo. Riddle.' }, outro: { script: 'Bye.' },
  stories: [{ id: 'a1', host: 'theo', cat: 'houston', tone: 'light', headline: 'Austin-area hospitals cleared in federal miscarriage investigation', script: src, gist: src, sources: [{ name: 'Click2Houston' }], material: src }] });
const reply = (t, story, extra = {}) => t.mock.method(globalThis, 'fetch', async (url) => String(url).includes('chat/completions')
  ? new Response(JSON.stringify({ usage: { prompt_tokens: 10, completion_tokens: 10 }, choices: [{ message: { content: JSON.stringify({ stories: [{ id: 'a1', ...story }], ...extra }) } }] }), { status: 200, headers: { 'content-type': 'application/json' } })
  : new Response('', { status: 404 }));
const req = { headers: { 'x-vercel-oidc-token': 'test' } };
const plain = 'Click2Houston reports that Austin-area hospitals were cleared in a federal miscarriage investigation, though the review did find shortcomings in how they monitored patients. The complaint came from Lynn Callaway, who developed an infection.';

test('somber stories reject upbeat framing and cohost reactions', async (t) => {
  reply(t, { script: 'In some good news, ' + plain, aside: 'Glad that turned out okay for them.' }, { closing: 'Hope you all have a safe night.' });
  const b = make(), r = await writeConversation(req, b, { pm: true });
  assert.equal(r.rejected[0]?.why, 'tone'); assert.equal(b.stories[0].aside, undefined);
  assert.equal(b.outro.script, 'Bye.');
});
test('an answer that repeats a number from the story is dropped', async (t) => {
  const b = make(); b.stories[0].material = src + ' It took 4 days. Three facilities were involved in the case overall.';
  reply(t, { script: plain + ' It took 4 days.', question: 'So how long did it take?', answer: 'It took 4 days, and three facilities were involved in the case overall before it ended.' });
  await writeConversation(req, b); assert.equal(b.stories[0].exchange, undefined);
});
test('fallback says the headline once and voices stay free', () => {
  const s = make().stories[0]; assert.equal(cleanFallback(s).split('federal miscarriage investigation').length, 2);
  assert.ok(VOICES.every((v) => v.model === 'fish-audio/s3-pro-free'));
});
test('long rewrites are trimmed at a sentence, and one bad sentence does not sink the story', async () => {
  const { tidy } = await import('../lib/studio-show.js');
  const src = 'Gov. Greg Abbott said Texas finished testing 715 kits in October.';
  assert.equal(tidy('Texas finished testing, Gov. Greg Abbott said. That was 715 kits. Another 900 are waiting.', src, 100), 'Texas finished testing, Gov. Greg Abbott said. That was 715 kits.');
  assert.equal(tidy('One two three. Four five six. Seven eight nine.', '', 6), 'One two three. Four five six.');
});
test('lineup drops the same event twice and live blogs, and opens with news', async () => {
  const { settleLineup } = await import('../lib/studio-show.js');
  const out = settleLineup([{ title: 'Breaking down the AP poll', cat: 'sports' }, { title: 'SpaceX Starship blasts off on a redo', cat: 'houston' },
    { title: 'SpaceX Starship booster returns to pad', cat: 'tech' }, { title: 'Storm live updates', cat: 'top' }, { title: 'Nvidia CEO writes to staff', cat: 'money' }]);
  assert.deepEqual(out.map((x) => x.title), ['SpaceX Starship blasts off on a redo', 'Breaking down the AP poll', 'Nvidia CEO writes to staff']);
});
