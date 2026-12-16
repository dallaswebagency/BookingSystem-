import Link from 'next/link';
import { notFound } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireAdmin } from '@/lib/auth';
import { ticketWithMessages } from '@/lib/support';
import { Flash } from '@/components/ui';
import { one, type SP } from '@/lib/params';
import { replyTicketAction } from '../actions';

export const metadata = { title: 'Help' };

export default async function HelpThread({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { company } = await requireAdmin();
  const sp = await searchParams;
  const data = await ticketWithMessages(Number((await params).id));
  if (!data || data.t.companyId !== company.id) notFound();
  if (data.t.unreadByCompany) { const db = await getDb(); await db.update(schema.supportTickets).set({ unreadByCompany: false }).where(eq(schema.supportTickets.id, data.t.id)); }
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} />
      <p className="mb-2"><Link href="/admin/help" className="text-[14px] text-brand-700">&lsaquo; All questions</Link></p>
      <h1 className="mb-4 text-[22px] font-semibold">{data.t.subject}</h1>
      <div className="max-w-3xl space-y-3">
        {data.messages.map((m) => (
          <div key={m.id} className={`rounded-2xl border px-4 py-3 ${m.fromSupport ? 'mr-8 border-brand-100 bg-brand-50' : 'ml-8 border-line bg-white'}`}>
            <div className="mb-1 text-[12.5px] text-muted"><b className="text-ink">{m.authorName}</b> · {m.createdAt.toLocaleString()}</div>
            <p className="whitespace-pre-line">{m.body}</p>
          </div>
        ))}
        <form action={replyTicketAction} className="card space-y-2 p-4">
          <input type="hidden" name="id" value={data.t.id} />
          <textarea name="body" rows={3} className="input" placeholder={data.t.status === 'closed' ? 'Write to reopen this conversation' : 'Write a reply'} required />
          <button className="btn-primary">Send</button>
        </form>
      </div>
    </>
  );
}
