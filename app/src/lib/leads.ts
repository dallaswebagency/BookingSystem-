import 'server-only';
import { and, eq, inArray, isNull, lt, or } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Company, Lead, LeadKind, LeadNote, User } from '@/db/schema';
import { withDefaults } from './settings';
import { fullName } from './auth';
import { logActivity } from './log';

// Leads: people who are close to buying (or to leaving). Each kind has its own funnel of steps
// (Settings > Leads). The office works down the list: call, text, mark the step done, move on.

export const LEAD_KINDS: { kind: LeadKind; label: string; hint: string }[] = [
  { kind: 'abandoned', label: 'Abandoned booking forms', hint: 'Started the booking form, left before booking. The hottest leads you have.' },
  { kind: 'cancelled', label: 'Cancelled bookings', hint: 'Customers who cancelled. Try to save or reschedule them.' },
  { kind: 'poor_rating', label: 'Poor ratings', hint: '3 stars or lower. Call, fix it, and keep the customer.' },
  { kind: 'one_time', label: 'One-time to recurring', hint: 'Finished a one-time clean. Offer a recurring plan.' },
  { kind: 'lapsed', label: 'Lapsed customers', hint: 'Have not booked in a while. Win-back messages went out; give them a call too.' },
  { kind: 'photo_quote', label: 'Photo quotes', hint: 'Sent photos of their home for a price. Check the estimate and reply fast.' },
  { kind: 'contact', label: 'Contact form', hint: 'Questions and quote requests from your website.' },
  { kind: 'manual', label: 'Added by office', hint: 'Leads you added yourself.' },
];

const appUrl = () => (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');

export async function createLead(company: Company, input: { kind: LeadKind; firstName?: string; lastName?: string; email?: string; phone?: string; customerId?: number | null; bookingId?: number | null; data?: Record<string, unknown>; note?: string }, actor: User | null) {
  const db = await getDb();
  // One open lead per person per kind: a second cancellation adds a note instead of a second row.
  if (input.customerId) {
    const [open] = await db.select().from(schema.leads).where(and(eq(schema.leads.companyId, company.id), eq(schema.leads.kind, input.kind), eq(schema.leads.customerId, input.customerId), eq(schema.leads.status, 'open')));
    if (open) {
      const notes = [...open.notes, { at: new Date().toISOString(), by: actor ? fullName(actor) : 'System', text: input.note ?? 'Came back into this list.' }];
      await db.update(schema.leads).set({ notes, bookingId: input.bookingId ?? open.bookingId, data: { ...open.data, ...(input.data ?? {}) }, updatedAt: new Date() }).where(eq(schema.leads.id, open.id));
      return open;
    }
  }
  const [lead] = await db.insert(schema.leads).values({
    companyId: company.id, kind: input.kind, firstName: input.firstName ?? '', lastName: input.lastName ?? '', email: (input.email ?? '').toLowerCase(), phone: input.phone ?? '',
    customerId: input.customerId ?? null, bookingId: input.bookingId ?? null, data: input.data ?? {}, stage: firstStep(company, input.kind),
    notes: input.note ? [{ at: new Date().toISOString(), by: actor ? fullName(actor) : 'System', text: input.note }] : [],
  }).returning();
  await logActivity(company.id, actor, 'Added lead', 'lead', lead.id, { kind: input.kind });
  return lead;
}

export function stepsFor(company: Company, kind: LeadKind) {
  return withDefaults(company.settings).leads.steps[kind] ?? ['Call', 'Follow-up'];
}
const firstStep = (company: Company, kind: LeadKind) => stepsFor(company, kind)[0] ?? 'new';

export async function leadFromCustomer(company: Company, customer: User, kind: LeadKind, extra: { bookingId?: number; note?: string; data?: Record<string, unknown> } = {}, actor: User | null = null) {
  return createLead(company, { kind, firstName: customer.firstName, lastName: customer.lastName, email: customer.email, phone: customer.phone, customerId: customer.id, ...extra }, actor);
}

/**
 * The booking form pings this as the visitor types. Once there's an email or phone we keep one lead per form session,
 * updated with how far they got. When they book, the lead is marked won.
 */
export async function captureAbandoned(company: Company, sessionKey: string, payload: { firstName?: string; lastName?: string; email?: string; phone?: string; step?: string; selection?: unknown; quoteCents?: number; url?: string; date?: string; windowId?: string }) {
  const settings = withDefaults(company.settings);
  if (!settings.leads.captureAbandoned || !sessionKey) return null;
  const email = (payload.email ?? '').trim().toLowerCase();
  const phone = (payload.phone ?? '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && phone.replace(/\D/g, '').length < 7) return null;
  const db = await getDb();
  const [existing] = await db.select().from(schema.leads).where(and(eq(schema.leads.companyId, company.id), eq(schema.leads.sessionKey, sessionKey)));
  const data = { step: payload.step, selection: payload.selection, quoteCents: payload.quoteCents, url: payload.url, date: payload.date, windowId: payload.windowId };
  if (existing) {
    if (existing.status !== 'open') return existing;
    await db.update(schema.leads).set({
      firstName: payload.firstName || existing.firstName, lastName: payload.lastName || existing.lastName, email: email || existing.email, phone: phone || existing.phone,
      data: { ...existing.data, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)) }, updatedAt: new Date(),
    }).where(eq(schema.leads.id, existing.id));
    return existing;
  }
  const [customer] = email ? await db.select().from(schema.users).where(and(eq(schema.users.companyId, company.id), eq(schema.users.role, 'customer'), eq(schema.users.email, email))) : [];
  const [lead] = await db.insert(schema.leads).values({
    companyId: company.id, kind: 'abandoned', sessionKey, firstName: payload.firstName ?? '', lastName: payload.lastName ?? '', email, phone,
    customerId: customer?.id ?? null, data, stage: firstStep(company, 'abandoned'),
  }).onConflictDoNothing().returning();
  return lead ?? null;
}

