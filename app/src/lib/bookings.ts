import 'server-only';
import crypto from 'node:crypto';
import { and, asc, desc, eq, gte, inArray, isNull, lt } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Address, Booking, BookingFlags, Company, User } from '@/db/schema';
import type { Selection } from '@engine/types.ts';
import { QuoteError } from '@engine/types.ts';
import { quote as priceQuote } from '@engine/pricing.ts';
import { companyNow } from '@engine/availability.ts';
import { intervalWeeks, withDefaults } from './settings';
import { isBookable, pickProvider, providerBlocker, providersOf, activeBookings } from './schedule';
import { notify, notifyAdmins, notifyBooking, bookingVars } from './notify';
import { logActivity } from './log';
import { addDays, moneyFor, toMin } from './format';
import { randomToken } from './auth';
import { chargeBooking, holdBooking, releaseHold } from './payments';
import { checkCoupon, couponOff, dailyOff, useCoupon, customerByReferral, rewardReferrer, DiscountError } from './discounts';
import { markBooked, leadFromCustomer, runLeadFollowUps } from './leads';
import type { Coupon } from '@/db/schema';
import { priceVisit, visitCtx } from './visit';
import { syncBookingCalendars } from './gcal';

export class BookingError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

const appUrl = () => (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');

function makeReference(company: Company) {
  const prefix = company.config.company.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'CB';
  const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const bytes = crypto.randomBytes(5);
  return `${prefix}-${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')}`;
}

export function providerPay(company: Company, provider: User | null, totalCents: number, originalCents: number, minutes: number): number | null {
  if (!provider) return null;
  const s = withDefaults(company.settings).provider;
  const type = provider.profile.payType ?? s.defaultPayType;
  const rate = provider.profile.payRate ?? s.defaultPayRate;
  const base = s.payOn === 'original' ? originalCents : totalCents;
  if (type === 'fixed') return Math.round(rate * 100);
  if (type === 'hourly') return Math.round(rate * 100 * (minutes / 60));
  return Math.round((base * rate) / 100);
}

/** Link for a customer or provider to set their password. Valid 7 days. */
export async function inviteLink(company: Company, user: User) {
  const db = await getDb();
  const token = randomToken(24);
  await db.update(schema.users).set({ inviteToken: token, inviteExpires: new Date(Date.now() + 7 * 86400_000) }).where(eq(schema.users.id, user.id));
  if (user.role === 'staff' || user.role === 'owner') return `${appUrl()}/admin/set-password?token=${token}`;
  const area = user.role === 'provider' ? 'pro' : 'portal';
  return `${appUrl()}/${area}/${company.key}/set-password?token=${token}`;
}

export interface CustomerInput { firstName: string; lastName: string; email: string; phone: string; address: Address }

export async function upsertCustomer(company: Company, input: CustomerInput, actor: User | null): Promise<{ user: User; created: boolean }> {
  const db = await getDb();
  const email = input.email.trim().toLowerCase();
  const [existing] = await db.select().from(schema.users).where(and(eq(schema.users.companyId, company.id), eq(schema.users.role, 'customer'), eq(schema.users.email, email)));
  if (existing) {
    if (existing.blocked || existing.profile.blockedFromBooking) throw new BookingError('blocked', 'This customer cannot book online. Please call us.');
    const patch: Partial<User> = {};
    if (!existing.phone && input.phone) patch.phone = input.phone;
    if (!existing.address && input.address?.line1) patch.address = input.address;
    if (Object.keys(patch).length) await db.update(schema.users).set(patch).where(eq(schema.users.id, existing.id));
    return { user: { ...existing, ...patch }, created: false };
  }
  const [user] = await db.insert(schema.users).values({
    companyId: company.id, role: 'customer', email, firstName: input.firstName.trim(), lastName: input.lastName.trim(), phone: input.phone.trim(),
    address: input.address, profile: { smsOptIn: true, emailOptIn: true },
  }).returning();
  await logActivity(company.id, actor, 'Created customer', 'customer', user.id, { email });
  return { user, created: true };
}

export interface NewBooking {
  customer: CustomerInput | { id: number };
  selection: Selection;
  date: string;
  windowId: string;
  access?: string;
  customerNote?: string;
  privateNote?: string;
  providerNote?: string;
  paymentMethod?: 'card' | 'cash';
  provider?: 'auto' | 'none' | number; // undefined = follow the company's assign setting
  priceAdjustCents?: number;
  timeAdjustMin?: number;
  adjustNote?: string;
  flags?: BookingFlags;
  status?: 'scheduled' | 'draft' | 'pending_payment';
  idempotencyKey?: string;
  couponCode?: string;
  giftCardCode?: string;
  referralCode?: string;
  sessionKey?: string; // booking form session, closes the abandoned-form lead
  source: Booking['source'];
}

export async function createBooking(company: Company, input: NewBooking, actor: User | null, opts: { adminOverride?: boolean } = {}) {
  const db = await getDb();
  const settings = withDefaults(company.settings);

  if (input.idempotencyKey) {
    const [dupe] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.companyId, company.id), eq(schema.bookings.idempotencyKey, input.idempotencyKey)));
    if (dupe) return { booking: dupe, created: false, customerCreated: false };
  }

  const q = priceQuote(company.config, input.selection); // throws QuoteError for bad input
  const window = company.config.schedule.windows.find((w) => w.id === input.windowId);
  if (!window || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new BookingError('invalid_slot', 'Pick a date and arrival time.');
  const isDraft = input.status === 'draft';
  const waitlist = !!input.flags?.waitlist;
  if (!isDraft && !waitlist && !(await isBookable(company, input.date, input.windowId, { admin: opts.adminOverride })))
    throw new BookingError('slot_taken', 'That time was just taken. Please pick another.');

  let customer: User, customerCreated = false;
  if ('id' in input.customer) {
    const [c] = await db.select().from(schema.users).where(and(eq(schema.users.id, input.customer.id), eq(schema.users.companyId, company.id)));
    if (!c) throw new BookingError('invalid_customer', 'Customer not found.');
    customer = c;
  } else {
    const r = await upsertCustomer(company, input.customer, actor);
    customer = r.user; customerCreated = r.created;
  }
  const address = ('id' in input.customer ? customer.address : input.customer.address) ?? { line1: '', city: '', postalCode: input.selection.postalCode };

  // Discounts: a coupon (or the referral welcome discount for a new customer), and the weekday discount.
  let coupon: Pick<Coupon, 'type' | 'amount' | 'code' | 'recurringToo'> & { id?: number } | null = null;
  if (input.couponCode?.trim()) {
    try { coupon = await checkCoupon(company, input.couponCode, { date: input.date, customer: customerCreated ? null : customer }); }
    catch (e) { if (e instanceof DiscountError) throw new BookingError('invalid_coupon', e.message); throw e; }
  }
  if (input.referralCode && customerCreated && settings.marketing.referralsEnabled) {
    const referrer = await customerByReferral(company.id, input.referralCode);
    if (referrer && referrer.id !== customer.id) {
      customer = { ...customer, profile: { ...customer.profile, referredBy: referrer.id } };
      await db.update(schema.users).set({ profile: customer.profile }).where(eq(schema.users.id, customer.id));
      if (!coupon && settings.marketing.refereeDiscount > 0) coupon = { code: 'REFERRAL', type: 'flat', amount: Math.round(settings.marketing.refereeDiscount * 100), recurringToo: false };
    }
  }
  const vctx = await visitCtx(company, customer.id, input.selection.postalCode || address.postalCode);
  const discountsFor = (date: string, visitCents: number, first: boolean) => {
    const p = priceVisit(company, vctx, date, visitCents, (base) => (coupon && (first || coupon.recurringToo) ? couponOff(coupon, base) : 0));
    return { cents: p.cents, flags: { ...p.flags, ...(p.couponCents ? { couponCode: coupon!.code, couponCents: p.couponCents } : {}) } };
  };

  // Provider: chosen, automatic, or left in the Unassigned folder.
  let provider: User | null = null;
  const job = { date: input.date, windowId: input.windowId, serviceId: input.selection.serviceId, postalCode: input.selection.postalCode, frequencyId: input.selection.frequencyId, locationId: vctx.locationId };
  if (typeof input.provider === 'number') {
    provider = (await providersOf(company.id)).find((p) => p.id === input.provider) ?? null;
  } else if (!isDraft && !waitlist && (input.provider === 'auto' || (input.provider === undefined && settings.scheduling.assign === 'auto'))) {
    provider = await pickProvider(company, job);
  }

  const priceAdjust = input.priceAdjustCents ?? 0;
  const timeAdjust = input.timeAdjustMin ?? 0;
  const freq = company.config.frequencies.find((f) => f.id === input.selection.frequencyId)!;
  const weeks = isDraft ? 0 : intervalWeeks(freq.id, freq.label);
  const status = input.status ?? 'scheduled';

  const base = {
    companyId: company.id, customerId: customer.id, providerId: provider?.id ?? null, locationId: vctx.locationId, status, windowId: input.windowId,
    selection: input.selection, quote: q, priceAdjustCents: priceAdjust, timeAdjustMin: timeAdjust, adjustNote: input.adjustNote ?? '',
    address, access: input.access ?? 'home', customerNote: input.customerNote ?? '', privateNote: input.privateNote ?? '', providerNote: input.providerNote ?? '',
    paymentMethod: input.paymentMethod ?? (settings.general.acceptCard && company.onlinePayments ? 'card' : 'cash'), source: input.source,
  } as const;
  const baseFlags: BookingFlags = { ...(input.flags ?? {}), ...(input.giftCardCode ? { giftCardCode: input.giftCardCode.trim().toUpperCase() } : {}) };

  const first = await db.transaction(async (tx) => {
    let seriesId: number | null = null;
    if (weeks > 0) {
      const [s] = await tx.insert(schema.recurringSeries).values({ companyId: company.id, customerId: customer.id, providerId: provider?.id ?? null, frequencyId: freq.id, intervalWeeks: weeks, windowId: input.windowId }).returning();
      seriesId = s.id;
    }
    const d0 = discountsFor(input.date, q.totalCents, true);
    const total = Math.max(0, d0.cents + priceAdjust);
    const [b] = await tx.insert(schema.bookings).values({
      ...base, flags: { ...baseFlags, ...d0.flags }, seriesId, reference: makeReference(company), date: input.date, durationMin: q.minutes, totalCents: total,
      providerPayCents: providerPay(company, provider, total, q.totalCents, q.minutes + timeAdjust), idempotencyKey: input.idempotencyKey ?? null,
    }).returning();
    if (seriesId && q.recurring) {
      const visits = Math.max(0, Math.floor(settings.scheduling.recurringWeeksAhead / weeks));
      for (let i = 1; i <= visits; i++) {
        const date = addDays(input.date, i * 7 * weeks);
        const d = discountsFor(date, q.recurring.totalCents, false);
        const t = Math.max(0, d.cents + priceAdjust);
        await tx.insert(schema.bookings).values({
          ...base, flags: { ...(input.flags ?? {}), ...d.flags }, seriesId, reference: makeReference(company), date, durationMin: q.minutes,
          totalCents: t, providerPayCents: providerPay(company, provider, t, q.recurring.totalCents, q.minutes + timeAdjust),
          source: { ...input.source, channel: 'recurring' },
        });
      }
    }
    return b;
  });

  if (coupon?.id && !isDraft) await useCoupon(coupon.id);
  if (!isDraft) await markBooked(company, input.sessionKey, customer.email, first.id);
  await logActivity(company.id, actor, isDraft ? 'Saved draft' : 'Created booking', 'booking', first.id, { reference: first.reference, date: first.date, total: moneyFor(company.config)(first.totalCents), recurring: weeks > 0 });

  if (!isDraft && status === 'scheduled') await afterCreateNotifications(company, first, customer, customerCreated);
  if (!isDraft) await syncBookingCalendars(company, first.id);
  return { booking: first, created: true, customerCreated };
}

