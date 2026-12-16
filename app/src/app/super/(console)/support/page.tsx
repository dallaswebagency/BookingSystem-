import Link from 'next/link';
import { desc } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireSuper } from '@/lib/super';
import { PageHeader, Empty } from '@/components/ui';
import { one, type SP } from '@/lib/params';

export const metadata = { title: 'Support' };

export default async function Support({ searchParams }: { searchParams: SP }) {
  const sa = await requireSuper();
  const sp = await searchParams;
  const show = one(sp.show) || 'open';
  const db = await getDb();
  const companies = new Map((await db.select({ id: schema.companies.id, name: schema.companies.name, agencyId: schema.companies.agencyId }).from(schema.companies)).map((c) => [c.id, c]));
  const all = (await db.select().from(schema.supportTickets).orderBy(desc(schema.supportTickets.updatedAt)).limit(500)).filter((t) => !sa.agencyId || companies.get(t.companyId)?.agencyId === sa.agencyId);
  const rows = all.filter((t) => show === 'all' || t.status === show);
  return (
    <>
      <PageHeader title="Support inbox" sub="Questions companies send from Help in their dashboard. Replies go back to them in the app and by email." />
      <div className="mb-4 flex gap-2">{[['open', 'Open'], ['closed', 'Closed'], ['all', 'All']].map(([k, l]) => <Link key={k} href={`/super/support?show=${k}`} className={`btn-ghost btn-sm ${show === k ? 'border-brand-600! text-brand-700' : ''}`}>{l} ({k === 'all' ? all.length : all.filter((t) => t.status === k).length})</Link>)}</div>
      <div className="card overflow-hidden">
        {rows.length === 0 ? <Empty>Nothing here.</Empty> : (
          <ul className="divide-y divide-line">{rows.map((t) => (
            <li key={t.id}><Link href={`/super/support/${t.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-canvas">
              <span className="min-w-0"><b className="block truncate">{t.subject}</b><span className="text-[12.5px] text-muted">{companies.get(t.companyId)?.name} · {t.updatedAt.toLocaleString()}</span></span>
              <span className="flex shrink-0 gap-2">{t.unreadBySupport && t.status === 'open' && <span className="pill bg-pink-50 text-pink-700">Needs reply</span>}<span className={`pill ${t.status === 'open' ? 'bg-sky-50 text-sky-700' : 'bg-zinc-100 text-zinc-600'}`}>{t.status === 'open' ? 'Open' : 'Closed'}</span></span>
            </Link></li>))}</ul>
        )}
      </div>
    </>
  );
}
