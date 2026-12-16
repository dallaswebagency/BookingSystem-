import Link from 'next/link';
import { Suspense } from 'react';
import { requireAdmin, fullName } from '@/lib/auth';
import { unassignedCount } from '@/lib/bookings';
import { openLeadCount } from '@/lib/queries';
import { NavLink } from '@/components/NavLink';
import { unreadTexts } from '@/lib/inbox';
import { listLocations, adminLocationId } from '@/lib/locations';
import { switchLocationAction } from './feature-actions';
import { logoutAction } from '@/app/account-actions';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, company } = await requireAdmin();
  const [unassigned, openLeads, unread, locations, locId] = await Promise.all([unassignedCount(company.id), openLeadCount(company.id), unreadTexts(company.id), listLocations(company.id, true), adminLocationId(user)]);
  const S = ({ children: c }: { children: React.ReactNode }) => <div className="mb-1 mt-4 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{c}</div>;
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 overflow-y-auto border-r border-line bg-white px-3 py-4 lg:block">
        <Link href="/admin" className="mb-4 block px-3 text-[18px] font-bold text-brand-700">CleanBook</Link>
        <Link href="/admin/bookings/new" className="btn-primary mb-3 w-full">Add booking</Link>
        <Suspense>
          <nav className="space-y-0.5">
            <NavLink href="/admin" exact>Dashboard</NavLink>
            <S>Bookings</S>
            <NavLink href="/admin/bookings?folder=today">Today</NavLink>
            <NavLink href="/admin/bookings?folder=upcoming">Upcoming</NavLink>
            <NavLink href="/admin/bookings?folder=unassigned" badge={unassigned}>Unassigned</NavLink>
            <NavLink href="/admin/bookings?folder=history">Job history</NavLink>
            <NavLink href="/admin/bookings?folder=cancelled">Cancellations</NavLink>
            <NavLink href="/admin/bookings?folder=drafts">Drafts</NavLink>
            <NavLink href="/admin/charges">Booking charges</NavLink>
            <NavLink href="/admin/invoices">Invoices</NavLink>
            <NavLink href="/admin/inbox" badge={unread}>Text inbox</NavLink>
            <S>People</S>
            <NavLink href="/admin/leads" badge={openLeads}>Leads</NavLink>
            <NavLink href="/admin/customers">Customers</NavLink>
            <NavLink href="/admin/providers">Providers</NavLink>
            <NavLink href="/admin/leads?kind=applicant">Hiring</NavLink>
            <S>Business</S>
            <NavLink href="/admin/marketing">Marketing</NavLink>
            <NavLink href="/admin/reports">Reports</NavLink>
            <NavLink href="/admin/reviews">Ratings</NavLink>
            <NavLink href="/admin/logs">Logs</NavLink>
            <NavLink href="/admin/settings">Settings</NavLink>
          </nav>
        </Suspense>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-line bg-white/90 px-4 backdrop-blur lg:px-8">
          <form action="/admin/search" className="max-w-md flex-1">
            <input name="q" className="input" placeholder="Search customers, bookings, phone, address" />
          </form>
          <div className="flex items-center gap-3">
            {locations.length > 0 && (user.locationId
              ? <span className="pill bg-brand-50 text-brand-700">{locations.find((l) => l.id === user.locationId)?.name ?? 'Your location'}</span>
              : <form action={switchLocationAction} className="flex items-center gap-1"><select name="loc" defaultValue={locId ?? ''} className="input w-auto py-1.5 text-[13.5px]"><option value="">All locations</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select><button className="btn-ghost btn-sm">Go</button></form>)}
            <Link href="/admin/bookings/new" className="btn-primary btn-sm lg:hidden">Add booking</Link>
            <a href={`/book/${company.key}`} target="_blank" className="btn-ghost btn-sm hidden sm:inline-flex">Booking form</a>
            <span className="hidden text-right text-[13px] leading-tight sm:block"><b>{fullName(user)}</b><br /><span className="text-muted">{company.name}</span></span>
            <form action={logoutAction}><input type="hidden" name="area" value="admin" /><button className="btn-ghost btn-sm">Log out</button></form>
          </div>
        </header>
        <nav className="flex gap-1 overflow-x-auto border-b border-line bg-white px-3 py-2 lg:hidden">
          {[['/admin', 'Dashboard'], ['/admin/bookings?folder=upcoming', 'Bookings'], ['/admin/charges', 'Charges'], ['/admin/inbox', unread ? `Inbox (${unread})` : 'Inbox'], ['/admin/leads', 'Leads'], ['/admin/customers', 'Customers'], ['/admin/providers', 'Providers'], ['/admin/marketing', 'Marketing'], ['/admin/reports', 'Reports'], ['/admin/settings', 'Settings']].map(([h, l]) => (
            <Link key={h} href={h} className="rounded-md px-2.5 py-1.5 text-[13px] hover:bg-canvas">{l}</Link>
          ))}
        </nav>
        <main className="px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
