'use server';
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
  const db = await getDb();
  const comment = str(fd, 'comment').slice(0, 2000);
  await db.insert(schema.reviews).values({ companyId: company.id, bookingId: b.id, customerId: user.id, providerId: b.providerId, rating, comment })
    .onConflictDoUpdate({ target: schema.reviews.bookingId, set: { rating, comment } });
  await logActivity(company.id, user, 'Rated job', 'booking', b.id, { rating });
  if (rating <= 3) {
    const provider = b.providerId ? (await db.select().from(schema.users).where(eq(schema.users.id, b.providerId)))[0] : null;
    await notifyAdmins(company, 'admin_poor_rating', { ...bookingVars(company, b, user, provider), rating: String(rating), review: comment }, b.id);
    await leadFromCustomer(company, user, 'poor_rating', { bookingId: b.id, note: `${rating} stars: ${comment || 'no comment'}` });
  }
  const copy = rating >= settings.customer.reviewCopyMinStars && settings.general.googleReviewUrl ? '&copy=1' : '';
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
