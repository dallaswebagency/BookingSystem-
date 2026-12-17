import Link from 'next/link';
import { healthList, runHealthAlert } from '@/lib/health';
import { requireSuper } from '@/lib/super';
import { PageHeader, Empty, Flash } from '@/components/ui';
import { one, type SP } from '@/lib/params';
import { redirect } from 'next/navigation';
import { recentErrors, clearErrors } from '@/lib/errors';
import { revalidatePath } from 'next/cache';

export const metadata = { title: 'Health' };

async function clearErrorsAction() {
  'use server';
  const sa = await requireSuper();
  if (sa.agencyId) return;
  await clearErrors();
  revalidatePath('/super/health');
}

async function sendNowAction() {
  'use server';
  const sa = await requireSuper();
  if (sa.agencyId) redirect('/super/health');
  const r = await runHealthAlert(true);
  redirect(`/super/health?msg=${encodeURIComponent(`Sent to ${r.sent} platform admin${r.sent === 1 ? '' : 's'}.`)}`);
}

export default async function Health({ searchParams }: { searchParams: SP }) {
  const sa = await requireSuper();
  const sp = await searchParams;
  const list = await healthList(sa.agencyId);
  const errors = sa.agencyId ? [] : await recentErrors();
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} />
      <PageHeader title="Usage health" sub="Companies going quiet, most at risk first. A call this week can save them. Platform admins get this list by email every Monday."
        actions={!sa.agencyId ? <form action={sendNowAction}><button className="btn-ghost">Email me the list now</button></form> : undefined} />
      <div className="card overflow-hidden">
        {list.length === 0 ? <Empty>Every active company is busy. Nothing to follow up on.</Empty> : (
          <table className="table"><thead><tr><th>Company</th><th>Owner</th><th>Why</th><th>Risk</th></tr></thead>
            <tbody>{list.map(({ row, reasons, score }) => (
              <tr key={row.id}><td><Link href={`/super/companies/${row.id}`} className="font-semibold text-brand-700 hover:underline">{row.name}</Link></td>
                <td>{row.ownerName}<div className="text-[12.5px] text-muted">{row.ownerEmail}</div></td>
                <td><ul className="space-y-0.5">{reasons.map((r) => <li key={r}>{r}</li>)}</ul></td>
                <td><span className={`pill ${score >= 4 ? 'bg-red-50 text-red-700' : score >= 2 ? 'bg-amber-50 text-amber-700' : 'bg-zinc-100 text-zinc-600'}`}>{score >= 4 ? 'High' : score >= 2 ? 'Medium' : 'Low'}</span></td></tr>
            ))}</tbody></table>
        )}
      </div>
      {!sa.agencyId && (
        <section className="mt-8">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div><h2 className="text-[17px] font-bold">Recent server errors</h2>
              <p className="text-[14px] text-muted">Grouped by error and page. You get an email the first time a new one happens.</p></div>
            {errors.length > 0 && <form action={clearErrorsAction}><button className="btn-ghost btn-sm">Clear list</button></form>}
          </div>
          <div className="card overflow-hidden">
            {errors.length === 0 ? <Empty>No server errors. All quiet.</Empty> : (
              <table className="table"><thead><tr><th>Error</th><th>Page</th><th>Times</th><th>Last seen</th></tr></thead>
                <tbody>{errors.map((e) => (
                  <tr key={e.id}><td className="max-w-[420px]"><span className="line-clamp-2 font-medium">{e.message}</span>{e.digest && <div className="font-mono text-[12px] text-muted">Ref {e.digest}</div>}</td>
                    <td className="font-mono text-[13px]">{e.path || '-'}</td>
                    <td><span className={`pill ${e.count > 10 ? 'bg-red-50 text-red-700' : 'bg-zinc-100 text-zinc-600'}`}>{e.count}</span></td>
                    <td className="whitespace-nowrap text-[13.5px]">{e.lastAt.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td></tr>
                ))}</tbody></table>
            )}
          </div>
        </section>
      )}
    </>
  );
}