export async function afterCreateNotifications(company: Company, b: Booking, customer: User, customerCreated: boolean) {
  if (customerCreated && !customer.passwordHash && !b.flags.noCustomerEmails) {
    const vars = { ...bookingVars(company, b, customer, null), set_password_link: await inviteLink(company, customer) };
    await notify(company, 'customer_welcome', { email: customer.email }, vars, b.id);
  }
  await notifyBooking(company, b, { customer: 'customer_booking_confirmed', provider: b.providerId ? 'provider_new_job' : undefined, admin: 'admin_new_booking' });
  if (!b.providerId) await announceUnassigned(company, b);
}

/** Turn a draft or accepted quote into a real booking, creating the recurring series when the frequency repeats. */
export async function promoteDraft(company: Company, id: number, actor: User | null) {
  const db = await getDb();
  const b = await getBooking(company.id, id);
  if (b.status !== 'draft') return b;
  const settings = withDefaults(company.settings);
  const freq = company.config.frequencies.find((f) => f.id === b.selection.frequencyId);
  const weeks = intervalWeeks(b.selection.frequencyId, freq?.label);
  const vctx = await visitCtx(company, b.customerId, b.selection.postalCode || b.address.postalCode);
  await db.transaction(async (tx) => {
    let seriesId: number | null = null;
    if (weeks > 0) {
      const [sr] = await tx.insert(schema.recurringSeries).values({ companyId: company.id, customerId: b.customerId, providerId: b.providerId, frequencyId: b.selection.frequencyId, intervalWeeks: weeks, windowId: b.windowId }).returning();
      seriesId = sr.id;
    }
    await tx.update(schema.bookings).set({ status: 'scheduled', seriesId, locationId: vctx.locationId, updatedAt: new Date() }).where(eq(schema.bookings.id, b.id));
    const q = b.quote;
    if (seriesId && q.recurring) {
      const providers = b.providerId ? await providersOf(company.id) : [];
      const provider = providers.find((p) => p.id === b.providerId) ?? null;
      for (let i = 1; i <= Math.floor(settings.scheduling.recurringWeeksAhead / weeks); i++) {
        const date = addDays(b.date, i * 7 * weeks);
        const pv = priceVisit(company, vctx, date, q.recurring.totalCents);
        const t = Math.max(0, pv.cents + b.priceAdjustCents);
        await tx.insert(schema.bookings).values({
          companyId: company.id, reference: makeReference(company), customerId: b.customerId, providerId: b.providerId, seriesId, locationId: vctx.locationId, status: 'scheduled', date, windowId: b.windowId,
          durationMin: b.durationMin, selection: b.selection, quote: q, priceAdjustCents: b.priceAdjustCents, timeAdjustMin: b.timeAdjustMin, adjustNote: b.adjustNote, totalCents: t,
          providerPayCents: providerPay(company, provider, t, q.recurring.totalCents, b.durationMin + b.timeAdjustMin), address: b.address, access: b.access, customerNote: b.customerNote,
          privateNote: b.privateNote, providerNote: b.providerNote, paymentMethod: b.paymentMethod, stripePaymentMethod: b.stripePaymentMethod, flags: pv.flags, source: { ...b.source, channel: 'recurring' },
        });
      }
    }
  });
  const after = await getBooking(company.id, id);
  await logActivity(company.id, actor, 'Confirmed draft', 'booking', id, { reference: b.reference, recurring: weeks > 0 });
  const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  await afterCreateNotifications(company, after, customer, !customer.passwordHash);
  await syncBookingCalendars(company, after.id);
  return after;
}

