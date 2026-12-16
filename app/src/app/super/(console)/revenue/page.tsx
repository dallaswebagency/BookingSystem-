import { redirect } from 'next/navigation';
import { desc, gte } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { mrr, platformSettings } from '@/lib/platform';
import { requireSuper } from '@/lib/super';
import { PageHeader, Stat } from '@/components/ui';

export const metadata = { title: 'Revenue' };

const fmt = (n: number, c: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency: c, maximumFractionDigits: 0 }).format(n);

export default async function Revenue() {
  const sa = await requireSuper();
  if (sa.agencyId) redirect('/super');
  const db = await getDb();
  const [p, m] = await Promise.all([platformSettings(), mrr()]);
  const companies = await db.select({ id: schema.companies.id, plan: schema.companies.plan, billingStatus: schema.companies.billingStatus, createdAt: schema.companies.createdAt }).from(schema.companies);
  const since = new Date(); since.setUTCMonth(since.getUTCMonth() - 11, 1); since.setUTCHours(0, 0, 0, 0);
  const events = await db.select().from(schema.billingEvents).where(gte(schema.billingEvents.createdAt, since)).orderBy(desc(schema.billingEvents.createdAt));
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(since); d.setUTCMonth(since.getUTCMonth() + i); return d.toISOString().slice(0, 7); });
  const paidByMonth = new Map<string, number>();
  const newByMonth = new Map<string, number>();
  for (const e of events) if (e.kind === 'payment' || e.kind === 'manual') paidByMonth.set(e.createdAt.toISOString().slice(0, 7), (paidByMonth.get(e.createdAt.toISOString().slice(0, 7)) ?? 0) + e.amountCents / 100);
  for (const c of companies) { const k = c.createdAt.toISOString().slice(0, 7); if (months.includes(k)) newByMonth.set(k, (newByMonth.get(k) ?? 0) + 1); }
  const maxPaid = Math.max(1, ...months.map((k) => paidByMonth.get(k) ?? 0));
  const maxNew = Math.max(1, ...months.map((k) => newByMonth.get(k) ?? 0));
  const paying = companies.filter((c) => c.billingStatus === 'active').length;
  const trials = companies.filter((c) => c.billingStatus === 'trialing').length;
  const d30 = Date.now() - 30 * 86400_000;
  const cancelled30 = new Set(events.filter((e) => e.kind === 'cancelled' && e.createdAt.getTime() > d30).map((e) => e.companyId)).size;
  const everTrial = new Set(events.filter((e) => e.kind === 'trial_started').map((e) => e.companyId));
  const everPaid = new Set(events.filter((e) => e.kind === 'payment' || e.kind === 'manual').map((e) => e.companyId));
  const converted = [...everTrial].filter((id) => everPaid.has(id)).length;
  const cur = p.plans[0]?.currency ?? 'USD';
  const mrrText = [...m].map(([c, v]) => fmt(v, c)).join(' + ') || fmt(0, cur);
  const label = (k: string) => new Date(k + '-15').toLocaleDateString('en-US', { month: 'short' });
  return (
    <>
      <PageHeader title="Revenue" sub="Subscription income from companies on Cleaning Digital." />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Monthly recurring revenue" value={mrrText} />
        <Stat label="Yearly run rate" value={[...m].map(([c, v]) => fmt(v * 12, c)).join(' + ') || fmt(0, cur)} />
        <Stat label="Paying companies" value={paying} />
        <Stat label="On free trial" value={trials} />
        <Stat label="Cancelled (30 days)" value={cancelled30} tone={cancelled30 ? 'warn' : undefined} />
        <Stat label="Trial to paid" value={everTrial.size ? `${Math.round((converted / everTrial.size) * 100)}%` : '-'} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-4 text-[16px] font-semibold">Payments received, last 12 months</h2>
          <div className="flex h-48 items-end gap-1.5">{months.map((k) => { const v = paidByMonth.get(k) ?? 0; return (
            <div key={k} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${k}: ${fmt(v, cur)}`}>
              <span className="text-[10.5px] text-muted">{v ? fmt(v, cur).replace('.00', '') : ''}</span>
              <div className="w-full rounded-t-md bg-brand-600" style={{ height: `${(v / maxPaid) * 80}%`, minHeight: v ? 4 : 1 }} />
              <span className="text-[11px] text-muted">{label(k)}</span>
            </div>); })}</div>
        </section>
        <section className="card p-5">
          <h2 className="mb-4 text-[16px] font-semibold">New companies per month</h2>
          <div className="flex h-48 items-end gap-1.5">{months.map((k) => { const v = newByMonth.get(k) ?? 0; return (
            <div key={k} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${k}: ${v}`}>
              <span className="text-[10.5px] text-muted">{v || ''}</span>
              <div className="w-full rounded-t-md bg-sky-500" style={{ height: `${(v / maxNew) * 80}%`, minHeight: v ? 4 : 1 }} />
              <span className="text-[11px] text-muted">{label(k)}</span>
            </div>); })}</div>
        </section>
        <section className="card overflow-hidden lg:col-span-2">
          <h2 className="border-b border-line px-5 py-3 text-[16px] font-semibold">By plan</h2>
          <table className="table"><thead><tr><th>Plan</th><th>Price</th><th>Paying</th><th className="text-right">Monthly</th></tr></thead>
            <tbody>{p.plans.map((x) => { const n = companies.filter((c) => c.billingStatus === 'active' && c.plan === x.id).length; return <tr key={x.id}><td>{x.name}{!x.active && <span className="ml-2 text-[12px] text-muted">(not on sale)</span>}</td><td>{fmt(x.price, x.currency)}</td><td>{n}</td><td className="text-right font-medium">{fmt(n * x.price, x.currency)}</td></tr>; })}</tbody></table>
        </section>
      </div>
    </>
  );
}
