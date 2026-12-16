'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { InvoiceItem, LeadKind, WeeklyHours } from '@/db/schema';
import { requireAdmin, randomToken } from '@/lib/auth';
import { createLead, addLeadNote } from '@/lib/leads';
import { logActivity } from '@/lib/log';
import { normalizeCode, giftCode } from '@/lib/discounts';
import { notify } from '@/lib/notify';
import { moneyFor } from '@/lib/format';
import { withDefaults } from '@/lib/settings';
import { invoiceLink } from '@/lib/sign';
import { inviteLink } from '@/lib/bookings';

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const go = (path: string, msg: string, error = false): never => {
  revalidatePath('/admin', 'layout');
  redirect(`${path}${path.includes('?') ? '&' : '?'}${error ? 'error' : 'msg'}=${encodeURIComponent(msg)}`);
};

// ---------- Leads ----------

export async function addLeadAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const kind = (str(fd, 'kind') || 'manual') as LeadKind;
  if (!str(fd, 'firstName')) go(`/admin/leads?kind=${kind}`, 'Add at least a first name.', true);
  const lead = await createLead(company, { kind, firstName: str(fd, 'firstName'), lastName: str(fd, 'lastName'), email: str(fd, 'email'), phone: str(fd, 'phone'), note: str(fd, 'note') || undefined }, user);
  go(`/admin/leads/${lead.id}`, 'Lead added.');
}

export async function leadStepAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const db = await getDb();
  const [lead] = await db.select().from(schema.leads).where(and(eq(schema.leads.id, Number(fd.get('id'))), eq(schema.leads.companyId, company.id)));
  if (!lead) redirect('/admin/leads');
  const outcome = str(fd, 'outcome') as 'open' | 'won' | 'lost' | '';
  const next = str(fd, 'nextActionAt');
  const step = str(fd, 'step') || lead.stage;
  const text = [str(fd, 'result') && `${str(fd, 'result')}.`, str(fd, 'note')].filter(Boolean).join(' ') || (outcome && outcome !== 'open' ? `Marked ${outcome}.` : 'Step done.');
  await addLeadNote(company, lead, user, { text, step }, {
    stage: str(fd, 'moveTo') || step, ...(outcome ? { status: outcome } : {}), nextActionAt: next ? new Date(next) : null,
  });
  go(`/admin/leads/${lead.id}`, 'Saved.');
}

export async function leadToProviderAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const db = await getDb();
  const [lead] = await db.select().from(schema.leads).where(and(eq(schema.leads.id, Number(fd.get('id'))), eq(schema.leads.companyId, company.id)));
  if (!lead || !lead.email) go(`/admin/leads/${fd.get('id')}`, 'The applicant needs an email first.', true);
  const [exists] = await db.select().from(schema.users).where(and(eq(schema.users.companyId, company.id), eq(schema.users.role, 'provider'), eq(schema.users.email, lead!.email)));
  if (exists) go(`/admin/providers/${exists.id}`, 'Already a provider.');
  const s = withDefaults(company.settings);
  const [p] = await db.insert(schema.users).values({
    companyId: company.id, role: 'provider', email: lead!.email, firstName: lead!.firstName, lastName: lead!.lastName, phone: lead!.phone,
    profile: { payType: s.provider.defaultPayType, payRate: s.provider.defaultPayRate, category: 'contractor', canGrabUnassigned: true, hours: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), d === 0 ? null : { start: '08:00', end: '17:00' }])) as WeeklyHours },
  }).returning();
  await addLeadNote(company, lead!, user, { text: 'Hired: created provider account.' }, { status: 'won' });
  await notify(company, 'provider_welcome', { email: p.email }, { company_name: company.name, provider_first_name: p.firstName, set_password_link: await inviteLink(company, p) });
  await logActivity(company.id, user, 'Hired applicant', 'provider', p.id);
  go(`/admin/providers/${p.id}`, 'Provider created and invite sent.');
}

// ---------- Coupons ----------

export async function couponAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const db = await getDb();
  const op = str(fd, 'op');
  if (op === 'toggle') {
    const id = Number(fd.get('id'));
    await db.update(schema.coupons).set({ active: sql`not ${schema.coupons.active}` }).where(and(eq(schema.coupons.id, id), eq(schema.coupons.companyId, company.id)));
    go('/admin/marketing', 'Updated.');
  }
  const code = normalizeCode(str(fd, 'code'));
  const amount = Number(fd.get('amount'));
  const type = str(fd, 'type') === 'percent' ? 'percent' : 'flat';
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) go('/admin/marketing', 'Codes are 3 to 30 letters or numbers.', true);
  if (!(amount > 0) || (type === 'percent' && amount > 100)) go('/admin/marketing', 'Enter a valid amount.', true);
  const [dupe] = await db.select().from(schema.coupons).where(and(eq(schema.coupons.companyId, company.id), eq(schema.coupons.code, code)));
  if (dupe) go('/admin/marketing', 'That code already exists.', true);
  await db.insert(schema.coupons).values({
    companyId: company.id, code, type, amount: Math.round(amount * 100), maxUses: fd.get('maxUses') ? Number(fd.get('maxUses')) : null,
    oncePerCustomer: !!fd.get('oncePerCustomer'), newCustomersOnly: !!fd.get('newCustomersOnly'), recurringToo: !!fd.get('recurringToo'),
    validFrom: str(fd, 'validFrom') || null, validTo: str(fd, 'validTo') || null,
  });
  await logActivity(company.id, user, 'Created coupon', 'coupon', null, { code });
  go('/admin/marketing', `Coupon ${code} created.`);
}

