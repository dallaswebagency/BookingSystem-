'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Icon, type IconName } from './Icon';

function useOn(href: string, exact?: boolean) {
  const path = usePathname();
  const sp = useSearchParams();
  const [p, q] = href.split('?');
  const qOk = !q || q.split('&').every((kv) => { const [k, v] = kv.split('='); return sp.get(k) === v; });
  return (exact ? path === p : path === p || path.startsWith(p + '/')) && qOk;
}

export function NavLink({ href, children, exact, badge }: { href: string; children: React.ReactNode; exact?: boolean; badge?: number }) {
  const on = useOn(href, exact);
  return (
    <Link href={href} className={`flex items-center justify-between rounded-lg px-3 py-2 text-[14px] transition ${on ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink hover:bg-canvas'}`}>
      <span>{children}</span>
      {!!badge && <span className="rounded-full bg-pink-600 px-1.5 text-[11px] font-semibold text-white">{badge}</span>}
    </Link>
  );
}

/** Sidebar link on the dark sidebar: the active item becomes a white tab that runs into the page. */
export function SideLink({ href, children, exact, badge, icon, alert }: { href: string; children: React.ReactNode; exact?: boolean; badge?: number; icon: IconName; alert?: boolean }) {
  const on = useOn(href, exact);
  return (
    <Link href={href} aria-current={on ? 'page' : undefined}
      className={`group relative flex items-center gap-3 py-2.5 pl-3 text-[14px] transition ${on ? '-mr-3 rounded-l-xl bg-canvas pr-6 font-semibold text-ink' : 'mr-0 rounded-xl pr-3 text-white/75 hover:bg-white/[0.06] hover:text-white'}`}>
      <Icon name={icon} className={`size-[19px] shrink-0 ${on ? 'text-brand-600' : 'text-white/55 group-hover:text-white/85'}`} />
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {!!badge && <span className={`min-w-6 rounded-md px-1.5 py-px text-center text-[11.5px] font-semibold ${alert ? 'bg-brand-600 text-white' : on ? 'bg-ink/10 text-ink' : 'bg-white/10 text-white/85'}`}>{badge}</span>}
    </Link>
  );
}
