import Link from 'next/link';
import { Suspense } from 'react';
import { requireAdmin, fullName } from '@/lib/auth';
import { unassignedCount } from '@/lib/bookings';
import { openLeadCount } from '@/lib/queries';
import { SideLink } from '@/components/NavLink';
import { Breadcrumb } from '@/components/Breadcrumb';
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
          <span className="text-[18px] font-bold" style={{ color: brand.color }}>{company.config.company.logo ? <img src={company.config.company.logo} alt={company.name} className="h-8 w-auto max-w-[200px] object-contain" /> : brand.logoUrl ? <img src={brand.logoUrl} alt={brand.name} className="h-7 w-auto" /> : brand.name}</span>
          <form action={logoutAction}><input type="hidden" name="area" value="admin" /><button className="btn-ghost">Log out</button></form>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-6 lg:px-8">{children}</main>
      </div>
    );
  }
  const [unassigned, openLeads, unread, locations, locId, banner, news, replies, brand] = await Promise.all([unassignedCount(company.id), openLeadCount(company.id), unreadTexts(company.id), listLocations(company.id, true), adminLocationId(user), billingBanner(company), announcementsFor(company), openTicketsForCompany(company.id), brandForCompany(company)]);
  const helpBadge = replies.length;
  const S = ({ children: c }: { children: React.ReactNode }) => <div className="mb-1.5 mt-5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/35">{c}</div>;
  const companyLogo = company.config.company.logo ?? '';
  const initials = ((user.firstName?.[0] ?? '') + (user.lastName?.[0] ?? '')).toUpperCase() || 'ME';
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
      <aside className="sticky top-0 hidden h-screen w-[264px] shrink-0 flex-col bg-[linear-gradient(180deg,#24101a_0%,var(--color-side)_55%,#12070b_100%)] text-white lg:flex">
        <div className="px-5 pb-4 pt-5">
          <Link href="/admin" className="block" aria-label={companyLogo ? company.name : brand.name}>
            {companyLogo ? <span className="flex h-14 items-center justify-center rounded-2xl bg-white px-4 shadow-[0_6px_18px_rgba(0,0,0,0.25)]"><img src={companyLogo} alt={company.name} className="max-h-10 w-auto max-w-full object-contain" /></span> : brand.logoOnDark ? <img src={brand.logoOnDark} alt={brand.name} className="h-9 w-auto" /> : brand.logoUrl ? <span className="inline-flex rounded-xl bg-white px-3 py-2"><img src={brand.logoUrl} alt={brand.name} className="h-7 w-auto" /></span> : <span className="text-[19px] font-bold">{brand.name}</span>}
          </Link>
        </div>
        <form action="/admin/search" className="mx-3 mb-3">
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-white/60 focus-within:border-white/30 focus-within:bg-white/10">
            <Icon name="search" className="size-4" />
            <input name="q" placeholder="Search" className="min-w-0 flex-1 bg-transparent text-[13.5px] text-white outline-none placeholder:text-white/45" />
            <kbd className="rounded-md border border-white/15 px-1.5 text-[10.5px] text-white/45">Enter</kbd>
          </label>
        </form>
        <Suspense>
          <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-4 pl-3 pr-3 [scrollbar-color:rgba(255,255,255,0.15)_transparent] [scrollbar-width:thin]">
            <SideLink href="/admin" exact icon="grid">Dashboard</SideLink>
            <S>Bookings</S>
            <SideLink href="/admin/bookings?folder=today" icon="clock">Today</SideLink>
            <SideLink href="/admin/bookings?folder=upcoming" icon="calendar">Upcoming</SideLink>
            <SideLink href="/admin/bookings?folder=unassigned" icon="flag" badge={unassigned} alert>Unassigned</SideLink>
            <SideLink href="/admin/bookings?folder=history" icon="history">Job history</SideLink>
            <SideLink href="/admin/bookings?folder=cancelled" icon="ban">Cancellations</SideLink>
            <SideLink href="/admin/bookings?folder=drafts" icon="draft">Drafts</SideLink>
            <SideLink href="/admin/charges" icon="card">Booking charges</SideLink>
            <SideLink href="/admin/invoices" icon="file">Invoices</SideLink>
            <SideLink href="/admin/inbox" icon="chat" badge={unread} alert>Text inbox</SideLink>
            <S>People</S>
            <SideLink href="/admin/leads" icon="bell" badge={openLeads}>Leads</SideLink>
            <SideLink href="/admin/customers" icon="users">Customers</SideLink>
            <SideLink href="/admin/providers" icon="briefcase">Providers</SideLink>
            <SideLink href="/admin/leads?kind=applicant" icon="user">Hiring</SideLink>
            <S>Business</S>
            <SideLink href="/admin/marketing" icon="megaphone">Marketing</SideLink>
            <SideLink href="/admin/reports" icon="chart">Reports</SideLink>
            <SideLink href="/admin/reviews" icon="star">Ratings</SideLink>
            <SideLink href="/admin/logs" icon="list">Logs</SideLink>
            <SideLink href="/admin/settings" icon="settings">Settings</SideLink>
            <S>Account</S>
            <SideLink href="/admin/billing" icon="dollar">Billing</SideLink>
            <SideLink href="/admin/help" icon="inbox" badge={helpBadge} alert>Help</SideLink>
          </nav>
        </Suspense>
        <div className="flex items-center gap-3 border-t border-white/10 px-4 py-3.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10 text-[13px] font-bold">{initials}</span>
          <span className="min-w-0 flex-1 leading-tight"><b className="block truncate text-[14px]">{fullName(user)}</b><span className="block truncate text-[12px] text-white/55">{user.role === 'owner' ? 'Owner' : 'Office staff'}</span></span>
          <Link href="/admin/security" className="grid size-9 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white" aria-label="Login security" title="Login security"><Icon name="lock" className="size-[18px]" /></Link>
          <form action={logoutAction}><input type="hidden" name="area" value="admin" /><button className="grid size-9 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white" aria-label="Log out" title="Log out"><Icon name="logout" className="size-[18px]" /></button></form>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-white/95 px-4 backdrop-blur lg:hidden">
          <Link href="/admin" className="flex min-w-0 items-center gap-2.5 leading-tight">
            {companyLogo && <img src={companyLogo} alt="" className="h-9 w-auto max-w-[170px] shrink-0 object-contain" />}
            <span className="min-w-0">
            <span className={companyLogo ? 'sr-only' : 'block truncate text-[16px] font-bold text-ink'}>{company.name}</span>
            {locId && <span className="block truncate text-[11.5px] text-muted">{locations.find((l) => l.id === locId)?.name}</span>}
          </span>
          </Link>
          <div className="flex items-center gap-1">
            <Link href="/admin/search" className="grid size-10 place-items-center rounded-full text-ink active:bg-canvas" aria-label="Search"><Icon name="search" className="size-[22px]" /></Link>
            <Link href="/admin/leads" className="relative grid size-10 place-items-center rounded-full text-ink active:bg-canvas" aria-label="Leads"><Icon name="bell" className="size-[22px]" />{!!openLeads && <span className="absolute right-1.5 top-1.5 size-2.5 rounded-full bg-pink-600 ring-2 ring-white" />}</Link>
          </div>
        </header>
        <header className="sticky top-0 z-20 hidden h-16 items-center justify-between gap-4 border-b border-line bg-white/90 px-8 backdrop-blur lg:flex">
          <Suspense><Breadcrumb /></Suspense>
          <div className="flex items-center gap-2.5">
            {locations.length > 0 && (user.locationId
              ? <span className="pill bg-brand-50 text-brand-700">{locations.find((l) => l.id === user.locationId)?.name ?? 'Your location'}</span>
              : <form action={switchLocationAction} className="flex items-center gap-1"><select name="loc" defaultValue={locId ?? ''} className="input w-auto py-1.5 text-[13.5px]"><option value="">All locations</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select><button className="btn-ghost btn-sm">Go</button></form>)}
            <a href={`/book/${company.key}`} target="_blank" className="btn-ghost btn-sm"><Icon name="globe" className="size-4" />Booking form</a>
            <Link href="/admin/bookings/new" className="btn-primary btn-sm"><Icon name="plus" className="size-4" />Add booking</Link>
            <Link href="/admin/leads" className="relative grid size-10 place-items-center rounded-xl text-muted hover:bg-canvas hover:text-ink" aria-label={`Leads${openLeads ? `, ${openLeads} open` : ''}`}><Icon name="bell" className="size-[21px]" />{!!openLeads && <span className="absolute right-2 top-2 size-2.5 rounded-full bg-brand-600 ring-2 ring-white" />}</Link>
            <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-[13px] font-bold text-brand-700" title={`${fullName(user)}, ${company.name}`}>{initials}</span>
          </div>
        </header>
        <main className="px-4 pb-[calc(96px+env(safe-area-inset-bottom))] pt-4 lg:px-8 lg:py-7">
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
              <Link href="/admin/security" className="btn-ghost btn-sm" aria-label="Login security"><Icon name="lock" className="size-4" /></Link>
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
