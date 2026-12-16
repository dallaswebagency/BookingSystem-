import Link from 'next/link';
import { Suspense } from 'react';
import { requireAdmin, fullName } from '@/lib/auth';
import { unassignedCount } from '@/lib/bookings';
import { openLeadCount } from '@/lib/queries';
import { NavLink } from '@/components/NavLink';
import { TabBar, SheetGroup, SheetLink, InstallApp, TableLabels } from '@/components/AppShell';
import { Icon } from '@/components/Icon';
import { unreadTexts } from '@/lib/inbox';
import { listLocations, adminLocationId } from '@/lib/locations';
import { switchLocationAction } from './feature-actions';
import { logoutAction } from '@/app/account-actions';
import { exitCompanyAction } from '@/app/super/actions';
import { billingBanner } from '@/lib/platform';
import { announcementsFor, openTicketsForCompany } from '@/lib/announcements';
import { brandForCompany } from '@/lib/brand';
import { Announcements } from '@/components/Announcements';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, company, superAdminId } = await requireAdmin({ allowPaused: true });
  // Paused for an unpaid plan: a plain screen with only the billing page, so the owner can pay and carry on.
  if (company.status === 'suspended' && !superAdminId) {
    const brand = await brandForCompany(company);
    return (
      <div className="min-h-screen bg-canvas">
        <header className="flex items-center justify-between border-b border-line bg-white px-4 py-3 lg:px-8">
          <span className="text-[18px] font-bold" style={{ color: brand.color }}>{brand.logoUrl ? <img src={brand.logoUrl} alt={brand.name} className="h-7 w-auto" /> : brand.name}</span>
          <form action={logoutAction}><input type="hidden" name="area" value="admin" /><button className="btn-ghost">Log out</button></form>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-6 lg:px-8">{children}</main>
      </div>
    );
  }
  const [unassigned, openLeads, unread, locations, locId, banner, news, replies, brand] = await Promise.all([unassignedCount(company.id), openLeadCount(company.id), unreadTexts(company.id), listLocations(company.id, true), adminLocationId(user), billingBanner(company), announcementsFor(company), openTicketsForCompany(company.id), brandForCompany(company)]);
  const helpBadge = replies.length;
  const S = ({ children: c }: { children: React.ReactNode }) => <div className="mb-1 mt-4 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{c}</div>;
  return (
    <>
    {superAdminId && (
      <form action={exitCompanyAction} className="sticky top-0 z-[60] flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-slate-900 px-4 py-2 text-[13px] text-white">
        <input type="hidden" name="id" value={company.id} />
        <span>Platform admin view of <b>{company.name}</b>{company.status === 'suspended' ? ' (suspended)' : ''}. Changes are made as {fullName(user)}.</span>
        <button className="rounded-md bg-white px-2.5 py-1 font-semibold text-slate-900">Back to platform admin</button>
      </form>
    )}
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 overflow-y-auto border-r border-line bg-white px-3 py-4 lg:block">
        <Link href="/admin" className="mb-4 flex items-center gap-2 px-3 text-[18px] font-bold" style={{ color: brand.color }}>{brand.logoUrl ? <img src={brand.logoUrl} alt={brand.name} className="h-7 w-auto" /> : brand.name}</Link>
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
            <S>Account</S>
            <NavLink href="/admin/billing">Billing</NavLink>
            <NavLink href="/admin/help" badge={helpBadge}>Help</NavLink>
          </nav>
        </Suspense>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-white/95 px-4 backdrop-blur lg:hidden">
          <Link href="/admin" className="min-w-0 leading-tight">
            <span className="block truncate text-[16px] font-bold text-brand-700">{company.name}</span>
            {locId && <span className="block truncate text-[11.5px] text-muted">{locations.find((l) => l.id === locId)?.name}</span>}
          </Link>
          <div className="flex items-center gap-1">
            <Link href="/admin/search" className="grid size-10 place-items-center rounded-full text-ink active:bg-canvas" aria-label="Search"><Icon name="search" className="size-[22px]" /></Link>
            <Link href="/admin/leads" className="relative grid size-10 place-items-center rounded-full text-ink active:bg-canvas" aria-label="Leads"><Icon name="bell" className="size-[22px]" />{!!openLeads && <span className="absolute right-1.5 top-1.5 size-2.5 rounded-full bg-pink-600 ring-2 ring-white" />}</Link>
          </div>
        </header>
        <header className="sticky top-0 z-20 hidden h-14 items-center justify-between gap-3 border-b border-line bg-white/90 px-4 backdrop-blur lg:flex lg:px-8">
          <form action="/admin/search" className="max-w-md flex-1">
            <input name="q" className="input" placeholder="Search customers, bookings, phone, address" />
          </form>
          <div className="flex items-center gap-3">
            {locations.length > 0 && (user.locationId
              ? <span className="pill bg-brand-50 text-brand-700">{locations.find((l) => l.id === user.locationId)?.name ?? 'Your location'}</span>
              : <form action={switchLocationAction} className="flex items-center gap-1"><select name="loc" defaultValue={locId ?? ''} className="input w-auto py-1.5 text-[13.5px]"><option value="">All locations</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select><button className="btn-ghost btn-sm">Go</button></form>)}
            <a href={`/book/${company.key}`} target="_blank" className="btn-ghost btn-sm">Booking form</a>
            <span className="text-right text-[13px] leading-tight"><b>{fullName(user)}</b><br /><span className="text-muted">{company.name}</span></span>
            <form action={logoutAction}><input type="hidden" name="area" value="admin" /><button className="btn-ghost btn-sm">Log out</button></form>
          </div>
        </header>
        <main className="px-4 pb-[calc(96px+env(safe-area-inset-bottom))] pt-4 lg:px-8 lg:py-6">
          {banner && (
            <Link href="/admin/billing" className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-[14px] ${banner.tone === 'bad' ? 'border-red-200 bg-red-50 text-red-800' : banner.tone === 'warn' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-sky-200 bg-sky-50 text-sky-900'}`}>
              <span>{banner.text}</span><span className="font-semibold underline">{company.billingStatus === 'trialing' && banner.tone === 'info' ? 'See plans' : 'Pick a plan'}</span>
            </Link>
          )}
          <Announcements items={news.map((a) => ({ id: a.id, title: a.title, body: a.body, level: a.level, linkUrl: a.linkUrl, linkLabel: a.linkLabel }))} />
          {children}
        </main>
      </div>
      <Suspense>
        <TableLabels />
        <TabBar
          tabs={[
            { href: '/admin', label: 'Home', icon: 'home', exact: true },
            { href: '/admin/bookings?folder=upcoming', label: 'Jobs', icon: 'calendar', badge: unassigned, match: ['/admin/bookings', '/admin/charges', '/admin/invoices'] },
            { href: '/admin/inbox', label: 'Inbox', icon: 'chat', badge: unread },
            { href: '/admin/customers', label: 'Customers', icon: 'users', match: ['/admin/customers', '/admin/providers', '/admin/leads'] },
          ]}
          action={{ href: '/admin/bookings/new', label: 'Add booking' }}
          more={<>
            <div className="mx-3 mb-3 flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3">
              <span className="grid size-11 place-items-center rounded-full bg-brand-600 text-[15px] font-semibold text-white">{(user.firstName?.[0] ?? '') + (user.lastName?.[0] ?? '')}</span>
              <span className="min-w-0 flex-1 leading-tight"><b className="block truncate">{fullName(user)}</b><span className="block truncate text-[13px] text-muted">{company.name}</span></span>
              <form action={logoutAction}><input type="hidden" name="area" value="admin" /><button className="btn-ghost btn-sm"><Icon name="logout" className="size-4" />Log out</button></form>
            </div>
            {locations.length > 0 && !user.locationId && (
              <form action={switchLocationAction} className="mx-3 mb-3 flex items-center gap-2 rounded-2xl border border-line bg-white px-4 py-3">
                <Icon name="pin" className="size-5 text-brand-700" />
                <select name="loc" defaultValue={locId ?? ''} className="input flex-1"><option value="">All locations</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
                <button className="btn-primary btn-sm">Switch</button>
              </form>
            )}
            <div className="mx-3 mb-3 overflow-hidden rounded-2xl border border-line bg-white empty:hidden"><InstallApp scope="/admin/" /></div>
            <SheetGroup title="Bookings">
              <SheetLink href="/admin/bookings?folder=today" icon="clock" label="Today" />
              <SheetLink href="/admin/bookings?folder=upcoming" icon="calendar" label="Upcoming" />
              <SheetLink href="/admin/bookings?folder=unassigned" icon="flag" label="Unassigned" badge={unassigned} />
              <SheetLink href="/admin/bookings?folder=history" icon="history" label="Job history" />
              <SheetLink href="/admin/bookings?folder=cancelled" icon="ban" label="Cancellations" />
              <SheetLink href="/admin/bookings?folder=drafts" icon="draft" label="Drafts" />
              <SheetLink href="/admin/charges" icon="card" label="Booking charges" />
              <SheetLink href="/admin/invoices" icon="file" label="Invoices" />
            </SheetGroup>
            <SheetGroup title="People">
              <SheetLink href="/admin/leads" icon="bell" label="Leads" badge={openLeads} />
              <SheetLink href="/admin/customers" icon="users" label="Customers" />
              <SheetLink href="/admin/providers" icon="briefcase" label="Providers" />
              <SheetLink href="/admin/leads?kind=applicant" icon="user" label="Hiring" />
            </SheetGroup>
            <SheetGroup title="Business">
              <SheetLink href="/admin/marketing" icon="megaphone" label="Marketing" />
              <SheetLink href="/admin/reports" icon="chart" label="Reports" />
              <SheetLink href="/admin/reviews" icon="star" label="Ratings" />
              <SheetLink href="/admin/logs" icon="list" label="Logs" />
              <SheetLink href="/admin/settings" icon="settings" label="Settings" />
              <SheetLink href="/admin/billing" icon="card" label="Billing" />
              <SheetLink href="/admin/help" icon="chat" label="Help and support" badge={helpBadge} />
              <SheetLink href={`/book/${company.key}`} icon="globe" label="Open booking form" external />
            </SheetGroup>
          </>}
          moreBadge={openLeads + helpBadge}
        />
      </Suspense>
    </div>
    </>
  );
}
