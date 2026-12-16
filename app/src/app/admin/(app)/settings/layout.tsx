import { Suspense } from 'react';
import { NavLink } from '@/components/NavLink';

const SECTIONS: [string, string, string][] = [
  ['Store options', 'general', 'General'], ['Store options', 'scheduling', 'Scheduling & time spots'], ['Store options', 'cancellation', 'Cancellations & policies'],
  ['Store options', 'payments', 'Payments'], ['Store options', 'providers', 'Provider options'], ['Store options', 'locations', 'Locations'],
  ['Industry & form', 'services', 'Services & pricing'], ['Industry & form', 'frequencies', 'Frequencies'], ['Industry & form', 'home', 'Rooms & home size'],
  ['Industry & form', 'extras', 'Extras & options'], ['Industry & form', 'areas', 'Service areas & tax'], ['Industry & form', 'checklists', 'Checklists'],
  ['Growth', 'marketing', 'Referrals, gift cards, discounts'], ['Growth', 'leads', 'Leads & follow-ups'], ['Growth', 'winback', 'Win-back'],
  ['Growth', 'memberships', 'Memberships'], ['Growth', 'photos', 'Photo quotes'], ['Growth', 'customers', 'Reviews & ratings'],
  ['Messages', 'notifications', 'Email & SMS templates'], ['Messages', 'sms', 'SMS (Twilio)'],
  ['Booking form', 'form', 'Embed code & links'], ['Team', 'staff', 'Staff members'], ['Team', 'calendar', 'Google Calendar'],
];

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const groups = [...new Set(SECTIONS.map((s) => s[0]))];
  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      <Suspense><nav className="shrink-0 lg:w-56">
        {groups.map((g) => (
          <div key={g} className="mb-3">
            <div className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{g}</div>
            {SECTIONS.filter((s) => s[0] === g).map(([, k, l]) => <NavLink key={k} href={`/admin/settings/${k}`}>{l}</NavLink>)}
          </div>
        ))}
      </nav></Suspense>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
