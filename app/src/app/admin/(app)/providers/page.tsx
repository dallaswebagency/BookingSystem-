import Link from 'next/link';
import { and, desc, eq, sql } from 'drizzle-orm';
import { requireAdmin, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { today } from '@/lib/queries';
import { PageHeader, Tabs, Empty, Flash, Avatar } from '@/components/ui';
import { providerColor } from '@/components/Calendar';
import { addDays, WEEKDAYS, moneyFor } from '@/lib/format';
import { one, type SP } from '@/lib/params';

export const metadata = { title: 'Providers' };

export default async function Providers({ searchParams }: { searchParams: SP }) {
  const { company } = await requireAdmin();
  const sp = await searchParams;
  const tab = one(sp.tab) || 'active';
  const u = schema.users, b = schema.bookings, r = schema.reviews;
  const t = today(company), weekEnd = addDays(t, 6);
  const db = await getDb();
  const rows = await db.select({
    u,
    week: sql<number>`(select count(*) from ${b} where ${b.providerId} = ${u.id} and ${b.status} = 'scheduled' and ${b.date} between ${t} and ${weekEnd})`,
    done: sql<number>`(select count(*) from ${b} where ${b.providerId} = ${u.id} and ${b.status} = 'completed')`,
    rating: sql<number | null>`(select round(avg(${r.rating})::numeric, 1) from ${r} where ${r.providerId} = ${u.id})`,
    ratings: sql<number>`(select count(*) from ${r} where ${r.providerId} = ${u.id})`,
  }).from(u).where(and(eq(u.companyId, company.id), eq(u.role, 'provider'), eq(u.active, tab === 'active'))).orderBy(desc(sql`(${u.profile}->>'priority')::int`), u.firstName);
  const fmt = moneyFor(company.config);
  const s = (await import('@/lib/settings')).withDefaults(company.settings);
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} />
      <PageHeader title="Providers" sub="The cleaners and teams who do the jobs. Set when they work, which services and areas they cover, and how they're paid." actions={<>
        <a href="/admin/export/providers" className="btn-ghost">Export CSV</a>
        <Link href="/admin/providers/new" className="btn-primary">Add provider</Link>
      </>} />
      <Tabs items={[{ key: 'active', label: 'Active', href: '/admin/providers' }, { key: 'inactive', label: 'Deactivated', href: '/admin/providers?tab=inactive' }]} current={tab} />
      {rows.length === 0 ? <div className="card"><Empty>{tab === 'active' ? <>No providers yet. <Link href="/admin/providers/new" className="text-brand-700 underline">Add your first provider</Link> so jobs can be assigned.</> : 'No deactivated providers.'}</Empty></div> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ u: p, week, done, rating, ratings }) => {
            const days = p.profile.hours ? Object.entries(p.profile.hours).filter(([, h]) => h).map(([d]) => WEEKDAYS[Number(d)].slice(0, 3)).join(', ') : 'Every day';
            const payType = p.profile.payType ?? s.provider.defaultPayType, rate = p.profile.payRate ?? s.provider.defaultPayRate;
            return (
              <Link key={p.id} href={`/admin/providers/${p.id}`} className="card block p-5 transition hover:border-brand-500">
                <div className="flex items-center gap-3">
                  <Avatar name={fullName(p)} color={providerColor(p)} />
                  <div className="min-w-0"><div className="font-semibold">{fullName(p)}</div><div className="truncate text-muted">{p.phone || p.email}</div></div>
                  {rating != null && <span className="ml-auto text-amber-600">★ {rating} <span className="text-muted">({Number(ratings)})</span></span>}
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-2 text-[13.5px]">
                  <div><dt className="text-muted">Jobs next 7 days</dt><dd className="font-medium">{Number(week)}</dd></div>
                  <div><dt className="text-muted">Jobs done</dt><dd className="font-medium">{Number(done)}</dd></div>
                  <div><dt className="text-muted">Works</dt><dd>{days}</dd></div>
                  <div><dt className="text-muted">Pay</dt><dd>{payType === 'percent' ? `${rate}% of job` : payType === 'hourly' ? `${fmt(rate * 100)}/hr` : `${fmt(rate * 100)} per job`}</dd></div>
                </dl>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
