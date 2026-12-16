import Link from 'next/link';
import { and, desc, eq, inArray, or, gt, sql } from 'drizzle-orm';
import { requireAdmin, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { listBookings, locWhere } from '@/lib/queries';
import { adminLocationId } from '@/lib/locations';
import { PageHeader, Tabs, PaymentPill, Empty, Flash } from '@/components/ui';
import { formatDate, moneyFor } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { bulkChargeAction, chargeAction, voidAction } from '../actions';

export const metadata = { title: 'Booking charges' };

export default async function Charges({ searchParams }: { searchParams: SP }) {
  const { company, settings, user } = await requireAdmin();
  const loc = await adminLocationId(user);
  const sp = await searchParams;
  const tab = one(sp.tab) || 'pending';
  const b = schema.bookings;
  const fmt = moneyFor(company.config);
  const db = await getDb();
  const base = `/admin/charges?tab=${tab}`;

  const pendingWhere = [or(eq(b.status, 'completed'), and(eq(b.status, 'cancelled'), gt(b.cancelFeeCents, 0)))!, inArray(b.paymentStatus, ['unpaid', 'held'])];
  const [counts] = await db.select({
    pending: sql<number>`count(*) filter (where (${b.status} = 'completed' or (${b.status} = 'cancelled' and ${b.cancelFeeCents} > 0)) and ${b.paymentStatus} in ('unpaid','held'))`,
    declined: sql<number>`count(*) filter (where ${b.paymentStatus} = 'declined')`,
    holds: sql<number>`count(*) filter (where ${b.paymentStatus} = 'held')`,
  }).from(b).where(and(eq(b.companyId, company.id), ...locWhere(loc)));

  const tabs = [
    { key: 'pending', label: 'Ready to charge', href: '/admin/charges?tab=pending', count: Number(counts.pending) },
    { key: 'declined', label: 'Declined', href: '/admin/charges?tab=declined', count: Number(counts.declined) },
    { key: 'holds', label: 'Card holds', href: '/admin/charges?tab=holds', count: Number(counts.holds) },
    { key: 'all', label: 'All charges', href: '/admin/charges?tab=all' },
  ];

  let body: React.ReactNode;
  if (tab === 'all') {
    const rows = await db.select({ ch: schema.charges, b: schema.bookings, c: schema.users }).from(schema.charges)
      .innerJoin(schema.bookings, eq(schema.charges.bookingId, schema.bookings.id)).innerJoin(schema.users, eq(schema.bookings.customerId, schema.users.id))
      .where(eq(schema.charges.companyId, company.id)).orderBy(desc(schema.charges.createdAt)).limit(300);
    body = rows.length === 0 ? <Empty>No charges yet.</Empty> : (
      <table className="table min-w-[760px]">
        <thead><tr><th>When</th><th>Customer</th><th>Booking</th><th>Type</th><th>Result</th><th className="text-right">Amount</th></tr></thead>
        <tbody>{rows.map(({ ch, b: bk, c }) => (
          <tr key={ch.id}>
            <td>{ch.createdAt.toLocaleString()}</td>
            <td>{fullName(c)}</td>
            <td><Link href={`/admin/bookings/${bk.id}`} className="text-brand-700 hover:underline">#{bk.reference}</Link><div className="text-muted">{formatDate(bk.date, settings.general.dateFormat)}</div></td>
            <td className="capitalize">{ch.kind === 'cash' ? 'Paid (manual)' : ch.kind}</td>
            <td>{ch.status === 'failed' ? <span className="text-red-700">Failed{ch.error ? `: ${ch.error}` : ''}</span> : <span className="text-emerald-700">OK</span>}{ch.status !== 'failed' && ch.error && <div className="text-[12px] text-muted">{ch.error}</div>}</td>
            <td className="text-right font-medium">{fmt(ch.amountCents)}</td>
          </tr>
        ))}</tbody>
      </table>
    );
  } else {
    const where = tab === 'declined' ? [eq(b.paymentStatus, 'declined')] : tab === 'holds' ? [eq(b.paymentStatus, 'held')] : pendingWhere;
    const rows = await listBookings(company.id, [...where, ...locWhere(loc)], 'desc', 300);
    body = rows.length === 0 ? <Empty>{tab === 'pending' ? 'Nothing waiting to be charged.' : tab === 'declined' ? 'No declined payments.' : 'No card holds right now.'}</Empty> : (
      <form action={bulkChargeAction}>
        <input type="hidden" name="back" value={base} />
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
          <span className="text-muted">Tick bookings to charge them together.</span>
          <button className="btn-primary btn-sm">Charge selected</button>
        </div>
        <table className="table min-w-[860px]">
          <thead><tr><th className="w-8"></th><th>Job date</th><th>Customer</th><th>Method</th><th>Status</th><th className="text-right">Amount</th><th></th></tr></thead>
          <tbody>{rows.map(({ b: bk, c }) => {
            const due = bk.status === 'cancelled' ? bk.cancelFeeCents : bk.totalCents;
            return (
              <tr key={bk.id}>
                <td><input type="checkbox" name="ids" value={bk.id} /></td>
                <td><Link href={`/admin/bookings/${bk.id}`} className="font-medium text-brand-700 hover:underline">{formatDate(bk.date, settings.general.dateFormat)}</Link><div className="text-muted">#{bk.reference}{bk.status === 'cancelled' && ' · cancellation fee'}</div></td>
                <td>{fullName(c)}<div className="text-muted">{c.email}</div></td>
                <td>{bk.paymentMethod === 'cash' ? settings.general.cashLabel : bk.stripePaymentMethod ? 'Card on file' : <span className="text-amber-700">No card</span>}</td>
                <td><PaymentPill status={bk.paymentStatus} /></td>
                <td className="text-right font-medium">{fmt(due)}</td>
                <td className="whitespace-nowrap text-right">
                  <button formAction={async (fd: FormData) => { 'use server'; fd.set('id', String(bk.id)); await chargeAction(fd); }} className="btn-ghost btn-sm">Charge</button>{' '}
                  <button formAction={async (fd: FormData) => { 'use server'; fd.set('id', String(bk.id)); fd.set('manual', '1'); await chargeAction(fd); }} className="btn-ghost btn-sm">Paid</button>{' '}
                  <button formAction={async (fd: FormData) => { 'use server'; fd.set('id', String(bk.id)); await voidAction(fd); }} className="btn-ghost btn-sm">Void</button>
                </td>
              </tr>
            );
          })}</tbody>
        </table>
      </form>
    );
  }

  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <PageHeader title="Booking charges" sub="Charge finished jobs and cancellation fees, sort out declined cards, and see every payment." actions={<Link href="/admin/invoices" className="btn-ghost">Invoices</Link>} />
      <Tabs items={tabs} current={tab} />
      <div className="card overflow-x-auto">{body}</div>
    </>
  );
}
