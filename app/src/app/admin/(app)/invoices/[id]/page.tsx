import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { requireAdmin, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { PageHeader, Flash } from '@/components/ui';
import { moneyFor } from '@/lib/format';
import { invoiceLink } from '@/lib/sign';
import { one, type SP } from '@/lib/params';
import { invoiceOpAction } from '../../growth-actions';

export const metadata = { title: 'Invoice' };

export default async function Invoice({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { company } = await requireAdmin();
  const sp = await searchParams;
  const db = await getDb();
  const [row] = await db.select({ i: schema.invoices, c: schema.users }).from(schema.invoices).innerJoin(schema.users, eq(schema.invoices.customerId, schema.users.id)).where(and(eq(schema.invoices.id, Number((await params).id)), eq(schema.invoices.companyId, company.id)));
  if (!row) notFound();
  const { i, c } = row;
  const fmt = moneyFor(company.config);
  const Op = ({ op, label, cls = 'btn-ghost' }: { op: string; label: string; cls?: string }) => <form action={invoiceOpAction}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="op" value={op} /><button className={cls}>{label}</button></form>;
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} />
      <Link href="/admin/invoices" className="text-muted hover:underline">← Invoices</Link>
      <PageHeader title={`Invoice ${i.number}`} sub={<span className="capitalize">{i.status}{i.paidAt ? ` on ${i.paidAt.toLocaleDateString()}` : ''}</span>} actions={<>
        <a href={invoiceLink(company.key, i.number, i.token)} target="_blank" className="btn-ghost">Customer view</a>
        {i.status !== 'void' && i.status !== 'paid' && <><Op op="send" label={i.status === 'draft' ? 'Email to customer' : 'Email again'} /><Op op="paid" label="Mark paid" cls="btn-primary" /><Op op="void" label="Void" cls="btn-danger" /></>}
      </>} />
      <div className="card max-w-3xl p-6">
        <div className="mb-5 flex justify-between gap-4"><div><b>{company.name}</b><div className="text-muted">{company.config.company.email}<br />{company.config.company.phone}</div></div><div className="text-right"><b>Bill to</b><div className="text-muted">{fullName(c)}<br />{c.email}<br />{c.address?.line1}</div></div></div>
        <table className="table"><thead><tr><th>Description</th><th className="text-right">Amount</th></tr></thead>
          <tbody>{i.items.map((it, k) => <tr key={k}><td>{it.bookingId ? <Link href={`/admin/bookings/${it.bookingId}`} className="hover:underline">{it.label}</Link> : it.label}</td><td className="text-right">{fmt(it.cents)}</td></tr>)}
            <tr><td className="text-right font-semibold">Total</td><td className="text-right text-[16px] font-semibold">{fmt(i.totalCents)}</td></tr></tbody></table>
        {i.dueDate && <p className="mt-3">Due {i.dueDate}</p>}
        {i.note && <p className="mt-3 text-muted">{i.note}</p>}
      </div>
    </>
  );
}
