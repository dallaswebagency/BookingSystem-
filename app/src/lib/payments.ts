import 'server-only';
import Stripe from 'stripe';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Booking, Company, User } from '@/db/schema';
import { withDefaults } from './settings';
import { notifyBooking } from './notify';
import { logActivity } from './log';
import { moneyFor } from './format';

// Each company connects its own Stripe account (Settings > Payments). Cards are saved with a SetupIntent
// when the customer books, held before the job if the company wants that, and charged after the job.

/** Cards are taken only when the platform admin has switched online payments on AND the company has connected Stripe. */
export function cardsOn(company: Company): boolean {
  return company.onlinePayments && !!withDefaults(company.settings).payment.stripeSecretKey;
}

export function stripeFor(company: Company): Stripe | null {
  return cardsOn(company) ? new Stripe(withDefaults(company.settings).payment.stripeSecretKey) : null;
}

export async function ensureStripeCustomer(company: Company, stripe: Stripe, user: User): Promise<string> {
  if (user.profile.stripeCustomerId) return user.profile.stripeCustomerId;
  const c = await stripe.customers.create({ email: user.email, name: `${user.firstName} ${user.lastName}`.trim(), phone: user.phone || undefined, metadata: { cleanbook_user: String(user.id) } });
  const db = await getDb();
  await db.update(schema.users).set({ profile: { ...user.profile, stripeCustomerId: c.id } }).where(eq(schema.users.id, user.id));
  return c.id;
}

export async function setupIntentFor(company: Company, user: User, bookingRef?: string) {
  const stripe = stripeFor(company);
  if (!stripe) return null;
  const customer = await ensureStripeCustomer(company, stripe, user);
  const si = await stripe.setupIntents.create({ customer, usage: 'off_session', automatic_payment_methods: { enabled: true, allow_redirects: 'never' }, metadata: { booking: bookingRef ?? '' } });
  return { provider: 'stripe' as const, publishableKey: withDefaults(company.settings).payment.stripePublishableKey, clientSecret: si.client_secret!, mode: 'setup' as const };
}

/** After the browser confirms a SetupIntent, store the saved card on the booking (and its recurring siblings). */
export async function attachSetupIntent(company: Company, booking: Booking, setupIntentId: string) {
  const stripe = stripeFor(company);
  if (!stripe) return false;
  const si = await stripe.setupIntents.retrieve(setupIntentId);
  if (si.status !== 'succeeded' || !si.payment_method) return false;
  if (si.metadata?.booking && si.metadata.booking !== booking.reference) return false; // an intent made for another booking
  const pm = typeof si.payment_method === 'string' ? si.payment_method : si.payment_method.id;
  const db = await getDb();
  if (booking.seriesId) await db.update(schema.bookings).set({ stripePaymentMethod: pm }).where(eq(schema.bookings.seriesId, booking.seriesId));
  else await db.update(schema.bookings).set({ stripePaymentMethod: pm }).where(eq(schema.bookings.id, booking.id));
  return true;
}

async function record(company: Company, b: Booking, kind: typeof schema.charges.$inferInsert['kind'], amountCents: number, ok: boolean, actor: User | null, extra: { stripeId?: string; error?: string } = {}) {
  const db = await getDb();
  await db.insert(schema.charges).values({ companyId: company.id, bookingId: b.id, kind, amountCents, status: ok ? 'succeeded' : 'failed', stripeId: extra.stripeId ?? null, error: extra.error ?? null, byUserId: actor?.id ?? null });
}

const amountDue = (b: Booking) => (b.status === 'cancelled' ? b.cancelFeeCents : b.totalCents);

export type ChargeResult = { ok: true; message: string } | { ok: false; message: string };