/** Booking made: close the abandoned lead for that session (and any open abandoned lead with the same email). */
export async function markBooked(company: Company, sessionKey: string | undefined, email: string, bookingId: number) {
  const db = await getDb();
  const conds = [eq(schema.leads.email, email.toLowerCase())];
  if (sessionKey) conds.push(eq(schema.leads.sessionKey, sessionKey));
  const rows = await db.select().from(schema.leads).where(and(eq(schema.leads.companyId, company.id), inArray(schema.leads.kind, ['abandoned', 'lapsed', 'photo_quote', 'contact']), eq(schema.leads.status, 'open'), or(...conds)));
  for (const l of rows) {
    await db.update(schema.leads).set({ status: 'won', bookingId, notes: [...l.notes, { at: new Date().toISOString(), by: 'System', text: 'Booked.' }], updatedAt: new Date() }).where(eq(schema.leads.id, l.id));
  }
}

export async function addLeadNote(company: Company, lead: Lead, actor: User, note: Omit<LeadNote, 'at' | 'by'>, patch: Partial<Pick<Lead, 'stage' | 'status' | 'nextActionAt'>> = {}) {
  const db = await getDb();
  await db.update(schema.leads).set({ ...patch, notes: [...lead.notes, { ...note, at: new Date().toISOString(), by: fullName(actor) }], updatedAt: new Date() }).where(eq(schema.leads.id, lead.id));
  await logActivity(company.id, actor, 'Updated lead', 'lead', lead.id, { ...patch, note: note.text });
}

/** Automatic follow-ups for abandoned forms: a nudge after N minutes, an offer after N hours. Run from cron. */
export async function runLeadFollowUps(company: Company) {
  const s = withDefaults(company.settings);
  if (!s.leads.captureAbandoned || !s.leads.autoFollowUp) return 0;
  const { notify } = await import('./notify');
  const db = await getDb();
  const now = Date.now();
  const open = await db.select().from(schema.leads).where(and(eq(schema.leads.companyId, company.id), eq(schema.leads.kind, 'abandoned'), eq(schema.leads.status, 'open'), lt(schema.leads.updatedAt, new Date(now - s.leads.followUp1Minutes * 60_000)), or(isNull(schema.leads.nextActionAt), lt(schema.leads.nextActionAt, new Date(now)))));
  let sent = 0;
  for (const l of open) {
    const age = now - l.updatedAt.getTime();
    const vars = { first_name: l.firstName || 'there', company_name: company.name, coupon: s.leads.followUp2Coupon, resume_link: `${appUrl()}/book/${company.key}?resume=${l.sessionKey ?? ''}` };
    const step = !l.followUps.includes('1') ? '1' : !l.followUps.includes('2') && age >= s.leads.followUp2Hours * 3600_000 ? '2' : null;
    if (!step || (step === '2' && !s.leads.followUp2.trim())) continue;
    const text = (step === '1' ? s.leads.followUp1 : s.leads.followUp2).replace(/\{\{(\w+)\}\}/g, (_, k) => (vars as Record<string, string>)[k] ?? '');
    await notify(company, 'lead_follow_up', { email: l.email || undefined, phone: l.phone || undefined }, { ...vars, message: text, subject: step === '1' ? `Finish your ${company.name} booking` : `A little something to finish your booking` });
    await db.update(schema.leads).set({ followUps: [...l.followUps, step], notes: [...l.notes, { at: new Date().toISOString(), by: 'System', text: `Automatic follow-up ${step} sent.` }] }).where(eq(schema.leads.id, l.id));
    sent++;
  }
  return sent;
}
