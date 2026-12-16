import Link from 'next/link';
import type { Company } from '@/db/schema';

/** Header and footer for pages customers and providers see, in the company's own name and colour. */
export function PublicShell({ company, children, nav, right, wide }: { company: Company; children: React.ReactNode; nav?: { href: string; label: string; on?: boolean }[]; right?: React.ReactNode; wide?: boolean }) {
  const c = company.config.company;
  const brand = c.brandColor || '#0f766e';
  return (
    <div className="min-h-screen" style={{ ['--color-brand-600' as string]: brand, ['--color-brand-700' as string]: brand, ['--color-brand-500' as string]: brand }}>
      <header className="border-b border-line bg-white">
        <div className={`mx-auto flex h-16 items-center justify-between gap-4 px-4 ${wide ? 'max-w-6xl' : 'max-w-4xl'}`}>
          <div className="flex items-center gap-3">
            {c.logo ? <img src={c.logo} alt={c.name} className="h-9 w-auto" /> : <span className="text-[18px] font-bold" style={{ color: brand }}>{c.name}</span>}
          </div>
          <div className="flex items-center gap-3 text-[14px]">{right}{c.phone && <a href={`tel:${c.phone}`} className="hidden text-muted sm:inline">{c.phone}</a>}</div>
        </div>
        {nav && <nav className={`mx-auto flex gap-1 overflow-x-auto px-3 pb-2 ${wide ? 'max-w-6xl' : 'max-w-4xl'}`}>{nav.map((n) => <Link key={n.href} href={n.href} className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[14px] ${n.on ? 'bg-brand-50 font-semibold text-brand-700' : 'text-muted hover:bg-canvas'}`}>{n.label}</Link>)}</nav>}
      </header>
      <main className={`mx-auto px-4 py-6 ${wide ? 'max-w-6xl' : 'max-w-4xl'}`}>{children}</main>
      <footer className="pb-8 pt-4 text-center text-[12.5px] text-muted">{c.name}{c.email ? ` · ${c.email}` : ''} · Booking by CleanBook</footer>
    </div>
  );
}

export function AuthCard({ company, title, children }: { company: Company; title: string; children: React.ReactNode }) {
  return (
    <PublicShell company={company}>
      <div className="mx-auto mt-6 max-w-md"><div className="card p-6 shadow-sm"><h1 className="mb-4 text-xl font-semibold">{title}</h1>{children}</div></div>
    </PublicShell>
  );
}
