import 'server-only';
import { and, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { BillingStatus, Company } from '@/db/schema';

// CleanBook as a paid product: the plans companies subscribe to, their free trial, what each plan allows,
// and the billing state machine. Plans are edited by the platform admin and stored in app_keys.

export interface Plan {
  id: string; name: string; price: number; currency: string; blurb: string; active: boolean;
  maxProviders: number; // 0 = unlimited
  maxBookingsMonth: number; // 0 = unlimited (soft limit: bookings are never refused, the owner is asked to upgrade)
  maxLocations: number; // 0 = unlimited; 1 = only the main location
  sms: boolean; ai: boolean; removeBranding: boolean; calendar: boolean;
}
export interface PlatformSettings { plans: Plan[]; trialDays: number; graceDays: number; trialPlan: string; supportEmail: string }

export const DEFAULT_PLATFORM: PlatformSettings = {
  trialDays: 14, graceDays: 7, trialPlan: 'pro', supportEmail: 'dv@dallaswebagency.us',
  plans: [
    { id: 'starter', name: 'Starter', price: 49, currency: 'USD', blurb: 'For owner-operators and small teams.', active: true, maxProviders: 3, maxBookingsMonth: 150, maxLocations: 1, sms: false, ai: false, removeBranding: false, calendar: true },
    { id: 'pro', name: 'Pro', price: 99, currency: 'USD', blurb: 'For growing cleaning companies.', active: true, maxProviders: 15, maxBookingsMonth: 0, maxLocations: 3, sms: true, ai: true, removeBranding: true, calendar: true },
    { id: 'agency', name: 'Agency', price: 199, currency: 'USD', blurb: 'Unlimited everything, for multi-location brands.', active: true, maxProviders: 0, maxBookingsMonth: 0, maxLocations: 0, sms: true, ai: true, removeBranding: true, calendar: true },
  ],
};

let cache: { at: number; value: PlatformSettings } | null = null;
export async function platformSettings(): Promise<PlatformSettings> {
  if (cache && Date.now() - cache.at < 30_000) return cache.value;
  const db = await getDb();
  const [row] = await db.select().from(schema.appKeys).where(eq(schema.appKeys.key, 'platform'));
  let value = DEFAULT_PLATFORM;
  try { if (row?.value?.json) value = { ...DEFAULT_PLATFORM, ...JSON.parse(row.value.json) }; } catch { /* keep defaults */ }
  cache = { at: Date.now(), value };
  return value;
}
export async function savePlatformSettings(v: PlatformSettings) {
  const db = await getDb();
  const value = { json: JSON.stringify(v) };
  await db.insert(schema.appKeys).values({ key: 'platform', value }).onConflictDoUpdate({ target: schema.appKeys.key, set: { value } });
  cache = null;
}

export const planById = (p: PlatformSettings, id: string) => p.plans.find((x) => x.id === id);

/** What this company can use right now. During the trial they get the trial plan (Pro by default); comped accounts get everything. */
export async function companyPlan(company: Company): Promise<Plan & { label: string }> {
  const p = await platformSettings();
  if (company.billingStatus === 'comped') return { ...unlimited(p), label: 'Free (comped)' };
  const id = company.billingStatus === 'trialing' ? p.trialPlan : company.plan;
  const plan = planById(p, id) ?? planById(p, p.trialPlan) ?? p.plans[0];
  return { ...plan, label: company.billingStatus === 'trialing' ? `Free trial (${plan.name} features)` : plan.name };
}
const unlimited = (p: PlatformSettings): Plan => ({ ...(p.plans[p.plans.length - 1] ?? DEFAULT_PLATFORM.plans[2]), id: 'comped', name: 'Comped', price: 0, maxProviders: 0, maxBookingsMonth: 0, maxLocations: 0, sms: true, ai: true, removeBranding: true, calendar: true });

export const trialDaysLeft = (c: Company) => (c.trialEndsAt ? Math.ceil((c.trialEndsAt.getTime() - Date.now()) / 86400_000) : 0);

export async function usage(company: Company) {
  const db = await getDb();
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const [prov] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.users).where(and(eq(schema.users.companyId, company.id), eq(schema.users.role, 'provider'), eq(schema.users.active, true)));
  const [book] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.bookings).where(and(eq(schema.bookings.companyId, company.id), ne(schema.bookings.status, 'draft'), gte(schema.bookings.createdAt, monthStart)));
  const [loc] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.locations).where(and(eq(schema.locations.companyId, company.id), eq(schema.locations.active, true)));
  return { providers: prov.n, bookingsMonth: book.n, locations: loc.n };
}

