import 'server-only';
import type { BookingFlags, Company } from '@/db/schema';
import { dailyOff } from './discounts';
import { listLocations, matchLocation } from './locations';
import { memberDiscountBps } from './memberships';

// One place that turns a visit's list price into what the customer pays:
// list price -> location price adjustment -> coupon -> membership discount -> slow-day discount.

export interface VisitCtx { locationId: number | null; locationBps: number; memberBps: number }

export async function visitCtx(company: Company, customerId: number | null, postal: string): Promise<VisitCtx> {
  const loc = matchLocation(await listLocations(company.id, true), postal);
  return { locationId: loc?.id ?? null, locationBps: loc?.priceAdjustBps ?? 0, memberBps: customerId ? await memberDiscountBps(company.id, customerId) : 0 };
}

export function priceVisit(company: Company, ctx: VisitCtx, date: string, listCents: number, coupon: (afterLocation: number) => number = () => 0) {
  const loc = Math.round((listCents * ctx.locationBps) / 10000);
  const base = Math.max(0, listCents + loc);
  const couponCents = Math.min(base, Math.max(0, coupon(base)));
  const member = Math.round(((base - couponCents) * ctx.memberBps) / 10000);
  const daily = dailyOff(company, date, base - couponCents - member);
  const flags: BookingFlags = {
    locationAdjustCents: loc || undefined, memberCents: member || undefined, dailyDiscountCents: daily || undefined,
  };
  return { cents: base - couponCents - member - daily, couponCents, flags };
}

/** Re-price a customer's upcoming visits after their membership starts or ends, keeping coupons, tips and manual adjustments. */
export async function repriceUpcoming(company: Company, customerId: number) {
  const { and, eq, gte, inArray } = await import('drizzle-orm');
  const { getDb, schema } = await import('@/db');
  const { companyNow } = await import('@engine/availability.ts');
  const { providerPay } = await import('./bookings');
  const db = await getDb();
  const today = companyNow(company.config.company.timezone).date;
  const rows = await db.select().from(schema.bookings).where(and(eq(schema.bookings.customerId, customerId), eq(schema.bookings.companyId, company.id), eq(schema.bookings.status, 'scheduled'), gte(schema.bookings.date, today), inArray(schema.bookings.paymentStatus, ['unpaid'])));
  const people = new Map<number, typeof schema.users.$inferSelect>();
  let n = 0;
  for (const b of rows) {
    const ctx = await visitCtx(company, customerId, b.selection.postalCode || b.address.postalCode);
    const list = b.source.channel !== 'recurring' || !b.quote.recurring ? b.quote.totalCents : b.quote.recurring.totalCents;
    const pv = priceVisit(company, ctx, b.date, list, () => b.flags.couponCents ?? 0);
    const total = Math.max(0, pv.cents + b.priceAdjustCents + (b.flags.tipCents ?? 0));
    if (total === b.totalCents) continue;
    let provider = null;
    if (b.providerId) { if (!people.has(b.providerId)) people.set(b.providerId, (await db.select().from(schema.users).where(eq(schema.users.id, b.providerId)))[0]); provider = people.get(b.providerId) ?? null; }
    await db.update(schema.bookings).set({ totalCents: total, flags: { ...b.flags, ...pv.flags, memberCents: pv.flags.memberCents }, providerPayCents: providerPay(company, provider, total, list, b.durationMin + b.timeAdjustMin), updatedAt: new Date() }).where(eq(schema.bookings.id, b.id));
    n++;
  }
  return n;
}
