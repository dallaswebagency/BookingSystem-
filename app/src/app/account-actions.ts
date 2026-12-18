'use server';
import { redirect } from 'next/navigation';
import { and, eq, gt, inArray } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { checkPassword, hashPassword, startSession, endSession, randomToken, type Area } from '@/lib/auth';
import { companyByKey } from '@/lib/company';
import { notify } from '@/lib/notify';
import { logActivity } from '@/lib/log';
import type { Role } from '@/db/schema';
import { setChoiceIds, readChoiceIds, clearChoiceIds } from '@/lib/portal-choice';

// Log in, set a password from an invite link, and reset a forgotten password, for the customer portal (portal),
// the provider app (pro) and staff (admin).

const ROLES: Record<Area, Role[]> = { admin: ['owner', 'staff'], portal: ['customer'], pro: ['provider'] };
const home = (area: Area, key: string) => (area === 'admin' ? '/admin' : `/${area}/${key}`);
const appUrl = () => (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');

export async function areaLoginAction(_: unknown, fd: FormData) {
  const area = String(fd.get('area')) as Area, key = String(fd.get('key') ?? '');
  const email = String(fd.get('email') ?? '').trim().toLowerCase(), password = String(fd.get('password') ?? '');
  const company = area === 'admin' ? null : await companyByKey(key);
  const db = await getDb();
  const users = await db.select().from(schema.users).where(and(eq(schema.users.email, email), inArray(schema.users.role, ROLES[area]), ...(company ? [eq(schema.users.companyId, company.id)] : [])));
  for (const u of users) {
    if (u.active && !u.blocked && (await checkPassword(password, u.passwordHash))) {
      await startSession(area, u.id);
      const next = String(fd.get('next') || '');
      // Same email and same password at other companies: offer a "Choose a company" step. Never for agency-sold companies.
      if (area === 'portal' && company && !company.agencyId && !next && (await offerCompanyChoice(u.id, email, password))) redirect(`/portal/${key}/choose`);
      redirect(next || home(area, key));
    }
  }
  const noPw = users.some((u) => !u.passwordHash);
  return { error: noPw ? 'You have not set a password yet. Use "Forgot password" and we will email you a link.' : 'Email or password is wrong.' };
}

/** Finds the customer's other accounts (same email, same password, companies not sold through an agency) and remembers them
 *  for 10 minutes in a signed cookie. Returns true when there is at least one other company to choose. */
async function offerCompanyChoice(currentUserId: number, email: string, password: string) {
  const db = await getDb();
  const rows = await db.select({ u: schema.users, agencyId: schema.companies.agencyId }).from(schema.users)
    .innerJoin(schema.companies, eq(schema.companies.id, schema.users.companyId))
    .where(and(eq(schema.users.email, email), eq(schema.users.role, 'customer')));
  const ids: number[] = [];
  for (const r of rows) {
    if (r.u.id === currentUserId || r.agencyId || !r.u.active || r.u.blocked) continue;
    if (await checkPassword(password, r.u.passwordHash)) ids.push(r.u.id);
  }
  if (!ids.length) return false;
  await setChoiceIds([currentUserId, ...ids]);
  return true;
}

export async function chooseCompanyAction(fd: FormData) {
  const id = Number(fd.get('user'));
  const ids = await readChoiceIds();
  await clearChoiceIds();
  if (!ids.includes(id)) redirect(`/portal/${String(fd.get('key') ?? '')}/login`);
  const db = await getDb();
  const [row] = await db.select({ u: schema.users, key: schema.companies.key, agencyId: schema.companies.agencyId }).from(schema.users)
    .innerJoin(schema.companies, eq(schema.companies.id, schema.users.companyId)).where(eq(schema.users.id, id));
  if (!row || row.agencyId || !row.u.active || row.u.blocked || row.u.role !== 'customer') redirect(`/portal/${String(fd.get('key') ?? '')}/login`);
  await startSession('portal', row.u.id);
  redirect(`/portal/${row.key}`);
}

export async function setPasswordAction(_: unknown, fd: FormData) {
  const area = String(fd.get('area')) as Area, key = String(fd.get('key') ?? '');
  const token = String(fd.get('token') ?? ''), pw = String(fd.get('password') ?? '');
  if (pw.length < 8) return { error: 'Use at least 8 characters.' };
  if (pw !== String(fd.get('confirm') ?? '')) return { error: 'The two passwords do not match.' };
  const db = await getDb();
  const [u] = await db.select().from(schema.users).where(and(eq(schema.users.inviteToken, token), gt(schema.users.inviteExpires, new Date()), inArray(schema.users.role, ROLES[area])));
  if (!u || !token) return { error: 'This link has expired. Ask for a new one with "Forgot password".' };
  await db.update(schema.users).set({ passwordHash: await hashPassword(pw), inviteToken: null, inviteExpires: null }).where(eq(schema.users.id, u.id));
  await logActivity(u.companyId, u, 'Set own password', u.role, u.id);
  await startSession(area, u.id);
  redirect(home(area, key));
}

export async function forgotPasswordAction(_: unknown, fd: FormData) {
  const area = String(fd.get('area')) as Area, key = String(fd.get('key') ?? '');
  const email = String(fd.get('email') ?? '').trim().toLowerCase();
  const db = await getDb();
  const company = area === 'admin' ? null : await companyByKey(key);
  const users = await db.select().from(schema.users).where(and(eq(schema.users.email, email), inArray(schema.users.role, ROLES[area]), ...(company ? [eq(schema.users.companyId, company.id)] : [])));
  for (const u of users.filter((x) => x.active && !x.blocked)) {
    const token = randomToken(24);
    await db.update(schema.users).set({ inviteToken: token, inviteExpires: new Date(Date.now() + 2 * 3600_000) }).where(eq(schema.users.id, u.id));
    const [c] = await db.select().from(schema.companies).where(eq(schema.companies.id, u.companyId));
    const link = area === 'admin' ? `${appUrl()}/admin/set-password?token=${token}` : `${appUrl()}/${area}/${c.key}/set-password?token=${token}`;
    await notify(c, u.role === 'provider' ? 'provider_welcome' : 'customer_welcome', { email: u.email }, { company_name: c.name, customer_first_name: u.firstName, provider_first_name: u.firstName, set_password_link: link });
  }
  return { ok: 'If that email has an account, a reset link is on its way. It works for 2 hours.' };
}

export async function logoutAction(fd: FormData) {
  const area = String(fd.get('area')) as Area, key = String(fd.get('key') ?? '');
  await endSession(area);
  redirect(area === 'admin' ? '/admin/login' : `/${area}/${key}/login`);
}