/** Tell admins, and every provider who could take it, that a job is waiting in Unassigned. */
export async function announceUnassigned(company: Company, b: Booking) {
  const settings = withDefaults(company.settings);
  const db = await getDb();
  const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  const vars = bookingVars(company, b, customer, null);
  await notifyAdmins(company, 'admin_unassigned', vars, b.id);
  if (!settings.scheduling.providersSeeUnassigned || b.flags.noProviderEmails) return;
  const job = { date: b.date, windowId: b.windowId, serviceId: b.selection.serviceId, postalCode: b.selection.postalCode, frequencyId: b.selection.frequencyId, locationId: b.locationId };
  const all = await activeBookings(company.id, b.date, b.date);
  for (const p of await providersOf(company.id)) {
    if (p.profile.canGrabUnassigned === false || providerBlocker(company, p, job, all)) continue;
    await notify(company, 'provider_unassigned_job', { email: p.email, phone: p.phone, userId: p.id }, { ...vars, provider_first_name: p.firstName }, b.id);
  }
}

async function getBooking(companyId: number, id: number) {
  const db = await getDb();
  const [b] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.id, id), eq(schema.bookings.companyId, companyId)));
  if (!b) throw new BookingError('not_found', 'Booking not found.');
  return b;
}

/** Later visits in the same recurring series, from this booking on. */
async function futureSiblings(b: Booking) {
  if (!b.seriesId) return [b];
  const db = await getDb();
  return db.select().from(schema.bookings).where(and(eq(schema.bookings.seriesId, b.seriesId), gte(schema.bookings.date, b.date), eq(schema.bookings.status, 'scheduled'))).orderBy(asc(schema.bookings.date));
}

