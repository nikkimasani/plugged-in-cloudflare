// Vercel AI Gateway: text (chat completions) and speech.
// On Vercel the request's OIDC token authenticates automatically; an
// AI_GATEWAY_API_KEY env var works too (and is what any non-Vercel host needs).

const GATEWAY = 'https://ai-gateway.vercel.sh';
export const TEXT_MODEL = process.env.PLUGGED_TEXT_MODEL || 'google/gemini-2.5-flash';
export const VOICES = [
  { id: 'gemini-aoede', model: 'google/gemini-3.8-flash-tts', voice: 'Aoede', label: 'Aoede — warm, morning-show' },
  { id: 'gemini-puck', model: 'google/gemini-3.8-flash-tts', voice: 'Puck', label: 'Puck — upbeat, quick' },
  { id: 'openai-nova', model: 'openai/tts-1', voice: 'nova', label: 'Nova — clear, steady' },
  { id: 'openai-onyx', model: 'openai/tts-1', voice: 'onyx', label: 'Onyx — low, dry' },
  // Fish Audio S3 Pro (free endpoint first, then the regular endpoint). Voices from Fish's public library.
  { id: 'fish-laura', model: 'fish-audio/s3-pro-free', backup: 'fish-audio/s3-pro', voice: 'e3cd384158934cc9a01029cd7d278634', label: 'Laura — warm, confident' },
  { id: 'fish-adrian', model: 'fish-audio/s3-pro-free', backup: 'fish-audio/s3-pro', voice: 'bf322df2096a46f18c579d0baa36f41d', label: 'Adrian — steady, easygoing' },
];
export const DEFAULT_VOICE = process.env.PLUGGED_VOICE || 'gemini-aoede';
// The show's two hosts: premium voice when the AI Gateway plan allows it, free voice otherwise.
export const HOSTS = {
  maya: { name: 'Maya', fish: 'fish-laura', premium: 'gemini-aoede', free: 'openai-nova', style: 'Warm, bright, quick-witted morning-radio lead host. Smile in the voice, crisp on names and numbers.' },
  theo: { name: 'Theo', fish: 'fish-adrian', premium: 'gemini-puck', free: 'openai-onyx', style: 'Relaxed co-host with dry humor and an easy, confident pace. Lands punchlines lightly.' },
};