// ---------- Gift cards ----------

export async function giftCardAdminAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const db = await getDb();
  const op = str(fd, 'op');
  const fmt = moneyFor(company.config);
  const back = '/admin/marketing?tab=gift';
  if (op === 'create') {
    const cents = Math.round(Number(fd.get('amount')) * 100);
    if (!(cents > 0)) go(back, 'Enter an amount.', true);
    const [g] = await db.insert(schema.giftCards).values({ companyId: company.id, code: giftCode(), initialCents: cents, balanceCents: cents, purchaserName: str(fd, 'purchaserName') || company.name, purchaserEmail: str(fd, 'purchaserEmail'), recipientName: str(fd, 'recipientName'), recipientEmail: str(fd, 'recipientEmail').toLowerCase(), message: str(fd, 'message'), paid: true }).returning();
    if (g.recipientEmail) await notify(company, 'customer_gift_card', { email: g.recipientEmail }, { company_name: company.name, purchaser_name: g.purchaserName, recipient_name: g.recipientName, gift_amount: fmt(cents), gift_message: g.message, gift_code: g.code, book_link: `${(process.env.APP_URL || '').replace(/\/$/, '')}/book/${company.key}` });
    await logActivity(company.id, user, 'Issued gift card', 'gift_card', g.id, { amount: fmt(cents) });
    go(back, `Gift card ${g.code} created${g.recipientEmail ? ' and emailed' : ''}.`);
  }
  const id = Number(fd.get('id'));
  const [g] = await db.select().from(schema.giftCards).where(and(eq(schema.giftCards.id, id), eq(schema.giftCards.companyId, company.id)));
  if (!g) go(back, 'Not found.', true);
  if (op === 'paid') {
    await db.update(schema.giftCards).set({ paid: true }).where(eq(schema.giftCards.id, id));
    if (g!.recipientEmail) await notify(company, 'customer_gift_card', { email: g!.recipientEmail }, { company_name: company.name, purchaser_name: g!.purchaserName, recipient_name: g!.recipientName, gift_amount: fmt(g!.initialCents), gift_message: g!.message, gift_code: g!.code, book_link: `${(process.env.APP_URL || '').replace(/\/$/, '')}/book/${company.key}` });
  }
  if (op === 'toggle') await db.update(schema.giftCards).set({ active: !g!.active }).where(eq(schema.giftCards.id, id));
  if (op === 'balance') await db.update(schema.giftCards).set({ balanceCents: Math.max(0, Math.round(Number(fd.get('balance')) * 100)) }).where(eq(schema.giftCards.id, id));
  await logActivity(company.id, user, `Gift card ${op}`, 'gift_card', id);
  go(back, 'Updated.');
}

// ---------- Campaigns ----------

export async function campaignAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const db = await getDb();
  const segment = str(fd, 'segment');
  const subject = str(fd, 'subject'), message = str(fd, 'message');
  const back = '/admin/marketing?tab=campaigns';
  if (!message) go(back, 'Write a message.', true);
  const u = schema.users, b = schema.bookings;
  const customers = await db.select().from(u).where(and(eq(u.companyId, company.id), eq(u.role, 'customer'), eq(u.active, true), eq(u.blocked, false)));
  const ids = customers.map((c) => c.id);
  const stats = ids.length ? await db.select({ id: b.customerId, upcoming: sql<number>`count(*) filter (where ${b.status} = 'scheduled')`, done: sql<number>`count(*) filter (where ${b.status} = 'completed')`, recurring: sql<number>`count(*) filter (where ${b.seriesId} is not null and ${b.status} = 'scheduled')`, last: sql<string | null>`max(${b.date}) filter (where ${b.status} = 'completed')` }).from(b).where(inArray(b.customerId, ids)).groupBy(b.customerId) : [];
  const by = new Map(stats.map((x) => [x.id, x]));
  const cutoff = new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10);
  const pick = customers.filter((c) => {
    if (c.profile.emailOptIn === false || (c.profile.tags ?? []).includes('no-marketing')) return false;
    const st = by.get(c.id);
    if (segment === 'recurring') return Number(st?.recurring ?? 0) > 0;
    if (segment === 'one_time') return Number(st?.done ?? 0) > 0 && !Number(st?.recurring ?? 0) && !Number(st?.upcoming ?? 0);
    if (segment === 'lapsed') return !!st?.last && st.last < cutoff && !Number(st?.upcoming ?? 0);
    if (segment === 'never') return !st || (!Number(st.done) && !Number(st.upcoming));
    return true;
  });
  const sms = !!fd.get('sms');
  for (const c of pick) {
    const fill = (t: string) => t.replace(/\{\{first_name\}\}/g, c.firstName || 'there').replace(/\{\{company_name\}\}/g, company.name).replace(/\{\{book_link\}\}/g, `${(process.env.APP_URL || '').replace(/\/$/, '')}/book/${company.key}`);
    await notify(company, 'lead_follow_up', { email: c.email, phone: sms ? c.phone : undefined, smsOptIn: c.profile.smsOptIn }, { subject: fill(subject || `News from ${company.name}`), message: fill(message) });
  }
  await logActivity(company.id, user, 'Sent campaign', 'campaign', null, { segment, recipients: pick.length, subject });
  go(back, `Sent to ${pick.length} customer${pick.length === 1 ? '' : 's'}.`);
}

