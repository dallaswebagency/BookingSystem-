import Link from 'next/link';
import { and, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import { requireAdmin } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { bookingsInRange, today, locWhere } from '@/lib/queries';
import { adminLocationId } from '@/lib/locations';
import { providersOf } from '@/lib/schedule';
import { Calendar, rangeFor, type View } from '@/components/Calendar';
import { Stat, Flash } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { SetupChecklist } from '@/components/SetupChecklist';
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

  const nowD = new Date(); const tz = company.config.company.timezone;
  const nowLabel = { date: nowD.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: tz }), time: nowD.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz }).toLowerCase() };
  return (
    <>
      <Flash msg={one(sp.welcome) ? `Welcome, ${user.firstName}. Your company is ready with sample services and prices. Next: add a provider, check Settings, then share your booking form.` : one(sp.msg) || undefined} />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-brand-600">{company.name}</p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-tight tracking-[-0.035em] lg:text-[36px]">Your business, at a glance</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[13.5px] text-muted">{nowLabel.date}<span className="mx-2 text-[#c0c5d0]">·</span><b className="font-semibold text-ink">{nowLabel.time}</b></span>
          <Link href="/admin/reports" className="btn bg-ink py-2.5 text-white hover:bg-black"><Icon name="chart" className="size-4" />Reports</Link>
        </div>
      </div>
      {user.role === 'owner' && <SetupChecklist company={company} settings={settings} />}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Today's jobs" value={Number(stats.todayCount)} href="/admin/bookings?folder=today" />
        <Stat label="Upcoming" value={Number(stats.upcoming)} href="/admin/bookings?folder=upcoming" />
        <Stat label="Unassigned" value={Number(stats.unassigned)} href="/admin/bookings?folder=unassigned" tone={Number(stats.unassigned) ? 'warn' : undefined} />
        <Stat label="Ready to charge" value={Number(stats.pending)} href="/admin/charges" />
        <Stat label="Completed this month" value={fmt(Number(stats.revenue))} />
        <Stat label="Booked this month" value={fmt(Number(stats.booked))} />
      </div>
      {attention.length > 0 && (
        <div className="card mb-5 p-5">
          <h2 className="mb-3 flex items-center gap-2 text-[16px] font-bold"><span className="size-2 rounded-full bg-brand-600" />Needs attention</h2>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{attention.map(([label, href, n, tone]) => (
            <li key={label}><Link href={href} className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition hover:-translate-y-px hover:shadow-sm ${tone === 'bad' ? 'border-brand-200 bg-brand-50/60' : 'border-line bg-[#fafbfd]'}`}><span>{label}</span><b className={`rounded-md px-2 py-0.5 text-[13px] ${tone === 'bad' ? 'bg-brand-600 text-white' : 'bg-white text-ink ring-1 ring-line'}`}>{n}</b></Link></li>
          ))}</ul>
        </div>
      )}
      <Calendar company={company} view={view} date={date} today={t} rows={rows} providers={providers} base="/admin" selected={selected} />
    </>
  );
}
