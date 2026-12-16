import Link from 'next/link';
import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireAdmin } from '@/lib/auth';
import { companyPlan, platformSettings, trialDaysLeft, usage, planFeatures } from '@/lib/platform';
import { platformStripe } from '@/lib/billing';
import { brandForCompany } from '@/lib/brand';
import { PageHeader, Flash } from '@/components/ui';
import { one, type SP } from '@/lib/params';
import { choosePlanAction, manageCardAction } from './actions';

export const metadata = { title: 'Billing' };

const STATUS: Record<string, [string, string]> = {
  trialing: ['Free trial', 'bg-sky-50 text-sky-700'], active: ['Active', 'bg-emerald-50 text-emerald-700'], past_due: ['Payment failed', 'bg-red-50 text-red-700'],
  cancelled: ['Cancelled', 'bg-zinc-100 text-zinc-600'], expired: ['Trial ended', 'bg-red-50 text-red-700'], comped: ['Free account', 'bg-emerald-50 text-emerald-700'],
};

const Check = () => <svg viewBox="0 0 20 20" className="mt-0.5 size-[18px] shrink-0 text-brand-600" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z" clipRule="evenodd" /></svg>;

export default async function Billing({ searchParams }: { searchParams: SP }) {
  const { company, user } = await requireAdmin({ allowPaused: true });
  const sp = await searchParams;
  const [p, plan, u, brand] = await Promise.all([platformSettings(), companyPlan(company), usage(company), brandForCompany(company)]);
  const db = await getDb();
  const history = await db.select().from(schema.billingEvents).where(eq(schema.billingEvents.companyId, company.id)).orderBy(desc(schema.billingEvents.createdAt)).limit(24);
  const [label, cls] = STATUS[company.billingStatus] ?? STATUS.active;
  const owner = user.role === 'owner';
  const stripe = !!platformStripe();
  const paused = company.status === 'suspended';
  const money = (n: number, cur: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      {paused && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800"><b>Your account is paused.</b> Your booking form and team logins are off because the plan isn&apos;t paid. Pick a plan below and everything comes back as it was.</div>}
      <PageHeader title="Billing" sub={`Your ${brand.name} plan, what you're using, and payments.`} />
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <section className="card space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-[16px] font-semibold">{plan.label}</h2><span className={`pill ${cls}`}>{label}</span></div>
          {company.billingStatus === 'trialing' && <p className="text-muted">{trialDaysLeft(company) > 0 ? `${trialDaysLeft(company)} days left in your free trial.` : 'Your free trial has ended.'} You can pick a plan any time; you won&apos;t lose anything you set up.</p>}
          {company.billingStatus === 'active' && company.currentPeriodEnd && <p className="text-muted">Paid until {company.currentPeriodEnd.toLocaleDateString()}.</p>}
          <div className="grid grid-cols-3 gap-3">
            {[['Active cleaners', u.providers], ['Bookings this month', u.bookingsMonth], ['Locations', Math.max(1, u.locations)]].map(([l, v]) => (
              <div key={l} className="rounded-xl bg-canvas px-3.5 py-3"><div className="text-[12px] font-semibold uppercase tracking-[0.05em] text-muted">{l}</div><div className="mt-1 text-[22px] font-extrabold">{v}</div></div>
            ))}
          </div>
          <p className="text-[13.5px] text-muted">No limits on cleaners, bookings or locations on any plan.</p>
          {owner && company.stripeCustomerId && stripe && <form action={manageCardAction}><button className="btn-ghost">Change card or download receipts</button></form>}
        </section>
        <section className="card h-fit p-5">
          <h2 className="mb-2 text-[16px] font-semibold">Need help?</h2>
          <p className="text-muted">Questions about your plan or a payment? <Link href="/admin/help" className="text-brand-700 underline">Message support</Link>.</p>
        </section>
      </div>

      <h2 className="mb-3 mt-7 text-[18px] font-semibold">Plans</h2>
      <div className="grid max-w-4xl gap-4 md:grid-cols-2">
        {p.plans.filter((x) => x.active).map((x, i) => {
          const current = company.billingStatus !== 'trialing' && company.billingStatus !== 'comped' && company.plan === x.id && ['active', 'past_due'].includes(company.billingStatus);
          const lines = planFeatures(x, brand.name, i === 0);
          return (
            <div key={x.id} className={`card flex flex-col p-5 ${current ? 'border-brand-600 ring-1 ring-brand-600' : ''}`}>
              <div className="flex items-baseline justify-between"><h3 className="text-[17px] font-semibold">{x.name}</h3>{current && <span className="pill bg-brand-50 text-brand-700">Your plan</span>}</div>
              <div className="mt-1"><span className="text-[28px] font-bold">{money(x.price, x.currency)}</span><span className="text-muted"> / month</span></div>
              <p className="mt-1 text-[13.5px] text-muted">{x.blurb}</p>
              <ul className="mt-4 flex-1 space-y-2 text-[14px]">{lines.map((l) => <li key={l} className="flex gap-2"><Check />{l}</li>)}</ul>
              {owner && !current && <form action={choosePlanAction} className="mt-4"><input type="hidden" name="plan" value={x.id} /><button className="btn-primary w-full">{company.billingStatus === 'active' ? `Switch to ${x.name}` : `Choose ${x.name}`}</button></form>}
              {!owner && <p className="mt-4 text-[13px] text-muted">Only the account owner can change the plan.</p>}
            </div>
          );
        })}
      </div>
      {!stripe && <p className="mt-3 text-[13px] text-muted">Card payments for plans aren&apos;t switched on yet. Choosing a plan shows how to reach us, and we set it up for you.</p>}

      {history.length > 0 && <>
        <h2 className="mb-3 mt-7 text-[18px] font-semibold">History</h2>
        <div className="card overflow-hidden"><table className="table"><thead><tr><th>Date</th><th>What</th><th className="text-right">Amount</th></tr></thead>
          <tbody>{history.map((h) => <tr key={h.id}><td>{h.createdAt.toLocaleDateString()}</td><td>{h.description || h.kind}</td><td className="text-right">{h.amountCents ? money(h.amountCents / 100, h.currency) : ''}</td></tr>)}</tbody></table></div>
      </>}
    </>
  );
}