// ---------- Invoices ----------

export async function createInvoiceAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const db = await getDb();
  const customerId = Number(fd.get('customerId'));
  const [c] = await db.select().from(schema.users).where(and(eq(schema.users.id, customerId), eq(schema.users.companyId, company.id)));
  if (!c) go('/admin/invoices/new', 'Pick a customer.', true);
  let items: InvoiceItem[] = [];
  try { items = (JSON.parse(str(fd, 'items')) as InvoiceItem[]).filter((i) => i.label && Number.isFinite(Number(i.cents))).map((i) => ({ label: String(i.label), cents: Math.round(Number(i.cents) * 100), bookingId: i.bookingId ? Number(i.bookingId) : undefined })); } catch { /* bad json */ }
  for (const id of fd.getAll('bookingIds').map(Number)) {
    const [bk] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.id, id), eq(schema.bookings.customerId, customerId)));
    if (bk) items.push({ label: `Cleaning ${bk.date} (#${bk.reference})`, cents: bk.status === 'cancelled' ? bk.cancelFeeCents : bk.totalCents, bookingId: bk.id });
  }
  if (!items.length) go(`/admin/invoices/new?customer=${customerId}`, 'Add at least one line or booking.', true);
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(schema.invoices).where(eq(schema.invoices.companyId, company.id));
  const number = `INV-${String(Number(n) + 1001)}`;
  const [inv] = await db.insert(schema.invoices).values({ companyId: company.id, customerId, number, token: randomToken(18), items, totalCents: items.reduce((a, i) => a + i.cents, 0), dueDate: str(fd, 'dueDate') || null, note: str(fd, 'note') }).returning();
  await logActivity(company.id, user, 'Created invoice', 'invoice', inv.id, { number });
  if (fd.get('send')) await sendInvoice(company.id, inv.id);
  go(`/admin/invoices/${inv.id}`, fd.get('send') ? 'Invoice created and sent.' : 'Invoice created.');
}

async function sendInvoice(companyId: number, id: number) {
  const db = await getDb();
  const [inv] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, id));
  const [company] = await db.select().from(schema.companies).where(eq(schema.companies.id, companyId));
  const [c] = await db.select().from(schema.users).where(eq(schema.users.id, inv.customerId));
  await notify(company, 'customer_invoice', { email: c.email }, {
    company_name: company.name, customer_first_name: c.firstName, invoice_number: inv.number, invoice_total: moneyFor(company.config)(inv.totalCents),
    invoice_due: inv.dueDate ? `, due ${inv.dueDate}` : '', invoice_link: invoiceLink(company.key, inv.number, inv.token),
  });
  if (inv.status === 'draft') await db.update(schema.invoices).set({ status: 'sent' }).where(eq(schema.invoices.id, id));
}

export async function invoiceOpAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const db = await getDb();
  const id = Number(fd.get('id'));
  const [inv] = await db.select().from(schema.invoices).where(and(eq(schema.invoices.id, id), eq(schema.invoices.companyId, company.id)));
  if (!inv) redirect('/admin/invoices');
  const op = str(fd, 'op');
  if (op === 'send') await sendInvoice(company.id, id);
  if (op === 'paid') {
    await db.update(schema.invoices).set({ status: 'paid', paidAt: new Date() }).where(eq(schema.invoices.id, id));
    const ids = inv.items.map((i) => i.bookingId).filter((x): x is number => !!x);
    if (ids.length) await db.update(schema.bookings).set({ paymentStatus: 'cash_paid' }).where(and(inArray(schema.bookings.id, ids), inArray(schema.bookings.paymentStatus, ['unpaid', 'declined', 'held'])));
  }
  if (op === 'void') await db.update(schema.invoices).set({ status: 'void' }).where(eq(schema.invoices.id, id));
  await logActivity(company.id, user, `Invoice ${op}`, 'invoice', id, { number: inv.number });
  go(`/admin/invoices/${id}`, { send: 'Invoice emailed.', paid: 'Marked paid.', void: 'Invoice voided.' }[op] ?? 'Saved.');
}
