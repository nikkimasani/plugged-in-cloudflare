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
  // Fish Audio's free hosting voices.
  { id: 'fish-laura', model: 'fish-audio/s3-pro-free', voice: 'e3cd384158934cc9a01029cd7d278634', label: 'Laura — warm, confident' },
  { id: 'fish-adrian', model: 'fish-audio/s3-pro-free', voice: 'bf322df2096a46f18c579d0baa36f41d', label: 'Adrian — steady, easygoing' },
];
export const DEFAULT_VOICE = process.env.PLUGGED_VOICE || 'fish-laura';
// The show's two hosts use the free endpoint.
export const HOSTS = {
  maya: { name: 'Maya', fish: 'fish-laura', style: 'Warm, bright, quick-witted morning-radio lead host. Smile in the voice, crisp on names and numbers.',
    persona: 'warm, curious lead host; connects stories to everyday Houston life (traffic, bills, weekend plans) and asks the question the listener is thinking.' },
  theo: { name: 'Theo', fish: 'fish-adrian', style: 'Relaxed co-host with dry humor and an easy, confident pace. Lands punchlines lightly.',
    persona: 'dry, easygoing co-host; the numbers guy and friendly skeptic who spots the figure that matters, asks "so what does that cost me?", and lands understated one-liners on light stories.' },
};

export function gatewayToken(req) {
  return process.env.AI_GATEWAY_API_KEY || req?.headers?.['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN || '';
}

import { meter, readPrivate } from './studio.js';
const settings=new WeakMap();
export function jobProfile(req) {
  if (!settings.has(req)) settings.set(req,readPrivate('profile').catch(()=>({})));
  return settings.get(req);
}
async function track(req,characters,run) {
  const m=meter(req);
  const {textOnly,limit,costLimit}=await jobProfile(req);
  if ((characters && textOnly) || (limit>0 && m.calls>=limit) || (costLimit>0 && m.cost>=costLimit)) throw Error('Studio generation limit reached');
  m.calls++;
  m.characters+=characters;
  try {return await run(m);} catch(e) {m.failed++;throw e;}
}
function usage(m,data) {
  m.tokens+=Number(data.usage?.total_tokens)||0;
  const price=data.usage?.cost ?? data.cost;
  if (price!=null && Number.isFinite(+price)) {m.cost+=Number(price);m.priced++;}
}
async function chatOnce(m,token, { system, user, model, temperature, maxTokens }) {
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
  usage(m,data);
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
const TEXT_GAP_MS = Number(process.env.PLUGGED_TEXT_GAP_MS || 2500);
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
    const { text, finish } = await textPaced(() => track(req,0,m=>chatOnce(m,token, { system, user, model:attempt && process.env.FALLBACK_TEXT_MODEL || model, temperature, maxTokens: budget }))).catch(e=>{
      if(!attempt && process.env.FALLBACK_TEXT_MODEL && /Gateway (429|5\d\d)/.test(e.message)) return {text:'',finish:'failed'};
      throw e;
    });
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
  return track(req,text.length,async m=>{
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
  usage(m,data);
  if (!r.ok || !data.audio) throw new Error(`TTS ${v.model} ${r.status}: ${JSON.stringify(data).slice(0, 200)}`);
  const buf = Buffer.from(data.audio, 'base64');
  return { buf, type: sniffType(buf), voice: v.id, warnings: data.warnings || [] };
  });
}

const speechSlots = {};
const SPEECH_GAP_MS = Number(process.env.PLUGGED_TTS_GAP_MS || 12500);
let freeVoiceBlockedUntil = 0;

// Free-tier models allow ~5 requests a minute each; space calls per model.
async function paced(fn, model) {
  const now = Date.now();
  const slot = Math.max(now, speechSlots[model] || 0);
  speechSlots[model] = slot + SPEECH_GAP_MS;
  if (slot > now) await new Promise((r) => setTimeout(r, slot - now));
  return withRetry(fn);
}

function freeVoiceUnavailable(cause) {
  return Object.assign(new Error('The free voice is temporarily unavailable.', { cause }), { code: 'FREE_VOICE_UNAVAILABLE' });
}

export async function speakAs(req, hostId, text) {
  if ((await jobProfile(req)).textOnly) throw Error('Studio generation limit reached');
  const h = HOSTS[hostId] || HOSTS.maya;
  const fish = VOICES.find((v) => v.id === h.fish);
  if (Date.now() < freeVoiceBlockedUntil) throw freeVoiceUnavailable();
  return paced(async () => {
    if (Date.now() < freeVoiceBlockedUntil) throw freeVoiceUnavailable();
    try {
      const spoken = text.replace(/\bI-45\b/gi,'Interstate forty-five').replace(/\bI-610\b/gi,'the six ten loop').replace(/\bSH[- ]288\b/gi,'Highway two eighty-eight').replace(/\bTX[- ]288\b/gi, 'Highway two eighty-eight').replace(/\bNWS\b/g, 'National Weather Service').replace(/\bAI\b/g, 'A I');
      return await speakOnce(req, spoken, fish, h.style + ' Pause at sentence boundaries. Read every word. Pronounce Houston as Hew-ston and Theo as THEE-oh.');
    } catch (error) {
      if (!/^TTS \S+ (?:401|402|403|404)\b/.test(error.message)) throw error;
      freeVoiceBlockedUntil = Date.now() + 5 * 60e3;
      throw freeVoiceUnavailable(error);
    }
  }, fish.model);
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
