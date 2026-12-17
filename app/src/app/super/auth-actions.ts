'use server';
import crypto from 'node:crypto';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { and, eq, gt } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { checkPassword, hashPassword } from '@/lib/auth';
import { rateLimited } from '@/lib/api';
import { startPending, readPending, clearPending, passCode } from '@/lib/twostep';
import { audit, endSuperSession, setupEmails, setupKey, startSuperSession, superCount } from '@/lib/super';

const ip = async () => (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
const same = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function superLoginAction(_: unknown, fd: FormData) {
  if (rateLimited(`super-login:${await ip()}`, 8, 900_000)) return { error: 'Too many tries. Wait 15 minutes and try again.' };
  const email = String(fd.get('email') ?? '').trim().toLowerCase();
  const db = await getDb();
  const [sa] = await db.select().from(schema.superAdmins).where(eq(schema.superAdmins.email, email));
  if (!sa || !sa.active || !(await checkPassword(String(fd.get('password') ?? ''), sa.passwordHash))) return { error: 'Email or password is wrong.' };
  if (sa.twoFactor) { await startPending('super', sa.id); redirect('/super/login/verify'); }
  await startSuperSession(sa.id);
  await audit(sa, 'Logged in');
  redirect('/super');
}

export async function superVerifyAction(_: unknown, fd: FormData) {
  const id = await readPending('super');
  if (!id) redirect('/super/login');
  if (rateLimited(`2step-super:${id}:${await ip()}`, 6, 900_000)) return { error: 'Too many tries. Wait 15 minutes and try again.' };
  const db = await getDb();
  const [sa] = await db.select().from(schema.superAdmins).where(eq(schema.superAdmins.id, id));
  if (!sa?.twoFactor || !sa.active) redirect('/super/login');
  const left = passCode(sa.twoFactor, String(fd.get('code') ?? ''));
  if (!left) return { error: 'That code did not work. Check the newest code in your app.' };
  if (left.length !== sa.twoFactor.backup.length) await db.update(schema.superAdmins).set({ twoFactor: { ...sa.twoFactor, backup: left } }).where(eq(schema.superAdmins.id, sa.id));
  await clearPending();
  await startSuperSession(sa.id);
  await audit(sa, left.length !== sa.twoFactor.backup.length ? 'Logged in with a backup code' : 'Logged in');
  redirect('/super');
}

/** Creates the very first super admin. Needs the setup key from the server settings, and only works once. */
export async function superSetupAction(_: unknown, fd: FormData) {
  if (rateLimited(`super-setup:${await ip()}`, 5, 900_000)) return { error: 'Too many tries. Wait 15 minutes and try again.' };
  if ((await superCount()) > 0) redirect('/super/login');
  const key = setupKey();
  const given = String(fd.get('setupKey') ?? '').trim();
  if (!key || !same(given, key)) return { error: 'The setup key is wrong.' };
  const email = String(fd.get('email') ?? '').trim().toLowerCase();
  if (!setupEmails().includes(email)) return { error: 'This email is not on the list of platform owners.' };
  const password = String(fd.get('password') ?? '');
  if (password.length < 10) return { error: 'Use a password of at least 10 characters.' };
  const db = await getDb();
  const [sa] = await db.insert(schema.superAdmins).values({ email, name: String(fd.get('name') ?? '').trim(), passwordHash: await hashPassword(password) }).returning();
  await audit(sa, 'Created the first super admin');
  await startSuperSession(sa.id);
  redirect('/super');
}

export async function superSetPasswordAction(_: unknown, fd: FormData) {
  const token = String(fd.get('token') ?? '');
  const password = String(fd.get('password') ?? '');
  if (password.length < 10) return { error: 'Use a password of at least 10 characters.' };
  const db = await getDb();
  const [sa] = await db.select().from(schema.superAdmins).where(and(eq(schema.superAdmins.inviteToken, token), gt(schema.superAdmins.inviteExpires, new Date())));
  if (!token || !sa) return { error: 'This link has expired. Ask another super admin for a new one.' };
  await db.update(schema.superAdmins).set({ passwordHash: await hashPassword(password), inviteToken: null, inviteExpires: null }).where(eq(schema.superAdmins.id, sa.id));
  await audit(sa, 'Set password');
  await startSuperSession(sa.id);
  redirect('/super');
}

export async function superLogoutAction() {
  await endSuperSession();
  redirect('/super/login');
}
