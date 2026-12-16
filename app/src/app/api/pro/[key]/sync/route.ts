import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { currentUser } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { completeBooking, startJob } from '@/lib/bookings';
import { notify } from '@/lib/notify';
import { logActivity } from '@/lib/log';

// Actions a provider tapped while offline, sent when the phone is back online. Each keeps the time it was tapped.
interface Item { id: string; type: 'start' | 'finish' | 'onmyway' | 'late' | 'tick'; bookingId: number; at: string; fields: Record<string, string> }

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const key = (await params).key;
  const ctx = await currentUser('pro');
  if (!ctx || ctx.company.key !== key) return NextResponse.json({ error: 'login' }, { status: 401 });
  const { company, user, settings } = ctx;
  const items = ((await req.json().catch(() => ({}))) as { items?: Item[] }).items ?? [];
  const db = await getDb();
  const done: string[] = [], failed: { id: string; reason: string }[] = [];
  for (const it of items.slice(0, 50)) {
    const [b] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.id, Number(it.bookingId)), eq(schema.bookings.providerId, user.id)));
    if (!b) { failed.push({ id: it.id, reason: 'That job is not yours any more.' }); continue; }
    const at = new Date(it.at);
    const when = Number.isNaN(at.getTime()) || at.getTime() > Date.now() ? new Date() : at;
    try {
      if (it.type === 'start') {
        if (b.status === 'scheduled' && !b.startedAt) { await startJob(company, b.id, user); await db.update(schema.bookings).set({ startedAt: when }).where(eq(schema.bookings.id, b.id)); }
      } else if (it.type === 'finish') {
        if (b.status === 'scheduled') {
          if (!b.startedAt) await db.update(schema.bookings).set({ startedAt: when }).where(eq(schema.bookings.id, b.id));
          await completeBooking(company, b.id, user);
          await db.update(schema.bookings).set({ completedAt: when }).where(eq(schema.bookings.id, b.id));
        }
      } else if (it.type === 'onmyway' || it.type === 'late') {
        // Only worth sending if it's still timely (within 2 hours).
        if (Date.now() - when.getTime() < 2 * 3600_000 && b.status === 'scheduled') {
          const [c] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
          const n = Number(it.fields.eta || it.fields.minutes) || 20;
          if (it.type === 'onmyway') await db.update(schema.bookings).set({ flags: { ...b.flags, onTheWayAt: when.toISOString(), etaMinutes: n } }).where(eq(schema.bookings.id, b.id));
          const link = `${(process.env.APP_URL || '').replace(/\/$/, '')}/portal/${key}/bookings/${b.id}`;
          await notify(company, 'lead_follow_up', { email: c.email, phone: c.phone, smsOptIn: c.profile.smsOptIn, userId: c.id }, it.type === 'onmyway'
            ? { subject: `${user.firstName} is on the way`, message: `Hi ${c.firstName}, ${user.firstName} from ${company.name} is on the way and should arrive in about ${n} minutes. Follow along: ${link}` }
            : { subject: `${company.name}: running a little late`, message: `Hi ${c.firstName}, ${user.firstName} from ${company.name} is running about ${n} minutes late today. Sorry for the wait!` }, b.id);
          await logActivity(company.id, user, it.type === 'onmyway' ? 'On the way' : 'Sent running-late message', 'booking', b.id, { minutes: n, offline: true });
        }
      } else if (it.type === 'tick') {
        const list = settings.checklists.find((c) => c.id === it.fields.checklistId);
        if (list) {
          const [cur] = await db.select().from(schema.jobChecklists).where(eq(schema.jobChecklists.bookingId, b.id));
          const ticked: Record<string, string> = {};
          for (const item of list.items) if (it.fields[`item.${item.id}`]) ticked[item.id] = cur?.done[item.id] ?? when.toISOString();
          await db.insert(schema.jobChecklists).values({ bookingId: b.id, checklistId: list.id, done: ticked }).onConflictDoUpdate({ target: schema.jobChecklists.bookingId, set: { done: ticked, checklistId: list.id, updatedAt: new Date() } });
        }
      }
      done.push(it.id);
    } catch (e) { failed.push({ id: it.id, reason: (e as Error).message }); }
  }
  return NextResponse.json({ done, failed });
}
