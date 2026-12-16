import Link from 'next/link';
import { and, desc, eq, gte, lte, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { requireAdmin, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { PageHeader, Empty, Stat, Tabs } from '@/components/ui';
import { one, type SP } from '@/lib/params';

export const metadata = { title: 'Ratings' };
const provider = alias(schema.users, 'provider');

export default async function Reviews({ searchParams }: { searchParams: SP }) {
  const { company } = await requireAdmin();
  const sp = await searchParams;
  const tab = one(sp.tab) || 'all';
  const r = schema.reviews;
  const where: SQL[] = [eq(r.companyId, company.id)];
  if (tab === 'poor') where.push(lte(r.rating, 3));
  if (tab === 'good') where.push(gte(r.rating, 4));
  const db = await getDb();
  const [rows, [st]] = await Promise.all([
    db.select({ r, c: schema.users, p: provider }).from(r).innerJoin(schema.users, eq(r.customerId, schema.users.id)).leftJoin(provider, eq(r.providerId, provider.id)).where(and(...where)).orderBy(desc(r.createdAt)).limit(300),
    db.select({ n: sql<number>`count(*)`, avg: sql<number>`coalesce(round(avg(${r.rating})::numeric, 2), 0)`, five: sql<number>`count(*) filter (where ${r.rating} = 5)`, google: sql<number>`count(${r.googleClickedAt})`, poor: sql<number>`count(*) filter (where ${r.rating} <= 3)` }).from(r).where(eq(r.companyId, company.id)),
  ]);
  return (
    <>
      <PageHeader title="Ratings" sub="Every rating customers left after a job. Happy customers are sent to your Google page; poor ratings come to you privately and land in Leads so someone calls them." actions={<a href={`/reviews/${company.key}?embed=1`} target="_blank" className="btn-ghost">Reviews widget for your site</a>} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Ratings" value={Number(st.n)} /><Stat label="Average" value={`${st.avg} ★`} /><Stat label="Sent to Google" value={Number(st.google)} /><Stat label="3 stars or lower" value={Number(st.poor)} href="/admin/reviews?tab=poor" tone={Number(st.poor) ? 'warn' : undefined} />
      </div>
      <Tabs current={tab} items={[{ key: 'all', label: 'All', href: '/admin/reviews' }, { key: 'good', label: '4 and 5 stars', href: '/admin/reviews?tab=good' }, { key: 'poor', label: '3 stars or lower', href: '/admin/reviews?tab=poor' }]} />
      <div className="card">{rows.length === 0 ? <Empty>No ratings yet.</Empty> : <ul>{rows.map(({ r: x, c, p }) => (
        <li key={x.id} className="border-b border-line px-5 py-3.5 last:border-0">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[16px] text-amber-500">{'★'.repeat(x.rating)}<span className="text-zinc-300">{'★'.repeat(5 - x.rating)}</span></span><span className="text-muted">{x.createdAt.toLocaleDateString()}</span></div>
          <p className="mt-1">{x.comment || <span className="text-muted">No comment</span>}</p>
          <p className="mt-1 text-[13px] text-muted"><Link href={`/admin/customers/${c.id}`} className="hover:underline">{fullName(c)}</Link> · provider {p ? <Link href={`/admin/providers/${p.id}`} className="hover:underline">{fullName(p)}</Link> : 'none'} · <Link href={`/admin/bookings/${x.bookingId}`} className="hover:underline">booking</Link>{x.source === 'link' && ' · one-tap link'}{x.googleClickedAt && <span className="text-emerald-700"> · went to Google</span>}</p>
        </li>))}</ul>}</div>
    </>
  );
}
