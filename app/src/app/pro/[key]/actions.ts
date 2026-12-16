'use server';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { and, eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { WeeklyHours } from '@/db/schema';
import { requireProvider } from '@/lib/auth';
import { startJob, completeBooking, updateBooking } from '@/lib/bookings';
import { providerBlocker, activeBookings } from '@/lib/schedule';
import { notifyBooking } from '@/lib/notify';
import { logActivity } from '@/lib/log';

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();

async function myJob(key: string, id: number) {
  const ctx = await requireProvider(key);
  const db = await getDb();
  const [b] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.id, id), eq(schema.bookings.providerId, ctx.user.id)));
  if (!b) redirect(`/pro/${key}?error=${encodeURIComponent('That job is not yours any more.')}`);
  return { ...ctx, b };
}
const back = (key: string, id: number, msg: string, error = false): never => {
  revalidatePath(`/pro/${key}`, 'layout');
  redirect(`/pro/${key}/jobs/${id}?${error ? 'error' : 'msg'}=${encodeURIComponent(msg)}`);
};

export async function proStartAction(fd: FormData) {
  const key = str(fd, 'key'), id = Number(fd.get('id'));
  const { company, user, b } = await myJob(key, id);
  if (b.status !== 'scheduled') back(key, id, 'This job is not open.', true);
  await startJob(company, b.id, user);
  back(key, id, 'Clocked in. Good luck!');
}

export async function proFinishAction(fd: FormData) {
  const key = str(fd, 'key'), id = Number(fd.get('id'));
  const { company, user, b } = await myJob(key, id);
  if (b.status !== 'scheduled') back(key, id, 'This job is not open.', true);
  const db = await getDb();
  if (!b.startedAt) await db.update(schema.bookings).set({ startedAt: new Date() }).where(eq(schema.bookings.id, b.id));
  await completeBooking(company, b.id, user);
  back(key, id, 'Clocked out and marked done. Thank you!');
}

export async function proOnMyWayAction(fd: FormData) {
  const key = str(fd, 'key'), id = Number(fd.get('id'));
  const { company, user, b } = await myJob(key, id);
  const eta = Number(fd.get('eta')) || 20;
  const db = await getDb();
  await db.update(schema.bookings).set({ flags: { ...b.flags, onTheWayAt: new Date().toISOString(), etaMinutes: eta } }).where(eq(schema.bookings.id, b.id));
  const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  const { notify } = await import('@/lib/notify');
  const link = `${(process.env.APP_URL || '').replace(/\/$/, '')}/portal/${key}/bookings/${b.id}`;
  await notify(company, 'lead_follow_up', { email: customer.email, phone: customer.phone, smsOptIn: customer.profile.smsOptIn },
    { subject: `${user.firstName} is on the way`, message: `Hi ${customer.firstName}, ${user.firstName} from ${company.name} is on the way and should arrive in about ${eta} minutes. Follow along: ${link}` }, b.id);
  await logActivity(company.id, user, 'On the way', 'booking', b.id, { eta });
  back(key, id, `We told ${customer.firstName} you're on the way.`);
}

export async function proRunningLateAction(fd: FormData) {
  const key = str(fd, 'key'), id = Number(fd.get('id'));
  const { company, user, b } = await myJob(key, id);
  const minutes = Number(fd.get('minutes')) || 15;
  const db = await getDb();
  const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  const { notify } = await import('@/lib/notify');
  await notify(company, 'lead_follow_up', { email: customer.email, phone: customer.phone, smsOptIn: customer.profile.smsOptIn },
    { subject: `${company.name}: running a little late`, message: `Hi ${customer.firstName}, ${user.firstName} from ${company.name} is running about ${minutes} minutes late today. Sorry for the wait!` }, b.id);
  await logActivity(company.id, user, 'Sent running-late message', 'booking', b.id, { minutes });
  back(key, id, `We let ${customer.firstName} know you're about ${minutes} minutes late.`);
}

export async function grabAction(fd: FormData) {
  const key = str(fd, 'key'), id = Number(fd.get('id'));
  const { company, user, settings } = await requireProvider(key);
  if (!settings.scheduling.providersSeeUnassigned || user.profile.canGrabUnassigned === false) redirect(`/pro/${key}/open?error=Not+allowed.`);
  const db = await getDb();
  const [b] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.id, id), eq(schema.bookings.companyId, company.id), eq(schema.bookings.status, 'scheduled'), isNull(schema.bookings.providerId)));
  if (!b) redirect(`/pro/${key}/open?error=${encodeURIComponent('Someone already took that job.')}`);
  const blocker = providerBlocker(company, user, { date: b.date, windowId: b.windowId, serviceId: b.selection.serviceId, postalCode: b.selection.postalCode, frequencyId: b.selection.frequencyId }, await activeBookings(company.id, b.date, b.date));
  if (blocker) redirect(`/pro/${key}/open?error=${encodeURIComponent(`You can't take this one: ${blocker.toLowerCase()}.`)}`);
  // Claim it only if still unassigned, so two providers tapping at once can't both get it.
  const claimed = await db.update(schema.bookings).set({ providerId: user.id, flags: { ...b.flags, waitlist: false }, updatedAt: new Date() }).where(and(eq(schema.bookings.id, b.id), isNull(schema.bookings.providerId))).returning();
  if (!claimed.length) redirect(`/pro/${key}/open?error=${encodeURIComponent('Someone already took that job.')}`);
  await updateBooking(company, b.id, { providerId: user.id }, user, { quiet: true, adminOverride: true }); // recalculates pay
  await logActivity(company.id, user, 'Took unassigned job', 'booking', b.id);
  await notifyBooking(company, claimed[0], { admin: 'admin_booking_modified' }, { actor_name: user.firstName });
  back(key, b.id, 'The job is yours.');
}

