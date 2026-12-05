// Writes an ID3v2.3 tag with chapters (CHAP + CTOC), so Apple Podcasts,
// Overcast and CarPlay show every story as its own chapter, with its photo.
const utf16 = (s) => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(String(s), 'utf16le'), Buffer.from([0, 0])]);
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
const syncsafe = (n) => Buffer.from([(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f]);

function frame(id, body) {
  const h = Buffer.alloc(10);
  h.write(id, 0, 'latin1'); h.writeUInt32BE(body.length, 4);
  return Buffer.concat([h, body]);
}
const text = (id, s) => frame(id, Buffer.concat([Buffer.from([1]), utf16(s).subarray(0, -2)]));
function picture(img, type = 3) {
  if (!img?.buf) return null;
  return frame('APIC', Buffer.concat([Buffer.from([0]), Buffer.from(`${img.mime}\0`, 'latin1'), Buffer.from([type]), Buffer.from([0]), img.buf]));
}

// meta: {title, artist, album, year, cover:{buf,mime}}
// chapters: [{id, title, start, end (seconds), image:{buf,mime}|null}]
export function id3WithChapters(meta, chapters) {
  const frames = [
    text('TIT2', meta.title), text('TPE1', meta.artist || 'Plugged In'), text('TALB', meta.album || 'Plugged In'),
    meta.year ? text('TYER', String(meta.year)) : null, text('TCON', 'Podcast'), picture(meta.cover, 3),
  ].filter(Boolean);
  const ids = chapters.map((c, i) => `ch${i}`);
  frames.push(frame('CTOC', Buffer.concat([
    Buffer.from('toc\0', 'latin1'), Buffer.from([0x03, ids.length]),
    ...ids.map((id) => Buffer.from(`${id}\0`, 'latin1')), text('TIT2', 'Stories'),
  ])));
  chapters.forEach((c, i) => {
    const sub = [text('TIT2', c.title), picture(c.image, 0)].filter(Boolean);
    frames.push(frame('CHAP', Buffer.concat([
      Buffer.from(`${ids[i]}\0`, 'latin1'), u32(Math.round(c.start * 1000)), u32(Math.round(c.end * 1000)),
      u32(0xffffffff), u32(0xffffffff), ...sub,
    ])));
  });
  const body = Buffer.concat(frames);
  const pad = Buffer.alloc(256);
  return Buffer.concat([Buffer.from('ID3', 'latin1'), Buffer.from([3, 0, 0]), syncsafe(body.length + pad.length), body, pad]);
}
