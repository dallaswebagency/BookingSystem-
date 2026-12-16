'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon, type IconName } from './Icon';

// Phone app parts: the bottom tab bar, the "More" sheet, the install button and the
// table-to-card labels. On a laptop none of this shows; the normal sidebar layout is used.

export type Tab = { href: string; label: string; icon: IconName; badge?: number; match?: string[]; exact?: boolean; on?: boolean };

function isOn(t: Tab, path: string, sp: URLSearchParams) {
  if (t.on !== undefined) return t.on;
  const pats = t.match ?? [t.href];
  return pats.some((m) => {
    const [p, q] = m.split('?');
    const qOk = !q || q.split('&').every((kv) => { const [k, v] = kv.split('='); return sp.get(k) === v; });
    return (t.exact ? path === p : path === p || path.startsWith(p + '/')) && qOk;
  });
}

const Badge = ({ n }: { n?: number }) => (n ? <span className="absolute -right-2.5 -top-1.5 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-pink-600 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white">{n > 99 ? '99+' : n}</span> : null);

/** Fixed bottom bar with up to 4 tabs, an optional big "+" in the middle and an optional More sheet. */
export function TabBar({ tabs, action, more, moreBadge, hideFrom = 'lg' }: { tabs: Tab[]; action?: { href: string; label: string }; more?: React.ReactNode; moreBadge?: number; hideFrom?: 'sm' | 'lg' }) {
  const path = usePathname();
  const sp = useSearchParams();
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [path, sp]);
  useEffect(() => { document.documentElement.style.overflow = open ? 'hidden' : ''; return () => { document.documentElement.style.overflow = ''; }; }, [open]);
  const left = action ? tabs.slice(0, 2) : tabs;
  const right = action ? tabs.slice(2) : [];
  const hide = hideFrom === 'sm' ? 'sm:hidden' : 'lg:hidden';
  const cell = (key: string, on: boolean, icon: IconName, label: string, badge?: number) => (
    <>
      <span className={`grid h-8 w-12 place-items-center rounded-full transition-colors min-[380px]:w-14 ${on ? 'bg-brand-100' : ''}`}>
        <span className="relative"><Icon name={icon} className="size-[22px]" /><Badge n={badge} /></span>
      </span>
      <span className={`max-w-full truncate text-[11px] leading-tight ${on ? 'font-semibold' : 'font-medium'}`}>{label}</span>
    </>
  );
  const cls = (on: boolean) => `flex min-w-0 flex-1 flex-col items-center gap-1 pb-1.5 pt-2 ${on ? 'text-brand-700' : 'text-muted'}`;
  const item = (t: Tab) => {
    const on = !open && isOn(t, path, sp);
    return <Link key={t.href} href={t.href} className={cls(on)} aria-current={on ? 'page' : undefined}>{cell(t.href, on, t.icon, t.label, t.badge)}</Link>;
  };
  return (
    <>
      {more && open && (
        <div className={`fixed inset-0 z-40 ${hide}`} role="dialog" aria-modal="true" aria-label="More">
          <button className="absolute inset-0 bg-black/30" aria-label="Close" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-2xl bg-canvas pb-[calc(76px+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between bg-canvas/95 px-4 pb-2 pt-3 backdrop-blur">
              <span className="mx-auto h-1 w-10 rounded-full bg-line" />
            </div>
            {more}
          </div>
        </div>
      )}
      <nav className={`fixed inset-x-0 bottom-0 z-50 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] ${hide}`} aria-label="Main">
        <div className="mx-auto flex max-w-xl items-stretch px-1">
          {left.map(item)}
          {action && (
            <div className="flex min-w-0 flex-1 items-center justify-center">
              <Link href={action.href} className="grid size-12 place-items-center rounded-2xl bg-brand-600 text-white shadow-sm active:scale-95" aria-label={action.label}><Icon name="plus" className="size-6" /></Link>
            </div>
          )}
          {right.map(item)}
          {more && (
            <button type="button" onClick={() => setOpen((o) => !o)} className={cls(open)} aria-expanded={open}>
              {cell('more', open, open ? 'x' : 'menu', 'More', open ? 0 : moreBadge)}
            </button>
          )}
        </div>
      </nav>
    </>
  );
}

/** A tile in the More sheet. */
export function SheetLink({ href, icon, label, badge, external }: { href: string; icon: IconName; label: string; badge?: number; external?: boolean }) {
  const cls = 'flex items-center gap-3 px-4 py-3 text-[15px] active:bg-canvas';
  const body = <><span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-700"><Icon name={icon} className="size-5" /></span><span className="flex-1">{label}</span>{!!badge && <span className="rounded-full bg-pink-600 px-1.5 text-[11px] font-semibold text-white">{badge}</span>}<Icon name="next" className="size-4 text-muted" /></>;
  return external ? <a href={href} target="_blank" className={cls}>{body}</a> : <Link href={href} className={cls}>{body}</Link>;
}

export function SheetGroup({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className="mx-3 mb-3">
      {title && <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted">{title}</div>}
      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">{children}</div>
    </div>
  );
}

type BIP = Event & { prompt: () => Promise<void> };

/** Registers the app's service worker and offers "Install app" (Android/desktop) or Home Screen steps (iPhone). */
export function InstallApp({ scope, sw = '/app-sw.js', label = 'Install the app on this phone' }: { scope: string; sw?: string; label?: string }) {
  const [bip, setBip] = useState<BIP | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register(sw, { scope }).catch(() => undefined);
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const on = (e: Event) => { e.preventDefault(); setBip(e as BIP); };
    window.addEventListener('beforeinstallprompt', on);
    window.addEventListener('appinstalled', () => setInstalled(true));
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, [scope, sw]);
  if (installed || (!bip && !ios)) return null;
  return (
    <div className="px-4 py-3">
      <button type="button" className="btn-primary w-full" onClick={() => (bip ? void bip.prompt().then(() => setBip(null)) : setHelp((h) => !h))}><Icon name="download" className="size-4" />{label}</button>
      {help && <p className="mt-2 text-[13.5px] text-muted">On iPhone: tap the <b>Share</b> button in Safari, then <b>Add to Home Screen</b>. It opens full screen like a normal app.</p>}
    </div>
  );
}

/** On phones, tables turn into cards: copy each column heading onto its cells so the card can show it. */
export function TableLabels() {
  const path = usePathname();
  useEffect(() => {
    const label = () => document.querySelectorAll<HTMLTableElement>('table.table').forEach((t) => {
      const heads = [...t.querySelectorAll('thead th')].map((th) => (th.textContent ?? '').trim());
      if (!heads.length) return;
      t.querySelectorAll('tbody tr').forEach((tr) => {
        let col = 0;
        tr.querySelectorAll(':scope > td').forEach((td) => {
          const cell = td as HTMLTableCellElement;
          if (!cell.hasAttribute('data-label')) cell.setAttribute('data-label', heads[col] ?? '');
          col += cell.colSpan || 1;
        });
      });
    });
    label();
    const mo = new MutationObserver(label);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [path]);
  return null;
}
