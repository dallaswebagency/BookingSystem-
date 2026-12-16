import 'server-only';
import { and, desc, eq, inArray, lte } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Company, Membership, MembershipPayment, User } from '@/db/schema';
import { withDefaults } from './settings';
import { addDays, moneyFor } from './format';
import { notify, notifyAdmins } from './notify';
import { logActivity } from './log';
import { ensureStripeCustomer, stripeFor } from './payments';
import { companyNow } from '@engine/availability.ts';
import { fullName } from './auth';

// Memberships: customers pay a monthly fee and get a discount on every clean (plus whatever perks the company lists).
// Billing runs from the daily cron: the saved card is charged on the billing date; 3 failed tries cancels the plan.

export const addMonth = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
};

export function plansOf(company: Company) {
  return withDefaults(company.settings).memberships.plans;
}

export async function activeMembership(companyId: number, customerId: number): Promise<Membership | null> {
  const db = await getDb();
  const [m] = await db.select().from(schema.memberships)
    .where(and(eq(schema.memberships.companyId, companyId), eq(schema.memberships.customerId, customerId), inArray(schema.memberships.status, ['active', 'past_due'])))
    .orderBy(desc(schema.memberships.startedAt)).limit(1);
  return m ?? null;
}

/** Discount in basis points that a customer's membership gives on each visit (past-due still counts for a grace period). */
export async function memberDiscountBps(companyId: number, customerId: number) {
  return (await activeMembership(companyId, customerId))?.discountBps ?? 0;
}

async function chargeCard(company: Company, m: Membership, customer: User): Promise<MembershipPayment> {
  const at = new Date().toISOString();
  const stripe = stripeFor(company);
  if (!stripe || !m.stripePaymentMethod) return { at, cents: m.priceCents, ok: false, error: 'No card on file' };
  try {
    const sc = await ensureStripeCustomer(company, stripe, customer);
    const pi = await stripe.paymentIntents.create({
      amount: m.priceCents, currency: company.config.company.currency.toLowerCase(), customer: sc, payment_method: m.stripePaymentMethod,
      off_session: true, confirm: true, description: `${company.config.company.name} ${m.planName} membership`, metadata: { membership: String(m.id) },
    }, { idempotencyKey: `membership-${m.id}-${m.nextBillingDate}-${m.failures}` });
    if (pi.status !== 'succeeded') throw new Error(`Payment ${pi.status}`);
    return { at, cents: m.priceCents, ok: true, stripeId: pi.id };
  } catch (e) { return { at, cents: m.priceCents, ok: false, error: (e as Error).message }; }
}

export async function joinMembership(company: Company, customer: User, planId: string, opts: { billing: 'card' | 'manual'; paymentMethod?: string | null; actor: User | null }) {
  const plan = plansOf(company).find((p) => p.id === planId);
  if (!plan) throw new Error('That plan is not available.');
  const db = await getDb();
  const existing = await activeMembership(company.id, customer.id);
  if (existing) await cancelMembership(company, existing.id, opts.actor, 'Switched plan', true);
  const today = companyNow(company.config.company.timezone).date;
  const [m] = await db.insert(schema.memberships).values({
    companyId: company.id, customerId: customer.id, planId: plan.id, planName: plan.name, priceCents: Math.round(plan.monthly * 100),
    discountBps: Math.round(plan.discountPct * 100), billing: opts.billing, stripePaymentMethod: opts.paymentMethod ?? null, status: 'pending', nextBillingDate: today,
  }).returning();
  let result = m;
  if (opts.billing === 'card') {
    const pay = await chargeCard(company, m, customer);
    const [u] = await db.update(schema.memberships).set(pay.ok
      ? { status: 'active', payments: [pay], nextBillingDate: addMonth(today) }
      : { status: 'cancelled', payments: [pay], cancelledAt: new Date() }).where(eq(schema.memberships.id, m.id)).returning();
    result = u;
    if (!pay.ok) throw new Error(`The card was not charged: ${pay.error}`);
  } else {
    const [u] = await db.update(schema.memberships).set({ status: 'active', nextBillingDate: addMonth(today), payments: [{ at: new Date().toISOString(), cents: m.priceCents, ok: true, manual: true }] }).where(eq(schema.memberships.id, m.id)).returning();
    result = u;
  }
  await logActivity(company.id, opts.actor, 'Started membership', 'customer', customer.id, { plan: plan.name, price: moneyFor(company.config)(m.priceCents) });
  await (await import('./visit')).repriceUpcoming(company, customer.id);
  const vars = { company_name: company.config.company.name, customer_first_name: customer.firstName, customer_name: fullName(customer), plan_name: plan.name, plan_price: moneyFor(company.config)(m.priceCents), plan_discount: `${plan.discountPct}%`, portal_link: `${(process.env.APP_URL || '').replace(/\/$/, '')}/portal/${company.key}` };
  await notify(company, 'customer_membership_started', { email: customer.email, userId: customer.id }, vars);
  await notifyAdmins(company, 'admin_membership_started', vars);
  return result;
}

