import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

// The blob store is public, so anything saved there is encrypted first.
// The path is bound to the data: one file can't stand in for another.
const key = () => {
  const secret = process.env.STUDIO_SECRET || process.env.BLOB_READ_WRITE_TOKEN || process.env.CRON_SECRET;
  if (!secret) throw Error('No storage secret');
  return createHash('sha256').update('pi:sealed:' + secret).digest();
};

export const isSealed = (value) => Boolean(value && typeof value === 'object' && typeof value.sealed === 'string');

export function seal(path, value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(path));
  const body = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return { sealed: Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64') };
}

// Files written before encryption are returned as they are.
export function open(path, value) {
  if (!isSealed(value)) return value;
  const b = Buffer.from(value.sealed, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  decipher.setAAD(Buffer.from(path));
  decipher.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(b.subarray(28)), decipher.final()]).toString());
}
