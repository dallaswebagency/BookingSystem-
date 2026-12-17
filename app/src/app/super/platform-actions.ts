'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { audit, requireSuper, superAppUrl } from '@/lib/super';
import { platformSettings, savePlatformSettings, planById, recordBilling, setBilling, type Plan } from '@/lib/platform';
import { markPaid } from '@/lib/billing';
import { supportReply } from '@/lib/support';
import { matches } from '@/lib/announcements';
import { sendSystemEmail } from '@/lib/notify';
import { brandForCompany } from '@/lib/brand';

const go = (path: string, msg: string, error = false): never => redirect(`${path}${path.includes('?') ? '&' : '?'}${error ? 'error' : 'msg'}=${encodeURIComponent(msg)}`);
const num = (v: FormDataEntryValue | null, d = 0) => (v === null || v === '' || Number.isNaN(Number(v)) ? d : Number(v));
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);

/** Platform-only actions are refused for an agency's own admins. */
async function platformOnly() {
  const sa = await requireSuper();
  if (sa.agencyId) go('/super', 'Only platform admins can do that.', true);
  return sa;
}
/** The company, if this admin may manage it (agency admins only see their agency's companies). */
async function managed(id: number) {
  const sa = await requireSuper();
  const db = await getDb();
  const [c] = await db.select().from(schema.companies).where(eq(schema.companies.id, id));
  if (!c || (sa.agencyId && c.agencyId !== sa.agencyId)) go('/super', 'Company not found.', true);
  return { sa, c };
}

// ---- Plans
export async function savePlansAction(fd: FormData) {
  const sa = await platformOnly();
  const p = await platformSettings();
  const ids = fd.getAll('id').map(String);
  const plans: Plan[] = ids.map((id, i) => ({
    id: slug(id) || `plan-${i + 1}`, name: String(fd.getAll('name')[i] ?? '').trim() || `Plan ${i + 1}`, price: num(fd.getAll('price')[i]), currency: String(fd.getAll('currency')[i] ?? 'USD').toUpperCase().slice(0, 3) || 'USD',
    blurb: String(fd.getAll('blurb')[i] ?? '').trim(), active: fd.getAll('active').map(String).includes(id),
    sms: fd.getAll('sms').map(String).includes(id), ai: false, removeBranding: fd.getAll('removeBranding').map(String).includes(id), calendar: true,
  })).filter((x) => x.name);
  const newId = slug(String(fd.get('newId') ?? ''));
  if (newId && !plans.some((x) => x.id === newId)) plans.push({ id: newId, name: String(fd.get('newName') || newId), price: num(fd.get('newPrice')), currency: plans[0]?.currency ?? 'USD', blurb: '', active: false, sms: false, ai: false, removeBranding: false, calendar: true });
  const trialPlan = plans.some((x) => x.id === String(fd.get('trialPlan'))) ? String(fd.get('trialPlan')) : plans[0]?.id ?? 'pro';
  await savePlatformSettings({ ...p, plans, trialDays: Math.max(0, num(fd.get('trialDays'), p.trialDays)), graceDays: Math.max(0, num(fd.get('graceDays'), p.graceDays)), trialPlan, supportEmail: String(fd.get('supportEmail') ?? p.supportEmail).trim() });
  await audit(sa, 'Changed plans and trial settings');
  revalidatePath('/', 'layout');
  go('/super/plans', 'Saved. Existing subscribers keep paying what Stripe already charges until they change plan.');
}

// ---- Company billing
export async function changePlanAction(fd: FormData) {
  const { sa, c } = await managed(Number(fd.get('id')));
  const p = await platformSettings();
  const plan = planById(p, String(fd.get('plan')));
  if (!plan) go(`/super/companies/${c.id}`, 'Pick a plan.', true);
  const status = c.billingStatus === 'trialing' || c.billingStatus === 'expired' ? 'trialing' : c.billingStatus;
  await setBilling(c.id, { plan: plan!.id, billingStatus: status === 'trialing' ? 'trialing' : status });
  await recordBilling(c.id, { kind: 'plan_change', plan: plan!.id, description: `Plan set to ${plan!.name} by platform admin` });
  await audit(sa, 'Changed plan', c.id, { plan: plan!.id });
  go(`/super/companies/${c.id}`, `Plan set to ${plan!.name}. Use "Record a payment" to mark it paid.`);
}