export function gatewayToken(req) {
  return process.env.AI_GATEWAY_API_KEY || req?.headers?.['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN || '';
}

async function chatOnce(token, { system, user, model, temperature, maxTokens }) {
  const r = await fetch(`${GATEWAY}/v1/chat/completions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model, temperature, max_tokens: maxTokens,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`AI Gateway ${r.status}: ${JSON.stringify(data).slice(0, 300)}`);
  return { text: data.choices?.[0]?.message?.content || '', finish: data.choices?.[0]?.finish_reason };
}

function parseLoose(text) {
  const cleaned = String(text).replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try { return JSON.parse(cleaned); } catch {}
  const m = cleaned.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch {} }
  return null;
}

// Free-tier gateways allow ~5 text requests a minute: space calls out and
// honour "Retry after Ns" on a 429.
let nextTextSlot = 0;
const TEXT_GAP_MS = Number(process.env.PLUGGED_TEXT_GAP_MS || 12500);
async function withRetry(fn, tries = 4) {
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (e) {
      const m = /Retry after (\d+)s/i.exec(e.message || '');
      if (i >= tries - 1 || !/\b429\b|rate limit/i.test(e.message || '')) throw e;
      await new Promise((r) => setTimeout(r, ((m ? +m[1] : 15) + 1) * 1000));
    }
  }
}
// Reserve start times TEXT_GAP_MS apart; calls themselves may overlap.
async function textPaced(fn) {
  const now = Date.now();
  const slot = Math.max(now, nextTextSlot);
  nextTextSlot = slot + TEXT_GAP_MS;
  if (slot > now) await new Promise((r) => setTimeout(r, slot - now));
  return withRetry(fn);
}

// Gemini 2.5 spends part of max_tokens on hidden reasoning, so allow plenty and
// retry once with double room if the answer was cut off or didn't parse.
export async function chatJSON(req, { system, user, model = TEXT_MODEL, temperature = 0.5, maxTokens = 8000 }) {
  const token = gatewayToken(req);
  if (!token) throw new Error('No AI Gateway credentials (OIDC token or AI_GATEWAY_API_KEY).');
  let budget = Math.max(maxTokens, 12000);
  for (let attempt = 0; attempt < 2; attempt++) {
    const { text, finish } = await textPaced(() => chatOnce(token, { system, user, model, temperature, maxTokens: budget }));
    const out = parseLoose(text);
    if (out) return out;
    console.warn('[ai] unparseable JSON', { finish, len: text.length });
    budget *= 2;
  }
  throw new Error('The writing model returned incomplete JSON twice.');
}

const SPEAK_STYLE = 'Read this like a warm, quick-witted morning radio host talking to one friend on her commute. Natural pace, light energy, clear emphasis on names and numbers, short pauses between ideas. Never sound like you are reading.';

function sniffType(buf) {
  const b = new Uint8Array(buf.slice(0, 12));
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) return 'audio/wav';
  if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67) return 'audio/ogg';
  return 'audio/mpeg';
}

async function speakOnce(req, text, v, style = SPEAK_STYLE) {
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
    body: JSON.stringify({ text, voice: v.voice, outputFormat: 'mp3', instructions: style }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.audio) throw new Error(`TTS ${v.model} ${r.status}: ${JSON.stringify(data).slice(0, 200)}`);
  const buf = Buffer.from(data.audio, 'base64');
  return { buf, type: sniffType(buf), voice: v.id, warnings: data.warnings || [] };
}

// Free-tier AI Gateway accounts can't use the Gemini voices and get 5 OpenAI
// speech requests a minute. Remember a 403 so we stop retrying Gemini, and pace
// OpenAI calls so a whole briefing gets voiced without hitting the limit.
let premiumBlocked = false;
const speechSlots = {};
const OPENAI_GAP_MS = Number(process.env.PLUGGED_TTS_GAP_MS || 12500);

// Free-tier models allow ~5 requests a minute each; space calls per model.
async function paced(fn, model = 'openai/tts-1') {
  const now = Date.now();
  const slot = Math.max(now, speechSlots[model] || 0);
  speechSlots[model] = slot + OPENAI_GAP_MS;
  if (slot > now) await new Promise((r) => setTimeout(r, slot - now));
  return withRetry(fn);
}

export async function speak(req, text, voiceId = DEFAULT_VOICE, { fallbackId = 'openai-nova', style } = {}) {
  const fallback = VOICES.find((v) => v.id === fallbackId) || VOICES.find((v) => v.id === 'openai-nova');
  const primary = VOICES.find((v) => v.id === voiceId) || VOICES[0];
  if (primary.model !== 'openai/tts-1' && !premiumBlocked) {
    try { return await speakOnce(req, text, primary, style); }
    catch (e) {
      if (/\b403\b|Free tier/i.test(e.message)) premiumBlocked = true;
      const out = await paced(() => speakOnce(req, text, fallback, style));
      out.fallbackFrom = primary.id; out.fallbackError = e.message;
      return out;
    }
  }
  const v = primary.model === 'openai/tts-1' ? primary : fallback;
  const out = await paced(() => speakOnce(req, text, v, style));
  if (v.id !== primary.id) { out.fallbackFrom = primary.id; out.fallbackError = 'premium voice unavailable on this AI Gateway plan'; }
  return out;
}

// Speak as one of the show's hosts: Fish Audio S3 Pro (free, then regular
// endpoint), then the standard OpenAI voice as a last resort.
export async function speakAs(req, hostId, text) {
  const h = HOSTS[hostId] || HOSTS.maya;
  const fish = VOICES.find((v) => v.id === h.fish);
  const errors = [];
  for (const model of [fish.model, fish.backup]) {
    try {
      const out = await paced(() => speakOnce(req, text, { ...fish, model }), model);
      out.voice = `${fish.id}${model === fish.model ? '' : ' (paid endpoint)'}`;
      return out;
    } catch (e) { errors.push(`${model}: ${e.message.slice(0, 160)}`); }
  }
  const out = await speak(req, text, h.free, { fallbackId: h.free });
  out.fallbackFrom = fish.id; out.fallbackError = errors.join(' | ');
  return out;
}

// Voice auditions: speak a sample line with any gateway model/voice and keep the clip.
export async function audition(req, { model, voice, text, style }) {
  const t0 = Date.now();
  try {
    const out = await speakOnce(req, text, { model, voice }, style || SPEAK_STYLE);
    return { ok: true, ...out, ms: Date.now() - t0 };
  } catch (e) { return { ok: false, error: e.message.slice(0, 300), ms: Date.now() - t0 }; }
}

// Diagnostics: try one short line with a specific voice and report the raw result.
export async function probeVoice(req, voiceId) {
  const v = VOICES.find((x) => x.id === voiceId);
  const t0 = Date.now();
  try { const out = await speakOnce(req, 'Good morning. You are plugged in.', v); return { ok: true, type: out.type, bytes: out.buf.length, ms: Date.now() - t0 }; }
  catch (e) { return { ok: false, error: e.message.slice(0, 400), ms: Date.now() - t0 }; }
}
