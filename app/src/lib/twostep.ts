import 'server-only';
import { cookies } from 'next/headers';
import { sign, verify } from './sign';
import { checkCode, unseal, spendBackup, type TwoFactor } from './totp';

// Between "password correct" and "code correct" the browser only holds this signed, 10-minute ticket.
// No session exists until the code is checked.
const COOKIE = 'cb_2step';
type Area = 'admin' | 'super';

export async function startPending(area: Area, id: number) {
  const exp = Date.now() + 10 * 60_000;
  const body = `${area}.${id}.${exp}`;
  (await cookies()).set(COOKIE, `${body}.${sign('2step', body)}`, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_INSECURE !== '1', path: '/', maxAge: 600 });
}
export async function readPending(area: Area): Promise<number | null> {
  const v = (await cookies()).get(COOKIE)?.value ?? '';
  const [a, id, exp, sig] = v.split('.');
  if (a !== area || !sig || Number(exp) < Date.now() || !verify('2step', `${a}.${id}.${exp}`, sig)) return null;
  return Number(id) || null;
}
export async function clearPending() { (await cookies()).delete(COOKIE); }

/** Checks an app code or a backup code. Returns the (possibly shorter) backup list on success, null on failure. */
export function passCode(tf: TwoFactor, given: string): string[] | null {
  const secret = unseal(tf.secret);
  if (secret && checkCode(secret, given)) return tf.backup;
  return spendBackup(tf.backup, given);
}
