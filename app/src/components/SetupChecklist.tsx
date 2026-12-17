import Link from 'next/link';
import { and, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Company } from '@/db/schema';
import type { CompanySettings } from '@/lib/settings';
import { Icon } from './Icon';
import { dismissSetupAction } from '@/app/admin/(app)/feature-actions';

/** Dashboard checklist for new owners. Each step is ticked from real data, so it can't drift. Hidden once all done or closed. */
export async function SetupChecklist({ company, settings }: { company: Company; settings: CompanySettings }) {
  const ob = settings.onboarding ?? { dismissed: false, done: [] };
  if (ob.dismissed) return null;
  const db = await getDb();
  const [[{ pros }], [{ formBookings }]] = await Promise.all([
    db.select({ pros: sql<number>`count(*)::int` }).from(schema.users).where(and(eq(schema.users.companyId, company.id), eq(schema.users.role, 'provider'), eq(schema.users.active, true))),
    db.select({ formBookings: sql<number>`count(*)::int` }).from(schema.bookings).where(and(eq(schema.bookings.companyId, company.id), sql`${schema.bookings.source}->>'channel' = 'form'`)),
  ]);
  const saved = (...k: string[]) => k.some((x) => ob.done.includes(x));
  const steps: { done: boolean; title: string; text: string; href: string; cta: string }[] = [
    { done: !!company.config.company.logo, title: 'Add your logo and colour', text: 'Shown on your dashboard, booking form and emails.', href: '/admin/settings/general', cta: 'Add logo' },
    { done: saved('services', 'frequencies', 'extras', 'home'), title: 'Check your services and prices', text: 'We filled in sample prices. Make them yours.', href: '/admin/settings/services', cta: 'Review prices' },
    { done: saved('areas'), title: 'Set the areas you clean', text: 'Postal or zip codes you serve, with the right tax.', href: '/admin/settings/areas', cta: 'Set areas' },
    { done: Number(pros) > 0, title: 'Add your first cleaner', text: 'They get jobs, checklists and clock-in on their phone.', href: '/admin/providers', cta: 'Add cleaner' },
    { done: (company.onlinePayments && !!settings.payment.stripeSecretKey) || saved('payments'), title: 'Choose how you get paid', text: company.onlinePayments ? 'Connect Stripe for cards, or take cash after the clean.' : 'Set how customers pay you after the clean.', href: '/admin/settings/payments', cta: 'Set up payments' },
    { done: Number(formBookings) > 0, title: 'Put the booking form on your website', text: 'Copy one line of code, then make a test booking.', href: '/admin/settings/form', cta: 'Get the code' },
  ];
  const n = steps.filter((s) => s.done).length;
  if (n === steps.length) return null;
  const next = steps.findIndex((s) => !s.done);
  return (
    <section className="card mb-5 overflow-hidden p-0" aria-labelledby="setup-h">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-[linear-gradient(120deg,var(--color-brand-50),#fff_70%)] px-5 py-4">
        <div>
          <h2 id="setup-h" className="text-[17px] font-bold">Get your business ready</h2>
          <p className="text-[13.5px] text-muted">{n} of {steps.length} done. Most owners finish in about 20 minutes.</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="h-2 w-36 overflow-hidden rounded-full bg-white ring-1 ring-line" aria-hidden="true"><span className="block h-full rounded-full bg-brand-600" style={{ width: `${(n / steps.length) * 100}%` }} /></span>
          <form action={dismissSetupAction}><button className="text-[13px] font-semibold text-muted hover:text-ink">Hide</button></form>
        </div>
      </div>
      <ol className="divide-y divide-line">
        {steps.map((s, i) => (
          <li key={s.title} className={`flex items-center gap-3.5 px-5 py-3 ${i === next ? 'bg-brand-50/40' : ''}`}>
            <span className={`grid size-8 shrink-0 place-items-center rounded-full text-[13px] font-bold ${s.done ? 'bg-emerald-500 text-white' : i === next ? 'bg-brand-600 text-white' : 'border border-line text-muted'}`}>
              {s.done ? <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z" clipRule="evenodd" /></svg> : i + 1}
            </span>
            <span className="min-w-0 flex-1 leading-snug">
              <b className={`block text-[14.5px] ${s.done ? 'text-muted line-through decoration-1' : ''}`}>{s.title}</b>
              {!s.done && <span className="block text-[13px] text-muted">{s.text}</span>}
            </span>
            {!s.done && <Link href={s.href} className={i === next ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}>{s.cta}<Icon name="arrowRight" className="size-4" /></Link>}
          </li>
        ))}
      </ol>
    </section>
  );
}
