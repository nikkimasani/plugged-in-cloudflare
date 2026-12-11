import assert from 'node:assert/strict';
import { test } from 'node:test';

test('automatic show audio uses the free Fish voice and avoids fallback charges on failure', async (t) => {
  const gap = process.env.PLUGGED_TTS_GAP_MS;
  process.env.PLUGGED_TTS_GAP_MS = '0';
  t.after(() => {
    if (gap === undefined) delete process.env.PLUGGED_TTS_GAP_MS;
    else process.env.PLUGGED_TTS_GAP_MS = gap;
  });
  const requested = [];
  t.mock.method(globalThis, 'fetch', async (_url, request) => {
    requested.push(request.headers['ai-model-id']);
    return requested.length === 1
      ? Response.json({ audio: Buffer.from('MP3 example').toString('base64') })
      : Response.json({ error: 'Unavailable on this account' }, { status: 403 });
  });
  const { speakAs } = await import('../lib/ai.js');
  assert.equal((await speakAs({}, 'maya', 'Morning headline')).voice, 'fish-laura');
  await assert.rejects(speakAs({}, 'theo', 'Another headline'), { code: 'FREE_VOICE_UNAVAILABLE' });
  await assert.rejects(speakAs({}, 'maya', 'Third headline'), { code: 'FREE_VOICE_UNAVAILABLE' });
  assert.deepEqual(requested, ['fish-audio/s3-pro-free', 'fish-audio/s3-pro-free']);
});
