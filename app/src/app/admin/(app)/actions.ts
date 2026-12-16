'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireAdmin, startSession, hashPassword } from '@/lib/auth';
import {
  createBooking, updateBooking, cancelBooking, completeBooking, startJob, resumeBooking, inviteLink, promoteDraft,
  BookingError, type BookingChanges, type NewBooking,
} from '@/lib/bookings';
import { chargeBooking, voidBooking } from '@/lib/payments';
import { monthAvailability, providerOptions } from '@/lib/schedule';
import { logActivity } from '@/lib/log';
import { notify, bookingVars } from '@/lib/notify';
import { QuoteError, type Selection } from '@engine/types.ts';
import { fullName } from '@/lib/auth';

type Result = { ok: true; id?: number; message?: string } | { ok: false; error: string };

function fail(e: unknown): Result {
  if (e instanceof BookingError || e instanceof QuoteError) return { ok: false, error: e.message === e.code ? friendly(e.code) : e.message };
  console.error(e);
  return { ok: false, error: 'Something went wrong. Please try again.' };
}
const friendly = (code: string) => ({
  invalid_postal: 'Enter a valid postal or zip code.', area_not_served: 'That postal code is outside your service areas (Settings > Service areas).',
  invalid_service: 'Pick a service.', invalid_frequency: 'That frequency is not offered for this service.', invalid_bedrooms: 'Check the bedrooms.',
  invalid_bathrooms: 'Check the bathrooms.', invalid_home: 'Check the home size and type.', invalid_extra: 'One of the extras is not valid.', invalid_modifier: 'One of the options is not valid.',
}[code] ?? code);

// ---------- Booking form helpers ----------

export async function slotsAction(month: string) {
  const { company } = await requireAdmin();
  const { days } = await monthAvailability(company, month, { admin: true });
  return days.map((d) => ({ date: d.date, available: d.available, reason: d.reason, windows: d.windows.map((w) => ({ id: w.id, start: w.start, end: w.end, spotsLeft: w.spotsLeft })) }));
}

export async function providerOptionsAction(job: { date: string; windowId: string; serviceId: string; postalCode: string; frequencyId: string; excludeBookingId?: number }) {
  const { company } = await requireAdmin();
  const opts = await providerOptions(company, job);
  return opts.map((o) => ({ id: o.provider.id, name: fullName(o.provider), blocker: o.blocker, jobsThatDay: o.jobsThatDay }));
}

export async function customerSearchAction(q: string) {
  const { company } = await requireAdmin();
  const db = await getDb();
  const rows = await db.select().from(schema.users).where(and(eq(schema.users.companyId, company.id), eq(schema.users.role, 'customer')));
  const s = q.trim().toLowerCase();
  return rows.filter((u) => !s || `${u.firstName} ${u.lastName} ${u.email} ${u.phone}`.toLowerCase().includes(s)).slice(0, 8)
    .map((u) => ({ id: u.id, name: fullName(u), email: u.email, phone: u.phone, address: u.address, note: u.profile.privateNote ?? '' }));
}

export interface BookingPayload {
  id?: number; // edit when set
  scope?: 'this' | 'future';
  customerId?: number;
  newCustomer?: { firstName: string; lastName: string; email: string; phone: string };
  address: { line1: string; unit?: string; city: string; postalCode: string };
  selection: Selection;
  date: string; windowId: string;
  provider: 'auto' | 'none' | 'waitlist' | number;
  priceAdjustCents: number; timeAdjustMin: number; adjustNote: string;
  access: string; customerNote: string; privateNote: string; providerNote: string;
  paymentMethod: 'card' | 'cash';
  flags: { noCustomerEmails?: boolean; noProviderEmails?: boolean; noCancellationFee?: boolean; alertBeforeCharge?: boolean };
  saveAs: 'booking' | 'draft';
}

