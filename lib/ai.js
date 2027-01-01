// Vercel AI Gateway, locked down to two things:
//  - text: Gemini 3.5 Flash-Lite, plus 3.8 Flash for telling the stories while the month's
//    spending is on pace; one retry at most, under a hard monthly dollar cap;
//  - speech: Fish Audio's free voices only. Nothing else can be called.
// On Vercel the request's OIDC token authenticates; AI_GATEWAY_API_KEY works too.
import { readPrivate } from './studio.js';
import { loadJSON, saveJSON } from './store.js';

const GATEWAY = 'https://ai-gateway.vercel.sh';

// USD per token, from the gateway's published prices (Jan 2027, after the launch discount ended).
// Only used when the gateway doesn't report the cost itself.
const TEXT_PRICES = {
  'google/gemini-3.5-flash-lite': { in: 0.30e-6, out: 2.50e-6 },
  'google/gemini-3.8-flash': { in: 1.50e-6, out: 7.50e-6 },
};
export const TEXT_MODEL = TEXT_PRICES[process.env.PLUGGED_TEXT_MODEL] ? process.env.PLUGGED_TEXT_MODEL : 'google/gemini-3.5-flash-lite';
// Hard ceiling for writing, per calendar month. Above it the show uses the free script.
export const MONTHLY_CAP_USD = Math.min(5, Math.max(0, Number(process.env.PLUGGED_AI_CAP_USD ?? 4)));

const FISH = 'fish-audio/s3-pro-free';
export const VOICES = [
  { id: 'fish-laura', model: FISH, voice: 'e3cd384158934cc9a01029cd7d278634', label: 'Laura — warm, confident' },
  { id: 'fish-adrian', model: FISH, voice: 'bf322df2096a46f18c579d0baa36f41d', label: 'Adrian — steady, easygoing' },
];
export const DEFAULT_VOICE = 'fish-laura';
export const HOSTS = {
  maya: { name: 'Maya', fish: 'fish-laura', style: 'Warm, bright, quick-witted morning-radio lead host. Smile in the voice, crisp on names and numbers.' },
  theo: { name: 'Theo', fish: 'fish-adrian', style: 'Relaxed co-host with dry humor and an easy, confident pace. Lands punchlines lightly.' },
};

