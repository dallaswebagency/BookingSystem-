import 'server-only';
import { alias } from 'drizzle-orm/pg-core';
import { and, asc, desc, eq, gte, ilike, inArray, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { companyNow } from '@engine/availability.ts';
import type { Company } from '@/db/schema';

const provider = alias(schema.users, 'provider');

export type BookingRow = Awaited<ReturnType<typeof listBookings>>[number];

export async function listBookings(companyId: number, where: SQL[], order: 'asc' | 'desc' = 'asc', limit = 500) {
  const db = await getDb();
  return db.select({ b: schema.bookings, c: schema.users, p: provider })
    .from(schema.bookings)
    .innerJoin(schema.users, eq(schema.bookings.customerId, schema.users.id))
    .leftJoin(provider, eq(schema.bookings.providerId, provider.id))
    .where(and(eq(schema.bookings.companyId, companyId), ...where))
    .orderBy(order === 'asc' ? asc(schema.bookings.date) : desc(schema.bookings.date), asc(schema.bookings.windowId))
    .limit(limit);
}

export const today = (company: Company) => companyNow(company.config.company.timezone).date;

export type Folder = 'today' | 'upcoming' | 'unassigned' | 'history' | 'cancelled' | 'drafts' | 'all';

export function folderWhere(company: Company, folder: Folder): { where: SQL[]; order: 'asc' | 'desc' } {
  const b = schema.bookings, t = today(company);
  switch (folder) {
    case 'today': return { where: [eq(b.status, 'scheduled'), eq(b.date, t)], order: 'asc' };
    case 'upcoming': return { where: [inArray(b.status, ['scheduled', 'pending_payment']), gte(b.date, t)], order: 'asc' };
    case 'unassigned': return { where: [eq(b.status, 'scheduled'), isNull(b.providerId)], order: 'asc' };
    case 'history': return { where: [eq(b.status, 'completed')], order: 'desc' };
    case 'cancelled': return { where: [eq(b.status, 'cancelled')], order: 'desc' };
    case 'drafts': return { where: [eq(b.status, 'draft')], order: 'desc' };
    default: return { where: [], order: 'desc' };
  }
}

export function searchWhere(q: string): SQL | undefined {
  const s = q.trim();
  if (!s) return undefined;
  const like = `%${s}%`;
  const u = schema.users, b = schema.bookings;
  return or(
    ilike(u.firstName, like), ilike(u.lastName, like), ilike(u.email, like), ilike(u.phone, like),
    ilike(sql`${u.firstName} || ' ' || ${u.lastName}`, like), ilike(b.reference, like),
    ilike(sql`${b.address}->>'line1'`, like), ilike(sql`${b.address}->>'city'`, like),
  );
}

/** Extra filter when the admin is looking at one location. */
export const locWhere = (locationId: number | null): SQL[] => (locationId ? [eq(schema.bookings.locationId, locationId)] : []);

export async function bookingsInRange(company: Company, from: string, to: string, providerIds?: (number | 'none')[], locationId: number | null = null) {
  const b = schema.bookings;
  const where: SQL[] = [gte(b.date, from), lte(b.date, to), inArray(b.status, ['scheduled', 'completed', 'pending_payment']), ...locWhere(locationId)];
  if (providerIds?.length) {
    const ids = providerIds.filter((p): p is number => p !== 'none');
    const parts: SQL[] = [];
    if (ids.length) parts.push(inArray(b.providerId, ids));
    if (providerIds.includes('none')) parts.push(isNull(b.providerId));
    where.push(or(...parts)!);
  }
  return listBookings(company.id, where);
}

export async function getBookingFull(companyId: number, id: number) {
  const rows = await listBookings(companyId, [eq(schema.bookings.id, id)]);
  return rows[0] ?? null;
}

export async function openLeadCount(companyId: number) {
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(schema.leads).where(and(eq(schema.leads.companyId, companyId), eq(schema.leads.status, 'open'), sql`${schema.leads.kind} <> 'applicant'`));
  return Number(n);
}
