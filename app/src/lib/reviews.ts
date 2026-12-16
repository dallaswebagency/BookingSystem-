import 'server-only';
import { and, eq, gte, isNull, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Booking, Company, User } from '@/db/schema';
import { withDefaults } from './settings';
import { bookingVars, notifyAdmins, notifyBooking } from './notify';
import { leadFromCustomer } from './leads';
import { logActivity } from './log';
import { addDays } from './format';
import { companyNow } from '@engine/availability.ts';

// Review booster: one-tap star links in the thank-you email and text. Happy customers are sent on to
// the Google review page; unhappy ones land on a private form, and the office gets a lead to fix it.

export async function recordRating(company: Company, b: Booking, customer: User, rating: number, comment: string | null, source: 'portal' | 'link' | 'admin') {
  const db = await getDb();
  const [before] = await db.select().from(schema.reviews).where(eq(schema.reviews.bookingId, b.id));
  const text = comment === null ? before?.comment ?? '' : comment.slice(0, 2000);
  await db.insert(schema.reviews).values({ companyId: company.id, bookingId: b.id, customerId: customer.id, providerId: b.providerId, rating, comment: text, source })
    .onConflictDoUpdate({ target: schema.reviews.bookingId, set: { rating, comment: text } });
  if (!before || before.rating !== rating) await logActivity(company.id, customer, 'Rated job', 'booking', b.id, { rating, source });
  // Alert once per low rating, and again when they add a comment to it.
  const newlyLow = rating <= 3 && (!before || before.rating > 3);
  const newComment = rating <= 3 && comment && comment !== before?.comment;
  if (newlyLow || newComment) {
    const provider = b.providerId ? (await db.select().from(schema.users).where(eq(schema.users.id, b.providerId)))[0] : null;
    await notifyAdmins(company, 'admin_poor_rating', { ...bookingVars(company, b, customer, provider), rating: String(rating), review: text || '(no comment yet)' }, b.id);
    await leadFromCustomer(company, customer, 'poor_rating', { bookingId: b.id, note: `${rating} stars: ${text || 'no comment yet'}` });
  }
  const s = withDefaults(company.settings);
  return { askGoogle: rating >= s.customer.reviewCopyMinStars && !!s.general.googleReviewUrl, review: { rating, comment: text } };
}

export async function markGoogleClick(bookingId: number) {
  const db = await getDb();
  await db.update(schema.reviews).set({ googleClickedAt: new Date() }).where(and(eq(schema.reviews.bookingId, bookingId), isNull(schema.reviews.googleClickedAt)));
}

/** Daily: a second ask for jobs finished in the last week that nobody rated yet. */
export async function runRateReminders(company: Company) {
  const s = withDefaults(company.settings).customer;
  if (!s.askForRating || !s.rateReminderHours) return 0;
  const db = await getDb();
  const today = companyNow(company.config.company.timezone).date;
  const rows = await db.select({ b: schema.bookings, r: schema.reviews.id }).from(schema.bookings)
    .leftJoin(schema.reviews, eq(schema.reviews.bookingId, schema.bookings.id))
    .where(and(eq(schema.bookings.companyId, company.id), eq(schema.bookings.status, 'completed'), gte(schema.bookings.date, addDays(today, -7)), sql`${schema.bookings.flags}->>'rateReminderAt' is null`));
  let sent = 0;
  for (const { b, r } of rows) {
    if (r) continue;
    const doneAt = b.completedAt ?? b.updatedAt;
    if (Date.now() - doneAt.getTime() < s.rateReminderHours * 3600_000) continue;
    await notifyBooking(company, b, { customer: 'customer_rate_reminder' });
    await db.update(schema.bookings).set({ flags: { ...b.flags, rateReminderAt: new Date().toISOString() } }).where(eq(schema.bookings.id, b.id));
    sent++;
  }
  return sent;
}

export async function reviewStats(companyId: number) {
  const db = await getDb();
  const [r] = await db.select({
    n: sql<number>`count(*)`, avg: sql<number>`coalesce(avg(${schema.reviews.rating}),0)`,
    happy: sql<number>`count(*) filter (where ${schema.reviews.rating} >= 4)`,
    low: sql<number>`count(*) filter (where ${schema.reviews.rating} <= 3)`,
    google: sql<number>`count(${schema.reviews.googleClickedAt})`,
    oneTap: sql<number>`count(*) filter (where ${schema.reviews.source} = 'link')`,
  }).from(schema.reviews).where(eq(schema.reviews.companyId, companyId));
  const [{ done }] = await db.select({ done: sql<number>`count(*)` }).from(schema.bookings).where(and(eq(schema.bookings.companyId, companyId), eq(schema.bookings.status, 'completed')));
  return { count: Number(r.n), avg: Number(r.avg), happy: Number(r.happy), low: Number(r.low), google: Number(r.google), oneTap: Number(r.oneTap), completed: Number(done) };
}
