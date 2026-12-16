import 'server-only';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { and, eq, gt } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Company, Role, User } from '@/db/schema';
import { withDefaults } from './settings';

// One cookie per area, so an owner can be logged into the admin and preview a customer account at once.
export type Area = 'admin' | 'portal' | 'pro';
const COOKIE: Record<Area, string> = { admin: 'cb_admin', portal: 'cb_portal', pro: 'cb_pro' };
const AREA_ROLES: Record<Area, Role[]> = { admin: ['owner', 'staff'], portal: ['customer'], pro: ['provider'] };
const DAYS_30 = 30 * 86400_000;

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);
export const checkPassword = (pw: string, hash: string | null) => (hash ? bcrypt.compare(pw, hash) : Promise.resolve(false));
export const randomToken = (bytes = 24) => crypto.randomBytes(bytes).toString('base64url');

export async function startSession(area: Area, userId: number, impersonatorId?: number, superAdminId?: number) {
  const db = await getDb();
  const id = randomToken(32);
  // A super admin's visit to a company dashboard lasts 2 hours, not 30 days.
  const life = superAdminId ? 2 * 3600_000 : DAYS_30;
  await db.insert(schema.sessions).values({ id, userId, impersonatorId: impersonatorId ?? null, superAdminId: superAdminId ?? null, expiresAt: new Date(Date.now() + life) });
  (await cookies()).set(COOKIE[area], id, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_INSECURE !== '1', path: '/', maxAge: life / 1000 });
}

export async function endSession(area: Area) {
  const jar = await cookies();
  const id = jar.get(COOKIE[area])?.value;
  if (id) {
    const db = await getDb();
    await db.delete(schema.sessions).where(eq(schema.sessions.id, id));
  }
  jar.delete(COOKIE[area]);
}

export interface Ctx { user: User; company: Company; settings: ReturnType<typeof withDefaults>; impersonatorId: number | null; superAdminId: number | null }

export async function currentUser(area: Area): Promise<Ctx | null> {
  const id = (await cookies()).get(COOKIE[area])?.value;
  if (!id) return null;
  const db = await getDb();
  const rows = await db.select().from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .innerJoin(schema.companies, eq(schema.users.companyId, schema.companies.id))
    .where(and(eq(schema.sessions.id, id), gt(schema.sessions.expiresAt, new Date())));
  const r = rows[0];
  if (!r || !AREA_ROLES[area].includes(r.users.role) || !r.users.active || r.users.blocked) return null;
  // A suspended company is locked out, except for the super admin looking in, and the owner of an account
  // paused for an unpaid plan, who can still reach the billing page to pay.
  if (r.companies.status === 'suspended' && !r.sessions.superAdminId && !(area === 'admin' && r.users.role === 'owner' && r.companies.billingFlags?.autoSuspended === '1')) return null;
  return { user: r.users, company: r.companies, settings: withDefaults(r.companies.settings), impersonatorId: r.sessions.impersonatorId, superAdminId: r.sessions.superAdminId };
}

// A paused account (unpaid plan) can only use the billing page and its actions: those pass allowPaused.
// Everything else sends the owner to billing, so nothing can be read or changed until they pay.
export async function requireAdmin(opts: { allowPaused?: boolean } = {}): Promise<Ctx> {
  const ctx = await currentUser('admin');
  if (!ctx) redirect('/admin/login');
  if (ctx.company.status === 'suspended' && !ctx.superAdminId && !opts.allowPaused) redirect('/admin/billing');
  // Last seen, for the platform's usage health check (written at most every 10 minutes).
  if (!ctx.superAdminId && (!ctx.company.lastActiveAt || Date.now() - ctx.company.lastActiveAt.getTime() > 600_000)) {
    const db = await getDb();
    await db.update(schema.companies).set({ lastActiveAt: new Date() }).where(eq(schema.companies.id, ctx.company.id));
  }
  return ctx;
}

export async function requireCustomer(key: string): Promise<Ctx> {
  const ctx = await currentUser('portal');
  if (!ctx || ctx.company.key !== key) redirect(`/portal/${key}/login`);
  return ctx;
}

export async function requireProvider(key: string): Promise<Ctx> {
  const ctx = await currentUser('pro');
  if (!ctx || ctx.company.key !== key) redirect(`/pro/${key}/login`);
  return ctx;
}

export const fullName = (u: Pick<User, 'firstName' | 'lastName' | 'email'>) => `${u.firstName} ${u.lastName}`.trim() || u.email;
