import { logoutAction } from '@/app/account-actions';
import { ProApp } from '@/components/ProApp';

export const proNav = (key: string, on: string, showOpen: boolean) => [
  { href: `/pro/${key}`, label: 'My jobs', on: on === 'jobs' },
  ...(showOpen ? [{ href: `/pro/${key}/open`, label: 'Open jobs', on: on === 'open' }] : []),
  { href: `/pro/${key}/schedule`, label: 'My hours', on: on === 'schedule' },
  { href: `/pro/${key}/earnings`, label: 'Earnings & reviews', on: on === 'earnings' },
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
