import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { companyRows } from '@/lib/super';
import { fullName } from '@/lib/auth';
import { PageHeader, Stat, Flash, StatusPill } from '@/components/ui';
import { one, type SP } from '@/lib/params';
import { openCompanyAction, ownerLinkAction, reactivateCompanyAction, suspendCompanyAction } from '../../../actions';
import { cancelPlanAction, changePlanAction, onlinePaymentsAction, compAction, extendTrialAction, recordPaymentAction, setAgencyAction } from '../../../platform-actions';
import { companyPlan, platformSettings, trialDaysLeft, usage } from '@/lib/platform';
import { requireSuper } from '@/lib/super';

export const metadata = { title: 'Company' };

export default async function SuperCompany({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const id = Number((await params).id);
  const sp = await searchParams;
  const sa = await requireSuper();
  const row = (await companyRows()).find((r) => r.id === id);
  if (!row || (sa.agencyId && row.agencyId !== sa.agencyId)) notFound();
  const db = await getDb();
  const [company] = await db.select().from(schema.companies).where(eq(schema.companies.id, id));
  const stripeConnected = !!(company?.settings as { payment?: { stripeSecretKey?: string } } | undefined)?.payment?.stripeSecretKey;
  const team = await db.select().from(schema.users).where(and(eq(schema.users.companyId, id), inArray(schema.users.role, ['owner', 'staff']))).orderBy(schema.users.id);
  const recent = await db.select({ b: schema.bookings, c: schema.users }).from(schema.bookings).innerJoin(schema.users, eq(schema.bookings.customerId, schema.users.id))
    .where(eq(schema.bookings.companyId, id)).orderBy(desc(schema.bookings.createdAt)).limit(8);
  const log = await db.select().from(schema.superAudit).where(eq(schema.superAudit.companyId, id)).orderBy(desc(schema.superAudit.createdAt)).limit(10);
  const [p, plan, u] = await Promise.all([platformSettings(), companyPlan(company), usage(company)]);
  const billingLog = await db.select().from(schema.billingEvents).where(eq(schema.billingEvents.companyId, id)).orderBy(desc(schema.billingEvents.createdAt)).limit(12);
  const agencies = sa.agencyId ? [] : await db.select().from(schema.agencies);
  const statusLabel: Record<string, string> = { trialing: `Free trial, ${Math.max(0, trialDaysLeft(company))} days left`, active: `Paying${company.currentPeriodEnd ? `, paid until ${company.currentPeriodEnd.toLocaleDateString()}` : ''}`, past_due: 'Payment failed', expired: 'Trial ended, no plan', cancelled: 'Cancelled', comped: 'Free account (comped)' };
  const cur = company.config.company.currency || 'USD';
  const money = (c: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: cur }).format(c / 100);
  const link = one(sp.link);
  const base = (process.env.APP_URL || '').replace(/\/$/, '');
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      {link && <div className="mb-4 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-[13.5px]"><b>Link to send:</b> <input readOnly value={link} className="input mt-1 font-mono text-[12.5px]" /></div>}
      <p className="mb-2"><Link href="/super" className="text-[14px] text-brand-700">&lsaquo; All companies</Link></p>
      <PageHeader title={company.name}
        sub={<span className="flex flex-wrap items-center gap-2">{company.status === 'suspended' ? <span className="pill bg-red-50 text-red-700">Suspended{company.suspendedReason ? `: ${company.suspendedReason}` : ''}</span> : <span className="pill bg-emerald-50 text-emerald-700">Active</span>}<span>Key {company.key} · joined {company.createdAt.toLocaleDateString()}</span></span>}
        actions={<>
          <form action={openCompanyAction}><input type="hidden" name="id" value={id} /><button className="btn-primary">Open their dashboard</button></form>
          <a href={`${base}/book/${company.key}`} target="_blank" className="btn-ghost">Booking form</a>
        </>} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Customers" value={row.customers} />
        <Stat label="Active providers" value={row.providers} />
        <Stat label="Bookings (30 days)" value={`${row.bookings30} of ${row.bookings}`} />
        <Stat label="Cleaned (30 days)" value={money(row.revenue30)} />
      </div>
      <section className="card mb-5 flex flex-wrap items-center gap-4 p-5">
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-center gap-2 text-[16px] font-semibold">Online payments {company.onlinePayments ? <span className="pill bg-emerald-50 text-emerald-700">On</span> : <span className="pill bg-zinc-100 text-zinc-600">Off, offline only</span>}</h2>
          <p className="text-[14px] text-muted">{company.onlinePayments
            ? (stripeConnected ? 'Stripe is connected. Cards are saved at booking and charged after the clean.' : 'Switched on. The owner still needs to connect Stripe in Settings > Payments.')
            : 'The booking form never asks for a card and the owner can\'t see the Stripe settings. Customers pay after the clean.'}</p>
        </div>
        <form action={onlinePaymentsAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="on" value={company.onlinePayments ? '0' : '1'} />
          <button className={company.onlinePayments ? 'btn-ghost' : 'btn-primary'}>{company.onlinePayments ? 'Turn off online payments' : 'Turn on online payments'}</button></form>
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-3 text-[16px] font-semibold">Team logins</h2>
          <ul className="divide-y divide-line">{team.map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-3 py-2"><span>{fullName(u)}<span className="block text-[12.5px] text-muted">{u.email}</span></span><span className="pill bg-canvas capitalize text-muted">{u.role}{!u.active ? ', removed' : !u.passwordHash ? ', invited' : ''}</span></li>
          ))}</ul>
          <form action={ownerLinkAction} className="mt-3"><input type="hidden" name="id" value={id} /><button className="btn-ghost">Make a password link for the owner</button></form>
        </section>
        <section className="card p-5">
          <h2 className="mb-3 text-[16px] font-semibold">{company.status === 'suspended' ? 'Reactivate' : 'Suspend'}</h2>
          {company.status === 'suspended'
            ? <form action={reactivateCompanyAction} className="space-y-3"><input type="hidden" name="id" value={id} /><p className="text-muted">Suspended {company.suspendedAt?.toLocaleString()}. Reactivating lets the team log in and turns online booking back on.</p><button className="btn-primary">Reactivate company</button></form>
            : <form action={suspendCompanyAction} className="space-y-3"><input type="hidden" name="id" value={id} /><p className="text-muted">The owner, staff and cleaners can&apos;t log in, and the booking form shows &quot;Online booking is paused&quot;. Nothing is deleted.</p>
                <input name="reason" className="input" placeholder="Reason (for your records), e.g. unpaid subscription" /><button className="btn-danger">Suspend company</button></form>}
        </section>
        <section className="card space-y-4 p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-[16px] font-semibold">Plan and billing</h2><span className="pill bg-canvas text-ink">{statusLabel[company.billingStatus] ?? company.billingStatus}</span></div>
          <p className="text-muted">Using: {plan.label}. {u.providers} active cleaners, {u.bookingsMonth} bookings this month.{company.stripeSubscriptionId ? ' Paying by card through Stripe.' : ''}</p>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <form action={changePlanAction} className="space-y-2 rounded-xl border border-line p-3"><input type="hidden" name="id" value={id} /><span className="label">Plan</span>
              <select name="plan" defaultValue={company.plan} className="input">{p.plans.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.price} {x.currency})</option>)}</select><button className="btn-ghost btn-sm">Set plan</button></form>
            <form action={recordPaymentAction} className="space-y-2 rounded-xl border border-line p-3"><input type="hidden" name="id" value={id} /><span className="label">Record a payment (bank transfer, cash)</span>
              <div className="flex gap-2"><input name="amount" type="number" step="0.01" placeholder={String(p.plans.find((x) => x.id === company.plan)?.price ?? '')} className="input" /><select name="months" className="input w-24" defaultValue="1">{[1, 3, 6, 12].map((m) => <option key={m} value={m}>{m} mo</option>)}</select></div>
              <input type="hidden" name="plan" value={company.plan === 'trial' ? p.trialPlan : company.plan} /><button className="btn-primary btn-sm">Mark paid</button></form>
            <form action={extendTrialAction} className="space-y-2 rounded-xl border border-line p-3"><input type="hidden" name="id" value={id} /><span className="label">Extend free trial</span>
              <select name="days" className="input" defaultValue="7">{[3, 7, 14, 30].map((d) => <option key={d} value={d}>{d} days</option>)}</select><button className="btn-ghost btn-sm">Extend</button></form>
            <div className="space-y-2 rounded-xl border border-line p-3"><span className="label">Special</span>
              <form action={compAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="on" value={company.billingStatus === 'comped' ? '0' : '1'} /><button className="btn-ghost btn-sm w-full">{company.billingStatus === 'comped' ? 'Remove free account' : 'Make it free (comp)'}</button></form>
              {['active', 'past_due', 'trialing'].includes(company.billingStatus) && <form action={cancelPlanAction}><input type="hidden" name="id" value={id} /><button className="btn-danger btn-sm w-full">Cancel plan</button></form>}
            </div>
          </div>
          {billingLog.length > 0 && <ul className="space-y-1 text-[13.5px]">{billingLog.map((b) => <li key={b.id}><span className="text-muted">{b.createdAt.toLocaleDateString()}</span> · {b.description || b.kind}{b.amountCents ? ` · ${new Intl.NumberFormat('en-US', { style: 'currency', currency: b.currency }).format(b.amountCents / 100)}` : ''}</li>)}</ul>}
        </section>
        <section className="card space-y-3 p-5">
          <h2 className="text-[16px] font-semibold">Data</h2>
          <div className="flex flex-wrap gap-2"><a href={`/super/export/${id}`} className="btn-ghost btn-sm">Full backup (JSON)</a><a href={`/super/export/${id}?what=customers`} className="btn-ghost btn-sm">Customers (CSV)</a><a href={`/super/export/${id}?what=bookings`} className="btn-ghost btn-sm">Bookings (CSV)</a></div>
        </section>
        {!sa.agencyId && <form action={setAgencyAction} className="card space-y-3 p-5"><input type="hidden" name="id" value={id} />
          <h2 className="text-[16px] font-semibold">Brand (white label)</h2>
          <select name="agencyId" defaultValue={company.agencyId ?? ''} className="input"><option value="">Cleaning Digital (direct client)</option>{agencies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          <button className="btn-ghost btn-sm">Save</button></form>}
        <section className="card overflow-hidden lg:col-span-2">
          <h2 className="border-b border-line px-5 py-3 text-[16px] font-semibold">Latest bookings</h2>
          {recent.length === 0 ? <p className="px-5 py-4 text-muted">No bookings yet.</p> : (
            <table className="table"><thead><tr><th>Booked</th><th>Customer</th><th>Clean date</th><th>Status</th><th className="text-right">Total</th></tr></thead>
              <tbody>{recent.map(({ b, c }) => <tr key={b.id}><td>{b.createdAt.toLocaleDateString()}</td><td>{fullName(c)}</td><td>{b.date}</td><td><StatusPill status={b.status} unassigned={!b.providerId} /></td><td className="text-right">{money(b.totalCents)}</td></tr>)}</tbody></table>
          )}
        </section>
        <section className="card p-5 lg:col-span-2">
          <h2 className="mb-3 text-[16px] font-semibold">Platform admin activity on this company</h2>
          {log.length === 0 ? <p className="text-muted">Nothing yet.</p> : <ul className="space-y-1.5 text-[14px]">{log.map((l) => <li key={l.id}><b>{l.action}</b> by {l.actorName} <span className="text-muted">· {l.createdAt.toLocaleString()}</span></li>)}</ul>}
        </section>
      </div>
    </>
  );
}