export function gatewayToken(req) {
  return process.env.AI_GATEWAY_API_KEY || req?.headers?.['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN || '';
}

const profiles = new WeakMap();
export function jobProfile(req) {
  if (!profiles.has(req)) profiles.set(req, readPrivate('profile').catch(() => ({})));
  return profiles.get(req);
}

// ---- monthly spend ledger -------------------------------------------------
const month = () => new Date().toISOString().slice(0, 7);
const ledgerPath = () => `usage/ai-${month()}.json`;
// Blob reads can lag a write by a minute, so this instance also remembers what it
// has spent; the cap always checks the larger of the two.
let local = { month: '', cost: 0, calls: 0 };
export async function spendThisMonth() {
  const l = await loadJSON(ledgerPath()).catch(() => null);
  if (local.month !== month()) local = { month: month(), cost: 0, calls: 0 };
  return { month: month(), cost: Math.max(+l?.cost || 0, local.cost), calls: Math.max(+l?.calls || 0, local.calls), cap: MONTHLY_CAP_USD };
}
// What this run has asked for, so a show can report its own price and any retries.
export const run = { calls: 0, better: 0, retries: 0, cost: 0, why: [] };
async function record(cost) {
  run.calls++; run.cost = +(run.cost + cost).toFixed(6);
  const l = await spendThisMonth();
  local = { month: l.month, cost: +(l.cost + cost).toFixed(6), calls: l.calls + 1 };
  await saveJSON(ledgerPath(), { cost: local.cost, calls: local.calls, updatedAt: new Date().toISOString() }).catch(() => {});
}
export class CapReached extends Error { constructor(m) { super(m); this.code = 'CAP_REACHED'; } }

function priceOf(model, data) {
  const reported = Number(data?.usage?.cost ?? data?.cost);
  if (Number.isFinite(reported) && reported > 0) return reported;
  const p = TEXT_PRICES[model];
  return (Number(data?.usage?.prompt_tokens) || 0) * p.in + (Number(data?.usage?.completion_tokens) || 0) * p.out;
}

// The better writer is only used while spending is running under the month's pace,
// so it can never push the last shows of a month over the cap.
export const BETTER_MODEL = 'google/gemini-3.8-flash';
export function onPace({ cost, cap }, now = new Date()) {
  const days = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  // Slack early on, so a few rebuilds on the 1st don’t hand the next shows to the plainer writer. The cap itself never moves.
  return cost + 0.05 < Math.min(cap * 0.95, cap * 0.95 * ((now.getUTCDate() + 1) / days) + 0.9);
}

async function chatOnce(req, { system, user, temperature, maxTokens, schema, think = false, model = TEXT_MODEL, flex = false }) {
  if (!TEXT_PRICES[model]) throw Error('Model not allowed');
  const r = await fetch(`${GATEWAY}/v1/chat/completions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${gatewayToken(req)}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model, temperature, max_tokens: Math.min(maxTokens, 12000),
      // The same model at half price, a bit slower. A show is written long before she hears it.
      ...(flex ? { providerOptions: { gateway: { serviceTier: 'flex' } } } : {}),
      response_format: schema ? { type: 'json_schema', json_schema: { name: 'show', strict: true, schema } } : { type: 'json_object' }, reasoning: { effort: model === BETTER_MODEL && think ? 'low' : 'minimal' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    }),
    signal: AbortSignal.timeout(150000),
  });
  const data = await r.json().catch(() => ({}));
  await record(priceOf(model, data));
  if (!r.ok) throw new Error(`AI Gateway ${r.status}: ${JSON.stringify(data).slice(0, 300)}`);
  return data.choices?.[0]?.message?.content || '';
}

// One request, and one retry only if the first failed or wasn't valid JSON.
// Only the once-per-show conversation writer may spend money. Every other
// caller (live feed, old helpers) gets an error and uses its free path.
// A show asks for more than a dozen pieces at once; five at a time keeps the good writer from being refused.
let busy = 0; const line = [];
async function oneOf5(fn) {
  if (busy >= 5) await new Promise((r) => line.push(r)); else busy++;
  try { return await fn(); } finally { if (line.length) line.shift()(); else busy--; }
}
export async function chatJSON(req, { system, user, temperature = 0.6, maxTokens = 8000, purpose, schema, better = false, think = false } = {}) {
  if (!['show-conversation', 'show-lineup'].includes(purpose)) throw Error('Paid writing is limited to the show conversation');
  if ((await jobProfile(req)).textOnly) throw Error('Reading-only mode');
  if (!gatewayToken(req)) throw Error('No AI Gateway credentials');
  let last;
  const tries = better ? 3 : 2;
  for (let attempt = 0; attempt < tries; attempt++) {
    const spent = await spendThisMonth();
    if (spent.cost >= MONTHLY_CAP_USD) throw new CapReached(`Monthly writing cap of $${MONTHLY_CAP_USD} reached`);
    try {
      const text = await oneOf5(() => chatOnce(req, { system, user, temperature, maxTokens, schema, think, flex: better && attempt === 0, model: better && attempt < 2 && onPace(spent) ? BETTER_MODEL : TEXT_MODEL }));
      const m = text.match(/\{[\s\S]*\}/);
      if (m) return JSON.parse(m[0]);
      last = Error('Writer returned no JSON');
    } catch (e) { last = e; }
    run.retries++; run.why.push(`${better && attempt < 2 ? 'better' : 'basic'}: ${String(last?.message).slice(0, 140)}`);
    console.warn('writer retry', purpose, better ? 'better' : 'basic', attempt, String(last?.message).slice(0, 200));
    await new Promise((r) => setTimeout(r, process.env.NODE_TEST_CONTEXT ? 0 : 1500 * (attempt + 1)));
  }
  throw last;
}

// ---- speech: Fish Audio free voices only -----------------------------------
function sniffType(buf) {
  const b = new Uint8Array(buf.slice(0, 12));
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) return 'audio/wav';
  if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67) return 'audio/ogg';
  return 'audio/mpeg';
}
const SPEECH_GAP_MS = Number(process.env.PLUGGED_TTS_GAP_MS || 12500);
let nextSlot = 0, blockedUntil = 0;
async function paced(fn) {
  const now = Date.now(), slot = Math.max(now, nextSlot);
  nextSlot = slot + SPEECH_GAP_MS; // the free endpoint allows about five requests a minute
  if (slot > now) await new Promise((r) => setTimeout(r, slot - now));
  return fn();
}
const unavailable = (cause) => Object.assign(new Error('The free voice is temporarily unavailable.', { cause }), { code: 'FREE_VOICE_UNAVAILABLE' });
// Houston names the voices tend to miss, plus anything Nikki adds in Settings.
const SAY = [
  ['San Jacinto', 'San Juh-sinto'], ['Kuykendahl', 'Kirkendoll'], ['Fuqua', 'Few-kway'], ['Buc-ee’s', 'Bucky’s'], ["Buc-ee's", 'Bucky’s'],
];
const escape = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function pronounce(text, extra = []) {
  let t = String(text);
  for (const [word, say] of [...(extra || []).map((x) => [x.word, x.say]), ...SAY]) {
    if (!word || !say || word.length > 40 || say.length > 60) continue;
    t = t.replace(new RegExp(`\\b${escape(word)}\\b`, 'gi'), say);
  }
  return t;
}
const spoken = (t) => String(t)
  .replace(/\bI-45\b/gi, 'Interstate forty-five').replace(/\bI-610\b/gi, 'the six ten loop')
  .replace(/\b(?:SH|TX)[- ]288\b/gi, 'Highway two eighty-eight').replace(/\bNWS\b/g, 'the National Weather Service');

export async function speakAs(req, hostId, text, { speed, style } = {}) {
  const profile = await jobProfile(req);
  if (profile.textOnly) throw Error('Reading-only mode');
  text = pronounce(text, profile.pronounce);
  const h = HOSTS[hostId] || HOSTS.maya;
  const v = VOICES.find((x) => x.id === h.fish);
  if (v.model !== FISH) throw Error('Voice not allowed');
  if (Date.now() < blockedUntil) throw unavailable();
  return paced(async () => {
    const r = await fetch(`${GATEWAY}/v4/ai/speech-model`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${gatewayToken(req)}`, 'content-type': 'application/json',
        'ai-gateway-protocol-version': '0.0.1', 'ai-speech-model-specification-version': '4', 'ai-model-id': FISH,
      },
      body: JSON.stringify({ text: spoken(text), voice: v.voice, outputFormat: 'mp3',
        ...(speed ? { speed } : {}),
        instructions: style ?? h.style + ' Pause at sentence boundaries. Read every word. Pronounce Houston as Hew-ston and Theo as THEE-oh.' }),
      signal: AbortSignal.timeout(120000),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.audio) {
      const err = new Error(`TTS ${r.status}: ${JSON.stringify(data).slice(0, 200)}`);
      if ([401, 402, 403, 404].includes(r.status)) { blockedUntil = Date.now() + 5 * 60e3; throw unavailable(err); }
      throw err;
    }
    const buf = Buffer.from(data.audio, 'base64');
    return { buf, type: sniffType(buf), voice: v.id, warnings: data.warnings };
  });
}

export async function audition() { return { ok: false, error: 'Auditions are off; the show uses the free Fish voices.' }; }
export const probeVoice = audition;
