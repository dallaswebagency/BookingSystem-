import Link from 'next/link';
import { requireAdmin, fullName } from '@/lib/auth';
import { folderWhere, listBookings, searchWhere, locWhere, type Folder } from '@/lib/queries';
import { adminLocationId } from '@/lib/locations';
import { PageHeader, StatusPill, PaymentPill, Empty } from '@/components/ui';
import { formatDate, moneyFor, selectionSummary, time12 } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { providerColor } from '@/components/Calendar';

const TITLES: Record<Folder, [string, string]> = {
  today: ["Today's bookings", 'Every job happening today, in arrival order.'],
  upcoming: ['Upcoming bookings', 'Everything that has not started yet. The top one is the next job.'],
  unassigned: ['Unassigned bookings', 'Jobs without a provider, including waiting-list requests. Assign them, or let providers take them from their dashboard.'],
  history: ['Job history', 'Completed jobs, newest first.'],
  cancelled: ['Cancellations', 'Cancelled bookings with the reason and any fee.'],
  drafts: ['Drafts', 'Bookings saved as drafts. Open one to finish it.'],
  all: ['All bookings', ''],
};

export default async function Bookings({ searchParams }: { searchParams: SP }) {
  const { company, settings, user } = await requireAdmin();
  const loc = await adminLocationId(user);
  const sp = await searchParams;
  const folder = (one(sp.folder) || 'upcoming') as Folder;
  const q = one(sp.q);
  const { where, order } = folderWhere(company, folder);
  const s = searchWhere(q);
  const rows = await listBookings(company.id, [...where, ...(s ? [s] : []), ...locWhere(loc)], order, 300);
  const fmt = moneyFor(company.config);
  const [title, sub] = TITLES[folder] ?? TITLES.all;

  return (
    <>
      <PageHeader title={title} sub={sub} actions={<>
        <a className="btn-ghost" href={`/admin/export/bookings?folder=${folder}`}>Download CSV</a>
        <Link href="/admin/bookings/new" className="btn-primary">Add booking</Link>
      </>} />
      <form className="mb-4 flex gap-2">
        <input type="hidden" name="folder" value={folder} />
        <input name="q" defaultValue={q} className="input max-w-md" placeholder="Search by name, email, phone, reference or address" />
        <button className="btn-ghost">Search</button>
      </form>
      <div className="card overflow-x-auto">
        {rows.length === 0 ? <Empty>No bookings here.</Empty> : (
          <table className="table min-w-[860px]">
            <thead><tr><th>Date</th><th>Customer</th><th>Service</th><th>Provider</th><th>Status</th><th className="text-right">Total</th></tr></thead>
            <tbody>
              {rows.map(({ b, c, p }) => {
                const w = company.config.schedule.windows.find((x) => x.id === b.windowId);
                const sum = selectionSummary(company.config, b.selection);
                return (
                  <tr key={b.id} className="hover:bg-canvas/60">
                    <td className="whitespace-nowrap"><Link href={`/admin/bookings/${b.id}`} className="font-medium text-brand-700 hover:underline">{formatDate(b.date, settings.general.dateFormat)}</Link><div className="text-muted">{w ? time12(w.start) : b.windowId}</div></td>
                    <td><Link href={`/admin/customers/${c.id}`} className="font-medium hover:underline">{fullName(c)}</Link><div className="text-muted">{c.phone || c.email}</div><div className="text-muted">{b.address.line1}, {b.address.city}</div></td>
                    <td>{sum.service}<div className="text-muted">{sum.freq}, {sum.rooms}</div><div className="text-[12px] text-muted">#{b.reference}</div></td>
                    <td>{p ? <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: providerColor(p) }} />{fullName(p)}</span> : <span className="text-pink-700">Unassigned</span>}</td>
                    <td className="space-y-1"><StatusPill status={b.status} unassigned={!b.providerId} waitlist={b.flags.waitlist} /><div><PaymentPill status={b.paymentStatus} /></div>
                      {b.status === 'cancelled' && <div className="text-[12px] text-muted">{b.cancelReason}</div>}</td>
                    <td className="text-right font-medium">{fmt(b.status === 'cancelled' ? b.cancelFeeCents : b.totalCents)}{b.status === 'cancelled' && <div className="text-[12px] text-muted">fee</div>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
