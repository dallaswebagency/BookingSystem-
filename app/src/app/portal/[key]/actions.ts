'use server';
import { recordRating } from '@/lib/reviews';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireCustomer } from '@/lib/auth';
import { updateBooking, cancelBooking, BookingError } from '@/lib/bookings';
import { notifyAdmins, bookingVars } from '@/lib/notify';
import { logActivity } from '@/lib/log';
import { leadFromCustomer } from '@/lib/leads';
import { moneyFor } from '@/lib/format';

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();

async function own(key: string, id: number) {
  const ctx = await requireCustomer(key);
  const db = await getDb();
  const [b] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.id, id), eq(schema.bookings.customerId, ctx.user.id)));
  if (!b) redirect(`/portal/${key}`);
  return { ...ctx, b };
}
const back = (key: string, id: number, msg: string, error = false): never => {
  revalidatePath(`/portal/${key}`, 'layout');
  redirect(`/portal/${key}/bookings/${id}?${error ? 'error' : 'msg'}=${encodeURIComponent(msg)}`);
};

export async function rescheduleAction(fd: FormData) {
  const key = str(fd, 'key'), id = Number(fd.get('id'));
  const { company, user, settings, b } = await own(key, id);
  if (!settings.cancellation.customerCanReschedule) back(key, id, 'Please call us to change this booking.', true);
  const date = str(fd, 'date'), windowId = str(fd, 'windowId');
  if (!date || !windowId) back(key, id, 'Pick a new day and arrival time.', true);
  try {
    await updateBooking(company, b.id, { date, windowId }, user, { scope: fd.get('scope') === 'future' ? 'future' : 'this' });
  } catch (e) { back(key, id, e instanceof BookingError ? e.message : 'That time could not be booked.', true); }
  back(key, id, 'Rescheduled. We sent you the new details.');
}

export async function cancelAction(fd: FormData) {
  const key = str(fd, 'key'), id = Number(fd.get('id'));
  const { company, user, settings, b } = await own(key, id);
  if (!settings.cancellation.customerCanCancel) back(key, id, 'Please call us to cancel this booking.', true);
  await cancelBooking(company, b.id, user, { reason: `${str(fd, 'reason') || 'Other'} (by customer)`, fee: 'policy', scope: fd.get('scope') === 'future' ? 'future' : 'this' });
  back(key, id, 'Cancelled.');
}

export async function rateAction(fd: FormData) {
  const key = str(fd, 'key'), id = Number(fd.get('id'));
  const { company, user, settings, b } = await own(key, id);
  const rating = Math.min(5, Math.max(1, Number(fd.get('rating')) || 0));
  if (b.status !== 'completed' || !rating) back(key, id, 'Pick a star rating.', true);
  const r = await recordRating(company, b, user, rating, str(fd, 'comment'), 'portal');
  const copy = r.askGoogle ? '&copy=1' : '';
  revalidatePath(`/portal/${key}`, 'layout');
  redirect(`/portal/${key}/bookings/${id}?msg=${encodeURIComponent('Thanks for rating us!')}${copy}`);
}

export async function tipAction(fd: FormData) {
  const key = str(fd, 'key'), id = Number(fd.get('id'));
  const { company, user, settings, b } = await own(key, id);
  const cents = Math.round(Number(fd.get('tip')) * 100);
  if (!settings.marketing.tipsEnabled || !(cents > 0) || cents > 100000) back(key, id, 'Enter a tip amount.', true);
  if (['charged', 'cash_paid'].includes(b.paymentStatus)) back(key, id, 'This visit is already paid. Thank you all the same!', true);
  const db = await getDb();
  const tip = (b.flags.tipCents ?? 0) + cents;
  await db.update(schema.bookings).set({ flags: { ...b.flags, tipCents: tip }, totalCents: b.totalCents + cents, providerPayCents: (b.providerPayCents ?? 0) + cents, updatedAt: new Date() }).where(eq(schema.bookings.id, b.id));
  await logActivity(company.id, user, 'Added tip', 'booking', b.id, { tip: moneyFor(company.config)(cents) });
  back(key, id, `Thank you! ${moneyFor(company.config)(cents)} tip added for your cleaner.`);
}

export async function profileAction(fd: FormData) {
  const key = str(fd, 'key');
  const { company, user } = await requireCustomer(key);
  const db = await getDb();
  const address = str(fd, 'line1') ? { line1: str(fd, 'line1'), unit: str(fd, 'unit') || undefined, city: str(fd, 'city'), postalCode: str(fd, 'postalCode') } : user.address;
  await db.update(schema.users).set({
    firstName: str(fd, 'firstName') || user.firstName, lastName: str(fd, 'lastName'), phone: str(fd, 'phone'), address,
    profile: { ...user.profile, smsOptIn: !!fd.get('smsOptIn'), emailOptIn: !!fd.get('emailOptIn') },
  }).where(eq(schema.users.id, user.id));
  await logActivity(company.id, user, 'Updated own profile', 'customer', user.id);
  redirect(`/portal/${key}/profile?msg=Saved.`);
}

