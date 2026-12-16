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

export async function startSession(area: Area, userId: number, impersonatorId?: number) {
  const db = await getDb();
  const id = randomToken(32);
  await db.insert(schema.sessions).values({ id, userId, impersonatorId: impersonatorId ?? null, expiresAt: new Date(Date.now() + DAYS_30) });
  (await cookies()).set(COOKIE[area], id, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_INSECURE !== '1', path: '/', maxAge: DAYS_30 / 1000 });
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

export interface Ctx { user: User; company: Company; settings: ReturnType<typeof withDefaults>; impersonatorId: number | null }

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
  return { user: r.users, company: r.companies, settings: withDefaults(r.companies.settings), impersonatorId: r.sessions.impersonatorId };
}

export async function requireAdmin(): Promise<Ctx> {
  const ctx = await currentUser('admin');
  if (!ctx) redirect('/admin/login');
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