export async function saveBookingAction(p: BookingPayload): Promise<Result> {
  const { company, user } = await requireAdmin();
  try {
    p.selection.postalCode = p.address.postalCode || p.selection.postalCode;
    if (p.id) {
      const changes: BookingChanges = {
        date: p.date, windowId: p.windowId, selection: p.selection, priceAdjustCents: p.priceAdjustCents, timeAdjustMin: p.timeAdjustMin, adjustNote: p.adjustNote,
        access: p.access, customerNote: p.customerNote, privateNote: p.privateNote, providerNote: p.providerNote, address: p.address, paymentMethod: p.paymentMethod,
        flags: { ...p.flags, waitlist: p.provider === 'waitlist' }, providerId: typeof p.provider === 'number' ? p.provider : p.provider === 'none' || p.provider === 'waitlist' ? null : undefined,
      };
      const db = await getDb();
      const [old] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.id, p.id), eq(schema.bookings.companyId, company.id)));
      if (old?.status === 'draft' && p.saveAs === 'booking') {
        await db.update(schema.bookings).set({ status: 'scheduled' }).where(eq(schema.bookings.id, p.id));
        await updateBooking(company, p.id, changes, user, { adminOverride: true, quiet: true });
        await db.update(schema.bookings).set({ status: 'draft' }).where(eq(schema.bookings.id, p.id));
        await promoteDraft(company, p.id, user);
      } else await updateBooking(company, p.id, changes, user, { scope: p.scope, adminOverride: true });
      revalidatePath('/admin', 'layout');
      return { ok: true, id: p.id };
    }
    const input: NewBooking = {
      customer: p.customerId ? { id: p.customerId } : { ...p.newCustomer!, address: p.address },
      selection: p.selection, date: p.date, windowId: p.windowId, access: p.access, customerNote: p.customerNote, privateNote: p.privateNote, providerNote: p.providerNote,
      paymentMethod: p.paymentMethod, provider: p.provider === 'waitlist' ? 'none' : p.provider, priceAdjustCents: p.priceAdjustCents, timeAdjustMin: p.timeAdjustMin, adjustNote: p.adjustNote,
      flags: { ...p.flags, waitlist: p.provider === 'waitlist' }, status: p.saveAs === 'draft' ? 'draft' : 'scheduled', source: { channel: 'admin' },
    };
    if (!p.customerId && (!p.newCustomer?.firstName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.newCustomer.email))) return { ok: false, error: 'Add the customer first name and a valid email.' };
    const { booking } = await createBooking(company, input, user, { adminOverride: true });
    if (p.customerId) {
      const db = await getDb();
      await db.update(schema.bookings).set({ address: p.address }).where(eq(schema.bookings.id, booking.id));
    }
    revalidatePath('/admin', 'layout');
    return { ok: true, id: booking.id };
  } catch (e) { return fail(e); }
}

// ---------- Booking actions ----------

const bookingPath = (id: number) => `/admin/bookings/${id}`;
function back(id: number, msg: string, error = false): never {
  revalidatePath('/admin', 'layout');
  redirect(`${bookingPath(id)}?${error ? 'error' : 'msg'}=${encodeURIComponent(msg)}`);
}

export async function assignAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('id'));
  const v = String(fd.get('providerId') ?? '');
  const scope = (fd.get('scope') as 'this' | 'future') || 'this';
  try { await updateBooking(company, id, { providerId: v ? Number(v) : null }, user, { scope, adminOverride: true }); }
  catch (e) { back(id, (e as Error).message, true); }
  back(id, v ? 'Provider assigned.' : 'Moved to Unassigned.');
}

export async function cancelAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('id'));
  const reason = String(fd.get('reason') ?? '') || 'Cancelled by office';
  await cancelBooking(company, id, user, { reason, fee: fd.get('fee') === 'policy' ? 'policy' : 'none', scope: (fd.get('scope') as 'this' | 'future') || 'this' });
  back(id, 'Booking cancelled.');
}

export async function resumeAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('id'));
  await resumeBooking(company, id, user);
  back(id, 'Booking restored.');
}

export async function completeAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('id'));
  await completeBooking(company, id, user);
  back(id, 'Marked as completed.');
}

export async function startAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('id'));
  await startJob(company, id, user);
  back(id, 'Job started.');
}

async function loadBooking(companyId: number, id: number) {
  const db = await getDb();
  const [b] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.id, id), eq(schema.bookings.companyId, companyId)));
  if (!b) throw new Error('Booking not found');
  return b;
}

export async function chargeAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('id'));
  const r = await chargeBooking(company, await loadBooking(company.id, id), user, { manual: fd.get('manual') === '1' });
  const to = String(fd.get('back') ?? '');
  revalidatePath('/admin', 'layout');
  if (to) redirect(`${to}${to.includes('?') ? '&' : '?'}${r.ok ? 'msg' : 'error'}=${encodeURIComponent(r.message)}`);
  back(id, r.message, !r.ok);
}

export async function voidAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('id'));
  await voidBooking(company, await loadBooking(company.id, id), user);
  const to = String(fd.get('back') ?? '');
  revalidatePath('/admin', 'layout');
  if (to) redirect(to);
  back(id, 'Payment voided. Nothing will be charged.');
}

export async function setCashAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('id'));
  await updateBooking(company, id, { paymentMethod: fd.get('method') === 'card' ? 'card' : 'cash' }, user, { quiet: true, adminOverride: true });
  back(id, 'Payment method updated.');
}

export async function notesAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('id'));
  await updateBooking(company, id, { privateNote: String(fd.get('privateNote') ?? ''), providerNote: String(fd.get('providerNote') ?? '') }, user, { quiet: true, adminOverride: true });
  back(id, 'Notes saved.');
}