export interface BookingChanges {
  date?: string; windowId?: string; providerId?: number | null; selection?: Selection;
  priceAdjustCents?: number; timeAdjustMin?: number; adjustNote?: string;
  customerNote?: string; privateNote?: string; providerNote?: string; access?: string; address?: Address;
  paymentMethod?: 'card' | 'cash'; flags?: BookingFlags;
}

export async function updateBooking(company: Company, id: number, changes: BookingChanges, actor: User, opts: { scope?: 'this' | 'future'; adminOverride?: boolean; quiet?: boolean } = {}) {
  const db = await getDb();
  const b = await getBooking(company.id, id);
  if (b.status === 'cancelled' || b.status === 'completed') throw new BookingError('locked', 'Completed or cancelled bookings cannot be changed.');
  const moving = (changes.date && changes.date !== b.date) || (changes.windowId && changes.windowId !== b.windowId);
  if (moving && !(await isBookable(company, changes.date ?? b.date, changes.windowId ?? b.windowId, { admin: opts.adminOverride })))
    throw new BookingError('slot_taken', 'That time is full. Pick another.');

  const targets = opts.scope === 'future' ? await futureSiblings(b) : [b];
  const providers = await providersOf(company.id);
  const dayShift = changes.date ? (Date.parse(changes.date) - Date.parse(b.date)) / 86400_000 : 0;
  const changed: string[] = Object.keys(changes);

  for (const t of targets) {
    const selection = changes.selection ?? t.selection;
    const q = changes.selection ? priceQuote(company.config, selection) : t.quote;
    const isFirst = t.source.channel !== 'recurring';
    const visitTotal = isFirst || !q.recurring ? q.totalCents : q.recurring.totalCents;
    const vctx = await visitCtx(company, t.customerId, selection.postalCode || (changes.address ?? t.address).postalCode);
    const priceAdjust = changes.priceAdjustCents ?? t.priceAdjustCents;
    const timeAdjust = changes.timeAdjustMin ?? t.timeAdjustMin;
    const providerId = changes.providerId !== undefined ? changes.providerId : t.providerId;
    const provider = providers.find((p) => p.id === providerId) ?? null;
    const newDate = t.id === b.id ? (changes.date ?? t.date) : addDays(t.date, dayShift);
    const pv = priceVisit(company, vctx, newDate, visitTotal, () => t.flags.couponCents ?? 0);
    const total = Math.max(0, pv.cents + priceAdjust + (t.flags.tipCents ?? 0));
    const flagsNext = { ...t.flags, ...(changes.flags ?? {}), ...pv.flags, couponCents: pv.couponCents || undefined };
    await db.update(schema.bookings).set({
      date: newDate, locationId: vctx.locationId,
      windowId: changes.windowId ?? t.windowId, providerId, selection, quote: q, durationMin: q.minutes,
      priceAdjustCents: priceAdjust, timeAdjustMin: timeAdjust, adjustNote: changes.adjustNote ?? t.adjustNote,
      totalCents: total, providerPayCents: providerPay(company, provider, total, visitTotal, q.minutes + timeAdjust),
      customerNote: changes.customerNote ?? t.customerNote, privateNote: changes.privateNote ?? t.privateNote, providerNote: changes.providerNote ?? t.providerNote,
      access: changes.access ?? t.access, address: changes.address ?? t.address, paymentMethod: changes.paymentMethod ?? t.paymentMethod,
      flags: flagsNext, updatedAt: new Date(),
    }).where(eq(schema.bookings.id, t.id));
  }
  if (b.seriesId && opts.scope === 'future' && (changes.providerId !== undefined || changes.windowId))
    await db.update(schema.recurringSeries).set({ ...(changes.providerId !== undefined ? { providerId: changes.providerId } : {}), ...(changes.windowId ? { windowId: changes.windowId } : {}) }).where(eq(schema.recurringSeries.id, b.seriesId));

  const after = await getBooking(company.id, id);
  for (const t of targets) await syncBookingCalendars(company, t.id);
  await logActivity(company.id, actor, 'Updated booking', 'booking', id, { reference: b.reference, fields: changed, scope: opts.scope ?? 'this', count: targets.length });

  if (!opts.quiet) {
    const providerChanged = changes.providerId !== undefined && changes.providerId !== b.providerId;
    const onlyInternal = changed.every((k) => ['privateNote', 'flags'].includes(k));
    if (!onlyInternal) {
      const bigChange = changed.some((k) => !['providerId', 'privateNote', 'providerNote', 'flags'].includes(k));
      if (bigChange) await notifyBooking(company, after, { customer: 'customer_booking_modified', provider: providerChanged ? undefined : 'provider_job_modified' }, { actor_name: actor.firstName });
      if (actor.role !== 'owner' && actor.role !== 'staff') await notifyBooking(company, after, { admin: 'admin_booking_modified' }, { actor_name: actor.firstName });
      if (providerChanged) {
        if (b.providerId) await notifyBooking(company, b, { provider: 'provider_job_cancelled' });
        if (after.providerId) await notifyBooking(company, after, { provider: 'provider_new_job' });
        else await announceUnassigned(company, after);
      }
    }
  }
  return after;
}

