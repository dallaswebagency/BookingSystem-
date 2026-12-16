import Link from 'next/link';
import { Suspense } from 'react';
import type { Company } from '@/db/schema';
import { TabBar, InstallApp } from './AppShell';
import type { IconName } from './Icon';
import { brandForCompany } from '@/lib/brand';
import { featureOn } from '@/lib/platform';
import { withDefaults } from '@/lib/settings';

export type ShellNav = { href: string; label: string; on?: boolean; icon?: IconName; short?: string }[];

/** Header and footer for pages customers and providers see, in the company's own name and colour. */
export async function PublicShell({ company, children, nav, right, wide, install }: { company: Company; children: React.ReactNode; nav?: ShellNav; right?: React.ReactNode; wide?: boolean; install?: string }) {
  const c = company.config.company;
  const brand = c.brandColor || '#0f766e';
  const [platform, canHide] = await Promise.all([brandForCompany(company), featureOn(company, 'removeBranding')]);
  const poweredBy = canHide && !withDefaults(company.settings).emailBrand.showPoweredBy ? '' : ` · Booking by ${platform.poweredBy}`;
  return (
    <div className={`min-h-screen ${nav ? '[--cb-tabbar:calc(64px+env(safe-area-inset-bottom))] sm:[--cb-tabbar:0px]' : ''}`} style={{ ['--color-brand-600' as string]: brand, ['--color-brand-700' as string]: brand, ['--color-brand-500' as string]: brand }}>
      <header className={`border-b border-line bg-white ${nav ? 'sticky top-0 z-30 sm:static' : ''}`}>
        <div className={`mx-auto flex ${nav ? 'h-14 sm:h-16' : 'h-16'} items-center justify-between gap-4 px-4 ${wide ? 'max-w-6xl' : 'max-w-4xl'}`}>
          <div className="flex items-center gap-3">
            {c.logo ? <img src={c.logo} alt={c.name} className="h-9 w-auto" /> : <span className="truncate text-[17px] font-bold sm:text-[18px]" style={{ color: brand }}>{c.name}</span>}
          </div>
          <div className="flex items-center gap-3 text-[14px]">{right}{c.phone && <a href={`tel:${c.phone}`} className="hidden text-muted sm:inline">{c.phone}</a>}</div>
        </div>
        {nav && <nav className={`mx-auto hidden gap-1 overflow-x-auto px-3 pb-2 sm:flex ${wide ? 'max-w-6xl' : 'max-w-4xl'}`}>{nav.map((n) => <Link key={n.href} href={n.href} className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[14px] ${n.on ? 'bg-brand-50 font-semibold text-brand-700' : 'text-muted hover:bg-canvas'}`}>{n.label}</Link>)}</nav>}
      </header>
      <main className={`mx-auto px-4 ${nav ? 'py-4 sm:py-6' : 'py-6'} ${wide ? 'max-w-6xl' : 'max-w-4xl'}`}>{children}</main>
      {install && <div className="mx-auto max-w-md sm:hidden"><InstallApp scope={install} label="Add to my Home Screen" /></div>}
      <footer className={`pt-4 text-center text-[12.5px] text-muted ${nav ? 'pb-[calc(var(--cb-tabbar)+24px)] sm:pb-8' : 'pb-8'}`}>{c.name}{c.email ? ` · ${c.email}` : ''}{poweredBy}</footer>
      {nav && <Suspense><TabBar hideFrom="sm" tabs={nav.map((n) => ({ href: n.href, label: n.short ?? n.label, icon: n.icon ?? 'home', on: n.on }))} /></Suspense>}
    </div>
  );
}

export async function AuthCard({ company, title, children }: { company: Company; title: string; children: React.ReactNode }) {
  return (
    <PublicShell company={company}>
      <div className="mx-auto mt-6 max-w-md"><div className="card p-6 shadow-sm"><h1 className="mb-4 text-xl font-semibold">{title}</h1>{children}</div></div>
    </PublicShell>
  );
}
