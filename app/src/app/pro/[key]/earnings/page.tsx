import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { requireProvider } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { today } from '@/lib/queries';
import { PublicShell } from '@/components/PublicShell';
import { Stat } from '@/components/ui';
import { addDays, duration, longDate, moneyFor } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { proNav, ProRight } from '../nav';

export const metadata = { title: 'Earnings' };

export default async function ProEarnings({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: SP }) {
  const key = (await params).key;
  const { company, user, settings, impersonatorId } = await requireProvider(key);
  const sp = await searchParams;
  const t = today(company);
  const from = one(sp.from) || addDays(t, -13), to = one(sp.to) || t;
  const db = await getDb();
  const b = schema.bookings;
  const [rows, [tot], reviews] = await Promise.all([
    db.select().from(b).where(and(eq(b.providerId, user.id), eq(b.status, 'completed'), gte(b.date, from), lte(b.date, to))).orderBy(desc(b.date)),
    db.select({ jobs: sql<number>`count(*)`, pay: sql<number>`coalesce(sum(${b.providerPayCents}),0)`, tips: sql<number>`coalesce(sum((${b.flags}->>'tipCents')::int),0)`, min: sql<number>`coalesce(sum(${b.durationMin}+${b.timeAdjustMin}),0)` }).from(b).where(and(eq(b.providerId, user.id), eq(b.status, 'completed'), gte(b.date, from), lte(b.date, to))),
    settings.provider.seeRatings ? db.select().from(schema.reviews).where(eq(schema.reviews.providerId, user.id)).orderBy(desc(schema.reviews.createdAt)).limit(30) : Promise.resolve([]),
  ]);
  const fmt = moneyFor(company.config);
  const avg = reviews.length ? (reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(1) : '–';
  return (
    <PublicShell company={company} nav={proNav(key, 'earnings', settings.scheduling.providersSeeUnassigned)} right={<ProRight k={key} name={user.firstName} impersonating={!!impersonatorId} />}>
      <h1 className="mb-4 text-[22px] font-semibold">Earnings</h1>
      <form className="mb-4 flex flex-wrap items-end gap-2"><label><span className="label">From</span><input type="date" name="from" defaultValue={from} className="input" /></label><label><span className="label">To</span><input type="date" name="to" defaultValue={to} className="input" /></label><button className="btn-ghost">Show</button></form>
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Jobs" value={Number(tot.jobs)} /><Stat label="Hours" value={duration(Number(tot.min))} /><Stat label="Earned" value={fmt(Number(tot.pay))} /><Stat label="Of which tips" value={fmt(Number(tot.tips))} />
      </div>
      <div className="card mb-6 overflow-x-auto"><table className="table"><thead><tr><th>Date</th><th>Area</th><th className="text-right">Pay</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><td>{longDate(r.date, company.config.company.locale)}</td><td>{r.address.city}</td><td className="text-right">{r.providerPayCents != null ? fmt(r.providerPayCents) : '–'}</td></tr>)}</tbody></table></div>
      {settings.provider.seeRatings && <>
        <h2 className="mb-3 text-[18px] font-semibold">Reviews · {avg} ★</h2>
        <div className="card">{reviews.length === 0 ? <p className="p-5 text-muted">No reviews yet.</p> : reviews.map((r) => <div key={r.id} className="border-b border-line px-5 py-3 last:border-0"><span className="text-amber-500">{'★'.repeat(r.rating)}<span className="text-zinc-300">{'★'.repeat(5 - r.rating)}</span></span><p>{r.comment}</p></div>)}</div>
      </>}
    </PublicShell>
  );
}
