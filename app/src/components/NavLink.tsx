'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

export function NavLink({ href, children, exact, badge }: { href: string; children: React.ReactNode; exact?: boolean; badge?: number }) {
  const path = usePathname();
  const sp = useSearchParams();
  const [p, q] = href.split('?');
  const qOk = !q || q.split('&').every((kv) => { const [k, v] = kv.split('='); return sp.get(k) === v; });
  const on = (exact ? path === p : path === p || path.startsWith(p + '/')) && qOk;
  return (
    <Link href={href} className={`flex items-center justify-between rounded-lg px-3 py-2 text-[14px] transition ${on ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink hover:bg-canvas'}`}>
      <span>{children}</span>
      {!!badge && <span className="rounded-full bg-pink-600 px-1.5 text-[11px] font-semibold text-white">{badge}</span>}
    </Link>
  );
}