/** Fee that applies if this booking is cancelled now, under the company's policy. */
export function cancellationFee(company: Company, b: Booking): number {
  const p = withDefaults(company.settings).cancellation;
  if (!p.feeEnabled || b.flags.noCancellationFee) return 0;
  const w = company.config.schedule.windows.find((x) => x.id === b.windowId);
  const now = companyNow(company.config.company.timezone);
  const days = (Date.parse(b.date) - Date.parse(now.date)) / 86400_000;
  const minutesUntil = days * 1440 + toMin(w?.start ?? '08:00') - now.minutes;
  if (minutesUntil > p.feeHoursBefore * 60) return 0;
  return p.feeType === 'percent' ? Math.round((b.totalCents * p.feeAmount) / 100) : Math.round(p.feeAmount * 100);
}

export async function cancelBooking(company: Company, id: number, actor: User, opts: { reason: string; fee?: 'policy' | 'none'; scope?: 'this' | 'future' }) {
  const db = await getDb();
  const b = await getBooking(company.id, id);
  if (b.status === 'cancelled') return b;
  const targets = opts.scope === 'future' ? await futureSiblings(b) : [b];
  for (const t of targets) {
    const fee = t.id === b.id && opts.fee !== 'none' ? cancellationFee(company, t) : 0;
    await releaseHold(company, t);
    await db.update(schema.bookings).set({
      status: 'cancelled', cancelReason: opts.reason, cancelFeeCents: fee, cancelledAt: new Date(), updatedAt: new Date(),
      paymentStatus: fee > 0 ? 'unpaid' : 'void',
    }).where(eq(schema.bookings.id, t.id));
  }
  if (opts.scope === 'future' && b.seriesId) await db.update(schema.recurringSeries).set({ active: false }).where(eq(schema.recurringSeries.id, b.seriesId));
  const after = await getBooking(company.id, id);
  for (const t of targets) await syncBookingCalendars(company, t.id);
  await logActivity(company.id, actor, 'Cancelled booking', 'booking', id, { reference: b.reference, reason: opts.reason, count: targets.length, fee: moneyFor(company.config)(after.cancelFeeCents) });
  await notifyBooking(company, after, { customer: 'customer_booking_cancelled', provider: after.providerId ? 'provider_job_cancelled' : undefined, admin: 'admin_booking_cancelled' }, { actor_name: actor.firstName, cancel_reason: opts.reason });
  const [cust] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  if (cust) await leadFromCustomer(company, cust, 'cancelled', { bookingId: b.id, note: `Cancelled ${b.date}: ${opts.reason}` });
  return after;
}

