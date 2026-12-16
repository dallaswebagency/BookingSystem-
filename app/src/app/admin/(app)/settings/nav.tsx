'use client';
import Link from 'next/link';
import { NavLink } from '@/components/NavLink';
import { Icon } from '@/components/Icon';

/** Settings menu: a sidebar on a laptop; on a phone a full-page list, then each section with a back link (see .settings-shell in globals.css). */
export function SettingsNav({ sections }: { sections: [string, string, string][] }) {
  const groups = [...new Set(sections.map((s) => s[0]))];
  return (
    <>
      <Link href="/admin/settings" className="settings-back -mb-1 flex w-fit items-center gap-1 text-[14px] font-medium text-brand-700 lg:hidden"><Icon name="back" className="size-4" />All settings</Link>
      <nav className="settings-nav shrink-0 lg:w-56">
        <h1 className="mb-4 text-[22px] font-semibold lg:hidden">Settings</h1>
        {groups.map((g) => (
          <div key={g} className="mb-4 lg:mb-3">
            <div className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{g}</div>
            <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white lg:divide-y-0 lg:overflow-visible lg:rounded-none lg:border-0 lg:bg-transparent [&_a]:max-lg:rounded-none [&_a]:max-lg:py-3 [&_a]:max-lg:text-[15px]">
              {sections.filter((s) => s[0] === g).map(([, k, l]) => <NavLink key={k} href={`/admin/settings/${k}`}>{l}</NavLink>)}
            </div>
          </div>
        ))}
      </nav>
    </>
  );
}
