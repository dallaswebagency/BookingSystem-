import Link from 'next/link';
import { requireAdmin, fullName } from '@/lib/auth';
import { threads, smsReady } from '@/lib/inbox';
import { PageHeader, Empty, Flash } from '@/components/ui';
import { one, type SP } from '@/lib/params';

export const metadata = { title: 'Inbox' };
const when = (d: Date) => { const m = Math.round((Date.now() - d.getTime()) / 60000); return m < 1 ? 'now' : m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : d.toLocaleDateString([], { month: 'short', day: 'numeric' }); };

export default async function Inbox({ searchParams }: { searchParams: SP }) {
  const { company } = await requireAdmin();
  const sp = await searchParams;
  const filter = one(sp.filter) === 'unread' ? 'unread' : 'all';
  const list = await threads(company.id, filter);
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <PageHeader title="Text inbox" sub="Replies to your reminders and confirmations land here, matched to the customer or provider. Answer from here and it goes out from your business number." />
      {!smsReady(company) && <p className="card mb-4 border-amber-200 bg-amber-50 px-4 py-3">Texts aren't connected yet. Add your Twilio details in <Link href="/admin/settings/sms" className="underline">Settings &gt; SMS</Link> and paste the webhook link shown there into Twilio.</p>}
      <div className="mb-3 flex gap-1">{[['all', 'All'], ['unread', 'Unread']].map(([k, l]) => <Link key={k} href={`/admin/inbox?filter=${k}`} className={`rounded-lg px-3 py-1.5 ${k === filter ? 'bg-brand-50 font-semibold text-brand-700' : 'text-muted hover:bg-white'}`}>{l}</Link>)}</div>
      <div className="card divide-y divide-line">
        {list.length === 0 ? <Empty>No texts yet.</Empty> : list.map((t) => (
          <Link key={t.peer} href={`/admin/inbox/${t.peer}`} className="flex items-start gap-3 px-4 py-3 hover:bg-canvas/60">
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${t.unread ? 'bg-brand-600' : 'bg-transparent'}`} />
            <div className="min-w-0 flex-1">
              <div className="flex justify-between gap-3"><b className={t.unread ? '' : 'font-medium'}>{t.person ? fullName(t.person) : t.to}</b><span className="shrink-0 text-[12.5px] text-muted">{when(t.at)}</span></div>
              <div className="flex gap-2 text-[13px] text-muted">{t.person && <span className="capitalize">{t.person.role}</span>}<span>{t.to}</span>{t.unread > 0 && <span className="font-semibold text-brand-700">{t.unread} new</span>}</div>
              <p className="mt-0.5 truncate text-[14px]">{t.direction === 'out' ? <span className="text-muted">You: </span> : null}{t.body}</p>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
