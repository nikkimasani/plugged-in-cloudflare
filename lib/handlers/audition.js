import { speakAs } from '../ai.js';
import { mp3Frames } from '../mp3.js';
import { json } from '../util.js';

// GET /api/audition?key=CRON_SECRET&speeds=1,1.1&host=theo&style=... : measures how fast
// the free hosts read one line. Free voices only; nothing is saved.
const LINE = "Four people were arrested after a fight in a mall food court on Sunday. Deputies got the call that afternoon, and all four were taken to the county jail. So far, nobody has said what started it. It's the kind of story where you just hope everybody else got to finish lunch.";
export default async function handler(req, res) {
  if (!process.env.CRON_SECRET || req.query?.key !== process.env.CRON_SECRET) return json(res, 403, { ok: false });
  const host = req.query.host === 'theo' ? 'theo' : 'maya';
  const text = String(req.query.text || LINE).slice(0, 1500);
  const results = [];
  for (const speed of String(req.query.speeds || '1').split(',').slice(0, 5).map(Number)) {
    try {
      const started = Date.now();
      const { buf, warnings } = await speakAs(req, host, text, { speed, style: req.query.style });
      const { seconds } = mp3Frames(buf);
      results.push({ speed, seconds: +seconds.toFixed(1), wpm: Math.round(text.split(/\s+/).length / seconds * 60), ms: Date.now() - started, warnings });
    } catch (e) { results.push({ speed, error: e.message.slice(0, 200) }); }
  }
  return json(res, 200, { ok: true, host, results });
}
