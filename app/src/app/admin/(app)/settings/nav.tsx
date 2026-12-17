'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '@/components/Icon';

const ICONS: Record<string, IconName> = {
  general: 'settings', scheduling: 'clock', cancellation: 'ban', payments: 'card', providers: 'briefcase', locations: 'pin',
  services: 'sparkle', frequencies: 'history', home: 'home', extras: 'plus', areas: 'flag', checklists: 'list',
  marketing: 'megaphone', leads: 'bell', winback: 'heart', memberships: 'user', photos: 'eye', customers: 'star',
  emails: 'mail', notifications: 'chat', sms: 'phone', fields: 'list', form: 'globe', staff: 'users', calendar: 'calendar',
};

/** Settings menu: a sticky panel on a laptop; on a phone a full-page list, then each section with a back link (see .settings-shell in globals.css). */
export function SettingsNav({ sections }: { sections: [string, string, string][] }) {
  const path = usePathname();
  const groups = [...new Set(sections.map((s) => s[0]))];
  return (
    <>
      <Link href="/admin/settings" className="settings-back -mb-1 flex w-fit items-center gap-1 text-[14px] font-semibold text-brand-700 lg:hidden"><Icon name="back" className="size-4" />All settings</Link>
      <nav className="settings-nav shrink-0 lg:sticky lg:top-[88px] lg:max-h-[calc(100vh-112px)] lg:w-[250px] lg:overflow-y-auto lg:rounded-2xl lg:border lg:border-line lg:bg-white lg:p-2.5 lg:shadow-[0_1px_2px_rgba(16,24,40,0.04)] lg:[scrollbar-width:thin]">
        <h1 className="mb-4 text-[26px] font-extrabold tracking-[-0.03em] lg:hidden">Settings</h1>
        {groups.map((g) => (
          <div key={g} className="mb-4 last:mb-0 lg:mb-2">
            <div className="mb-1 px-3 pt-2 text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted/80">{g}</div>
            <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white lg:divide-y-0 lg:overflow-visible lg:rounded-none lg:border-0 lg:bg-transparent">
              {sections.filter((s) => s[0] === g).map(([, k, l]) => {
                const on = path === `/admin/settings/${k}`;
                return (
                  <Link key={k} href={`/admin/settings/${k}`} aria-current={on ? 'page' : undefined}
                    className={`group flex items-center gap-3 px-3 py-3 text-[15px] transition lg:rounded-xl lg:py-2 lg:text-[13.5px] ${on ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink hover:bg-canvas'}`}>
                    <span className={`grid size-8 shrink-0 place-items-center rounded-lg transition lg:size-7 ${on ? 'bg-brand-600 text-white' : 'bg-canvas text-muted group-hover:text-ink'}`}><Icon name={ICONS[k] ?? 'settings'} className="size-4" /></span>
                    <span className="min-w-0 flex-1 truncate">{l}</span>
                    <Icon name="next" className="size-4 text-[#c0c5d0] lg:hidden" />
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </>
  );
}
