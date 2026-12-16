import { logoutAction } from '@/app/account-actions';
import { ProApp } from '@/components/ProApp';

export const proNav = (key: string, on: string, showOpen: boolean) => [
  { href: `/pro/${key}`, label: 'My jobs', on: on === 'jobs', icon: 'calendar' as const },
  ...(showOpen ? [{ href: `/pro/${key}/open`, label: 'Open jobs', on: on === 'open', icon: 'briefcase' as const }] : []),
  { href: `/pro/${key}/schedule`, label: 'My hours', on: on === 'schedule', icon: 'clock' as const },
  { href: `/pro/${key}/earnings`, label: 'Earnings & reviews', short: 'Earnings', on: on === 'earnings', icon: 'dollar' as const },
];

export function ProRight({ k, name, impersonating }: { k: string; name: string; impersonating: boolean }) {
  return (
    <form action={logoutAction} className="flex items-center gap-2">
      {!impersonating && <ProApp k={k} />}
      {impersonating && <span className="pill bg-amber-100 text-amber-800">Office view</span>}
      <span className="hidden text-muted sm:inline">{name}</span>
      <input type="hidden" name="area" value="pro" /><input type="hidden" name="key" value={k} />
      <button className="btn-ghost btn-sm">Log out</button>
    </form>
  );
}
