import Link from 'next/link';
import { desc, eq } from 'drizzle-orm';
import { requireAdmin, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { PageHeader, Empty, Flash } from '@/components/ui';
import { moneyFor } from '@/lib/format';
import { one, type SP } from '@/lib/params';

export const metadata = { title: 'Invoices' };

export default async function Invoices({ searchParams }: { searchParams: SP }) {
  const { company } = await requireAdmin();
  const sp = await searchParams;
  const db = await getDb();
  const rows = await db.select({ i: schema.invoices, c: schema.users }).from(schema.invoices).innerJoin(schema.users, eq(schema.invoices.customerId, schema.users.id)).where(eq(schema.invoices.companyId, company.id)).orderBy(desc(schema.invoices.createdAt)).limit(300);
  const fmt = moneyFor(company.config);
  const tone = { draft: 'bg-zinc-100', sent: 'bg-sky-50 text-sky-700', paid: 'bg-emerald-50 text-emerald-700', void: 'bg-zinc-100 text-zinc-500' };
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} />
      <PageHeader title="Invoices" sub="Bill customers for one or more visits, for example monthly commercial clients. Customers can pay online from the link." actions={<Link href="/admin/invoices/new" className="btn-primary">New invoice</Link>} />
      <div className="card overflow-x-auto">{rows.length === 0 ? <Empty>No invoices yet.</Empty> : (
        <table className="table"><thead><tr><th>Number</th><th>Customer</th><th>Date</th><th>Due</th><th>Status</th><th className="text-right">Total</th></tr></thead>
          <tbody>{rows.map(({ i, c }) => <tr key={i.id}><td><Link href={`/admin/invoices/${i.id}`} className="font-medium text-brand-700 hover:underline">{i.number}</Link></td><td>{fullName(c)}</td><td>{i.createdAt.toLocaleDateString()}</td><td>{i.dueDate ?? '–'}</td><td><span className={`pill capitalize ${tone[i.status]}`}>{i.status}</span></td><td className="text-right">{fmt(i.totalCents)}</td></tr>)}</tbody></table>
      )}</div>
    </>
  );
}
