import Link from 'next/link';
import { and, asc, eq, gte, inArray } from 'drizzle-orm';
import { requireAdmin, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { thread, markRead, personByPhone } from '@/lib/inbox';
import { Flash } from '@/components/ui';
import { longDate, windowLabel } from '@/lib/format';
import { today } from '@/lib/queries';
import { one, type SP } from '@/lib/params';
import { replyTextAction } from '../../feature-actions';

export const metadata = { title: 'Conversation' };

export default async function Thread({ params, searchParams }: { params: Promise<{ peer: string }>; searchParams: SP }) {
  const { company } = await requireAdmin();
  const peer = (await params).peer.replace(/\D/g, '');
  const sp = await searchParams;
  const msgs = await thread(company.id, peer);
  await markRead(company.id, peer);
  const db = await getDb();
  const uid = msgs.find((m) => m.userId)?.userId;
  const person = uid ? (await db.select().from(schema.users).where(eq(schema.users.id, uid)))[0] : await personByPhone(company.id, peer);
  const next = person?.role === 'customer'
    ? (await db.select().from(schema.bookings).where(and(eq(schema.bookings.customerId, person.id), inArray(schema.bookings.status, ['scheduled']), gte(schema.bookings.date, today(company)))).orderBy(asc(schema.bookings.date)).limit(1))[0]
    : undefined;
  const c = company.config;
  const quick = ['Thanks! See you then.', 'No problem, we have updated your booking.', `Please call us at ${c.company.phone || 'our office'}.`, 'On our way!'];
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><Link href="/admin/inbox" className="text-muted hover:underline">&larr; Inbox</Link>
          <h1 className="mt-1 text-[22px] font-semibold">{person ? fullName(person) : msgs[0]?.to ?? peer}</h1>
          <p className="text-muted">{person?.phone || msgs[0]?.to}{person && <> · <Link href={`/admin/${person.role === 'provider' ? 'providers' : 'customers'}/${person.id}`} className="underline">Open {person.role}</Link></>}{person?.profile.smsOptIn === false && <b className="ml-2 text-pink-700">Replied STOP</b>}</p></div>
        {next && <Link href={`/admin/bookings/${next.id}`} className="card px-4 py-2 text-[14px] hover:bg-canvas">Next visit: <b>{longDate(next.date, c.company.locale)}</b>, {windowLabel(c, next.windowId)}</Link>}
      </div>
      <div className="card flex flex-col gap-2 p-4">
        {msgs.length === 0 && <p className="text-muted">No messages yet.</p>}
        {msgs.map((m) => (
          <div key={m.id} className={`max-w-[80%] rounded-2xl px-3.5 py-2 ${m.direction === 'in' ? 'self-start bg-canvas' : 'self-end bg-brand-600 text-white'}`}>
            <p className="whitespace-pre-wrap">{m.body}</p>
            <p className={`mt-0.5 text-[11.5px] ${m.direction === 'in' ? 'text-muted' : 'text-white/75'}`}>{m.createdAt.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}{m.direction === 'out' && m.template !== 'reply' ? ` · ${m.template.replace(/_/g, ' ')}` : ''}{m.status === 'failed' ? ' · failed' : m.status === 'logged' ? ' · not sent (no Twilio)' : ''}</p>
          </div>
        ))}
      </div>
      <form action={replyTextAction} className="card sticky bottom-[calc(76px+env(safe-area-inset-bottom))] mt-3 space-y-2 p-3 shadow-lg lg:bottom-3 lg:shadow-none">
        <input type="hidden" name="peer" value={peer} />
        <div className="flex flex-wrap gap-1.5">{quick.map((q) => <button key={q} type="submit" name="body" value={q} className="rounded-full border border-line px-3 py-1 text-[13px] hover:bg-canvas">{q}</button>)}</div>
        <div className="flex gap-2"><textarea name="body" rows={2} className="input flex-1" placeholder="Type a reply" /><button className="btn-primary self-end">Send</button></div>
      </form>
    </>
  );
}