export async function deactivateRequestAction(fd: FormData) {
  const key = str(fd, 'key');
  const { company, user } = await requireCustomer(key);
  const db = await getDb();
  await db.update(schema.users).set({ profile: { ...user.profile, deactivationRequested: new Date().toISOString() } }).where(eq(schema.users.id, user.id));
  await logActivity(company.id, user, 'Asked to deactivate account', 'customer', user.id);
  redirect(`/portal/${key}/profile?msg=${encodeURIComponent('Request sent. The office will close your account and contact you about any upcoming visits.')}`);
}

/** Skip one recurring visit. No fee: the plan carries on. */
export async function skipVisitAction(fd: FormData) {
  const key = str(fd, 'key'), id = Number(fd.get('id'));
  const { company, user, settings, b } = await own(key, id);
  if (!b.seriesId || !settings.cancellation.customerCanCancel) back(key, id, 'Please call us to skip this visit.', true);
  await cancelBooking(company, b.id, user, { reason: 'Skipped by customer', fee: 'none', scope: 'this' });
  const db = await getDb();
  await db.update(schema.bookings).set({ flags: { ...b.flags, skipped: true } }).where(eq(schema.bookings.id, b.id));
  back(key, id, 'Visit skipped. Your plan carries on with the next one.');
}

/** Pause a recurring plan: cancel this and every later visit, no fee. */
export async function pausePlanAction(fd: FormData) {
  const key = str(fd, 'key'), id = Number(fd.get('id'));
  const { company, user, settings, b } = await own(key, id);
  if (!b.seriesId || !settings.cancellation.customerCanCancel) back(key, id, 'Please call us to pause your plan.', true);
  await cancelBooking(company, b.id, user, { reason: 'Plan paused by customer', fee: 'none', scope: 'future' });
  back(key, id, 'Your plan is paused. Book again any time from your dashboard.');
}

/** Book the same clean again at a new time, with the same home details, address and card. */
export async function bookAgainAction(fd: FormData) {
  const key = str(fd, 'key'), id = Number(fd.get('id'));
  const { company, user, b } = await own(key, id);
  const date = str(fd, 'date'), windowId = str(fd, 'windowId');
  if (!date || !windowId) back(key, id, 'Pick a day and arrival time.', true);
  const { createBooking } = await import('@/lib/bookings');
  let newId = 0;
  try {
    const { booking } = await createBooking(company, {
      customer: { id: user.id }, selection: { ...b.selection, frequencyId: str(fd, 'frequencyId') || b.selection.frequencyId }, date, windowId,
      access: b.access, customerNote: b.customerNote, paymentMethod: b.paymentMethod, source: { channel: 'customer' },
    }, user);
    const db = await getDb();
    await db.update(schema.bookings).set({ address: b.address, stripePaymentMethod: b.stripePaymentMethod }).where(eq(schema.bookings.id, booking.id));
    newId = booking.id;
  } catch (e) { back(key, id, e instanceof Error ? e.message : 'That time could not be booked.', true); }
  revalidatePath(`/portal/${key}`, 'layout');
  redirect(`/portal/${key}/bookings/${newId}?msg=${encodeURIComponent('Booked! We sent you the details.')}`);
}

export async function homeNotesAction(fd: FormData) {
  const key = str(fd, 'key');
  const { company, user } = await requireCustomer(key);
  const db = await getDb();
  await db.update(schema.users).set({ profile: { ...user.profile, homeNotes: str(fd, 'homeNotes').slice(0, 2000) } }).where(eq(schema.users.id, user.id));
  await logActivity(company.id, user, 'Updated home notes', 'customer', user.id);
  redirect(`/portal/${key}/profile?msg=${encodeURIComponent('Home notes saved. Your cleaner sees them on every visit.')}`);
}

export async function cancelMyMembershipAction(fd: FormData) {
  const key = str(fd, 'key');
  const { company, user } = await requireCustomer(key);
  const { activeMembership, cancelMembership } = await import('@/lib/memberships');
  const m = await activeMembership(company.id, user.id);
  if (m) {
    await cancelMembership(company, m.id, user, 'Cancelled by customer');
    await notifyAdmins(company, 'lead_follow_up', { subject: `Membership cancelled: ${user.firstName} ${user.lastName}`, message: `${user.firstName} ${user.lastName} (${user.email}) cancelled their ${m.planName} membership.` });
  }
  revalidatePath(`/portal/${key}`, 'layout');
  redirect(`/portal/${key}/profile?msg=${encodeURIComponent('Your membership is cancelled. Upcoming visits are back at the regular price.')}`);
}
