import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { ticketsForCompany } from '@/lib/support';
import { brandForCompany } from '@/lib/brand';
import { PageHeader, Flash, Empty } from '@/components/ui';
import { one, type SP } from '@/lib/params';
import { newTicketAction } from './actions';

export const metadata = { title: 'Help' };

export default async function Help({ searchParams }: { searchParams: SP }) {
  const { company } = await requireAdmin();
  const sp = await searchParams;
  const [tickets, brand] = await Promise.all([ticketsForCompany(company.id), brandForCompany(company)]);
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <PageHeader title="Help and support" sub={`Ask the ${brand.name} team anything: setup, billing, a bug or an idea. We reply here and by email.`} />
      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="card overflow-hidden">
          <h2 className="border-b border-line px-4 py-3 font-semibold">Your conversations</h2>
          {tickets.length === 0 ? <Empty>No questions yet.</Empty> : (
            <ul className="divide-y divide-line">{tickets.map((t) => (
              <li key={t.id}><Link href={`/admin/help/${t.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-canvas">
                <span className="min-w-0"><b className="block truncate">{t.subject}</b><span className="text-[12.5px] text-muted">Updated {t.updatedAt.toLocaleString()}</span></span>
                <span className="flex shrink-0 items-center gap-2">{t.unreadByCompany && <span className="pill bg-pink-50 text-pink-700">New reply</span>}<span className={`pill ${t.status === 'open' ? 'bg-sky-50 text-sky-700' : 'bg-zinc-100 text-zinc-600'}`}>{t.status === 'open' ? 'Open' : 'Closed'}</span></span>
              </Link></li>))}</ul>
          )}
        </div>
        <form action={newTicketAction} className="card h-fit space-y-3 p-5">
          <h2 className="text-[16px] font-semibold">New question</h2>
          <label className="block"><span className="label">Subject</span><input name="subject" className="input" required maxLength={160} placeholder="How do I add a second service area?" /></label>
          <label className="block"><span className="label">Message</span><textarea name="body" rows={6} className="input" required /></label>
          <button className="btn-primary">Send</button>
        </form>
      </div>
    </>
  );
}
