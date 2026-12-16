import Link from 'next/link';
import { Suspense } from 'react';
import { requireSuper } from '@/lib/super';
import { superLogoutAction } from '../auth-actions';
import { NavLink } from '@/components/NavLink';

export const dynamic = 'force-dynamic';
export const metadata = { title: { default: 'Platform admin', template: '%s | Platform admin' }, robots: { index: false } };

export default async function SuperLayout({ children }: { children: React.ReactNode }) {
  const sa = await requireSuper();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 bg-slate-900 text-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
          <Link href="/super" className="leading-tight"><b className="text-[16px]">CleanBook</b> <span className="text-[12px] font-medium uppercase tracking-wider text-slate-400">Platform admin</span></Link>
          <form action={superLogoutAction} className="flex items-center gap-3 text-[13px]"><span className="hidden text-slate-300 sm:inline">{sa.name || sa.email}</span><button className="rounded-lg border border-slate-600 px-2.5 py-1.5 hover:bg-slate-800">Log out</button></form>
        </div>
      </header>
      <nav className="border-b border-line bg-white">
        <Suspense><div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 py-2 [&_a]:whitespace-nowrap">
          <NavLink href="/super" exact>Companies</NavLink>
          <NavLink href="/super/companies/new">Add company</NavLink>
          <NavLink href="/super/admins">Super admins</NavLink>
          <NavLink href="/super/activity">Activity</NavLink>
        </div></Suspense>
      </nav>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
