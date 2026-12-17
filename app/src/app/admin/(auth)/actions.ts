'use server';
import { redirect } from 'next/navigation';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { checkPassword, startSession } from '@/lib/auth';
import { startPending, readPending, clearPending, passCode } from '@/lib/twostep';
import { rateLimited } from '@/lib/api';
import { headers } from 'next/headers';
import { createCompany } from '@/lib/company';
import { agencyForHost } from '@/lib/brand';

export async function loginAction(_: unknown, fd: FormData) {
  const email = String(fd.get('email') ?? '').trim().toLowerCase();
  const password = String(fd.get('password') ?? '');
  const db = await getDb();
  const users = await db.select().from(schema.users).where(and(eq(schema.users.email, email), inArray(schema.users.role, ['owner', 'staff'])));
  let suspended = false;
  for (const u of users) {
    if (u.active && !u.blocked && (await checkPassword(password, u.passwordHash))) {
      const [co] = await db.select().from(schema.companies).where(eq(schema.companies.id, u.companyId));
      if (co?.status === 'suspended' && !(u.role === 'owner' && co.billingFlags?.autoSuspended === '1')) { suspended = true; continue; }
      if (u.twoFactor) { await startPending('admin', u.id); redirect('/admin/login/verify'); }
      await startSession('admin', u.id);
      redirect('/admin');
    }
  }
  return { error: suspended ? 'This account is paused. Please contact Cleaning Digital support.' : 'Email or password is wrong.' };
}

/** Second step of sign-in: the 6-digit code from the authenticator app, or a backup code. */
export async function verifyLoginAction(_: unknown, fd: FormData) {
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const id = await readPending('admin');
  if (!id) redirect('/admin/login?error=' + encodeURIComponent('That took too long. Please sign in again.'));
  if (rateLimited(`2step-admin:${id}:${ip}`, 6, 900_000)) return { error: 'Too many tries. Wait 15 minutes and try again.' };
  const db = await getDb();
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, id));
  if (!u?.twoFactor || !u.active || u.blocked) redirect('/admin/login');
  const left = passCode(u.twoFactor, String(fd.get('code') ?? ''));
  if (!left) return { error: 'That code did not work. Check the newest code in your app.' };
  if (left.length !== u.twoFactor.backup.length) await db.update(schema.users).set({ twoFactor: { ...u.twoFactor, backup: left } }).where(eq(schema.users.id, u.id));
  await clearPending();
  await startSession('admin', u.id);
  redirect('/admin');
}

const validZone = (z: string) => { if (!z) return ''; try { new Intl.DateTimeFormat('en', { timeZone: z }); return z; } catch { return ''; } };
const CANADA = /^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|Regina|St_Johns|Montreal|Moncton|Glace_Bay|Goose_Bay|Whitehorse|Dawson_Creek|Swift_Current|Iqaluit|Yellowknife|Inuvik|Cambridge_Bay|Rankin_Inlet|Thunder_Bay|Nipigon|Rainy_River|Atikokan|Creston|Fort_Nelson|Dawson|Resolute)$/;
/** A sensible starting currency from the owner's time zone. They can change it in Settings. */
function currencyFor(tz: string) {
  if (!tz) return '';
  if (CANADA.test(tz)) return 'CAD';
  if (tz.startsWith('America/') || tz.startsWith('Pacific/Honolulu')) return 'USD';
  if (tz === 'Europe/London' || tz === 'Europe/Belfast') return 'GBP';
  if (tz.startsWith('Europe/')) return 'EUR';
  if (tz.startsWith('Australia/')) return 'AUD';
  if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return 'INR';
  return 'USD';
}

export async function signupAction(_: unknown, fd: FormData) {
  const get = (k: string) => String(fd.get(k) ?? '').trim();
  const tz = validZone(get('timezone'));
  const input = { companyName: get('companyName'), firstName: get('firstName'), lastName: get('lastName'), email: get('email'), password: String(fd.get('password') ?? ''), phone: get('phone'), timezone: tz, currency: get('currency') || currencyFor(tz) };
  if (!input.companyName || !input.firstName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email)) return { error: 'Fill in your company name, your name and a valid email.' };
  if (input.password.length < 8) return { error: 'Use a password of at least 8 characters.' };
  const agency = await agencyForHost();
  const { owner } = await createCompany({ ...input, template: get('template'), agencyId: agency?.id ?? null });
  await startSession('admin', owner.id);
  redirect('/admin?welcome=1');
}
