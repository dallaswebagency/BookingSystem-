import 'server-only';
import crypto from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Booking, Company, Coupon, User } from '@/db/schema';
import { withDefaults } from './settings';
import { weekdayOf } from './format';

// Coupons and daily discounts lower the booking price when it is made.
// Gift cards and referral credit are money the customer already has: they're used up when the booking is charged.

export class DiscountError extends Error { code = 'invalid_coupon'; }

export const normalizeCode = (c: string) => c.trim().toUpperCase().replace(/\s+/g, '');

export async function findCoupon(companyId: number, code: string) {
  if (!code.trim()) return null;
  const db = await getDb();
  const [c] = await db.select().from(schema.coupons).where(and(eq(schema.coupons.companyId, companyId), eq(schema.coupons.code, normalizeCode(code))));
  return c ?? null;
}

/** Throws DiscountError with a customer-friendly message when the code can't be used. */
export async function checkCoupon(company: Company, code: string, opts: { date: string; customer?: User | null }): Promise<Coupon> {
  const c = await findCoupon(company.id, code);
  if (!c || !c.active) throw new DiscountError('That code is not valid.');
  if (c.validFrom && opts.date < c.validFrom) throw new DiscountError('That code is not active yet.');
  if (c.validTo && opts.date > c.validTo) throw new DiscountError('That code has expired.');
  if (c.maxUses != null && c.uses >= c.maxUses) throw new DiscountError('That code has been fully used.');
  if (opts.customer) {
    const db = await getDb();
    if (c.newCustomersOnly) {
      const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(schema.bookings).where(and(eq(schema.bookings.customerId, opts.customer.id), sql`${schema.bookings.status} in ('scheduled','completed')`));
      if (Number(n) > 0) throw new DiscountError('That code is for new customers only.');
    }
    if (c.oncePerCustomer) {
      const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(schema.bookings).where(and(eq(schema.bookings.customerId, opts.customer.id), sql`${schema.bookings.flags}->>'couponCode' = ${c.code}`, sql`${schema.bookings.status} <> 'cancelled'`));
      if (Number(n) > 0) throw new DiscountError('You have already used that code.');
    }
  }
  return c;
}

export const couponOff = (c: Pick<Coupon, 'type' | 'amount'>, cents: number) =>
  Math.min(cents, c.type === 'percent' ? Math.round((cents * c.amount) / 10000) : c.amount);

/** Percent off for slow weekdays (Settings > Marketing > Daily discounts). */
export function dailyOff(company: Company, date: string, cents: number) {
  const pct = withDefaults(company.settings).marketing.dailyDiscounts[String(weekdayOf(date))] ?? 0;
  return pct > 0 ? Math.round((cents * pct) / 100) : 0;
}

export async function useCoupon(couponId: number) {
  const db = await getDb();
  await db.update(schema.coupons).set({ uses: sql`${schema.coupons.uses} + 1` }).where(eq(schema.coupons.id, couponId));
}

// ---------- Gift cards ----------

export function giftCode() {
  const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  return Array.from(crypto.randomBytes(12), (b) => alphabet[b % alphabet.length]).join('').replace(/(.{4})(?!$)/g, '$1-');
}

export async function findGiftCard(companyId: number, code: string) {
  const db = await getDb();
  const [g] = await db.select().from(schema.giftCards).where(and(eq(schema.giftCards.companyId, companyId), eq(schema.giftCards.code, code.trim().toUpperCase())));
  return g && g.active && g.paid ? g : null;
}

// ---------- Referral credit ----------

export async function creditBalance(companyId: number, customerId: number) {
  const db = await getDb();
  const [{ total }] = await db.select({ total: sql<number>`coalesce(sum(${schema.credits.amountCents}), 0)` }).from(schema.credits).where(and(eq(schema.credits.companyId, companyId), eq(schema.credits.customerId, customerId)));
  return Number(total);
}

export async function addCredit(companyId: number, customerId: number, amountCents: number, reason: string, bookingId?: number) {
  const db = await getDb();
  await db.insert(schema.credits).values({ companyId, customerId, amountCents, reason, bookingId: bookingId ?? null });
}

export function referralCodeFor(user: User) {
  return user.profile.referralCode || `${(user.firstName || 'FRIEND').replace(/[^A-Za-z]/g, '').slice(0, 6).toUpperCase()}${user.id}`;
}

export async function customerByReferral(companyId: number, code: string) {
  const db = await getDb();
  const m = normalizeCode(code).match(/(\d+)$/);
  if (!m) return null;
  const [u] = await db.select().from(schema.users).where(and(eq(schema.users.companyId, companyId), eq(schema.users.id, Number(m[1])), eq(schema.users.role, 'customer')));
  return u && referralCodeFor(u) === normalizeCode(code) ? u : null;
}

/**
 * When a booking is charged: take what we can from the booking's gift card, then from the customer's credit.
 * Returns what's left to charge on the card. Ledger rows make this safe to read back later.
 */
export async function applyStoredValue(company: Company, b: Booking, amount: number) {
  const db = await getDb();
  let remaining = amount, gift = 0, credit = 0;
  if (b.flags.giftCardCode && remaining > 0) {
    const g = await findGiftCard(company.id, b.flags.giftCardCode);
    if (g && g.balanceCents > 0) {
      gift = Math.min(g.balanceCents, remaining);
      await db.update(schema.giftCards).set({ balanceCents: g.balanceCents - gift }).where(eq(schema.giftCards.id, g.id));
      remaining -= gift;
    }
  }
  if (remaining > 0) {
    const bal = await creditBalance(company.id, b.customerId);
    if (bal > 0) {
      credit = Math.min(bal, remaining);
      await addCredit(company.id, b.customerId, -credit, `Used on booking ${b.reference}`, b.id);
      remaining -= credit;
    }
  }
  if (gift || credit) await db.update(schema.bookings).set({ flags: { ...b.flags, giftCardCents: gift || b.flags.giftCardCents, creditCents: credit || b.flags.creditCents } }).where(eq(schema.bookings.id, b.id));
  return { remaining, gift, credit };
}

/** First completed job of a referred customer: pay the referrer. */
export async function rewardReferrer(company: Company, customer: User, bookingId: number) {
  const s = withDefaults(company.settings).marketing;
  if (!s.referralsEnabled || !customer.profile.referredBy || s.referrerCredit <= 0) return;
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(schema.credits).where(and(eq(schema.credits.companyId, company.id), sql`${schema.credits.reason} = ${`Referral: ${customer.email}`}`));
  if (Number(n) > 0) return;
  const [referrer] = await db.select().from(schema.users).where(eq(schema.users.id, customer.profile.referredBy));
  if (!referrer) return;
  const cents = Math.round(s.referrerCredit * 100);
  await addCredit(company.id, referrer.id, cents, `Referral: ${customer.email}`, bookingId);
  const { notify } = await import('./notify');
  const { moneyFor } = await import('./format');
  await notify(company, 'customer_referral_credit', { email: referrer.email }, { customer_first_name: referrer.firstName, company_name: company.name, credit_amount: moneyFor(company.config)(cents) });
}
