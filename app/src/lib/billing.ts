import 'server-only';
import Stripe from 'stripe';
import { and, eq, asc } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Company } from '@/db/schema';
import { platformSettings, planById, recordBilling, setBilling, trialDaysLeft } from './platform';
import { sendSystemEmail } from './notify';
import { brandForCompany } from './brand';

// Charging companies for CleanBook: Stripe Checkout for the subscription, the Stripe customer portal for card
// changes, a webhook that keeps the account in step, and a daily pass for trial reminders and unpaid accounts.
// Without PLATFORM_STRIPE_SECRET_KEY, the platform admin records payments by hand instead.

export const platformStripe = () => (process.env.PLATFORM_STRIPE_SECRET_KEY ? new Stripe(process.env.PLATFORM_STRIPE_SECRET_KEY) : null);
const appUrl = () => (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
const addMonth = (d: Date) => { const x = new Date(d); x.setUTCMonth(x.getUTCMonth() + 1); return x; };

async function ownerOf(companyId: number) {
  const db = await getDb();
  const [o] = await db.select().from(schema.users).where(and(eq(schema.users.companyId, companyId), eq(schema.users.role, 'owner'))).orderBy(asc(schema.users.id));
  return o ?? null;
}

async function tell(company: Company, subject: string, body: string, template: string) {
  const owner = await ownerOf(company.id);
  if (!owner) return;
  const b = await brandForCompany(company);
  await sendSystemEmail(owner.email, subject, `Hi ${owner.firstName || 'there'},\n\n${body}\n\nManage your plan: ${appUrl()}/admin/billing`, { companyId: company.id, brandName: b.name, brandColor: b.color, logoUrl: b.logoUrl, template });
}

/** Starts Stripe Checkout for a plan. Returns the page to send the owner to. */
export async function startCheckout(company: Company, planId: string, ownerEmail: string) {
  const stripe = platformStripe();
  if (!stripe) throw Object.assign(new Error('Card payments for plans are not switched on yet. Contact support and we will set up your plan.'), { code: 'no_stripe' });
  const p = await platformSettings();
  const plan = planById(p, planId);
  if (!plan || !plan.active) throw Object.assign(new Error('That plan is not available.'), { code: 'bad_plan' });
  const b = await brandForCompany(company);
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    client_reference_id: String(company.id),
    ...(company.stripeCustomerId ? { customer: company.stripeCustomerId } : { customer_email: ownerEmail }),
    line_items: [{ quantity: 1, price_data: { currency: plan.currency.toLowerCase(), unit_amount: Math.round(plan.price * 100), recurring: { interval: 'month' }, product_data: { name: `${b.name} ${plan.name}` } } }],
    subscription_data: { metadata: { companyId: String(company.id), plan: plan.id } },
    metadata: { companyId: String(company.id), plan: plan.id },
    success_url: `${appUrl()}/admin/billing?msg=${encodeURIComponent(`Thanks! You're on ${plan.name}.`)}`,
    cancel_url: `${appUrl()}/admin/billing`,
  });
  return session.url!;
}

export async function billingPortal(company: Company) {
  const stripe = platformStripe();
  if (!stripe || !company.stripeCustomerId) return null;
  const s = await stripe.billingPortal.sessions.create({ customer: company.stripeCustomerId, return_url: `${appUrl()}/admin/billing` });
  return s.url;
}

async function companyById(id: number) {
  const db = await getDb();
  const [c] = await db.select().from(schema.companies).where(eq(schema.companies.id, id));
  return c ?? null;
}
async function companyByCustomer(customer: string | null | undefined) {
  if (!customer) return null;
  const db = await getDb();
  const [c] = await db.select().from(schema.companies).where(eq(schema.companies.stripeCustomerId, customer));
  return c ?? null;
}

/** Puts a company back to work after it pays, if the billing check had paused it. */
async function unpauseIfBilling(c: Company) {
  if (c.status === 'suspended' && c.billingFlags.autoSuspended === '1') {
    await setBilling(c.id, { status: 'active', suspendedReason: null, suspendedAt: null, billingFlags: { ...c.billingFlags, autoSuspended: '' } });
  }
}

/** Marks a plan as paid for a month. Used by the webhook and by the platform admin for manual payments. */
export async function markPaid(c: Company, opts: { planId?: string; amountCents?: number; currency?: string; stripeId?: string; manual?: boolean; periodEnd?: Date }) {
  const p = await platformSettings();
  const plan = planById(p, opts.planId ?? c.plan) ?? planById(p, 'starter');
  const end = opts.periodEnd ?? addMonth(c.currentPeriodEnd && c.currentPeriodEnd > new Date() ? c.currentPeriodEnd : new Date());
  await setBilling(c.id, { plan: plan?.id ?? c.plan, billingStatus: 'active', currentPeriodEnd: end, pastDueSince: null, billingFlags: { ...c.billingFlags, failedNotice: '', trialEndNotice: '', trialSoonNotice: '' } });
  await recordBilling(c.id, { kind: opts.manual ? 'manual' : 'payment', amountCents: opts.amountCents ?? Math.round((plan?.price ?? 0) * 100), currency: opts.currency ?? plan?.currency, plan: plan?.id, description: opts.manual ? 'Payment recorded by platform admin' : 'Card payment', stripeId: opts.stripeId });
  await unpauseIfBilling({ ...c, status: c.status });
}

