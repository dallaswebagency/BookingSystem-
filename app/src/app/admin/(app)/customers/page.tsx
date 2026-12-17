import Link from 'next/link';
import { and, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { requireAdmin, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { PageHeader, Tabs, Empty, Flash, Avatar } from '@/components/ui';
import { moneyFor, formatDate } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { importCustomersAction } from '../people-actions';

export const metadata = { title: 'Customers' };

export default async function Customers({ searchParams }: { searchParams: SP }) {
  const { company, settings } = await requireAdmin();
  const sp = await searchParams;
  const tab = one(sp.tab) || 'active';
  const q = one(sp.q).trim();
  const u = schema.users, b = schema.bookings;
  const where: SQL[] = [eq(u.companyId, company.id), eq(u.role, 'customer')];
  if (tab === 'active') where.push(eq(u.active, true), eq(u.blocked, false));
  if (tab === 'blocked') where.push(or(eq(u.blocked, true), sql`(${u.profile}->>'blockedFromBooking')::boolean`)!);
  if (tab === 'inactive') where.push(eq(u.active, false));
  if (tab === 'requests') where.push(sql`${u.profile}->>'deactivationRequested' is not null`, eq(u.active, true));
  if (q) where.push(or(ilike(u.firstName, `%${q}%`), ilike(u.lastName, `%${q}%`), ilike(u.email, `%${q}%`), ilike(u.phone, `%${q}%`), ilike(sql`${u.firstName} || ' ' || ${u.lastName}`, `%${q}%`))!);
  const db = await getDb();
  const rows = await db.select({
    u, bookings: sql<number>`(select count(*) from ${b} where ${b.customerId} = ${u.id} and ${b.status} in ('scheduled','completed'))`,
    spent: sql<number>`(select coalesce(sum(${b.totalCents}),0) from ${b} where ${b.customerId} = ${u.id} and ${b.status} = 'completed')`,
    next: sql<string | null>`(select min(${b.date}) from ${b} where ${b.customerId} = ${u.id} and ${b.status} = 'scheduled')`,
  }).from(u).where(and(...where)).orderBy(desc(u.createdAt)).limit(500);
  const fmt = moneyFor(company.config);
  const tabs = ['active', 'blocked', 'inactive', 'requests'].map((k) => ({ key: k, label: { active: 'Active', blocked: 'Blocked', inactive: 'Deactivated', requests: 'Deactivation requests' }[k]!, href: `/admin/customers?tab=${k}` }));
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <PageHeader title="Customers" sub="Everyone who has booked or been added. Open a customer to see their bookings, notes, credit and account." actions={<>
        <Link href="/admin/customers/import" className="btn-ghost">Import CSV</Link>
        <a href="/admin/export/customers" className="btn-ghost">Export CSV</a>
        <Link href="/admin/customers/new" className="btn-primary">Add customer</Link>
      </>} />
      <Tabs items={tabs} current={tab} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <form className="flex w-full gap-2 sm:w-auto"><input type="hidden" name="tab" value={tab} /><input name="q" defaultValue={q} className="input sm:w-80" placeholder="Name, email or phone" /><button className="btn-ghost">Search</button></form>
        <form action={importCustomersAction} className="hidden items-center gap-2 sm:flex"><input type="file" name="file" accept=".csv" className="text-[13px]" /><button className="btn-ghost btn-sm">Import CSV</button></form>
      </div>
      <div className="card overflow-x-auto">
        {rows.length === 0 ? <Empty>No customers here.</Empty> : (
          <table className="table min-w-[760px]">
            <thead><tr><th>Customer</th><th>Phone</th><th>Address</th><th>Bookings</th><th>Next visit</th><th className="text-right">Spent</th></tr></thead>
            <tbody>{rows.map(({ u: c, bookings, spent, next }) => (
              <tr key={c.id} className="hover:bg-canvas/60">
                <td><Link href={`/admin/customers/${c.id}`} className="flex items-center gap-2.5"><Avatar name={fullName(c)} /><span><span className="font-medium text-brand-700">{fullName(c)}</span><span className="block text-muted">{c.email}</span></span></Link></td>
                <td>{c.phone}</td>
                <td>{c.address ? <>{c.address.line1}<div className="text-muted">{c.address.city}</div></> : <span className="text-muted">None</span>}</td>
                <td>{Number(bookings)}</td>
                <td>{next ? formatDate(next, settings.general.dateFormat) : <span className="text-muted">None</span>}</td>
                <td className="text-right">{fmt(Number(spent))}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