/** Throws a friendly error when adding one more provider would go over the plan. */
export async function assertCanAddProvider(company: Company) {
  const plan = await companyPlan(company);
  if (!plan.maxProviders) return;
  const u = await usage(company);
  if (u.providers >= plan.maxProviders) throw Object.assign(new Error(`Your ${plan.name} plan includes ${plan.maxProviders} active cleaners. Upgrade in Settings > Billing to add more.`), { code: 'plan_limit' });
}

export async function featureOn(company: Company, f: 'sms' | 'ai' | 'removeBranding' | 'calendar') {
  return (await companyPlan(company))[f];
}

/** The trial-or-billing note shown at the top of the dashboard, if any. */
export async function billingBanner(company: Company): Promise<{ tone: 'info' | 'warn' | 'bad'; text: string } | null> {
  const p = await platformSettings();
  const s = company.billingStatus as BillingStatus;
  if (s === 'trialing') {
    const d = trialDaysLeft(company);
    if (d > 3) return { tone: 'info', text: `Free trial: ${d} days left.` };
    if (d > 0) return { tone: 'warn', text: `Your free trial ends in ${d} day${d === 1 ? '' : 's'}. Pick a plan to keep your booking form running.` };
    return { tone: 'bad', text: `Your free trial has ended. Pick a plan within ${p.graceDays} days to keep your account.` };
  }
  if (s === 'past_due') return { tone: 'bad', text: company.stripeSubscriptionId
    ? 'Your last plan payment did not go through. Update your card to avoid a pause.'
    : 'Your plan payment is overdue. Pay now to avoid a pause.' };
  if (s === 'expired' || s === 'cancelled') return { tone: 'bad', text: 'Your plan is not active. Pick a plan to keep your account.' };
  const plan = await companyPlan(company);
  if (plan.maxBookingsMonth) {
    const u = await usage(company);
    if (u.bookingsMonth >= plan.maxBookingsMonth) return { tone: 'warn', text: `You've had ${u.bookingsMonth} bookings this month, over the ${plan.maxBookingsMonth} in your ${plan.name} plan. Bookings still come in. Please upgrade.` };
  }
  return null;
}

export async function recordBilling(companyId: number, e: { kind: typeof schema.billingEvents.$inferInsert['kind']; amountCents?: number; currency?: string; plan?: string; description?: string; stripeId?: string }) {
  const db = await getDb();
  await db.insert(schema.billingEvents).values({ companyId, kind: e.kind, amountCents: e.amountCents ?? 0, currency: e.currency ?? 'USD', plan: e.plan ?? null, description: e.description ?? '', stripeId: e.stripeId ?? null }).onConflictDoNothing();
}

export async function setBilling(companyId: number, patch: Partial<typeof schema.companies.$inferInsert>) {
  const db = await getDb();
  await db.update(schema.companies).set(patch).where(eq(schema.companies.id, companyId));
}

/** Monthly recurring revenue by currency from active paid plans. */
export async function mrr() {
  const p = await platformSettings();
  const db = await getDb();
  const rows = await db.select({ plan: schema.companies.plan }).from(schema.companies).where(inArray(schema.companies.billingStatus, ['active', 'past_due']));
  const out = new Map<string, number>();
  for (const r of rows) { const pl = planById(p, r.plan); if (pl) out.set(pl.currency, (out.get(pl.currency) ?? 0) + pl.price); }
  return out;
}
