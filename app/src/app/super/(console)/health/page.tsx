import Link from 'next/link';
import { healthList, runHealthAlert } from '@/lib/health';
import { requireSuper } from '@/lib/super';
import { PageHeader, Empty, Flash } from '@/components/ui';
import { one, type SP } from '@/lib/params';
import { redirect } from 'next/navigation';

export const metadata = { title: 'Health' };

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
    </>
  );
}
