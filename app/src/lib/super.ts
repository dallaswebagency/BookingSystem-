import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { and, eq, gt, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { SuperAdmin } from '@/db/schema';
import { randomToken } from './auth';

// The platform super admin: the owner of CleanBook itself, above every cleaning company.
// Separate login (/super), separate cookie, short sessions, and every action is written to the super audit log.

const COOKIE = 'cb_super';
const HOURS_12 = 12 * 3600_000;

/** Emails allowed to create the very first super admin. SUPER_ADMIN_EMAILS can list more, comma separated. */
export const setupEmails = () => (process.env.SUPER_ADMIN_EMAILS || 'dv@dallaswebagency.us').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
/** The one-time key for creating the first super admin: SUPER_SETUP_KEY, or CRON_SECRET when that isn't set. */
export const setupKey = () => process.env.SUPER_SETUP_KEY || process.env.CRON_SECRET || '';

export async function superCount() {
  const db = await getDb();
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.superAdmins);
  return r.n;
}

export async function startSuperSession(id: number) {
  const db = await getDb();
  const token = randomToken(32);
  await db.insert(schema.superSessions).values({ id: token, superAdminId: id, expiresAt: new Date(Date.now() + HOURS_12) });
  await db.update(schema.superAdmins).set({ lastLoginAt: new Date() }).where(eq(schema.superAdmins.id, id));
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_INSECURE !== '1', path: '/', maxAge: HOURS_12 / 1000 });
}

export async function endSuperSession() {
  const jar = await cookies();
  const id = jar.get(COOKIE)?.value;
  if (id) { const db = await getDb(); await db.delete(schema.superSessions).where(eq(schema.superSessions.id, id)); }
  jar.delete(COOKIE);
}

export async function currentSuper(): Promise<SuperAdmin | null> {
  const id = (await cookies()).get(COOKIE)?.value;
  if (!id) return null;
  const db = await getDb();
  const [r] = await db.select().from(schema.superSessions).innerJoin(schema.superAdmins, eq(schema.superSessions.superAdminId, schema.superAdmins.id))
    .where(and(eq(schema.superSessions.id, id), gt(schema.superSessions.expiresAt, new Date())));
  return r && r.super_admins.active ? r.super_admins : null;
}

export async function requireSuper(): Promise<SuperAdmin> {
  const sa = await currentSuper();
  if (!sa) redirect((await superCount()) === 0 ? '/super/setup' : '/super/login');
  return sa;
}

export async function audit(sa: SuperAdmin | null, action: string, companyId?: number | null, details: Record<string, unknown> = {}) {
  const db = await getDb();
  await db.insert(schema.superAudit).values({ superAdminId: sa?.id ?? null, actorName: sa ? (sa.name || sa.email) : 'System', action, companyId: companyId ?? null, details });
}

export const superAppUrl = () => (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');

/** Every company with its owner and usage numbers, for the super admin list. */
export async function companyRows() {
  const db = await getDb();
  const rows = await db.execute(sql`
    select c.id, c.key, c.name, c.status, c.suspended_reason as "suspendedReason", c.created_at as "createdAt",
      c.plan, c.billing_status as "billingStatus", c.trial_ends_at as "trialEndsAt", c.agency_id as "agencyId", c.last_active_at as "lastActiveAt",
      c.config->'company'->>'currency' as currency,
      (select u.email from users u where u.company_id = c.id and u.role = 'owner' order by u.id limit 1) as "ownerEmail",
      (select trim(u.first_name || ' ' || u.last_name) from users u where u.company_id = c.id and u.role = 'owner' order by u.id limit 1) as "ownerName",
      (select count(*)::int from users u where u.company_id = c.id and u.role = 'customer') as customers,
      (select count(*)::int from users u where u.company_id = c.id and u.role = 'provider' and u.active) as providers,
      (select count(*)::int from bookings b where b.company_id = c.id and b.status <> 'draft') as bookings,
      (select count(*)::int from bookings b where b.company_id = c.id and b.status <> 'draft' and b.created_at > now() - interval '30 days') as "bookings30",
      (select coalesce(sum(b.total_cents), 0)::bigint from bookings b where b.company_id = c.id and b.status = 'completed' and b.date::date > (now() - interval '30 days')::date) as "revenue30",
      (select max(b.created_at) from bookings b where b.company_id = c.id) as "lastBooking"
    from companies c order by c.created_at desc`);
  type Row = { id: number; key: string; name: string; status: 'active' | 'suspended'; suspendedReason: string | null; createdAt: string | Date; plan: string; billingStatus: string; trialEndsAt: string | Date | null; agencyId: number | null; lastActiveAt: string | Date | null; currency: string | null; ownerEmail: string | null; ownerName: string | null; customers: number; providers: number; bookings: number; bookings30: number; revenue30: string | number; lastBooking: string | Date | null };
  return ((rows as unknown as { rows?: Row[] }).rows ?? (rows as unknown as Row[])).map((r) => ({ ...r, revenue30: Number(r.revenue30), createdAt: new Date(r.createdAt), lastBooking: r.lastBooking ? new Date(r.lastBooking) : null, trialEndsAt: r.trialEndsAt ? new Date(r.trialEndsAt) : null, lastActiveAt: r.lastActiveAt ? new Date(r.lastActiveAt) : null }));
}
export type CompanyRow = Awaited<ReturnType<typeof companyRows>>[number];
