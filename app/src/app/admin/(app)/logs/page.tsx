import Link from 'next/link';
import { and, desc, eq, ilike, or, type SQL } from 'drizzle-orm';
import { requireAdmin } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { PageHeader, Empty, Tabs } from '@/components/ui';
import { one, type SP } from '@/lib/params';

export const metadata = { title: 'Logs' };
const LINK: Record<string, string> = { booking: '/admin/bookings/', customer: '/admin/customers/', provider: '/admin/providers/', lead: '/admin/leads/', invoice: '/admin/invoices/' };

export default async function Logs({ searchParams }: { searchParams: SP }) {
  const { company } = await requireAdmin();
  const sp = await searchParams;
  const tab = one(sp.tab) || 'system';
  const q = one(sp.q).trim();
  const db = await getDb();
  let body: React.ReactNode;
  if (tab === 'messages') {
    const m = schema.messages;
    const where: SQL[] = [eq(m.companyId, company.id)];
    if (q) where.push(or(ilike(m.to, `%${q}%`), ilike(m.subject, `%${q}%`))!);
    const rows = await db.select().from(m).where(and(...where)).orderBy(desc(m.createdAt)).limit(300);
    body = rows.length === 0 ? <Empty>No messages yet.</Empty> : (
      <table className="table min-w-[800px]"><thead><tr><th>When</th><th>Type</th><th>To</th><th>Message</th><th>Status</th></tr></thead>
        <tbody>{rows.map((x) => <tr key={x.id}><td className="whitespace-nowrap">{x.createdAt.toLocaleString()}</td><td className="uppercase">{x.channel}</td><td>{x.to}</td>
          <td><details><summary className="cursor-pointer">{x.subject || x.body.slice(0, 70)}</summary><pre className="mt-2 whitespace-pre-wrap font-sans text-[13px] text-muted">{x.body}</pre></details><span className="flex gap-3">{x.channel === 'email' && <a href={`/admin/logs-email/${x.id}`} target="_blank" className="text-[12px] text-brand-700 hover:underline">See design</a>}{x.bookingId && <Link href={`/admin/bookings/${x.bookingId}`} className="text-[12px] text-brand-700 hover:underline">booking</Link>}</span></td>
          <td className={x.status === 'failed' ? 'text-red-700' : x.status === 'logged' ? 'text-amber-700' : 'text-emerald-700'}>{x.status === 'logged' ? 'Logged only' : x.status}{x.error && <div className="text-[12px]">{x.error}</div>}</td></tr>)}</tbody></table>
    );
  } else {
    const l = schema.activityLogs;
    const where: SQL[] = [eq(l.companyId, company.id)];
    if (q) where.push(or(ilike(l.actorName, `%${q}%`), ilike(l.action, `%${q}%`))!);
    const rows = await db.select().from(l).where(and(...where)).orderBy(desc(l.createdAt)).limit(400);
    body = rows.length === 0 ? <Empty>Nothing logged yet.</Empty> : (
      <table className="table min-w-[760px]"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead>
        <tbody>{rows.map((x) => <tr key={x.id}><td className="whitespace-nowrap">{x.createdAt.toLocaleString()}</td><td>{x.actorName}</td>
          <td>{x.entityId && LINK[x.entity] ? <Link href={`${LINK[x.entity]}${x.entityId}`} className="text-brand-700 hover:underline">{x.action}</Link> : x.action}</td>
          <td className="text-[13px] text-muted">{Object.entries(x.details).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`).join(' · ')}</td></tr>)}</tbody></table>
    );
  }
  return (
    <>
      <PageHeader title="Logs" sub="Who changed what, and every email and text the system sent. Messages marked “Logged only” were not sent because email or SMS isn't set up yet." />
      <Tabs current={tab} items={[{ key: 'system', label: 'System log', href: '/admin/logs' }, { key: 'messages', label: 'Email & SMS log', href: '/admin/logs?tab=messages' }]} />
      <form className="mb-4 flex gap-2"><input type="hidden" name="tab" value={tab} /><input name="q" defaultValue={q} className="input max-w-sm" placeholder="Search" /><button className="btn-ghost">Search</button></form>
      <div className="card overflow-x-auto">{body}</div>
    </>
  );
}
