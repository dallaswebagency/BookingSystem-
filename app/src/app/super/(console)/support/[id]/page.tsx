import Link from 'next/link';
import { notFound } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireSuper } from '@/lib/super';
import { ticketWithMessages } from '@/lib/support';
import { companyPlan } from '@/lib/platform';
import { Flash } from '@/components/ui';
import { one, type SP } from '@/lib/params';
import { supportReplyAction } from '../../../platform-actions';
import { openCompanyAction } from '../../../actions';

export const metadata = { title: 'Support' };

export default async function SupportThread({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const sa = await requireSuper();
  const sp = await searchParams;
  const data = await ticketWithMessages(Number((await params).id));
  if (!data) notFound();
  const db = await getDb();
  const [c] = await db.select().from(schema.companies).where(eq(schema.companies.id, data.t.companyId));
  if (!c || (sa.agencyId && c.agencyId !== sa.agencyId)) notFound();
  const [u] = data.t.userId ? await db.select().from(schema.users).where(eq(schema.users.id, data.t.userId)) : [];
  const plan = await companyPlan(c);
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <p className="mb-2"><Link href="/super/support" className="text-[14px] text-brand-700">&lsaquo; Support inbox</Link></p>
      <h1 className="mb-4 text-[22px] font-semibold">{data.t.subject}</h1>
      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="space-y-3">
          {data.messages.map((m) => (
            <div key={m.id} className={`rounded-2xl border px-4 py-3 ${m.fromSupport ? 'ml-8 border-brand-100 bg-brand-50' : 'mr-8 border-line bg-white'}`}>
              <div className="mb-1 text-[12.5px] text-muted"><b className="text-ink">{m.authorName}</b> · {m.createdAt.toLocaleString()}</div>
              <p className="whitespace-pre-line">{m.body}</p>
            </div>
          ))}
          <form action={supportReplyAction} className="card space-y-2 p-4">
            <input type="hidden" name="id" value={data.t.id} />
            <textarea name="body" rows={4} className="input" placeholder="Write a reply" />
            <div className="flex flex-wrap gap-2"><button className="btn-primary">Send reply</button><button name="close" value="1" className="btn-ghost">Send and close</button></div>
          </form>
        </div>
        <aside className="card h-fit space-y-2 p-4 text-[14px]">
          <h2 className="font-semibold">{c.name}</h2>
          {u && <p>{u.firstName} {u.lastName}<br /><span className="text-muted">{u.email}{u.phone ? ` · ${u.phone}` : ''}</span></p>}
          <p className="text-muted">{plan.label} · {c.status === 'suspended' ? 'Suspended' : 'Active'}</p>
          <div className="flex flex-wrap gap-2 pt-1"><Link href={`/super/companies/${c.id}`} className="btn-ghost btn-sm">Company page</Link>
            <form action={openCompanyAction}><input type="hidden" name="id" value={c.id} /><button className="btn-primary btn-sm">Open their dashboard</button></form></div>
        </aside>
      </div>
    </>
  );
}
