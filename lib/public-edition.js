// What a visitor without the passcode may see: the news and the weather, but
// nothing about when the owner travels, which roads she takes or how long it takes.
export function publicEdition(b) {
  if (!b || typeof b !== 'object') return b;
  const { drive, full, public: _feed, studio: _studio, diagnostics: _diagnostics, fullPublic, weatherOnly, ...rest } = b;
  // The same show in one continuous file, with the weather in place of the commute.
  if (fullPublic?.url) { rest.full = fullPublic; rest.totalSeconds = fullPublic.seconds; }
  if (!drive) return rest;
  const wx = drive.wx || null;
  const now = wx?.drive;
  const script = now
    ? `Here's the Houston weather. ${now.temp} degrees and ${now.sky}, with a high of ${wx.high} and a ${wx.rainChance} percent chance of rain.`
    : 'Weather is unavailable right now.';
  return { ...rest, drive: { id: 'drive', kind: 'drive', host: drive.host || 'maya', wx, alerts: drive.alerts || [], script: weatherOnly?.script || script, ...(weatherOnly?.audio?.url ? { audio: weatherOnly.audio } : {}) } };
}
