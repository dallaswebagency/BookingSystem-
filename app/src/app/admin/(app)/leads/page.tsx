import Link from 'next/link';
import { and, desc, eq, sql } from 'drizzle-orm';
import { requireAdmin } from '@/lib/auth';
import { getDb, schema } from '@/db';
import type { LeadKind } from '@/db/schema';
import { LEAD_KINDS } from '@/lib/leads';
import { PageHeader, Tabs, Empty, Flash } from '@/components/ui';
import { moneyFor } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { addLeadAction } from '../growth-actions';

export const metadata = { title: 'Leads' };

const ago = (d: Date) => { const m = Math.round((Date.now() - d.getTime()) / 60000); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

export default async function Leads({ searchParams }: { searchParams: SP }) {
  const { company } = await requireAdmin();
  const sp = await searchParams;
  const hiring = one(sp.kind) === 'applicant';
  const kind = (one(sp.kind) || 'abandoned') as LeadKind;
  const status = one(sp.status) || 'open';
  const l = schema.leads;
  const db = await getDb();
  const [counts, rows] = await Promise.all([
    db.select({ kind: l.kind, n: sql<number>`count(*)` }).from(l).where(and(eq(l.companyId, company.id), eq(l.status, 'open'))).groupBy(l.kind),
    db.select().from(l).where(and(eq(l.companyId, company.id), eq(l.kind, kind), eq(l.status, status as 'open'))).orderBy(desc(l.updatedAt)).limit(300),
  ]);
  const count = Object.fromEntries(counts.map((c) => [c.kind, Number(c.n)]));
  const info = hiring ? { label: 'Hiring', hint: 'People who applied to work for you. Move them through your steps, then hire them as a provider in one click.' } : LEAD_KINDS.find((k) => k.kind === kind)!;
  const fmt = moneyFor(company.config);
  const steps = (await import('@/lib/leads')).stepsFor(company, kind);
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <PageHeader title={hiring ? 'Hiring' : 'Leads'} sub={info.hint} actions={<><a href="/admin/export/leads" className="btn-ghost">Export CSV</a>{hiring && <a href={`/apply/${company.key}`} target="_blank" className="btn-ghost">Application form</a>}</>} />
      {!hiring && <Tabs current={kind} items={LEAD_KINDS.map((k) => ({ key: k.kind, label: k.label, href: `/admin/leads?kind=${k.kind}`, count: count[k.kind] ?? 0 }))} />}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1">{['open', 'won', 'lost'].map((s) => <Link key={s} href={`/admin/leads?kind=${kind}&status=${s}`} className={`rounded-lg px-3 py-1.5 capitalize ${s === status ? 'bg-brand-50 font-semibold text-brand-700' : 'text-muted hover:bg-white'}`}>{s === 'won' ? (hiring ? 'Hired' : 'Won') : s}</Link>)}</div>
        <details className="relative"><summary className="btn-primary cursor-pointer list-none">Add {hiring ? 'applicant' : 'lead'}</summary>
          <form action={addLeadAction} className="card absolute right-0 z-10 mt-2 w-80 space-y-2 p-4 shadow-lg">
            <input type="hidden" name="kind" value={hiring ? 'applicant' : kind === 'abandoned' ? 'manual' : kind} />
            <input name="firstName" placeholder="First name" className="input" required /><input name="lastName" placeholder="Last name" className="input" />
            <input name="email" placeholder="Email" className="input" /><input name="phone" placeholder="Phone" className="input" />
            <textarea name="note" placeholder="Note" rows={2} className="input" /><button className="btn-primary w-full">Add</button>
          </form></details>
      </div>
      <div className="card overflow-x-auto">
        {rows.length === 0 ? <Empty>Nothing here.</Empty> : (
          <table className="table min-w-[820px]">
            <thead><tr><th>Name</th><th>Contact</th><th>{kind === 'abandoned' ? 'Got to' : 'Details'}</th><th>Step</th><th>Next action</th><th>Updated</th></tr></thead>
            <tbody>{rows.map((x) => {
              const d = x.data as { step?: string; quoteCents?: number; message?: string; city?: string };
              const overdue = x.nextActionAt && x.nextActionAt.getTime() < Date.now();
              return (
                <tr key={x.id} className="hover:bg-canvas/60">
                  <td><Link href={`/admin/leads/${x.id}`} className="font-medium text-brand-700 hover:underline">{`${x.firstName} ${x.lastName}`.trim() || x.email || x.phone}</Link>{x.customerId && <div className="text-[12px] text-muted">Existing customer</div>}</td>
                  <td>{x.phone && <a href={`tel:${x.phone}`} className="block hover:underline">{x.phone}</a>}<span className="text-muted">{x.email}</span></td>
                  <td>{kind === 'abandoned' ? <>{d.step ?? 'Form'}{d.quoteCents ? <div className="text-muted">{fmt(d.quoteCents)}</div> : null}</> : <span className="line-clamp-2 text-muted">{d.message || d.city || x.notes[x.notes.length - 1]?.text || ''}</span>}</td>
                  <td>{x.stage} <span className="text-[12px] text-muted">({steps.indexOf(x.stage) + 1}/{steps.length})</span></td>
                  <td className={overdue ? 'font-medium text-pink-700' : ''}>{x.nextActionAt ? x.nextActionAt.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : <span className="text-muted">Now</span>}</td>
                  <td className="text-muted">{ago(x.updatedAt)}{x.followUps.length > 0 && <div className="text-[12px]">Auto follow-up {x.followUps.join(', ')} sent</div>}</td>
                </tr>
              );
            })}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