export async function startJob(company: Company, id: number, actor: User) {
  const db = await getDb();
  await db.update(schema.bookings).set({ startedAt: new Date(), updatedAt: new Date() }).where(and(eq(schema.bookings.id, id), eq(schema.bookings.companyId, company.id)));
  await logActivity(company.id, actor, 'Started job', 'booking', id);
}

export async function completeBooking(company: Company, id: number, actor: User | null) {
  const db = await getDb();
  const b = await getBooking(company.id, id);
  if (b.status !== 'scheduled') return b;
  await db.update(schema.bookings).set({ status: 'completed', completedAt: new Date(), startedAt: b.startedAt ?? null, updatedAt: new Date() }).where(eq(schema.bookings.id, id));
  const after = await getBooking(company.id, id);
  await logActivity(company.id, actor, 'Completed job', 'booking', id, { reference: b.reference });
  await syncBookingCalendars(company, id);
  const settings = withDefaults(company.settings);
  if (settings.customer.askForRating) await notifyBooking(company, after, { customer: 'customer_rate_us' });
  const [cust] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  if (cust) {
    await rewardReferrer(company, cust, b.id);
    const freq = company.config.frequencies.find((f) => f.id === b.selection.frequencyId);
    const hasFuture = (await db.select({ id: schema.bookings.id }).from(schema.bookings).where(and(eq(schema.bookings.customerId, cust.id), eq(schema.bookings.status, 'scheduled'))).limit(1)).length > 0;
    if (!b.seriesId && intervalWeeks(b.selection.frequencyId, freq?.label) === 0 && !hasFuture) await leadFromCustomer(company, cust, 'one_time', { bookingId: b.id, note: `One-time clean done ${b.date}. Offer a recurring plan.` });
  }
  if (settings.payment.autoChargeAfterJob && !after.flags.alertBeforeCharge && (after.providerId || settings.payment.chargeUnassigned))
    await chargeBooking(company, after, null);
  return after;
}

