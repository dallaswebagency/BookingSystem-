import Link from 'next/link';
import { and, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import { requireAdmin } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { bookingsInRange, today } from '@/lib/queries';
import { providersOf } from '@/lib/schedule';
import { Calendar, rangeFor, type View } from '@/components/Calendar';
import { PageHeader, Stat, Flash } from '@/components/ui';
import { moneyFor } from '@/lib/format';
import { many, one, type SP } from '@/lib/params';

export const metadata = { title: 'Dashboard' };

export default async function Dashboard({ searchParams }: { searchParams: SP }) {
  const { company, settings, user } = await requireAdmin();
  const sp = await searchParams;
  const t = today(company);
  const view = (one(sp.view) || settings.general.calendarDefault) as View;
  const date = one(sp.date) || t;
  const selected = many(sp.p);
  const { from, to } = rangeFor(view, date);
  const [rows, providers] = await Promise.all([
    bookingsInRange(company, from, to, selected.map((s) => (s === 'none' ? 'none' : Number(s)))),
    providersOf(company.id),
  ]);

  const db = await getDb();
  const b = schema.bookings;
  const monthStart = `${t.slice(0, 7)}-01`;
  const [stats] = await db.select({
    todayCount: sql<number>`count(*) filter (where ${b.date} = ${t} and ${b.status} = 'scheduled')`,
    upcoming: sql<number>`count(*) filter (where ${b.date} >= ${t} and ${b.status} = 'scheduled')`,
    unassigned: sql<number>`count(*) filter (where ${b.date} >= ${t} and ${b.status} = 'scheduled' and ${b.providerId} is null)`,
    pending: sql<number>`count(*) filter (where (${b.status} = 'completed' or (${b.status} = 'cancelled' and ${b.cancelFeeCents} > 0)) and ${b.paymentStatus} in ('unpaid','held'))`,
    declined: sql<number>`count(*) filter (where ${b.paymentStatus} = 'declined')`,
    revenue: sql<number>`coalesce(sum(${b.totalCents}) filter (where ${b.date} >= ${monthStart} and ${b.date} <= ${t} and ${b.status} = 'completed'), 0)`,
    booked: sql<number>`coalesce(sum(${b.totalCents}) filter (where ${b.date} >= ${monthStart} and ${b.status} in ('scheduled','completed')), 0)`,
  }).from(b).where(eq(b.companyId, company.id));
  const fmt = moneyFor(company.config);

  return (
    <>
      <Flash msg={one(sp.welcome) ? `Welcome, ${user.firstName}. Your company is ready with sample services and prices. Next: add a provider, check Settings, then share your booking form.` : one(sp.msg) || undefined} />
      <PageHeader title="Dashboard" actions={<Link href="/admin/bookings/new" className="btn-primary">Add booking</Link>} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Today's jobs" value={Number(stats.todayCount)} href="/admin/bookings?folder=today" />
        <Stat label="Upcoming" value={Number(stats.upcoming)} href="/admin/bookings?folder=upcoming" />
        <Stat label="Unassigned" value={Number(stats.unassigned)} href="/admin/bookings?folder=unassigned" tone={Number(stats.unassigned) ? 'warn' : undefined} />
        <Stat label="Ready to charge" value={Number(stats.pending)} href="/admin/charges" />
        <Stat label="Completed this month" value={fmt(Number(stats.revenue))} />
        <Stat label="Booked this month" value={fmt(Number(stats.booked))} />
      </div>
      {Number(stats.declined) > 0 && <Flash error={`${stats.declined} declined payment(s) need attention.`} />}
      <Calendar company={company} view={view} date={date} today={t} rows={rows} providers={providers} base="/admin" selected={selected} />
    </>
  );
}