/** Charge a booking: capture a hold, charge the saved card, or (with no processor connected) record a manual payment. */
export async function chargeBooking(company: Company, b: Booking, actor: User | null, opts: { manual?: boolean } = {}): Promise<ChargeResult> {
  const db = await getDb();
  const fmt = moneyFor(company.config);
  let amount = amountDue(b);
  if (['charged', 'cash_paid', 'void'].includes(b.paymentStatus)) return { ok: false, message: 'Already settled.' };
  if (amount <= 0) {
    await db.update(schema.bookings).set({ paymentStatus: 'void', updatedAt: new Date() }).where(eq(schema.bookings.id, b.id));
    return { ok: true, message: 'Nothing to charge.' };
  }
  // Gift card and referral credit are used first.
  const { applyStoredValue } = await import('./discounts');
  const sv = b.paymentMethod === 'cash' || opts.manual ? { remaining: amount, gift: 0, credit: 0 } : await applyStoredValue(company, b, amount);
  if (sv.gift || sv.credit) await record(company, b, 'cash', sv.gift + sv.credit, true, actor, { error: `Paid from ${[sv.gift && 'gift card', sv.credit && 'credit'].filter(Boolean).join(' and ')}` });
  if (sv.remaining <= 0) {
    await db.update(schema.bookings).set({ paymentStatus: 'cash_paid', updatedAt: new Date() }).where(eq(schema.bookings.id, b.id));
    await logActivity(company.id, actor, 'Paid from gift card / credit', 'booking', b.id, { amount: fmt(amount) });
    return { ok: true, message: `Paid ${fmt(amount)} from gift card / credit.` };
  }
  amount = sv.remaining;

  if (b.paymentMethod === 'cash' || opts.manual) {
    await record(company, b, 'cash', amount, true, actor);
    await db.update(schema.bookings).set({ paymentStatus: 'cash_paid', updatedAt: new Date() }).where(eq(schema.bookings.id, b.id));
    await logActivity(company.id, actor, 'Recorded payment', 'booking', b.id, { amount: fmt(amount), method: b.paymentMethod === 'cash' ? 'cash/check' : 'manual' });
    return { ok: true, message: `Recorded ${fmt(amount)} as paid.` };
  }

  const stripe = stripeFor(company);
  if (!stripe) return { ok: false, message: 'Connect Stripe in Settings > Payments, or mark it paid by cash/check.' };
  if (!b.stripePaymentMethod && !b.stripeHoldIntent) return { ok: false, message: 'No card on file for this booking.' };

  try {
    let intent: Stripe.PaymentIntent;
    if (b.stripeHoldIntent) {
      const held = await stripe.paymentIntents.retrieve(b.stripeHoldIntent);
      if (held.status === 'requires_capture' && held.amount >= amount) {
        intent = await stripe.paymentIntents.capture(held.id, { amount_to_capture: amount });
      } else {
        if (held.status === 'requires_capture') await stripe.paymentIntents.cancel(held.id);
        intent = await offSession(company, stripe, b, amount, false);
      }
    } else intent = await offSession(company, stripe, b, amount, false);
    if (intent.status !== 'succeeded') throw new Error(`Payment ${intent.status}`);
    await record(company, b, 'charge', amount, true, actor, { stripeId: intent.id });
    await db.update(schema.bookings).set({ paymentStatus: 'charged', updatedAt: new Date() }).where(eq(schema.bookings.id, b.id));
    await logActivity(company.id, actor, 'Charged card', 'booking', b.id, { amount: fmt(amount) });
    await notifyBooking(company, b, { customer: 'customer_receipt' }, { charge_amount: fmt(amount) });
    return { ok: true, message: `Charged ${fmt(amount)}.` };
  } catch (e) {
    const error = (e as Error).message;
    await record(company, b, 'charge', amount, false, actor, { error });
    await db.update(schema.bookings).set({ paymentStatus: 'declined', updatedAt: new Date() }).where(eq(schema.bookings.id, b.id));
    await logActivity(company.id, actor, 'Card declined', 'booking', b.id, { amount: fmt(amount), error });
    await notifyBooking(company, b, { customer: 'customer_card_declined', admin: 'admin_card_declined' }, { charge_amount: fmt(amount), error });
    return { ok: false, message: `Declined: ${error}` };
  }
}

async function offSession(company: Company, stripe: Stripe, b: Booking, amount: number, hold: boolean) {
  const db = await getDb();
  const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  const stripeCustomer = await ensureStripeCustomer(company, stripe, customer);
  return stripe.paymentIntents.create({
    amount, currency: company.config.company.currency.toLowerCase(), customer: stripeCustomer, payment_method: b.stripePaymentMethod!,
    off_session: true, confirm: true, capture_method: hold ? 'manual' : 'automatic',
    description: `${company.config.company.name} booking ${b.reference}`, metadata: { booking: b.reference },
  }, { idempotencyKey: `${b.reference}-${hold ? 'hold' : 'charge'}-${amount}-${b.updatedAt.getTime()}` });
}

/** Put the booking amount on hold before the job so the money is there when it's charged. */
export async function holdBooking(company: Company, b: Booking): Promise<ChargeResult> {
  const stripe = stripeFor(company);
  if (!stripe || b.paymentMethod !== 'card' || !b.stripePaymentMethod || b.stripeHoldIntent) return { ok: false, message: 'Nothing to hold.' };
  const db = await getDb();
  try {
    const pi = await offSession(company, stripe, b, b.totalCents, true);
    await record(company, b, 'hold', b.totalCents, true, null, { stripeId: pi.id });
    await db.update(schema.bookings).set({ stripeHoldIntent: pi.id, paymentStatus: 'held', updatedAt: new Date() }).where(eq(schema.bookings.id, b.id));
    return { ok: true, message: 'Card hold placed.' };
  } catch (e) {
    const error = (e as Error).message;
    await record(company, b, 'hold', b.totalCents, false, null, { error });
    await db.update(schema.bookings).set({ paymentStatus: 'declined', updatedAt: new Date() }).where(eq(schema.bookings.id, b.id));
    await notifyBooking(company, b, { customer: 'customer_card_declined', admin: 'admin_card_declined' }, { charge_amount: moneyFor(company.config)(b.totalCents), error });
    return { ok: false, message: error };
  }
}

export async function releaseHold(company: Company, b: Booking) {
  const stripe = stripeFor(company);
  if (!stripe || !b.stripeHoldIntent) return;
  try { await stripe.paymentIntents.cancel(b.stripeHoldIntent); } catch { /* already released or captured */ }
  await record(company, b, 'release', b.totalCents, true, null, { stripeId: b.stripeHoldIntent });
  const db = await getDb();
  await db.update(schema.bookings).set({ stripeHoldIntent: null, paymentStatus: 'unpaid' }).where(eq(schema.bookings.id, b.id));
}

/** "Void" = the job was done but nothing will be charged. */
export async function voidBooking(company: Company, b: Booking, actor: User | null) {
  await releaseHold(company, b);
  await record(company, b, 'void', 0, true, actor);
  const db = await getDb();
  await db.update(schema.bookings).set({ paymentStatus: 'void', updatedAt: new Date() }).where(eq(schema.bookings.id, b.id));
  await logActivity(company.id, actor, 'Voided payment', 'booking', b.id);
}
