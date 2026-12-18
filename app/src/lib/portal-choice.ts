import 'server-only';
import { cookies } from 'next/headers';
import { sign, verify } from './sign';

// "Choose a company" after a customer logs in: the account ids they proved they own (same email, same password)
// are kept for 10 minutes in a signed cookie, so the picker can switch accounts without asking for the password again.

const NAME = 'cb_choose';
const secure = () => process.env.NODE_ENV === 'production' && process.env.COOKIE_INSECURE !== '1';

export async function setChoiceIds(ids: number[]) {
  const body = `${ids.join('-')}.${Date.now() + 10 * 60_000}`;
  (await cookies()).set(NAME, `${body}.${sign('choose', body)}`, { httpOnly: true, sameSite: 'lax', secure: secure(), path: '/portal', maxAge: 600 });
}

/** The account ids the customer may switch between, or [] when the choice expired or was tampered with. */
export async function readChoiceIds(): Promise<number[]> {
  const raw = (await cookies()).get(NAME)?.value ?? '';
  const [list, exp, sig] = raw.split('.');
  if (!list || !exp || !verify('choose', `${list}.${exp}`, sig ?? '') || Number(exp) < Date.now()) return [];
  return list.split('-').map(Number).filter((n) => Number.isInteger(n) && n > 0);
}

export async function clearChoiceIds() {
  (await cookies()).delete({ name: NAME, path: '/portal' });
}