export async function tickAction(fd: FormData) {
  const key = str(fd, 'key'), id = Number(fd.get('id'));
  const { company, settings, b } = await myJob(key, id);
  const list = settings.checklists.find((c) => c.id === str(fd, 'checklistId'));
  if (!list) back(key, id, 'Checklist not found.', true);
  const done: Record<string, string> = {};
  for (const item of list!.items) if (fd.get(`item.${item.id}`)) done[item.id] = new Date().toISOString();
  const db = await getDb();
  const [cur] = await db.select().from(schema.jobChecklists).where(eq(schema.jobChecklists.bookingId, b.id));
  for (const k of Object.keys(done)) if (cur?.done[k]) done[k] = cur.done[k]; // keep the first tick time
  await db.insert(schema.jobChecklists).values({ bookingId: b.id, checklistId: list!.id, done }).onConflictDoUpdate({ target: schema.jobChecklists.bookingId, set: { done, checklistId: list!.id, updatedAt: new Date() } });
  void company;
  back(key, id, `Checklist saved (${Object.keys(done).length} of ${list!.items.length}).`);
}

export async function uploadAction(fd: FormData) {
  const key = str(fd, 'key'), id = Number(fd.get('id'));
  const { company, user, b } = await myJob(key, id);
  const files = fd.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) back(key, id, 'Choose a photo first.', true);
  const dir = path.join(process.cwd(), 'data', 'uploads', String(company.id), String(b.id));
  const onDisk = !process.env.VERCEL;
  if (onDisk) await fs.mkdir(dir, { recursive: true });
  const db = await getDb();
  let n = 0;
  for (const f of files.slice(0, 10)) {
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(f.type) || f.size > (onDisk ? 15 : 4) * 1024 * 1024) continue;
    const name = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${f.type.split('/')[1].replace('jpeg', 'jpg')}`;
    const buf = Buffer.from(await f.arrayBuffer());
    if (onDisk) await fs.writeFile(path.join(dir, name), buf);
    await db.insert(schema.jobMedia).values({ companyId: company.id, bookingId: b.id, uploadedBy: user.id, file: onDisk ? path.join(String(company.id), String(b.id), name) : 'db', data: onDisk ? null : buf.toString('base64'), mime: f.type, kind: (str(fd, 'kind') || 'other') as 'before' | 'after' | 'other', caption: str(fd, 'caption') });
    n++;
  }
  await logActivity(company.id, user, 'Uploaded job photos', 'booking', b.id, { count: n });
  back(key, id, n ? `${n} photo${n > 1 ? 's' : ''} uploaded.` : `Only JPG, PNG, WEBP or HEIC photos under ${onDisk ? 15 : 4} MB.`, !n);
}

export async function proHoursAction(fd: FormData) {
  const key = str(fd, 'key');
  const { company, user, settings } = await requireProvider(key);
  if (!settings.provider.canEditHours) redirect(`/pro/${key}/schedule?error=${encodeURIComponent('Ask the office to change your hours.')}`);
  const hours: WeeklyHours = {};
  for (let d = 0; d < 7; d++) hours[String(d)] = fd.get(`on${d}`) ? { start: str(fd, `start${d}`) || '08:00', end: str(fd, `end${d}`) || '17:00' } : null;
  const daysOff = str(fd, 'daysOff').split(/[\n,]+/).map((x) => x.trim()).filter((x) => /^\d{4}-\d{2}-\d{2}/.test(x)).map((x) => ({ date: x.slice(0, 10), note: x.slice(10).replace(/^[\s:-]+/, '') || undefined }));
  const db = await getDb();
  await db.update(schema.users).set({ profile: { ...user.profile, hours, daysOff } }).where(eq(schema.users.id, user.id));
  await logActivity(company.id, user, 'Changed own schedule', 'provider', user.id);
  redirect(`/pro/${key}/schedule?msg=Saved.`);
}

export async function proDisconnectCalendarAction(fd: FormData) {
  const key = str(fd, 'key');
  const { company, user } = await requireProvider(key);
  const { disconnectCalendar } = await import('@/lib/gcal');
  await disconnectCalendar(company, user.id);
  await logActivity(company.id, user, 'Disconnected Google Calendar', 'provider', user.id);
  redirect(`/pro/${key}/schedule?msg=${encodeURIComponent('Google Calendar disconnected.')}`);
}