export async function cancelMembership(company: Company, id: number, actor: User | null, reason = 'Cancelled', quiet = false) {
  const db = await getDb();
  const [m] = await db.update(schema.memberships).set({ status: 'cancelled', cancelledAt: new Date() }).where(and(eq(schema.memberships.id, id), eq(schema.memberships.companyId, company.id))).returning();
  if (m && !quiet) await logActivity(company.id, actor, 'Cancelled membership', 'customer', m.customerId, { plan: m.planName, reason });
  if (m && !quiet) await (await import('./visit')).repriceUpcoming(company, m.customerId);
  return m;
}

/** Daily: bill memberships whose date has come. */
export async function runMembershipBilling(company: Company) {
  const db = await getDb();
  const today = companyNow(company.config.company.timezone).date;
  const due = await db.select().from(schema.memberships).where(and(eq(schema.memberships.companyId, company.id), inArray(schema.memberships.status, ['active', 'past_due']), lte(schema.memberships.nextBillingDate, today)));
  let billed = 0;
  for (const m of due) {
    const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, m.customerId));
    if (!customer) continue;
    const fmt = moneyFor(company.config);
    const vars = { company_name: company.config.company.name, customer_first_name: customer.firstName, customer_name: fullName(customer), plan_name: m.planName, plan_price: fmt(m.priceCents), portal_link: `${(process.env.APP_URL || '').replace(/\/$/, '')}/portal/${company.key}` };
    if (m.billing === 'manual') {
      // Office collects by cash or invoice; just move the date on and remind them.
      await db.update(schema.memberships).set({ nextBillingDate: addMonth(m.nextBillingDate ?? today), payments: [...m.payments, { at: new Date().toISOString(), cents: m.priceCents, ok: true, manual: true }] }).where(eq(schema.memberships.id, m.id));
      await notifyAdmins(company, 'admin_membership_manual', vars);
      billed++;
      continue;
    }
    const pay = await chargeCard(company, m, customer);
    if (pay.ok) {
      await db.update(schema.memberships).set({ status: 'active', failures: 0, nextBillingDate: addMonth(m.nextBillingDate ?? today), payments: [...m.payments, pay] }).where(eq(schema.memberships.id, m.id));
      await notify(company, 'customer_membership_receipt', { email: customer.email, userId: customer.id }, vars);
      billed++;
    } else {
      const failures = m.failures + 1;
      const cancel = failures >= 3;
      await db.update(schema.memberships).set({ status: cancel ? 'cancelled' : 'past_due', failures, cancelledAt: cancel ? new Date() : null, nextBillingDate: cancel ? m.nextBillingDate : addDays(today, 3), payments: [...m.payments, pay] }).where(eq(schema.memberships.id, m.id));
      if (cancel) await (await import('./visit')).repriceUpcoming(company, m.customerId);
      await notify(company, 'customer_membership_failed', { email: customer.email, phone: customer.phone, smsOptIn: customer.profile.smsOptIn, userId: customer.id }, { ...vars, error: pay.error ?? '' });
      await notifyAdmins(company, 'admin_membership_failed', { ...vars, error: pay.error ?? '', status: cancel ? 'cancelled after 3 tries' : `will retry in 3 days (try ${failures} of 3)` });
    }
  }
  return billed;
}

export async function membershipStats(companyId: number) {
  const db = await getDb();
  const rows = await db.select().from(schema.memberships).where(eq(schema.memberships.companyId, companyId));
  const live = rows.filter((m) => m.status === 'active' || m.status === 'past_due');
  return { members: live.length, mrrCents: live.reduce((a, m) => a + m.priceCents, 0), pastDue: rows.filter((m) => m.status === 'past_due').length, rows };
}