/** Restore a cancelled booking (customer changed their mind). */
export async function resumeBooking(company: Company, id: number, actor: User) {
  const db = await getDb();
  const b = await getBooking(company.id, id);
  if (b.status !== 'cancelled') return b;
  await db.update(schema.bookings).set({ status: 'scheduled', cancelReason: null, cancelFeeCents: 0, cancelledAt: null, paymentStatus: 'unpaid', updatedAt: new Date() }).where(eq(schema.bookings.id, id));
  await logActivity(company.id, actor, 'Resumed booking', 'booking', id, { reference: b.reference });
  const after = await getBooking(company.id, id);
  await syncBookingCalendars(company, id);
  await notifyBooking(company, after, { customer: 'customer_booking_confirmed', provider: after.providerId ? 'provider_new_job' : undefined });
  return after;
}

/** Keep each recurring series filled `recurringWeeksAhead` weeks into the future. */
export async function topUpRecurring(company: Company) {
  const db = await getDb();
  const settings = withDefaults(company.settings);
  const now = companyNow(company.config.company.timezone);
  const horizon = addDays(now.date, settings.scheduling.recurringWeeksAhead * 7);
  const series = await db.select().from(schema.recurringSeries).where(and(eq(schema.recurringSeries.companyId, company.id), eq(schema.recurringSeries.active, true)));
  let added = 0;
  for (const s of series) {
    const [last] = await db.select().from(schema.bookings).where(eq(schema.bookings.seriesId, s.id)).orderBy(desc(schema.bookings.date)).limit(1);
    if (!last) continue;
    const vctx = await visitCtx(company, s.customerId, last.selection.postalCode || last.address.postalCode);
    let date = addDays(last.date, s.intervalWeeks * 7);
    while (date <= horizon) {
      const q = last.quote;
      const pv = priceVisit(company, vctx, date, q.recurring?.totalCents ?? q.totalCents);
      const total = Math.max(0, pv.cents + last.priceAdjustCents);
      const provider = s.providerId ? (await providersOf(company.id)).find((p) => p.id === s.providerId) ?? null : null;
      await db.insert(schema.bookings).values({
        companyId: company.id, reference: makeReference(company), customerId: s.customerId, providerId: s.providerId, seriesId: s.id, locationId: vctx.locationId, status: 'scheduled',
        date, windowId: s.windowId, durationMin: last.durationMin, selection: last.selection, quote: q, priceAdjustCents: last.priceAdjustCents,
        timeAdjustMin: last.timeAdjustMin, adjustNote: last.adjustNote, totalCents: total, providerPayCents: providerPay(company, provider, total, q.recurring?.totalCents ?? q.totalCents, last.durationMin),
        address: last.address, access: last.access, customerNote: last.customerNote, privateNote: last.privateNote, providerNote: last.providerNote,
        paymentMethod: last.paymentMethod, stripePaymentMethod: last.stripePaymentMethod, flags: pv.flags, source: { channel: 'recurring' },
      });
      added++;
      date = addDays(date, s.intervalWeeks * 7);
    }
  }
  return added;
}

