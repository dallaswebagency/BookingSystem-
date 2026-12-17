import { Suspense } from 'react';
import { SettingsNav } from './nav';

const SECTIONS: [string, string, string][] = [
  ['Store options', 'general', 'General'], ['Store options', 'scheduling', 'Scheduling & time spots'], ['Store options', 'cancellation', 'Cancellations & policies'],
  ['Store options', 'payments', 'Payments'], ['Store options', 'providers', 'Provider options'], ['Store options', 'locations', 'Locations'],
  ['Industry & form', 'services', 'Services & pricing'], ['Industry & form', 'frequencies', 'Frequencies'], ['Industry & form', 'home', 'Rooms & home size'],
  ['Industry & form', 'extras', 'Extras & options'], ['Industry & form', 'areas', 'Service areas & tax'], ['Industry & form', 'checklists', 'Checklists'],
  ['Growth', 'marketing', 'Referrals, gift cards, discounts'], ['Growth', 'leads', 'Leads & follow-ups'], ['Growth', 'winback', 'Win-back'],
  ['Growth', 'memberships', 'Memberships'], ['Growth', 'customers', 'Reviews & ratings'],
  ['Messages', 'emails', 'Email design'], ['Messages', 'notifications', 'Email & SMS templates'], ['Messages', 'sms', 'SMS (Twilio)'],
  ['Booking form', 'fields', 'Form fields'], ['Booking form', 'form', 'Embed code & links'], ['Team', 'staff', 'Staff members'], ['Team', 'calendar', 'Google Calendar'],
];

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="settings-shell flex flex-col gap-4 lg:flex-row lg:gap-6">
      <Suspense><SettingsNav sections={SECTIONS} /></Suspense>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