export async function recordPaymentAction(fd: FormData) {
  const { sa, c } = await managed(Number(fd.get('id')));
  const p = await platformSettings();
  const plan = planById(p, String(fd.get('plan') || c.plan)) ?? planById(p, 'starter');
  const months = Math.min(12, Math.max(1, num(fd.get('months'), 1)));
  let fresh = c;
  for (let i = 0; i < months; i++) {
    await markPaid(fresh, { planId: plan?.id, amountCents: Math.round(num(fd.get('amount'), plan?.price ?? 0) * 100 / months), currency: plan?.currency, manual: true });
    const db = await getDb();
    [fresh] = await db.select().from(schema.companies).where(eq(schema.companies.id, c.id));
  }
  await audit(sa, 'Recorded payment', c.id, { plan: plan?.id, months, amount: num(fd.get('amount')) });
  go(`/super/companies/${c.id}`, `Payment recorded. Paid until ${fresh.currentPeriodEnd?.toLocaleDateString()}.`);
}

export async function extendTrialAction(fd: FormData) {
  const { sa, c } = await managed(Number(fd.get('id')));
  const daysN = Math.min(90, Math.max(1, num(fd.get('days'), 7)));
  const base = c.trialEndsAt && c.trialEndsAt > new Date() ? c.trialEndsAt : new Date();
  await setBilling(c.id, { billingStatus: 'trialing', trialEndsAt: new Date(base.getTime() + daysN * 86400_000), pastDueSince: null, billingFlags: { ...c.billingFlags, trialSoonNotice: '', trialEndNotice: '' } });
  if (c.status === 'suspended' && c.billingFlags.autoSuspended === '1') await setBilling(c.id, { status: 'active', suspendedAt: null, suspendedReason: null, billingFlags: { autoSuspended: '' } });
  await recordBilling(c.id, { kind: 'trial_started', description: `Trial extended by ${daysN} days` });
  await audit(sa, 'Extended trial', c.id, { days: daysN });
  go(`/super/companies/${c.id}`, `Trial extended by ${daysN} days.`);
}

/** Online card payments (the company's own Stripe) are off until switched on here. */
export async function onlinePaymentsAction(fd: FormData) {
  const { sa, c } = await managed(Number(fd.get('id')));
  const on = fd.get('on') === '1';
  const db = await getDb();
  await db.update(schema.companies).set({ onlinePayments: on }).where(eq(schema.companies.id, c.id));
  await audit(sa, on ? 'Turned on online payments' : 'Turned off online payments', c.id);
  revalidatePath(`/super/companies/${c.id}`);
  go(`/super/companies/${c.id}`, on ? 'Online payments are on. The owner can now connect Stripe in Settings > Payments.' : 'Online payments are off. The booking form no longer asks for a card.');
}

export async function compAction(fd: FormData) {
  const { sa, c } = await managed(Number(fd.get('id')));
  const on = fd.get('on') === '1';
  await setBilling(c.id, on ? { billingStatus: 'comped', pastDueSince: null } : { billingStatus: 'trialing', trialEndsAt: new Date(Date.now() + 7 * 86400_000) });
  if (on && c.status === 'suspended' && c.billingFlags.autoSuspended === '1') await setBilling(c.id, { status: 'active', suspendedAt: null, suspendedReason: null });
  await audit(sa, on ? 'Made account free (comped)' : 'Removed free account', c.id);
  go(`/super/companies/${c.id}`, on ? 'This company now uses everything for free.' : 'Free account removed. They have 7 days to pick a plan.');
}

export async function cancelPlanAction(fd: FormData) {
  const { sa, c } = await managed(Number(fd.get('id')));
  await setBilling(c.id, { billingStatus: 'cancelled', pastDueSince: new Date() });
  await recordBilling(c.id, { kind: 'cancelled', plan: c.plan, description: 'Cancelled by platform admin' });
  await audit(sa, 'Cancelled plan', c.id);
  go(`/super/companies/${c.id}`, 'Plan cancelled. The account pauses after the grace period unless they pick a plan.');
}

export async function setAgencyAction(fd: FormData) {
  const sa = await platformOnly();
  const id = Number(fd.get('id'));
  const agencyId = Number(fd.get('agencyId')) || null;
  await setBilling(id, { agencyId });
  await audit(sa, 'Moved company to agency', id, { agencyId });
  go(`/super/companies/${id}`, agencyId ? 'Company now shows the agency brand.' : 'Company now shows the Cleaning Digital brand.');
}

