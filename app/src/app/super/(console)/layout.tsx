import Link from 'next/link';
import { Suspense } from 'react';
import { requireSuper } from '@/lib/super';
import { superLogoutAction } from '../auth-actions';
import { SideLink } from '@/components/NavLink';
import { Breadcrumb } from '@/components/Breadcrumb';
import { TabBar, SheetGroup, SheetLink, TableLabels } from '@/components/AppShell';
import { Icon } from '@/components/Icon';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { agencyById, PLATFORM_BRAND } from '@/lib/brand';

export const dynamic = 'force-dynamic';
export const metadata = { title: { default: 'Platform admin', template: '%s | Platform admin' }, robots: { index: false } };

// Same shell as the business owner dashboard (dark sidebar, breadcrumb bar, phone tab bar), with the platform's own menu.
export default async function SuperLayout({ children }: { children: React.ReactNode }) {
  const sa = await requireSuper();
  const db = await getDb();
  const agency = await agencyById(sa.agencyId);
  const unread = (await db.select({ id: schema.supportTickets.id, companyId: schema.supportTickets.companyId }).from(schema.supportTickets).where(and(eq(schema.supportTickets.unreadBySupport, true), eq(schema.supportTickets.status, 'open'))));
  const mine = sa.agencyId ? (await db.select({ id: schema.companies.id }).from(schema.companies).where(eq(schema.companies.agencyId, sa.agencyId))).map((c) => c.id) : null;
  const unreadN = mine ? unread.filter((t) => mine.includes(t.companyId)).length : unread.length;
  const platform = !sa.agencyId;
  const brandName = agency ? agency.brandName : PLATFORM_BRAND.name;
  const logo = agency ? agency.logoUrl : PLATFORM_BRAND.logoOnDark;
  const role = agency ? 'Agency admin' : 'Platform admin';
  const who = sa.name || sa.email;
  const initials = (who.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('') || 'SA').toUpperCase();
  const S = ({ children: c }: { children: React.ReactNode }) => <div className="mb-1.5 mt-5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/35">{c}</div>;
  const logout = (cls: string, label?: boolean) => (
    <form action={superLogoutAction}><button className={cls} aria-label="Log out" title="Log out"><Icon name="logout" className={label ? 'size-4' : 'size-[18px]'} />{label && 'Log out'}</button></form>
  );
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-[264px] shrink-0 flex-col bg-[linear-gradient(180deg,#24101a_0%,var(--color-side)_55%,#12070b_100%)] text-white lg:flex">
        <div className="px-5 pb-2 pt-5">
          <Link href="/super" className="block" aria-label={brandName}>
            {logo && !agency ? <img src={logo} alt={brandName} className="h-9 w-auto" />
              : logo ? <span className="inline-flex rounded-xl bg-white px-3 py-2"><img src={logo} alt={brandName} className="h-7 w-auto" /></span>
              : <span className="text-[19px] font-bold">{brandName}</span>}
          </Link>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/70"><Icon name="lock" className="size-3.5" />{role}</span>
        </div>
        <form action="/super" className="mx-3 mb-3 mt-3">
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-white/60 focus-within:border-white/30 focus-within:bg-white/10">
            <Icon name="search" className="size-4" />
            <input name="q" placeholder="Find a company" className="min-w-0 flex-1 bg-transparent text-[13.5px] text-white outline-none placeholder:text-white/45" />
            <kbd className="rounded-md border border-white/15 px-1.5 text-[10.5px] text-white/45">Enter</kbd>
          </label>
        </form>
        <Suspense>
          <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-4 pl-3 pr-3 [scrollbar-color:rgba(255,255,255,0.15)_transparent] [scrollbar-width:thin]">
            <SideLink href="/super" exact icon="grid">Companies</SideLink>
            <SideLink href="/super/companies/new" icon="plus">Add company</SideLink>
            {platform && <><S>Money</S>
              <SideLink href="/super/revenue" icon="dollar">Revenue</SideLink>
              <SideLink href="/super/plans" icon="card">Plans</SideLink></>}
            <S>Customers</S>
            <SideLink href="/super/support" icon="inbox" badge={unreadN} alert>Support inbox</SideLink>
            <SideLink href="/super/announcements" icon="megaphone">Announcements</SideLink>
            <SideLink href="/super/health" icon="heart">Usage health</SideLink>
            {platform && <SideLink href="/super/agencies" icon="briefcase">Agencies</SideLink>}
            <S>Team</S>
            <SideLink href="/super/admins" icon="users">Admins</SideLink>
            <SideLink href="/super/activity" icon="history">Activity</SideLink>
            <SideLink href="/super/security" icon="lock">Login security</SideLink>
          </nav>
        </Suspense>
        <div className="flex items-center gap-3 border-t border-white/10 px-4 py-3.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10 text-[13px] font-bold">{initials}</span>
          <span className="min-w-0 flex-1 leading-tight"><b className="block truncate text-[14px]">{who}</b><span className="block truncate text-[12px] text-white/55">{role}</span></span>
          {logout('grid size-9 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white')}
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-white/95 px-4 backdrop-blur lg:hidden">
          <Link href="/super" className="min-w-0 leading-tight"><b className="block truncate text-[16px] text-ink">{brandName}</b><span className="block text-[11.5px] text-muted">{role}</span></Link>
          <div className="flex items-center gap-1">
            <Link href="/super?focus=search" className="grid size-10 place-items-center rounded-full text-ink active:bg-canvas" aria-label="Find a company"><Icon name="search" className="size-[22px]" /></Link>
            <Link href="/super/support" className="relative grid size-10 place-items-center rounded-full text-ink active:bg-canvas" aria-label="Support inbox"><Icon name="bell" className="size-[22px]" />{!!unreadN && <span className="absolute right-1.5 top-1.5 size-2.5 rounded-full bg-brand-600 ring-2 ring-white" />}</Link>
          </div>
        </header>
        <header className="sticky top-0 z-20 hidden h-16 items-center justify-between gap-4 border-b border-line bg-white/90 px-8 backdrop-blur lg:flex">
          <Suspense><Breadcrumb area="super" root={role} /></Suspense>
          <div className="flex items-center gap-2.5">
            <a href="/" target="_blank" className="btn-ghost btn-sm"><Icon name="globe" className="size-4" />Website</a>
            <Link href="/super/companies/new" className="btn-primary btn-sm"><Icon name="plus" className="size-4" />Add company</Link>
            <Link href="/super/support" className="relative grid size-10 place-items-center rounded-xl text-muted hover:bg-canvas hover:text-ink" aria-label={`Support inbox${unreadN ? `, ${unreadN} unread` : ''}`}><Icon name="bell" className="size-[21px]" />{!!unreadN && <span className="absolute right-2 top-2 size-2.5 rounded-full bg-brand-600 ring-2 ring-white" />}</Link>
            <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-[13px] font-bold text-brand-700" title={who}>{initials}</span>
          </div>
        </header>
        <main className="px-4 pb-[calc(96px+env(safe-area-inset-bottom))] pt-4 lg:px-8 lg:py-7">{children}</main>
      </div>
      <Suspense>
        <TableLabels />
        <TabBar
          tabs={[
            { href: '/super', label: 'Companies', icon: 'grid', exact: true },
            { href: '/super/support', label: 'Support', icon: 'inbox', badge: unreadN },
            ...(platform ? [{ href: '/super/revenue', label: 'Revenue', icon: 'dollar' as const }] : [{ href: '/super/health', label: 'Health', icon: 'heart' as const }]),
            { href: '/super/announcements', label: 'News', icon: 'megaphone' },
          ]}
          action={{ href: '/super/companies/new', label: 'Add company' }}
          more={<>
            <div className="mx-3 mb-3 flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3">
              <span className="grid size-11 place-items-center rounded-full bg-brand-600 text-[15px] font-semibold text-white">{initials}</span>
              <span className="min-w-0 flex-1 leading-tight"><b className="block truncate">{who}</b><span className="block truncate text-[13px] text-muted">{role}</span></span>
              {logout('btn-ghost btn-sm', true)}
            </div>
            <SheetGroup title="Companies">
              <SheetLink href="/super" icon="grid" label="All companies" />
              <SheetLink href="/super/companies/new" icon="plus" label="Add company" />
              <SheetLink href="/super/health" icon="heart" label="Usage health" />
              <SheetLink href="/super/security" icon="lock" label="Login security" />
              {platform && <SheetLink href="/super/agencies" icon="briefcase" label="Agencies" />}
            </SheetGroup>
            {platform && <SheetGroup title="Money">
              <SheetLink href="/super/revenue" icon="dollar" label="Revenue" />
              <SheetLink href="/super/plans" icon="card" label="Plans" />
            </SheetGroup>}
            <SheetGroup title="Customers and team">
              <SheetLink href="/super/support" icon="inbox" label="Support inbox" badge={unreadN} />
              <SheetLink href="/super/announcements" icon="megaphone" label="Announcements" />
              <SheetLink href="/super/admins" icon="users" label="Admins" />
              <SheetLink href="/super/activity" icon="history" label="Activity" />
            </SheetGroup>
          </>}
          moreBadge={unreadN}
        />
      </Suspense>
    </div>
  );
}
