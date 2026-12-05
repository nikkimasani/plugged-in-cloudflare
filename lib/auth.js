// Owner check for anything that changes data or spends AI credit.
// The app sends the passcode Nikki entered once, in the x-pi-key header.
// If APP_PASSCODE isn't set, everything stays open (first-run friendly).
export function isOwner(req) {
  const pass = process.env.APP_PASSCODE;
  if (!pass) return true;
  const key = String(req.headers?.['x-pi-key'] || req.query?.key || '');
  return key === pass || Boolean(process.env.CRON_SECRET && key === process.env.CRON_SECRET);
}

export function requireOwner(req, res) {
  if (isOwner(req)) return true;
  res.status(401).json({ ok: false, locked: true, error: 'Enter your passcode in Settings to do that.' });
  return false;
}
