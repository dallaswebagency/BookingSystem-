'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireAdmin } from '@/lib/auth';
import { withDefaults } from '@/lib/settings';
import { logActivity } from '@/lib/log';
import { sendReply, markRead } from '@/lib/inbox';
import { joinMembership, cancelMembership } from '@/lib/memberships';
import { disconnectCalendar, syncAllCalendars, refreshBusy } from '@/lib/gcal';

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const go = (path: string, msg: string, error = false): never => {
  revalidatePath('/admin', 'layout');
  redirect(`${path}${path.includes('?') ? '&' : '?'}${error ? 'error' : 'msg'}=${encodeURIComponent(msg)}`);
};

// ---------- Text inbox ----------
export async function replyTextAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const peer = str(fd, 'peer').replace(/\D/g, '');
  const body = str(fd, 'body').slice(0, 1500);
  if (!body) go(`/admin/inbox/${peer}`, 'Type a message first.', true);
  let r: { status: string; error?: string } = { status: 'failed' };
  try { r = await sendReply(company, peer, body, user); } catch (e) { go(`/admin/inbox/${peer}`, (e as Error).message, true); }
  go(`/admin/inbox/${peer}`, r.status === 'sent' ? 'Sent.' : r.status === 'logged' ? 'Saved. Connect Twilio in Settings > SMS to actually send texts.' : `Not sent: ${r.error ?? 'unknown error'}`, r.status === 'failed');
}

export async function markThreadReadAction(fd: FormData) {
  const { company } = await requireAdmin();
  await markRead(company.id, str(fd, 'peer'));
  go('/admin/inbox', 'Marked as read.');
}

// ---------- Locations ----------
export async function switchLocationAction(fd: FormData) {
  await requireAdmin();
  const v = str(fd, 'loc');
  const jar = await cookies();
  if (/^\d+$/.test(v)) jar.set('cb_loc', v, { path: '/', httpOnly: true, sameSite: 'lax', maxAge: 31536000 });
  else jar.delete('cb_loc');
  revalidatePath('/admin', 'layout');
  redirect(str(fd, 'back') || '/admin');
}

export async function assignLocationAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('userId')), loc = str(fd, 'locationId');
  const db = await getDb();
  await db.update(schema.users).set({ locationId: /^\d+$/.test(loc) ? Number(loc) : null }).where(and(eq(schema.users.id, id), eq(schema.users.companyId, company.id)));
  await logActivity(company.id, user, 'Changed location', 'user', id, { locationId: loc || 'all' });
  go(str(fd, 'back') || '/admin/providers', 'Location saved.');
}

// ---------- Memberships ----------
export async function addMembershipAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const customerId = Number(fd.get('customerId'));
  const back = `/admin/customers/${customerId}?tab=membership`;
  const db = await getDb();
  const [c] = await db.select().from(schema.users).where(and(eq(schema.users.id, customerId), eq(schema.users.companyId, company.id)));
  if (!c) go('/admin/customers', 'Customer not found.', true);
  const billing = str(fd, 'billing') === 'card' ? 'card' : 'manual';
  let pm: string | null = null;
  if (billing === 'card') {
    const withCard = await db.select({ pm: schema.bookings.stripePaymentMethod }).from(schema.bookings).where(and(eq(schema.bookings.customerId, customerId), isNotNull(schema.bookings.stripePaymentMethod))).orderBy(desc(schema.bookings.createdAt)).limit(1);
    pm = withCard[0]?.pm ?? null;
    if (!pm) go(back, 'No saved card for this customer. Choose "Office collects" or ask them to join from their dashboard.', true);
  }
  try { await joinMembership(company, c, str(fd, 'planId'), { billing, paymentMethod: pm, actor: user }); }
  catch (e) { go(back, (e as Error).message, true); }
  go(back, 'Membership started.');
}

export async function cancelMembershipAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const m = await cancelMembership(company, Number(fd.get('id')), user, 'Cancelled by office');
  go(m ? `/admin/customers/${m.customerId}?tab=membership` : '/admin/marketing?tab=members', 'Membership cancelled.');
}

// ---------- Google Calendar ----------
export async function disconnectCalendarAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  await disconnectCalendar(company, Number(fd.get('userId')));
  await logActivity(company.id, user, 'Disconnected Google Calendar', 'user', Number(fd.get('userId')));
  go(str(fd, 'back') || '/admin/settings/calendar', 'Disconnected.');
}

export async function syncCalendarsAction() {
  const { company } = await requireAdmin();
  const r = await syncAllCalendars(company);
  await refreshBusy(company, true);
  go('/admin/settings/calendar', `Synced. ${r.created} added, ${r.updated} updated, ${r.deleted} removed${r.errors ? `, ${r.errors} errors (see below)` : ''}.`);
}

/** Closes the dashboard setup checklist for this company. */
export async function dismissSetupAction() {
  const { company } = await requireAdmin();
  const db = await getDb();
  const settings = withDefaults(company.settings);
  settings.onboarding = { ...settings.onboarding, dismissed: true };
  await db.update(schema.companies).set({ settings }).where(eq(schema.companies.id, company.id));
  revalidatePath('/admin');
}
