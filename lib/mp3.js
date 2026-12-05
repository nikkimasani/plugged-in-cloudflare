// Join MP3 clips into one continuous file so iPhones play the whole briefing
// without stopping between stories (locked screen, CarPlay, Bluetooth).
// Strips ID3 tags and Xing/Info header frames from each clip, keeps the raw
// audio frames, and measures each clip's exact length for chapter markers.

const BITRATES = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0], // MPEG1 L3
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],     // MPEG2/2.5 L3
};
const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

function skipId3(buf) {
  if (buf.length > 10 && buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
    const size = (buf[6] << 21) | (buf[7] << 14) | (buf[8] << 7) | buf[9];
    return 10 + size + (buf[5] & 0x10 ? 10 : 0);
  }
  return 0;
}

export function mp3Info(buf) {
  let i = skipId3(buf);
  while (i + 4 <= buf.length) {
    if (buf[i] === 0xff && (buf[i + 1] & 0xe0) === 0xe0) {
      const ver = (buf[i + 1] >> 3) & 3; const srIdx = (buf[i + 2] >> 2) & 3; const brIdx = buf[i + 2] >> 4;
      if (ver !== 1 && srIdx !== 3 && brIdx > 0 && brIdx < 15) {
        return { rate: RATES[ver][srIdx], channels: (buf[i + 3] >> 6) === 3 ? 1 : 2, kbps: BITRATES[ver === 3 ? 1 : 2][brIdx] };
      }
    }
    i++;
  }
  return null;
}

export function mp3Frames(buf) {
  let i = skipId3(buf);
  const parts = [];
  let seconds = 0;
  let first = true;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff || (buf[i + 1] & 0xe0) !== 0xe0) { i++; continue; }
    const ver = (buf[i + 1] >> 3) & 3;          // 3=MPEG1, 2=MPEG2, 0=MPEG2.5
    const layer = (buf[i + 1] >> 1) & 3;        // 1 = Layer III
    const brIdx = buf[i + 2] >> 4;
    const srIdx = (buf[i + 2] >> 2) & 3;
    const pad = (buf[i + 2] >> 1) & 1;
    if (ver === 1 || layer !== 1 || brIdx === 0 || brIdx === 15 || srIdx === 3) { i++; continue; }
    const bitrate = BITRATES[ver === 3 ? 1 : 2][brIdx] * 1000;
    const rate = RATES[ver][srIdx];
    const samples = ver === 3 ? 1152 : 576;
    const len = Math.floor(((ver === 3 ? 144 : 72) * bitrate) / rate) + pad;
    if (len < 4 || i + len > buf.length) break;
    const frame = buf.subarray(i, i + len);
    // The first frame may be a Xing/Info header describing just this clip; drop it.
    const head = frame.subarray(0, Math.min(len, 64)).toString('latin1');
    if (!(first && (head.includes('Xing') || head.includes('Info')))) {
      parts.push(frame);
      seconds += samples / rate;
    }
    first = false;
    i += len;
  }
  return { data: Buffer.concat(parts), seconds };
}

// clips: [{ id, buf }] → { buf, chapters: [{ id, start, end }], seconds }
export function joinMp3(clips) {
  const out = [];
  const chapters = [];
  let t = 0;
  // A clip without an id (a music sting) belongs to the chapter that follows it,
  // so skipping to a story lands on its chime.
  let pendingStart = null;
  for (const c of clips) {
    const { data, seconds } = mp3Frames(c.buf);
    if (!data.length) continue;
    // A continuation clip (a think pause, the answer after it) stays in the current chapter.
    if (c.cont && chapters.length && pendingStart == null) { out.push(data); t += seconds; chapters[chapters.length - 1].end = Math.round(t * 100) / 100; continue; }
    if (!c.id) { if (pendingStart == null) pendingStart = t; }
    else {
      const start = pendingStart ?? t; pendingStart = null;
      chapters.push({ id: c.id, start: Math.round(start * 100) / 100, end: Math.round((t + seconds) * 100) / 100 });
    }
    out.push(data);
    t += seconds;
  }
  if (pendingStart != null && chapters.length) chapters[chapters.length - 1].end = Math.round(t * 100) / 100;
  return { buf: Buffer.concat(out), chapters, seconds: Math.round(t) };
}
