import Link from 'next/link';
import { companyRows, requireSuper } from '@/lib/super';
import { platformSettings } from '@/lib/platform';
import { Stat, Empty, Flash } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { one, type SP } from '@/lib/params';

export const metadata = { title: 'Companies' };

const money = (cents: number, cur: string | null) => new Intl.NumberFormat('en-US', { style: 'currency', currency: cur || 'USD', maximumFractionDigits: 0 }).format(cents / 100);
const ago = (d: Date | null) => {
  if (!d) return 'Never';
  const days = Math.floor((Date.now() - d.getTime()) / 86400_000);
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 30 ? `${days} days ago` : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

export default async function SuperHome({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).trim().toLowerCase();
  const status = one(sp.status);
  const sa = await requireSuper();
  const p = await platformSettings();
  const all = (await companyRows()).filter((r) => !sa.agencyId || r.agencyId === sa.agencyId);
  const billing = one(sp.billing);
  const rows = all.filter((r) => (!q || `${r.name} ${r.key} ${r.ownerEmail ?? ''} ${r.ownerName ?? ''}`.toLowerCase().includes(q)) && (!status || r.status === status) && (!billing || r.billingStatus === billing));
  const month = Date.now() - 30 * 86400_000;
  const byCur = new Map<string, number>();
  for (const r of all) byCur.set(r.currency || 'USD', (byCur.get(r.currency || 'USD') ?? 0) + r.revenue30);
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-brand-600">{sa.agencyId ? 'Your agency' : 'Cleaning Digital platform'}</p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-tight tracking-[-0.035em] lg:text-[36px]">Your platform, at a glance</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[13.5px] text-muted">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</span>
          {sa.agencyId ? <Link href="/super/health" className="btn bg-ink py-2.5 text-white hover:bg-black"><Icon name="heart" className="size-4" />Usage health</Link>
            : <Link href="/super/revenue" className="btn bg-ink py-2.5 text-white hover:bg-black"><Icon name="chart" className="size-4" />Revenue</Link>}
        </div>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Companies" value={all.length} />
        <Stat label="Paying" value={all.filter((r) => r.billingStatus === 'active').length} href="/super?billing=active" />
        <Stat label="On free trial" value={all.filter((r) => r.billingStatus === 'trialing').length} href="/super?billing=trialing" />
        <Stat label="Cleaned in 30 days" value={[...byCur].map(([c, v]) => money(v, c)).join(' + ') || money(0, 'USD')} />
      </div>
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={one(sp.q)} placeholder="Company, owner or email" className="input w-full sm:w-auto sm:max-w-sm sm:flex-1" autoFocus={one(sp.focus) === 'search'} />
        <select name="status" defaultValue={status} className="input w-auto"><option value="">Any status</option><option value="active">Active</option><option value="suspended">Suspended</option></select>
        <select name="billing" defaultValue={billing} className="input w-auto"><option value="">Any billing</option><option value="trialing">Free trial</option><option value="active">Paying</option><option value="past_due">Payment failed</option><option value="expired">Trial ended</option><option value="cancelled">Cancelled</option><option value="comped">Free account</option></select>
        <button className="btn-ghost">Search</button>
      </form>
      <div className="card overflow-x-auto">
        {rows.length === 0 ? <Empty>No companies match.</Empty> : (
          <table className="table min-w-[1000px]">
            <thead><tr><th>Company</th><th>Owner</th><th>Status</th><th>Plan</th><th>Customers</th><th>Bookings (30 days)</th><th>Cleaned (30 days)</th><th>Last booking</th><th>Joined</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td><Link href={`/super/companies/${r.id}`} className="font-semibold text-brand-700 hover:underline">{r.name}</Link><div className="text-[12.5px] text-muted">{r.key}</div></td>
                <td>{r.ownerName || '-'}<div className="text-[12.5px] text-muted">{r.ownerEmail}</div></td>
                <td>{r.status === 'suspended' ? <span className="pill bg-red-50 text-red-700">Suspended</span> : <span className="pill bg-emerald-50 text-emerald-700">Active</span>}</td>
                <td>{r.billingStatus === 'trialing' ? <span className="pill bg-sky-50 text-sky-700">Trial{r.trialEndsAt ? `, ${Math.max(0, Math.ceil((r.trialEndsAt.getTime() - Date.now()) / 86400_000))}d left` : ''}</span> : r.billingStatus === 'comped' ? <span className="pill bg-emerald-50 text-emerald-700">Free</span> : <span className={`pill ${r.billingStatus === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{p.plans.find((x) => x.id === r.plan)?.name ?? r.plan}{r.billingStatus === 'active' ? '' : r.billingStatus === 'past_due' ? ', unpaid' : r.billingStatus === 'expired' ? ', trial ended' : ', cancelled'}</span>}</td>
                <td>{r.customers}</td>
                <td>{r.bookings30} <span className="text-muted">of {r.bookings}</span></td>
                <td>{money(r.revenue30, r.currency)}</td>
                <td>{ago(r.lastBooking)}</td>
                <td>{ago(r.createdAt)}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