/** Everything that happens on a timer. Call /api/cron every 15 minutes. */
export async function runCron(company: Company) {
  const db = await getDb();
  const settings = withDefaults(company.settings);
  const now = companyNow(company.config.company.timezone);
  const tomorrow = addDays(now.date, 1);
  const out = { completed: 0, reminders: 0, holds: 0, alerts: 0, recurring: 0, leads: 0, rateReminders: 0, winBack: 0, memberships: 0, calendar: 0 };

  // 1. Jobs whose day is over move to Job History.
  const past = await db.select().from(schema.bookings).where(and(eq(schema.bookings.companyId, company.id), eq(schema.bookings.status, 'scheduled'), lt(schema.bookings.date, now.date)));
  for (const b of past) { await completeBooking(company, b.id, null); out.completed++; }

  // 2. Day-before reminders to customers and providers.
  const tmr = await db.select().from(schema.bookings).where(and(eq(schema.bookings.companyId, company.id), eq(schema.bookings.status, 'scheduled'), eq(schema.bookings.date, tomorrow)));
  for (const b of tmr) {
    if (b.flags.remindedAt || now.minutes < 9 * 60) continue; // send from 9 AM the day before
    await notifyBooking(company, b, { customer: 'customer_reminder', provider: b.providerId ? 'provider_reminder' : undefined });
    await db.update(schema.bookings).set({ flags: { ...b.flags, remindedAt: new Date().toISOString() } }).where(eq(schema.bookings.id, b.id));
    out.reminders++;
  }

  // 3. Card holds before the job, and alerts for jobs that still have no provider.
  const soon = await db.select().from(schema.bookings).where(and(eq(schema.bookings.companyId, company.id), eq(schema.bookings.status, 'scheduled'), inArray(schema.bookings.date, [now.date, tomorrow, addDays(now.date, 2)])));
  for (const b of soon) {
    const w = company.config.schedule.windows.find((x) => x.id === b.windowId);
    const minutesUntil = ((Date.parse(b.date) - Date.parse(now.date)) / 86400_000) * 1440 + toMin(w?.start ?? '08:00') - now.minutes;
    const hold = settings.payment.holdHoursBefore;
    if (hold > 0 && minutesUntil <= hold * 60 && b.paymentMethod === 'card' && b.paymentStatus === 'unpaid' && b.stripePaymentMethod) {
      if ((await holdBooking(company, b)).ok) out.holds++;
    }
    if (!b.providerId && minutesUntil <= 12 * 60 && minutesUntil > 0 && !b.flags.adminReminder) {
      await notifyBooking(company, b, { admin: 'admin_unassigned_soon' });
      await db.update(schema.bookings).set({ flags: { ...b.flags, adminReminder: 'sent' } }).where(eq(schema.bookings.id, b.id));
      out.alerts++;
    }
  }

  // 4. Keep recurring schedules filled.
  out.recurring = await topUpRecurring(company);
  out.leads = await runLeadFollowUps(company);

  // 5. Growth: second rating ask, win-back messages, membership billing.
  const { runRateReminders } = await import('./reviews');
  const { runWinBack } = await import('./winback');
  const { runMembershipBilling } = await import('./memberships');
  const step = async (name: string, fn: () => Promise<number>) => { try { return await fn(); } catch (e) { console.error(`cron ${name}`, e); return 0; } };
  out.rateReminders = await step('rate', () => runRateReminders(company));
  out.winBack = await step('winback', () => runWinBack(company));
  out.memberships = await step('memberships', () => runMembershipBilling(company));

  // 6. Google Calendar: catch up anything missed, refresh providers' busy times.
  const { syncAllCalendars, refreshBusy } = await import('./gcal');
  out.calendar = await step('calendar', async () => { const r = await syncAllCalendars(company); await refreshBusy(company, true); return r.created + r.updated + r.deleted; });
  return out;
}

export async function unassignedCount(companyId: number) {
  const db = await getDb();
  const now = new Date().toISOString().slice(0, 10);
  const rows = await db.select({ id: schema.bookings.id }).from(schema.bookings).where(and(eq(schema.bookings.companyId, companyId), eq(schema.bookings.status, 'scheduled'), isNull(schema.bookings.providerId), gte(schema.bookings.date, addDays(now, -1))));
  return rows.length;
}

export { QuoteError };
