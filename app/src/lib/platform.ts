import 'server-only';
import { and, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { BillingStatus, Company } from '@/db/schema';

// CleanBook as a paid product: the plans companies subscribe to, their free trial, what each plan allows,
// and the billing state machine. Plans are edited by the platform admin and stored in app_keys.

/** A paid plan. Plans differ by features only: every plan has unlimited cleaners, bookings and locations. */
export interface Plan {
  id: string; name: string; price: number; currency: string; blurb: string; active: boolean;
  sms: boolean; ai: boolean; removeBranding: boolean; calendar: boolean;
}
/** A real client quote shown on the sign-up page. source says where it came from, e.g. "Trustpilot review of Dallas Web Agency". */
export interface Review { quote: string; name: string; role: string; source?: string }
export interface PlatformSettings { plans: Plan[]; trialDays: number; graceDays: number; trialPlan: string; supportEmail: string; reviews: Review[] }

export const DEFAULT_PLATFORM: PlatformSettings = {
  trialDays: 14, graceDays: 7, trialPlan: 'pro', supportEmail: 'dv@dallaswebagency.us',
  // Real quotes as published on cleaningdigital.ca. Replace or add booking-tool reviews in Super admin, Plans.
  reviews: [
    { quote: 'We relied on referrals and struggled to get leads online. Nakul helped turn our website into a source of cleaning inquiries.', name: 'Petter', role: 'Owner, Maid Green Cleaning' },
    { quote: 'They take care of everything and consistently deliver top-quality work.', name: 'Jennifer', role: 'Client', source: 'Trustpilot review of Dallas Web Agency' },
    { quote: 'The level of service and communication is unparalleled.', name: 'Brian Bender', role: 'Client', source: 'Trustpilot review of Dallas Web Agency' },
    { quote: 'Nakul is very talented and helped turn my website from a dud to a stud!!!', name: 'Alanna Ireland', role: 'Client', source: 'Trustpilot review of Dallas Web Agency' },
  ],
  plans: [
    { id: 'starter', name: 'Starter', price: 49, currency: 'USD', blurb: 'Everything you need to take bookings and run your team.', active: true, sms: false, ai: false, removeBranding: false, calendar: true },
    { id: 'pro', name: 'Pro', price: 99, currency: 'USD', blurb: 'Texting and your own branding, for growing companies.', active: true, sms: true, ai: true, removeBranding: true, calendar: true },
  ],
};

let cache: { at: number; value: PlatformSettings } | null = null;
export async function platformSettings(): Promise<PlatformSettings> {
  if (cache && Date.now() - cache.at < 30_000) return cache.value;
  const db = await getDb();
  const [row] = await db.select().from(schema.appKeys).where(eq(schema.appKeys.key, 'platform'));
  let value = DEFAULT_PLATFORM;
  try { if (row?.value?.json) value = { ...DEFAULT_PLATFORM, ...JSON.parse(row.value.json) }; } catch { /* keep defaults */ }
  // Older saved settings had a third "Agency" plan and cleaner/booking/location limits: keep only the plans in use, without limits.
  value = { ...value, plans: value.plans.filter((x) => x.id !== 'agency' || !value.plans.some((y) => y.id === 'pro')).map(({ id, name, price, currency, blurb, active, sms, ai, removeBranding, calendar }) => ({ id, name, price, currency, blurb: blurb === 'Texting, AI quotes and your own branding, for growing companies.' ? 'Texting and your own branding, for growing companies.' : blurb, active, sms, ai: false, removeBranding, calendar })) };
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
const unlimited = (p: PlatformSettings): Plan => ({ ...(p.plans[p.plans.length - 1] ?? DEFAULT_PLATFORM.plans[1]), id: 'comped', name: 'Comped', price: 0, sms: true, ai: true, removeBranding: true, calendar: true });

/** What a plan includes, for the pricing cards on the home page and Billing. */
export function planFeatures(p: Plan, brand: string, isFirst: boolean): string[] {
  return [
    ...(isFirst ? ['Unlimited cleaners and bookings', 'Booking form, calendar and cleaner app', 'Card payments and invoices', 'Reviews, referrals and gift cards'] : ['Everything in Starter']),
    ...(p.sms ? ['Text messages and two-way inbox'] : []),
    ...(p.removeBranding ? [`Remove "Booking by ${brand}"`] : []),
  ];
}

export const trialDaysLeft = (c: Company) => (c.trialEndsAt ? Math.ceil((c.trialEndsAt.getTime() - Date.now()) / 86400_000) : 0);

export async function usage(company: Company) {
  const db = await getDb();
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const [prov] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.users).where(and(eq(schema.users.companyId, company.id), eq(schema.users.role, 'provider'), eq(schema.users.active, true)));
  const [book] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.bookings).where(and(eq(schema.bookings.companyId, company.id), ne(schema.bookings.status, 'draft'), gte(schema.bookings.createdAt, monthStart)));
  const [loc] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.locations).where(and(eq(schema.locations.companyId, company.id), eq(schema.locations.active, true)));
  return { providers: prov.n, bookingsMonth: book.n, locations: loc.n };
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
