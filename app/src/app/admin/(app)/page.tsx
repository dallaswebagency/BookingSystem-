import Link from 'next/link';
import { and, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import { requireAdmin } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { bookingsInRange, today, locWhere } from '@/lib/queries';
import { adminLocationId } from '@/lib/locations';
import { providersOf } from '@/lib/schedule';
import { Calendar, rangeFor, type View } from '@/components/Calendar';
import { PageHeader, Stat, Flash } from '@/components/ui';
import { moneyFor, addDays } from '@/lib/format';
import { many, one, type SP } from '@/lib/params';

export const metadata = { title: 'Dashboard' };

export default async function Dashboard({ searchParams }: { searchParams: SP }) {
  const { company, settings, user } = await requireAdmin();
  const sp = await searchParams;
  const t = today(company);
  const loc = await adminLocationId(user);
  const view = (one(sp.view) || settings.general.calendarDefault) as View;
  const date = one(sp.date) || t;
  const selected = many(sp.p);
  const { from, to } = rangeFor(view, date);
  const [rows, providers] = await Promise.all([
    bookingsInRange(company, from, to, selected.map((s) => (s === 'none' ? 'none' : Number(s))), loc),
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
  }).from(b).where(and(eq(b.companyId, company.id), ...locWhere(loc)));
  const fmt = moneyFor(company.config);
  const l = schema.leads;
  const [lead] = await db.select({
    hot: sql<number>`count(*) filter (where ${l.kind} = 'abandoned' and ${l.status} = 'open' and ${l.createdAt} > now() - interval '7 days')`,
    poor: sql<number>`count(*) filter (where ${l.kind} = 'poor_rating' and ${l.status} = 'open')`,
    due: sql<number>`count(*) filter (where ${l.status} = 'open' and ${l.nextActionAt} < now())`,
  }).from(l).where(eq(l.companyId, company.id));
  const [soon] = await db.select({
    n: sql<number>`count(*) filter (where ${b.status} = 'scheduled' and ${b.providerId} is null and ${b.date} <= ${addDays(t, 2)} and ${b.date} >= ${t})`,
    nocard: sql<number>`count(*) filter (where ${b.status} = 'scheduled' and ${b.paymentMethod} = 'card' and ${b.stripePaymentMethod} is null and ${b.date} <= ${addDays(t, 3)} and ${b.date} >= ${t})`,
    quotes: sql<number>`count(*) filter (where ${b.status} = 'draft' and ${b.flags}->>'quoteSentAt' is not null)`,
  }).from(b).where(eq(b.companyId, company.id));
  const attention = ([
    ['Unassigned jobs in the next 2 days', '/admin/bookings?folder=unassigned', Number(soon.n), 'bad'],
    ['Declined payments', '/admin/charges?tab=declined', Number(stats.declined), 'bad'],
    ['Finished jobs not charged yet', '/admin/charges', Number(stats.pending), ''],
    ['Hot leads (left the form this week)', '/admin/leads?kind=abandoned', Number(lead.hot), ''],
    ['Poor ratings to call back', '/admin/leads?kind=poor_rating', Number(lead.poor), 'bad'],
    ['Lead follow-ups due now', '/admin/leads', Number(lead.due), ''],
    ['Card jobs in 3 days with no card saved', '/admin/bookings?folder=upcoming', Number(soon.nocard), ''],
    ['Quotes sent, waiting for the customer', '/admin/bookings?folder=drafts', Number(soon.quotes), ''],
  ] as [string, string, number, string][]).filter((x) => x[2] > 0);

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
      {attention.length > 0 && (
        <div className="card mb-5 p-4">
          <h2 className="mb-2 font-semibold">Needs attention</h2>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{attention.map(([label, href, n, tone]) => (
            <li key={label}><Link href={href} className={`flex items-center justify-between rounded-lg border px-3 py-2 hover:bg-canvas ${tone === 'bad' ? 'border-pink-200 bg-pink-50/50' : 'border-line'}`}><span>{label}</span><b className={tone === 'bad' ? 'text-pink-700' : ''}>{n}</b></Link></li>
          ))}</ul>
        </div>
      )}
      <Calendar company={company} view={view} date={date} today={t} rows={rows} providers={providers} base="/admin" selected={selected} />
    </>
  );
}
