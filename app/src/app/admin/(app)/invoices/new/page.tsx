import { and, desc, eq, inArray } from 'drizzle-orm';
import { requireAdmin, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { PageHeader, Flash } from '@/components/ui';
import { ListEditor } from '@/components/ListEditor';
import { formatDate, moneyFor } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { createInvoiceAction } from '../../growth-actions';

export const metadata = { title: 'New invoice' };

export default async function NewInvoice({ searchParams }: { searchParams: SP }) {
  const { company, settings } = await requireAdmin();
  const sp = await searchParams;
  const cid = Number(one(sp.customer)) || 0;
  const db = await getDb();
  const customers = await db.select().from(schema.users).where(and(eq(schema.users.companyId, company.id), eq(schema.users.role, 'customer'), eq(schema.users.active, true))).orderBy(schema.users.firstName);
  const unpaid = cid ? await db.select().from(schema.bookings).where(and(eq(schema.bookings.customerId, cid), inArray(schema.bookings.status, ['completed', 'scheduled', 'cancelled']), inArray(schema.bookings.paymentStatus, ['unpaid', 'declined']))).orderBy(desc(schema.bookings.date)).limit(60) : [];
  const fmt = moneyFor(company.config);
  return (
    <>
      <Flash error={one(sp.error) || undefined} />
      <PageHeader title="New invoice" />
      <form className="mb-4 flex max-w-xl gap-2"><select name="customer" defaultValue={cid || ''} className="input"><option value="">Choose a customer</option>{customers.map((c) => <option key={c.id} value={c.id}>{fullName(c)} ({c.email})</option>)}</select><button className="btn-ghost">Choose</button></form>
      {cid > 0 && (
        <form action={createInvoiceAction} className="card max-w-3xl space-y-5 p-5">
          <input type="hidden" name="customerId" value={cid} />
          <fieldset><legend className="label">Unpaid visits to include</legend>
            {unpaid.length === 0 ? <p className="text-muted">No unpaid visits.</p> : <div className="space-y-1">{unpaid.filter((b) => b.status !== 'cancelled' || b.cancelFeeCents > 0).map((b) => <label key={b.id} className="flex items-center gap-2"><input type="checkbox" name="bookingIds" value={b.id} defaultChecked={b.status === 'completed'} /> {formatDate(b.date, settings.general.dateFormat)} · #{b.reference} · {b.status} · {fmt(b.status === 'cancelled' ? b.cancelFeeCents : b.totalCents)}</label>)}</div>}
          </fieldset>
          <div><span className="label">Other lines</span><ListEditor name="items" initial={[]} blank={{ label: '', cents: 0 }} addLabel="Add line" columns={[{ key: 'label', label: 'Description' }, { key: 'cents', label: 'Amount $', type: 'number', width: '140px' }]} /></div>
          <div className="grid gap-3 sm:grid-cols-2"><label><span className="label">Due date</span><input type="date" name="dueDate" className="input" /></label></div>
          <label className="block"><span className="label">Note on the invoice</span><textarea name="note" rows={2} className="input" placeholder="Thank you for your business." /></label>
          <div className="flex gap-2"><button className="btn-ghost">Save as draft</button><button name="send" value="1" className="btn-primary">Create and email</button></div>
        </form>
      )}
    </>
  );
}
