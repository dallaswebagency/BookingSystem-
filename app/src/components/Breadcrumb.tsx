'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Icon } from './Icon';

const FOLDERS: Record<string, string> = { today: 'Today', upcoming: 'Upcoming', unassigned: 'Unassigned', history: 'Job history', cancelled: 'Cancellations', drafts: 'Drafts' };
const PAGES: [string, string][] = [
  ['/admin/bookings/new', 'New booking'], ['/admin/bookings/', 'Booking'], ['/admin/charges', 'Booking charges'], ['/admin/invoices', 'Invoices'], ['/admin/inbox', 'Text inbox'],
  ['/admin/leads', 'Leads'], ['/admin/customers/new', 'New customer'], ['/admin/customers/import', 'Import customers'], ['/admin/customers/', 'Customer'], ['/admin/customers', 'Customers'], ['/admin/providers', 'Providers'],
  ['/admin/marketing', 'Marketing'], ['/admin/reports', 'Reports'], ['/admin/reviews', 'Ratings'], ['/admin/logs', 'Logs'], ['/admin/settings', 'Settings'],
  ['/admin/billing', 'Billing'], ['/admin/security', 'Login security'], ['/admin/help', 'Help'], ['/admin/search', 'Search'], ['/admin/calendar', 'Calendar'],
];

const SUPER_PAGES: [string, string][] = [
  ['/super/companies/new', 'Add company'], ['/super/companies/', 'Company'], ['/super/revenue', 'Revenue'], ['/super/health', 'Usage health'], ['/super/security', 'Login security'],
  ['/super/support', 'Support inbox'], ['/super/announcements', 'Announcements'], ['/super/plans', 'Plans'], ['/super/agencies', 'Agencies'],
  ['/super/admins', 'Admins'], ['/super/activity', 'Activity'],
];

/** "Workspace > Page" trail in the top bar. */
export function Breadcrumb({ root = 'Workspace', area = 'admin' }: { root?: string; area?: 'admin' | 'super' }) {
  const path = usePathname();
  const sp = useSearchParams();
  if (area === 'super') {
    const label = path === '/super' ? 'Companies' : SUPER_PAGES.find(([p]) => path === p || path.startsWith(p.endsWith('/') ? p : p + '/'))?.[1] ?? 'Console';
    return (
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[14px]">
        <Link href="/super" className="flex items-center gap-1.5 text-muted underline-offset-4 hover:text-ink hover:underline"><Icon name="home" className="size-4" />{root}</Link>
        <span className="text-[#c0c5d0]">›</span>
        <span className="truncate rounded-lg border border-line bg-white px-2.5 py-1 font-semibold text-ink shadow-[0_1px_2px_rgba(16,24,40,0.05)]">{label}</span>
      </nav>
    );
  }
  let label = 'Dashboard';
  if (path.startsWith('/admin/bookings') && !path.startsWith('/admin/bookings/')) label = FOLDERS[sp.get('folder') ?? ''] ?? 'Bookings';
  else if (path === '/admin/leads' && sp.get('kind') === 'applicant') label = 'Hiring';
  else if (path !== '/admin') label = PAGES.find(([p]) => path === p || path.startsWith(p.endsWith('/') ? p : p + '/') || (p.endsWith('/') && path.startsWith(p)))?.[1] ?? 'Workspace';
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[14px]">
      <Link href="/admin" className="flex items-center gap-1.5 text-muted underline-offset-4 hover:text-ink hover:underline"><Icon name="home" className="size-4" />{root}</Link>
      <span className="text-[#c0c5d0]">›</span>
      <span className="truncate rounded-lg border border-line bg-white px-2.5 py-1 font-semibold text-ink shadow-[0_1px_2px_rgba(16,24,40,0.05)]">{label}</span>
    </nav>
  );
}
