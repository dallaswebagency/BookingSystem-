import 'server-only';
import crypto from 'node:crypto';
import QRCode from 'qrcode';

// Two-step login with an authenticator app (Google Authenticator, 1Password, Authy...): RFC 6238, 30-second
// codes, 6 digits, SHA-1. The secret is stored encrypted with the server key; backup codes are stored as hashes.

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32encode = (buf: Buffer) => { let bits = '', out = ''; for (const b of buf) bits += b.toString(2).padStart(8, '0'); for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)]; return out; };
const b32decode = (s: string) => { let bits = ''; for (const ch of s.replace(/[\s=]/g, '').toUpperCase()) { const v = B32.indexOf(ch); if (v < 0) continue; bits += v.toString(2).padStart(5, '0'); } const out: number[] = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); };

const key = () => crypto.createHash('sha256').update(`totp:${process.env.APP_SECRET || process.env.CRON_SECRET || 'dev-secret-change-me'}`).digest();
export function seal(plain: string) {
  const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `${iv.toString('base64url')}.${c.getAuthTag().toString('base64url')}.${enc.toString('base64url')}`;
}
export function unseal(sealed: string): string | null {
  try {
    const [iv, tag, enc] = sealed.split('.').map((p) => Buffer.from(p, 'base64url'));
    const d = crypto.createDecipheriv('aes-256-gcm', key(), iv); d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
  } catch { return null; }
}

export const newSecret = () => b32encode(crypto.randomBytes(20));
function code(secret: string, step: number) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', b32decode(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000)).padStart(6, '0');
}
/** Accepts the current code and one step either side, for clocks that are a little off. */
export function checkCode(secret: string, given: string, now = Date.now()) {
  const g = given.replace(/\D/g, '');
  if (g.length !== 6) return false;
  const step = Math.floor(now / 30_000);
  return [-1, 0, 1].some((d) => crypto.timingSafeEqual(Buffer.from(code(secret, step + d)), Buffer.from(g)));
}
export const currentCode = (secret: string, now = Date.now()) => code(secret, Math.floor(now / 30_000));

export const otpauthUrl = (secret: string, account: string, issuer: string) =>
  `otpauth://totp/${encodeURIComponent(`${issuer}:${account}`)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
export const qrDataUrl = (url: string) => QRCode.toDataURL(url, { margin: 1, width: 220, color: { dark: '#141a2b', light: '#ffffff' } });

const hashBackup = (c: string) => crypto.createHash('sha256').update(c.replace(/[^a-z0-9]/gi, '').toLowerCase()).digest('hex');
export function newBackupCodes() {
  const codes = Array.from({ length: 10 }, () => { const r = crypto.randomBytes(5).toString('hex'); return `${r.slice(0, 5)}-${r.slice(5)}`; });
  return { codes, hashes: codes.map(hashBackup) };
}
/** Returns the remaining hashes if the backup code was valid (it is used up), or null. */
export function spendBackup(hashes: string[], given: string): string[] | null {
  const h = hashBackup(given);
  return hashes.includes(h) ? hashes.filter((x) => x !== h) : null;
}

export interface TwoFactor { secret: string; backup: string[]; enabledAt: string }