export async function resendConfirmationAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('id'));
  const b = await loadBooking(company.id, id);
  const db = await getDb();
  const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  await notify(company, 'customer_booking_confirmed', { email: customer.email }, bookingVars(company, b, customer, null), b.id);
  await logActivity(company.id, user, 'Resent confirmation', 'booking', id);
  back(id, `Confirmation sent to ${customer.email}.`);
}

// ---------- People ----------

export async function impersonateAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('userId'));
  const db = await getDb();
  const [target] = await db.select().from(schema.users).where(and(eq(schema.users.id, id), eq(schema.users.companyId, company.id)));
  if (!target || (target.role !== 'customer' && target.role !== 'provider')) redirect('/admin');
  await startSession(target.role === 'customer' ? 'portal' : 'pro', target.id, user.id);
  await logActivity(company.id, user, `Logged in as ${target.role}`, target.role, target.id);
  redirect(target.role === 'customer' ? `/portal/${company.key}` : `/pro/${company.key}`);
}

export async function sendInviteAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('userId'));
  const db = await getDb();
  const [target] = await db.select().from(schema.users).where(and(eq(schema.users.id, id), eq(schema.users.companyId, company.id)));
  if (!target) redirect('/admin');
  const link = await inviteLink(company, target);
  const key = target.role === 'provider' ? 'provider_welcome' : 'customer_welcome';
  await notify(company, key, { email: target.email }, { company_name: company.name, customer_first_name: target.firstName, provider_first_name: target.firstName, set_password_link: link });
  await logActivity(company.id, user, 'Sent account invite', target.role, target.id);
  const base = target.role === 'provider' ? '/admin/providers' : '/admin/customers';
  redirect(`${base}/${id}?msg=${encodeURIComponent(`Invite sent to ${target.email}.`)}`);
}

export async function setPasswordForAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('userId'));
  const pw = String(fd.get('password') ?? '');
  const db = await getDb();
  const [target] = await db.select().from(schema.users).where(and(eq(schema.users.id, id), eq(schema.users.companyId, company.id)));
  const base = target?.role === 'provider' ? '/admin/providers' : '/admin/customers';
  if (!target || pw.length < 8) redirect(`${base}/${id}?error=${encodeURIComponent('Use at least 8 characters.')}`);
  await db.update(schema.users).set({ passwordHash: await hashPassword(pw) }).where(eq(schema.users.id, id));
  await logActivity(company.id, user, 'Changed password', target.role, id);
  redirect(`${base}/${id}?msg=Password+updated.`);
}

export async function sendCardLinkAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('id'));
  const b = await loadBooking(company.id, id);
  const db = await getDb();
  const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  await notify(company, 'customer_add_card', { email: customer.email, phone: customer.phone }, bookingVars(company, b, customer, null), b.id);
  await db.update(schema.bookings).set({ flags: { ...b.flags, cardLinkSentAt: new Date().toISOString() } }).where(eq(schema.bookings.id, b.id));
  await logActivity(company.id, user, 'Sent add-card link', 'booking', id);
  back(id, `Add-card link sent to ${customer.email}.`);
}

export async function addToLeadsAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('id'));
  const b = await loadBooking(company.id, id);
  const db = await getDb();
  const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  const { leadFromCustomer } = await import('@/lib/leads');
  const lead = await leadFromCustomer(company, customer, 'manual', { bookingId: b.id, note: `Added from booking ${b.reference}` }, user);
  redirect(`/admin/leads/${lead.id}?msg=Added+to+leads.`);
}

export async function bulkChargeAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const ids = fd.getAll('ids').map(Number).filter(Boolean);
  const to = String(fd.get('back') ?? '/admin/charges');
  let ok = 0, failed = 0;
  for (const id of ids) {
    const r = await chargeBooking(company, await loadBooking(company.id, id), user);
    if (r.ok) ok++; else failed++;
  }
  revalidatePath('/admin', 'layout');
  redirect(`${to}&${failed ? 'error' : 'msg'}=${encodeURIComponent(ids.length ? `${ok} charged${failed ? `, ${failed} failed (see Declined)` : ''}.` : 'Tick at least one booking.')}`);
}

export async function sendQuoteAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('id'));
  const b = await loadBooking(company.id, id);
  if (b.status !== 'draft') back(id, 'Only drafts can be sent as a quote.', true);
  const db = await getDb();
  const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  await notify(company, 'customer_quote', { email: customer.email, phone: customer.phone }, bookingVars(company, b, customer, null), b.id);
  await db.update(schema.bookings).set({ flags: { ...b.flags, quoteSentAt: new Date().toISOString() } }).where(eq(schema.bookings.id, id));
  await logActivity(company.id, user, 'Sent quote', 'booking', id);
  back(id, `Quote sent to ${customer.email}. They can book it with one click.`);
}

export async function confirmDraftAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('id'));
  try { await promoteDraft(company, id, user); } catch (e) { back(id, (e as Error).message, true); }
  back(id, 'Booked.');
}