export async function handleStripeEvent(event: Stripe.Event) {
  const o = event.data.object as unknown as Record<string, unknown>;
  switch (event.type) {
    case 'checkout.session.completed': {
      const s = o as unknown as Stripe.Checkout.Session;
      const c = await companyById(Number(s.client_reference_id || s.metadata?.companyId));
      if (!c) return;
      const plan = s.metadata?.plan ?? c.plan;
      await setBilling(c.id, { plan, stripeCustomerId: typeof s.customer === 'string' ? s.customer : c.stripeCustomerId, stripeSubscriptionId: typeof s.subscription === 'string' ? s.subscription : c.stripeSubscriptionId, billingStatus: 'active' });
      await recordBilling(c.id, { kind: 'plan_change', plan, description: `Subscribed to ${plan}` });
      await unpauseIfBilling(c);
      return;
    }
    case 'invoice.paid': {
      const inv = o as unknown as Stripe.Invoice;
      const c = await companyByCustomer(typeof inv.customer === 'string' ? inv.customer : inv.customer?.id);
      if (!c || !inv.amount_paid) return;
      const line = inv.lines?.data?.[0];
      const end = line?.period?.end ? new Date(line.period.end * 1000) : undefined;
      await markPaid(c, { amountCents: inv.amount_paid, currency: inv.currency.toUpperCase(), stripeId: inv.id, periodEnd: end });
      return;
    }
    case 'invoice.payment_failed': {
      const inv = o as unknown as Stripe.Invoice;
      const c = await companyByCustomer(typeof inv.customer === 'string' ? inv.customer : inv.customer?.id);
      if (!c) return;
      await setBilling(c.id, { billingStatus: 'past_due', pastDueSince: c.pastDueSince ?? new Date() });
      await recordBilling(c.id, { kind: 'failed', amountCents: inv.amount_due, currency: inv.currency.toUpperCase(), description: 'Card payment failed', stripeId: `${inv.id}-failed-${inv.attempt_count}` });
      if (!c.billingFlags.failedNotice) {
        const p = await platformSettings();
        await tell(c, 'Your payment did not go through', `We couldn't charge your card for your plan. Please update it within ${p.graceDays} days so your booking form keeps running.`, 'platform_payment_failed');
        await setBilling(c.id, { billingFlags: { ...c.billingFlags, failedNotice: new Date().toISOString() } });
      }
      return;
    }
    case 'customer.subscription.updated': {
      const sub = o as unknown as Stripe.Subscription;
      const c = await companyByCustomer(typeof sub.customer === 'string' ? sub.customer : sub.customer.id);
      const plan = sub.metadata?.plan;
      if (c && plan && plan !== c.plan) { await setBilling(c.id, { plan }); await recordBilling(c.id, { kind: 'plan_change', plan, description: `Changed plan to ${plan}` }); }
      return;
    }
    case 'customer.subscription.deleted': {
      const sub = o as unknown as Stripe.Subscription;
      const c = await companyByCustomer(typeof sub.customer === 'string' ? sub.customer : sub.customer.id);
      if (!c) return;
      await setBilling(c.id, { billingStatus: 'cancelled', stripeSubscriptionId: null, pastDueSince: c.pastDueSince ?? new Date() });
      await recordBilling(c.id, { kind: 'cancelled', plan: c.plan, description: 'Subscription cancelled' });
      return;
    }
  }
}

/** Daily: trial reminders, end of trial, unpaid manual plans, and pausing accounts past the grace period. */
export async function runPlatformBilling() {
  const p = await platformSettings();
  const db = await getDb();
  const all = await db.select().from(schema.companies);
  const now = Date.now();
  const graceMs = p.graceDays * 86400_000;
  const out = { reminders: 0, expired: 0, pastDue: 0, suspended: 0 };
  for (const c of all) {
    const flags = { ...c.billingFlags };
    let changed = false;
    if (c.billingStatus === 'trialing' && c.trialEndsAt) {
      const left = trialDaysLeft(c);
      if (left <= 3 && left > 0 && !flags.trialSoonNotice) {
        await tell(c, `Your free trial ends in ${left} day${left === 1 ? '' : 's'}`, 'Pick a plan now so your booking form and team app keep running without a break.', 'platform_trial_soon');
        flags.trialSoonNotice = new Date().toISOString(); changed = true; out.reminders++;
      }
      if (c.trialEndsAt.getTime() <= now) {
        await setBilling(c.id, { billingStatus: 'expired', pastDueSince: c.trialEndsAt });
        if (!flags.trialEndNotice) { await tell(c, 'Your free trial has ended', `Pick a plan within ${p.graceDays} days to keep your account and bookings.`, 'platform_trial_ended'); flags.trialEndNotice = new Date().toISOString(); changed = true; }
        out.expired++;
      }
    }
    // Plans paid by hand: once the paid month runs out, the account is due.
    if (c.billingStatus === 'active' && !c.stripeSubscriptionId && c.currentPeriodEnd && c.currentPeriodEnd.getTime() < now) {
      await setBilling(c.id, { billingStatus: 'past_due', pastDueSince: c.currentPeriodEnd });
      await tell(c, 'Your plan payment is due', `Your paid month has ended. Please pay within ${p.graceDays} days to keep your account running.`, 'platform_due');
      out.pastDue++;
    }
    const [fresh] = await db.select().from(schema.companies).where(eq(schema.companies.id, c.id));
    if (['past_due', 'expired', 'cancelled'].includes(fresh.billingStatus) && fresh.pastDueSince && now - fresh.pastDueSince.getTime() > graceMs && fresh.status === 'active') {
      await setBilling(c.id, { status: 'suspended', suspendedAt: new Date(), suspendedReason: fresh.billingStatus === 'expired' ? 'Trial ended without a plan' : 'Unpaid plan', billingFlags: { ...flags, autoSuspended: '1' } });
      await tell(fresh, 'Your account is paused', 'Your booking form and logins are paused because the plan is not paid. Pick a plan and everything comes back as it was. Nothing has been deleted.', 'platform_paused');
      out.suspended++;
      continue;
    }
    if (changed) await setBilling(c.id, { billingFlags: flags });
  }
  return out;
}
