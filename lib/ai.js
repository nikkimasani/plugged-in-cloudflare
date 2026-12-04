// Vercel AI Gateway: text (chat completions) and speech.
// On Vercel the request's OIDC token authenticates automatically; an
// AI_GATEWAY_API_KEY env var works too (and is what any non-Vercel host needs).

const GATEWAY = 'https://ai-gateway.vercel.sh';
export const TEXT_MODEL = process.env.PLUGGED_TEXT_MODEL || 'google/gemini-2.5-flash';
export const VOICES = [
  { id: 'gemini-aoede', model: 'google/gemini-3.8-flash-tts', voice: 'Aoede', label: 'Aoede — warm, morning-show' },
  { id: 'gemini-puck', model: 'google/gemini-3.8-flash-tts', voice: 'Puck', label: 'Puck — upbeat, quick' },
  { id: 'openai-nova', model: 'openai/tts-1', voice: 'nova', label: 'Nova — clear, steady' },
];
export const DEFAULT_VOICE = process.env.PLUGGED_VOICE || 'gemini-aoede';

export function gatewayToken(req) {
  return process.env.AI_GATEWAY_API_KEY || req?.headers?.['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN || '';
}

export async function chatJSON(req, { system, user, model = TEXT_MODEL, temperature = 0.5, maxTokens = 8000 }) {
  const token = gatewayToken(req);
  if (!token) throw new Error('No AI Gateway credentials (OIDC token or AI_GATEWAY_API_KEY).');
  const r = await fetch(`${GATEWAY}/v1/chat/completions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      temperature,
      max_tokens: maxTokens,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`AI Gateway ${r.status}: ${JSON.stringify(data).slice(0, 300)}`);
  const text = data.choices?.[0]?.message?.content || '';
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try { return JSON.parse(cleaned); } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
    throw new Error('Model did not return JSON');
  }
}

const SPEAK_STYLE = 'Read this like a warm, quick-witted morning radio host talking to one friend on her commute. Natural pace, light energy, clear emphasis on names and numbers, short pauses between ideas. Never sound like you are reading.';

function sniffType(buf) {
  const b = new Uint8Array(buf.slice(0, 12));
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) return 'audio/wav';
  if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67) return 'audio/ogg';
  return 'audio/mpeg';
}

async function speakOnce(req, text, v) {
  const token = gatewayToken(req);
  const r = await fetch(`${GATEWAY}/v4/ai/speech-model`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'ai-gateway-protocol-version': '0.0.1',
      'ai-speech-model-specification-version': '4',
      'ai-model-id': v.model,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ text, voice: v.voice, outputFormat: 'mp3', instructions: SPEAK_STYLE }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.audio) throw new Error(`TTS ${v.model} ${r.status}: ${JSON.stringify(data).slice(0, 200)}`);
  const buf = Buffer.from(data.audio, 'base64');
  return { buf, type: sniffType(buf), voice: v.id };
}

// Speak text with the chosen voice, falling back to the steady OpenAI voice.
export async function speak(req, text, voiceId = DEFAULT_VOICE) {
  const primary = VOICES.find((v) => v.id === voiceId) || VOICES[0];
  try {
    return await speakOnce(req, text, primary);
  } catch (e) {
    const fallback = VOICES.find((v) => v.id === 'openai-nova');
    if (primary.id === fallback.id) throw e;
    const out = await speakOnce(req, text, fallback);
    out.fallbackFrom = primary.id;
    out.fallbackError = e.message;
    return out;
  }
}
