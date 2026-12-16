import { logoutAction } from '@/app/account-actions';

export const portalNav = (key: string, on: string) => [
  { href: `/portal/${key}`, label: 'My bookings', on: on === 'home' },
  { href: `/book/${key}`, label: 'Book a clean', on: false },
  { href: `/portal/${key}/profile`, label: 'Profile & credit', on: on === 'profile' },
];

export function PortalRight({ k, name, impersonating }: { k: string; name: string; impersonating: boolean }) {
  return (
    <form action={logoutAction} className="flex items-center gap-2">
      {impersonating && <span className="pill bg-amber-100 text-amber-800">Office view</span>}
      <span className="hidden text-muted sm:inline">{name}</span>
      <input type="hidden" name="area" value="portal" /><input type="hidden" name="key" value={k} />
      <button className="btn-ghost btn-sm">Log out</button>
    </form>
  );
}
