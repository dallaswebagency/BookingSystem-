import { and, eq, gte, lte, sql } from 'drizzle-orm';
import { requireAdmin, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { today } from '@/lib/queries';
import { PageHeader, Stat } from '@/components/ui';
import { addDays, moneyFor, WEEKDAYS } from '@/lib/format';
import { one, type SP } from '@/lib/params';

export const metadata = { title: 'Reports' };

function Bars({ rows, fmt }: { rows: { label: string; value: number; sub?: string }[]; fmt: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return <div className="space-y-1.5">{rows.map((r) => (
    <div key={r.label} className="grid grid-cols-[140px_1fr_auto] items-center gap-3 text-[13.5px]">
      <span className="truncate">{r.label}</span>
      <span className="h-2.5 rounded-full bg-canvas"><span className="block h-2.5 rounded-full bg-brand-500" style={{ width: `${(r.value / max) * 100}%` }} /></span>
      <span className="text-right tabular-nums">{fmt(r.value)}{r.sub && <span className="ml-1 text-muted">{r.sub}</span>}</span>
    </div>))}</div>;
}

export default async function Reports({ searchParams }: { searchParams: SP }) {
  const { company, user } = await requireAdmin();
  const loc = await (await import('@/lib/locations')).adminLocationId(user);
  const sp = await searchParams;
  const t = today(company);
  const preset = one(sp.p);
  const from = one(sp.from) || (preset === '7' ? addDays(t, -6) : preset === '90' ? addDays(t, -89) : preset === 'year' ? `${t.slice(0, 4)}-01-01` : `${t.slice(0, 7)}-01`);
  const to = one(sp.to) || t;
  const db = await getDb();
  const b = schema.bookings;
  const tz = company.config.company.timezone;
  const day = (col: unknown) => sql`(${col} at time zone ${tz})::date`;
  const inRange = and(eq(b.companyId, company.id), gte(b.date, from), lte(b.date, to), ...(loc ? [eq(b.locationId, loc)] : []));
  const fmt = moneyFor(company.config);
  const count = (n: number) => String(n);
  const [[k], byService, byFreq, byProvider, bySource, byDay, byWeek, [newCust], [leads], [coupon], [refs]] = await Promise.all([
    db.select({
      revenue: sql<number>`coalesce(sum(${b.totalCents}) filter (where ${b.status} = 'completed'),0)`,
      jobs: sql<number>`count(*) filter (where ${b.status} = 'completed')`,
      booked: sql<number>`coalesce(sum(${b.totalCents}) filter (where ${b.status} in ('scheduled','completed')),0)`,
      cancels: sql<number>`count(*) filter (where ${b.status} = 'cancelled')`,
      fees: sql<number>`coalesce(sum(${b.cancelFeeCents}) filter (where ${b.status} = 'cancelled'),0)`,
      pay: sql<number>`coalesce(sum(${b.providerPayCents}) filter (where ${b.status} = 'completed'),0)`,
      tips: sql<number>`coalesce(sum((${b.flags}->>'tipCents')::int) filter (where ${b.status} = 'completed'),0)`,
      collected: sql<number>`coalesce(sum(case when ${b.status} = 'cancelled' then ${b.cancelFeeCents} else ${b.totalCents} end) filter (where ${b.paymentStatus} in ('charged','cash_paid')),0)`,
      unpaid: sql<number>`coalesce(sum(${b.totalCents}) filter (where ${b.status} = 'completed' and ${b.paymentStatus} in ('unpaid','declined','held')),0)`,
      recurring: sql<number>`count(*) filter (where ${b.status} = 'completed' and ${b.seriesId} is not null)`,
    }).from(b).where(inRange),
    db.select({ k: sql<string>`${b.selection}->>'serviceId'`, n: sql<number>`count(*)`, v: sql<number>`coalesce(sum(${b.totalCents}),0)` }).from(b).where(and(inRange, eq(b.status, 'completed'))).groupBy(sql`1`),
    db.select({ k: sql<string>`${b.selection}->>'frequencyId'`, n: sql<number>`count(*)`, v: sql<number>`coalesce(sum(${b.totalCents}),0)` }).from(b).where(and(inRange, sql`${b.status} in ('scheduled','completed')`)).groupBy(sql`1`),
    db.select({ id: b.providerId, n: sql<number>`count(*)`, v: sql<number>`coalesce(sum(${b.totalCents}),0)`, pay: sql<number>`coalesce(sum(${b.providerPayCents}),0)` }).from(b).where(and(inRange, eq(b.status, 'completed'))).groupBy(b.providerId),
    db.select({ k: sql<string>`${b.source}->>'channel'`, n: sql<number>`count(*)`, v: sql<number>`coalesce(sum(${b.totalCents}),0)` }).from(b).where(and(eq(b.companyId, company.id), gte(day(b.createdAt), from), lte(day(b.createdAt), to), sql`${b.status} <> 'draft'`)).groupBy(sql`1`),
    db.select({ k: sql<number>`extract(dow from ${b.date}::date)::int`, n: sql<number>`count(*)` }).from(b).where(and(inRange, sql`${b.status} in ('scheduled','completed')`)).groupBy(sql`1`),
    db.select({ k: sql<string>`to_char(date_trunc('week', ${b.date}::date), 'YYYY-MM-DD')`, v: sql<number>`coalesce(sum(${b.totalCents}),0)` }).from(b).where(and(inRange, eq(b.status, 'completed'))).groupBy(sql`1`).orderBy(sql`1`),
    db.select({ n: sql<number>`count(*)` }).from(schema.users).where(and(eq(schema.users.companyId, company.id), eq(schema.users.role, 'customer'), gte(day(schema.users.createdAt), from), lte(day(schema.users.createdAt), to))),
    db.select({ n: sql<number>`count(*)`, won: sql<number>`count(*) filter (where ${schema.leads.status} = 'won')`, abandoned: sql<number>`count(*) filter (where ${schema.leads.kind} = 'abandoned')`, abWon: sql<number>`count(*) filter (where ${schema.leads.kind} = 'abandoned' and ${schema.leads.status} = 'won')` }).from(schema.leads).where(and(eq(schema.leads.companyId, company.id), gte(day(schema.leads.createdAt), from), lte(day(schema.leads.createdAt), to), sql`${schema.leads.kind} <> 'applicant'`)),
    db.select({ n: sql<number>`count(*) filter (where ${b.flags}->>'couponCode' is not null)`, v: sql<number>`coalesce(sum((${b.flags}->>'couponCents')::int),0)`, d: sql<number>`coalesce(sum((${b.flags}->>'dailyDiscountCents')::int),0)` }).from(b).where(and(inRange, sql`${b.status} in ('scheduled','completed')`)),
    db.select({ n: sql<number>`count(*) filter (where ${schema.credits.amountCents} > 0 and ${schema.credits.reason} like 'Referral:%')`, v: sql<number>`coalesce(sum(${schema.credits.amountCents}) filter (where ${schema.credits.amountCents} > 0 and ${schema.credits.reason} like 'Referral:%'),0)` }).from(schema.credits).where(and(eq(schema.credits.companyId, company.id), gte(day(schema.credits.createdAt), from), lte(day(schema.credits.createdAt), to))),
  ]);
  const providers = await db.select().from(schema.users).where(and(eq(schema.users.companyId, company.id), eq(schema.users.role, 'provider')));
  const pname = (id: number | null) => (id ? (providers.find((p) => p.id === id) ? fullName(providers.find((p) => p.id === id)!) : `#${id}`) : 'Unassigned');
  const svcName = (id: string) => company.config.services.find((s) => s.id === id)?.name ?? id;
  const freqName = (id: string) => company.config.frequencies.find((f) => f.id === id)?.label ?? id;
  const revenue = Number(k.revenue), jobs = Number(k.jobs), pay = Number(k.pay);
  const Card = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="card p-5"><h2 className="mb-3 font-semibold">{title}</h2>{children}</section>;
  return (
    <>
      <PageHeader title="Reports" sub={`${from} to ${to}. Revenue counts completed jobs by job date.`} />
      <form className="mb-5 flex flex-wrap items-end gap-2">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 max-sm:w-[calc(100%+2rem)] sm:mx-0 sm:px-0 sm:pb-0">{[['', 'This month'], ['7', 'Last 7 days'], ['90', 'Last 90 days'], ['year', 'This year']].map(([v, l]) => <a key={v} href={`/admin/reports${v ? `?p=${v}` : ''}`} className={`btn-ghost btn-sm ${preset === v && !one(sp.from) ? 'border-brand-500! bg-brand-50 text-brand-700' : ''}`}>{l}</a>)}</div>
        <label className="max-sm:min-w-0 max-sm:flex-1"><span className="label">From</span><input type="date" name="from" defaultValue={from} className="input" /></label>
        <label className="max-sm:min-w-0 max-sm:flex-1"><span className="label">To</span><input type="date" name="to" defaultValue={to} className="input" /></label><button className="btn-ghost">Show</button>
      </form>
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Stat label="Revenue (completed)" value={fmt(revenue)} /><Stat label="Jobs completed" value={jobs} /><Stat label="Average job" value={fmt(jobs ? Math.round(revenue / jobs) : 0)} />
        <Stat label="Provider pay" value={fmt(pay)} /><Stat label="Gross margin" value={`${fmt(revenue - pay)}${revenue ? ` (${Math.round(((revenue - pay) / revenue) * 100)}%)` : ''}`} /><Stat label="Booked (incl. upcoming)" value={fmt(Number(k.booked))} />
        <Stat label="Collected" value={fmt(Number(k.collected))} /><Stat label="Completed, not paid" value={fmt(Number(k.unpaid))} tone={Number(k.unpaid) ? 'warn' : undefined} href="/admin/charges" /><Stat label="Tips" value={fmt(Number(k.tips))} />
        <Stat label="Cancellations" value={`${Number(k.cancels)} · ${fmt(Number(k.fees))} fees`} /><Stat label="New customers" value={Number(newCust.n)} /><Stat label="Recurring share" value={jobs ? `${Math.round((Number(k.recurring) / jobs) * 100)}%` : '–'} />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Revenue by week">{byWeek.length ? <Bars fmt={fmt} rows={byWeek.map((r) => ({ label: `Week of ${r.k.slice(5)}`, value: Number(r.v) }))} /> : <p className="text-muted">No completed jobs.</p>}</Card>
        <Card title="Revenue by service">{byService.length ? <Bars fmt={fmt} rows={byService.map((r) => ({ label: svcName(r.k), value: Number(r.v), sub: `${r.n} jobs` }))} /> : <p className="text-muted">No data.</p>}</Card>
        <Card title="Providers">{byProvider.length ? <table className="table"><thead><tr><th>Provider</th><th>Jobs</th><th>Revenue</th><th className="text-right">Pay</th></tr></thead><tbody>{byProvider.map((r) => <tr key={String(r.id)}><td>{pname(r.id)}</td><td>{Number(r.n)}</td><td>{fmt(Number(r.v))}</td><td className="text-right">{fmt(Number(r.pay))}</td></tr>)}</tbody></table> : <p className="text-muted">No data.</p>}</Card>
        <Card title="Bookings by frequency">{byFreq.length ? <Bars fmt={count} rows={byFreq.map((r) => ({ label: freqName(r.k), value: Number(r.n), sub: fmt(Number(r.v)) }))} /> : <p className="text-muted">No data.</p>}</Card>
        <Card title="Where bookings came from (by booking date)">{bySource.length ? <Bars fmt={count} rows={bySource.map((r) => ({ label: { form: 'Online form', admin: 'Office', customer: 'Customer dashboard', recurring: 'Recurring visits' }[r.k] ?? r.k, value: Number(r.n), sub: fmt(Number(r.v)) }))} /> : <p className="text-muted">No data.</p>}</Card>
        <Card title="Busy days"><Bars fmt={count} rows={WEEKDAYS.map((d, i) => ({ label: d, value: Number(byDay.find((r) => Number(r.k) === i)?.n ?? 0) }))} /></Card>
        <Card title="Growth">
          <dl className="space-y-1.5">
            <div className="flex justify-between"><dt className="text-muted">Leads in</dt><dd>{Number(leads.n)} ({Number(leads.won)} won)</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Abandoned forms saved</dt><dd>{Number(leads.abWon)} of {Number(leads.abandoned)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Coupon bookings</dt><dd>{Number(coupon.n)} · {fmt(Number(coupon.v))} off</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Daily discounts given</dt><dd>{fmt(Number(coupon.d))}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Referral rewards</dt><dd>{Number(refs.n)} · {fmt(Number(refs.v))}</dd></div>
          </dl>
        </Card>
      </div>
    </>
  );
}