// ---- Announcements
export async function createAnnouncementAction(fd: FormData) {
  const sa = await requireSuper();
  const title = String(fd.get('title') ?? '').trim();
  if (!title) go('/super/announcements', 'Add a title.', true);
  const audience = sa.agencyId ? `agency:${sa.agencyId}` : String(fd.get('audience') || 'all');
  const days = num(fd.get('days'), 0);
  const db = await getDb();
  const [a] = await db.insert(schema.announcements).values({
    title, body: String(fd.get('body') ?? '').trim(), level: (['info', 'success', 'warning'].includes(String(fd.get('level'))) ? fd.get('level') : 'info') as 'info',
    audience, linkUrl: String(fd.get('linkUrl') ?? '').trim(), linkLabel: String(fd.get('linkLabel') ?? '').trim(), createdBy: sa.name || sa.email, agencyId: sa.agencyId ?? null,
    endsAt: days ? new Date(Date.now() + days * 86400_000) : null,
  }).returning();
  let emailed = 0;
  if (fd.get('email') === 'on') {
    const companies = (await db.select().from(schema.companies).where(eq(schema.companies.status, 'active'))).filter((c) => matches(audience, c) && (!sa.agencyId || c.agencyId === sa.agencyId));
    for (const c of companies) {
      const [o] = await db.select().from(schema.users).where(and(eq(schema.users.companyId, c.id), eq(schema.users.role, 'owner')));
      if (!o) continue;
      const b = await brandForCompany(c);
      await sendSystemEmail(o.email, title, `Hi ${o.firstName || 'there'},\n\n${a.body}${a.linkUrl ? `\n\n${a.linkLabel || 'Learn more'}: ${a.linkUrl.startsWith('/') ? superAppUrl() + a.linkUrl : a.linkUrl}` : ''}`, { companyId: c.id, brandName: b.name, brandColor: b.color, logoUrl: b.logoUrl, template: 'announcement' });
      emailed++;
    }
    await db.update(schema.announcements).set({ emailedAt: new Date() }).where(eq(schema.announcements.id, a.id));
  }
  await audit(sa, 'Posted announcement', null, { title, audience, emailed });
  go('/super/announcements', `Posted.${emailed ? ` Emailed to ${emailed} owner${emailed === 1 ? '' : 's'}.` : ''}`);
}

export async function toggleAnnouncementAction(fd: FormData) {
  const sa = await requireSuper();
  const id = Number(fd.get('id'));
  const db = await getDb();
  const [a] = await db.select().from(schema.announcements).where(eq(schema.announcements.id, id));
  if (!a || (sa.agencyId && a.agencyId !== sa.agencyId)) go('/super/announcements', 'Not found.', true);
  await db.update(schema.announcements).set({ active: !a.active }).where(eq(schema.announcements.id, id));
  go('/super/announcements', a.active ? 'Hidden from dashboards.' : 'Showing again.');
}

// ---- Support
export async function supportReplyAction(fd: FormData) {
  const sa = await requireSuper();
  const id = Number(fd.get('id'));
  const db = await getDb();
  const [t] = await db.select().from(schema.supportTickets).where(eq(schema.supportTickets.id, id));
  if (!t) go('/super/support', 'Not found.', true);
  await managed(t.companyId);
  await supportReply(sa, id, String(fd.get('body') ?? '').trim(), fd.get('close') === '1');
  go(`/super/support/${id}`, fd.get('close') === '1' ? 'Closed.' : 'Reply sent.');
}

// ---- Agencies (white label)
export async function saveAgencyAction(fd: FormData) {
  const sa = await platformOnly();
  const id = Number(fd.get('id')) || 0;
  const name = String(fd.get('name') ?? '').trim();
  if (!name) go('/super/agencies', 'Add the agency name.', true);
  const domain = String(fd.get('domain') ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '') || null;
  const values = { name, brandName: String(fd.get('brandName') ?? '').trim() || name, logoUrl: String(fd.get('logoUrl') ?? '').trim(), brandColor: /^#[0-9a-f]{6}$/i.test(String(fd.get('brandColor'))) ? String(fd.get('brandColor')) : '#0f766e', supportEmail: String(fd.get('supportEmail') ?? '').trim(), domain };
  const db = await getDb();
  try {
    if (id) await db.update(schema.agencies).set(values).where(eq(schema.agencies.id, id));
    else await db.insert(schema.agencies).values({ ...values, slug: `${slug(name)}-${Date.now().toString(36).slice(-4)}` });
  } catch { go('/super/agencies', 'That domain is already used by another agency.', true); }
  await audit(sa, id ? 'Updated agency' : 'Created agency', null, { name, domain });
  go('/super/agencies', id ? 'Agency saved.' : 'Agency created. Add its admins under Super admins.');
}

/** Client quotes shown on the sign-up page. One per block: quote, then name, then role, then source (optional). */
export async function saveReviewsAction(fd: FormData) {
  const sa = await platformOnly();
  const p = await platformSettings();
  const reviews = String(fd.get('reviews') ?? '').split(/\n\s*\n/).map((b) => b.split('\n').map((x) => x.trim()).filter(Boolean))
    .filter((l) => l.length >= 2).slice(0, 12).map(([quote, name, role, source]) => ({ quote: quote.replace(/^["\u201c]|["\u201d]$/g, '').slice(0, 300), name: name.slice(0, 80), role: (role ?? '').slice(0, 80), ...(source ? { source: source.slice(0, 80) } : {}) }));
  await savePlatformSettings({ ...p, reviews });
  await audit(sa, `Updated sign-up page reviews (${reviews.length})`);
  revalidatePath('/super/plans');
  go('/super/plans', 'Reviews saved.');
}
