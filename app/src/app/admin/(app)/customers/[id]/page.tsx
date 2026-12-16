import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, desc, eq, sql } from 'drizzle-orm';
import { requireAdmin, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { listBookings } from '@/lib/queries';
import { creditBalance, referralCodeFor } from '@/lib/discounts';
import { PageHeader, Tabs, Flash, Avatar, StatusPill, PaymentPill, Empty, Stat } from '@/components/ui';
import { PersonFields } from '@/components/PersonForm';
import { formatDate, moneyFor, selectionSummary } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { impersonateAction } from '../../actions';
import { updatePersonAction, accessAction, inviteAction, passwordAction, creditAction } from '../../people-actions';
import { addMembershipAction, cancelMembershipAction } from '../../feature-actions';
import { phoneKey } from '@/lib/notify';

export const metadata = { title: 'Customer' };

export default async function Customer({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { company, settings } = await requireAdmin();
  const sp = await searchParams;
  const id = Number((await params).id);
  const db = await getDb();
  const [c] = await db.select().from(schema.users).where(and(eq(schema.users.id, id), eq(schema.users.companyId, company.id), eq(schema.users.role, 'customer')));
  if (!c) notFound();
  const tab = one(sp.tab) || 'overview';
  const fmt = moneyFor(company.config);
  const b = schema.bookings;
  const [bookings, credit, ledger, reviews, invoices, referred, [stats]] = await Promise.all([
    listBookings(company.id, [eq(b.customerId, c.id)], 'desc', 500),
    creditBalance(company.id, c.id),
    db.select().from(schema.credits).where(eq(schema.credits.customerId, c.id)).orderBy(desc(schema.credits.createdAt)),
    db.select().from(schema.reviews).where(eq(schema.reviews.customerId, c.id)).orderBy(desc(schema.reviews.createdAt)),
    db.select().from(schema.invoices).where(eq(schema.invoices.customerId, c.id)).orderBy(desc(schema.invoices.createdAt)),
    db.select().from(schema.users).where(and(eq(schema.users.companyId, company.id), sql`(${schema.users.profile}->>'referredBy')::int = ${c.id}`)),
    db.select({
      completed: sql<number>`count(*) filter (where ${b.status} = 'completed')`,
      upcoming: sql<number>`count(*) filter (where ${b.status} = 'scheduled')`,
      cancelled: sql<number>`count(*) filter (where ${b.status} = 'cancelled')`,
      spent: sql<number>`coalesce(sum(${b.totalCents}) filter (where ${b.status} = 'completed'), 0)`,
      unpaid: sql<number>`coalesce(sum(${b.totalCents}) filter (where ${b.status} = 'completed' and ${b.paymentStatus} in ('unpaid','declined','held')), 0)`,
    }).from(b).where(eq(b.customerId, c.id)),
  ]);
  const avg = reviews.length ? (reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(1) : null;
  const base = `/admin/customers/${c.id}`;
  const memberships = await db.select().from(schema.memberships).where(eq(schema.memberships.customerId, c.id)).orderBy(desc(schema.memberships.startedAt));
  const member = memberships.find((m) => m.status === 'active' || m.status === 'past_due');
  const hasCard = bookings.some((r) => r.b.stripePaymentMethod);
  const tabs = [
    { key: 'overview', label: 'Overview', href: base },
    { key: 'bookings', label: 'Bookings', href: `${base}?tab=bookings`, count: bookings.length },
    { key: 'profile', label: 'Profile', href: `${base}?tab=profile` },
    { key: 'credit', label: 'Credit & referrals', href: `${base}?tab=credit` },
    { key: 'membership', label: member ? `Member: ${member.planName}` : 'Membership', href: `${base}?tab=membership` },
    { key: 'invoices', label: 'Invoices', href: `${base}?tab=invoices`, count: invoices.length },
    { key: 'account', label: 'Account', href: `${base}?tab=account` },
  ];
  const upcoming = bookings.filter((r) => r.b.status === 'scheduled').reverse();

  const BookingTable = ({ rows }: { rows: typeof bookings }) => rows.length === 0 ? <Empty>No bookings.</Empty> : (
    <table className="table min-w-[700px]">
      <thead><tr><th>Date</th><th>Service</th><th>Provider</th><th>Status</th><th className="text-right">Total</th></tr></thead>
      <tbody>{rows.map(({ b: bk, p }) => {
        const s = selectionSummary(company.config, bk.selection);
        return (
          <tr key={bk.id}>
            <td><Link href={`/admin/bookings/${bk.id}`} className="font-medium text-brand-700 hover:underline">{formatDate(bk.date, settings.general.dateFormat)}</Link><div className="text-muted">#{bk.reference}</div></td>
            <td>{s.service}<div className="text-muted">{s.freq}</div></td>
            <td>{p ? fullName(p) : <span className="text-pink-700">Unassigned</span>}</td>
            <td className="space-y-1"><StatusPill status={bk.status} unassigned={!bk.providerId} /><div><PaymentPill status={bk.paymentStatus} /></div></td>
            <td className="text-right">{fmt(bk.totalCents)}</td>
          </tr>
        );
      })}</tbody>
    </table>
  );

  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <PageHeader
        title={fullName(c)}
        sub={<span className="flex flex-wrap items-center gap-2"><Avatar name={fullName(c)} />{c.email}{c.phone && <> · {c.phone}</>}{c.blocked && <span className="pill bg-red-50 text-red-700">Access blocked</span>}{c.profile.blockedFromBooking && <span className="pill bg-red-50 text-red-700">Can&apos;t book online</span>}{!c.active && <span className="pill bg-zinc-100">Deactivated</span>}{member && <span className="pill bg-violet-50 text-violet-700">{member.planName} member{member.status === 'past_due' ? ' (payment due)' : ''}</span>}{c.profile.deactivationRequested && c.active && <span className="pill bg-amber-50 text-amber-700">Asked to deactivate</span>}</span>}
        actions={<>
          <form action={impersonateAction}><input type="hidden" name="userId" value={c.id} /><button className="btn-ghost">Log in as customer</button></form>
          {c.phone && <Link href={`/admin/inbox/${phoneKey(c.phone)}`} className="btn-ghost">Texts</Link>}
          <Link href={`/admin/bookings/new?customer=${c.id}`} className="btn-primary">New booking</Link>
        </>}
      />
      <Tabs items={tabs} current={tab} />

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Stat label="Completed jobs" value={Number(stats.completed)} />
            <Stat label="Upcoming" value={Number(stats.upcoming)} />
            <Stat label="Cancelled" value={Number(stats.cancelled)} />
            <Stat label="Total spent" value={fmt(Number(stats.spent))} />
            <Stat label="Not paid yet" value={fmt(Number(stats.unpaid))} tone={Number(stats.unpaid) ? 'warn' : undefined} />
            <Stat label="Credit" value={fmt(credit)} href={`${base}?tab=credit`} />
          </div>
          <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
            <div className="card overflow-x-auto"><h2 className="border-b border-line px-4 py-3 font-semibold">Upcoming visits</h2><BookingTable rows={upcoming.slice(0, 10)} /></div>
            <div className="space-y-5">
              <div className="card p-5">
                <h2 className="mb-2 font-semibold">Details</h2>
                <p>{c.address ? <>{c.address.line1}{c.address.unit ? ` #${c.address.unit}` : ''}, {c.address.city} {c.address.postalCode}</> : <span className="text-muted">No address</span>}</p>
                <p className="mt-2 text-muted">Customer since {c.createdAt.toLocaleDateString()} · {c.passwordHash ? 'has an account login' : 'no password set yet'}</p>
                {avg && <p className="mt-2">Average rating given: <b>{avg}</b> ★ ({reviews.length})</p>}
                {(c.profile.tags ?? []).length > 0 && <div className="mt-2 flex flex-wrap gap-1">{c.profile.tags!.map((t) => <span key={t} className="pill bg-canvas">{t}</span>)}</div>}
              </div>
              {c.profile.homeNotes && <div className="card border-sky-200 bg-sky-50 p-5"><h2 className="mb-1 font-semibold">Home notes</h2><p className="whitespace-pre-line">{c.profile.homeNotes}</p></div>}
              {c.profile.privateNote && <div className="card border-amber-200 bg-amber-50 p-5"><h2 className="mb-1 font-semibold">Private note</h2><p className="whitespace-pre-line">{c.profile.privateNote}</p></div>}
            </div>
          </div>
        </div>
      )}

      {tab === 'bookings' && <div className="card overflow-x-auto"><BookingTable rows={bookings} /></div>}

      {tab === 'profile' && (
        <form action={updatePersonAction} className="card max-w-3xl space-y-4 p-5">
          <input type="hidden" name="userId" value={c.id} />
          <PersonFields u={c} />
          <label className="block"><span className="label">Private note (office only, shown on every booking)</span><textarea name="privateNote" defaultValue={c.profile.privateNote} rows={3} className="input" /></label>
          <label className="block"><span className="label">Home notes (shown to the cleaner on every job)</span><textarea name="homeNotes" defaultValue={c.profile.homeNotes} rows={3} className="input" /></label>
          <label className="block"><span className="label">Tags (comma separated)</span><input name="tags" defaultValue={(c.profile.tags ?? []).join(', ')} className="input" /></label>
          <div className="flex flex-wrap gap-5">
            <label className="flex items-center gap-2"><input type="checkbox" name="emailOptIn" defaultChecked={c.profile.emailOptIn !== false} /> Booking emails</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="smsOptIn" defaultChecked={c.profile.smsOptIn !== false} /> Text messages</label>
          </div>
          <button className="btn-primary">Save</button>
        </form>
      )}

      {tab === 'credit' && (
        <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
          <div className="card overflow-x-auto">
            <h2 className="border-b border-line px-4 py-3 font-semibold">Credit history (balance {fmt(credit)})</h2>
            {ledger.length === 0 ? <Empty>No credit yet.</Empty> : (
              <table className="table"><thead><tr><th>Date</th><th>Reason</th><th className="text-right">Amount</th></tr></thead>
                <tbody>{ledger.map((l) => <tr key={l.id}><td>{l.createdAt.toLocaleDateString()}</td><td>{l.reason}</td><td className={`text-right ${l.amountCents < 0 ? 'text-red-700' : 'text-emerald-700'}`}>{fmt(l.amountCents)}</td></tr>)}</tbody></table>
            )}
          </div>
          <div className="space-y-5">
            <form action={creditAction} className="card space-y-3 p-5">
              <h2 className="font-semibold">Add or remove credit</h2>
              <input type="hidden" name="userId" value={c.id} />
              <label className="block"><span className="label">Amount (use minus to remove)</span><input name="amount" type="number" step="0.01" className="input" /></label>
              <label className="block"><span className="label">Reason</span><input name="reason" className="input" placeholder="Goodwill after missed spot" /></label>
              <button className="btn-primary">Save</button>
            </form>
            <div className="card p-5">
              <h2 className="mb-2 font-semibold">Referrals</h2>
              <p>Referral code: <b>{referralCodeFor(c)}</b></p>
              <p className="mt-1 break-all text-muted">Share link: {(process.env.APP_URL || 'http://localhost:3000')}/book/{company.key}?ref={referralCodeFor(c)}</p>
              <p className="mt-3 font-medium">Friends referred ({referred.length})</p>
              {referred.length === 0 ? <p className="text-muted">None yet.</p> : <ul className="mt-1 space-y-1">{referred.map((r) => <li key={r.id}><Link href={`/admin/customers/${r.id}`} className="text-brand-700 hover:underline">{fullName(r)}</Link></li>)}</ul>}
            </div>
          </div>
        </div>
      )}

      {tab === 'membership' && (
        <div className="max-w-3xl space-y-5">
          {member ? (
            <section className="card space-y-2 p-5">
              <h2 className="text-[16px] font-semibold">{member.planName}: {fmt(member.priceCents)} a month, {member.discountBps / 100}% off every clean</h2>
              <p className="text-muted">Since {member.startedAt.toLocaleDateString()} · {member.billing === 'card' ? 'Card charged automatically' : 'Office collects payment'} · Next billing {member.nextBillingDate}{member.status === 'past_due' ? ` · Payment failed ${member.failures} time${member.failures === 1 ? '' : 's'}` : ''}</p>
              <form action={cancelMembershipAction}><input type="hidden" name="id" value={member.id} /><button className="btn-danger btn-sm">Cancel membership</button></form>
            </section>
          ) : settings.memberships.plans.length ? (
            <form action={addMembershipAction} className="card space-y-3 p-5">
              <h2 className="text-[16px] font-semibold">Start a membership</h2>
              <input type="hidden" name="customerId" value={c.id} />
              <select name="planId" className="input max-w-sm">{settings.memberships.plans.map((pl) => <option key={pl.id} value={pl.id}>{pl.name}: ${pl.monthly}/month, {pl.discountPct}% off</option>)}</select>
              <div className="flex flex-wrap gap-4"><label className="flex items-center gap-2"><input type="radio" name="billing" value="card" defaultChecked={hasCard} disabled={!hasCard} /> Charge their saved card now and monthly{!hasCard && ' (no card saved)'}</label>
                <label className="flex items-center gap-2"><input type="radio" name="billing" value="manual" defaultChecked={!hasCard} /> Office collects (cash, invoice)</label></div>
              <button className="btn-primary">Start membership</button>
            </form>
          ) : <p className="card p-5 text-muted">Set up plans in Settings &gt; Memberships.</p>}
          {memberships.length > 0 && <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Plan</th><th>Status</th><th>Payments</th><th>Started</th></tr></thead>
            <tbody>{memberships.map((m) => <tr key={m.id}><td>{m.planName}</td><td className="capitalize">{m.status.replace('_', ' ')}</td><td>{m.payments.map((x, i) => <div key={i} className={x.ok ? '' : 'text-pink-700'}>{new Date(x.at).toLocaleDateString()} {fmt(x.cents)} {x.ok ? (x.manual ? '(office)' : 'paid') : `failed: ${x.error}`}</div>)}</td><td>{m.startedAt.toLocaleDateString()}</td></tr>)}</tbody></table></div>}
        </div>
      )}

      {tab === 'invoices' && (
        <div className="card overflow-x-auto">
          <div className="flex items-center justify-between border-b border-line px-4 py-3"><h2 className="font-semibold">Invoices</h2><Link href={`/admin/invoices/new?customer=${c.id}`} className="btn-ghost btn-sm">New invoice</Link></div>
          {invoices.length === 0 ? <Empty>No invoices.</Empty> : (
            <table className="table"><thead><tr><th>Number</th><th>Date</th><th>Status</th><th className="text-right">Total</th></tr></thead>
              <tbody>{invoices.map((i) => <tr key={i.id}><td><Link href={`/admin/invoices/${i.id}`} className="text-brand-700 hover:underline">{i.number}</Link></td><td>{i.createdAt.toLocaleDateString()}</td><td className="capitalize">{i.status}</td><td className="text-right">{fmt(i.totalCents)}</td></tr>)}</tbody></table>
          )}
        </div>
      )}

      {tab === 'account' && (
        <div className="grid max-w-4xl gap-5 md:grid-cols-2">
          <div className="card space-y-3 p-5">
            <h2 className="font-semibold">Login</h2>
            <p className="text-muted">{c.passwordHash ? 'This customer has set a password.' : 'No password yet. Send an invite so they can see their bookings.'}</p>
            <form action={inviteAction}><input type="hidden" name="userId" value={c.id} /><button className="btn-ghost">Send set-password email</button></form>
            <form action={passwordAction} className="flex gap-2"><input type="hidden" name="userId" value={c.id} /><input name="password" type="password" placeholder="New password" className="input" /><button className="btn-ghost">Set</button></form>
          </div>
          <div className="card space-y-3 p-5">
            <h2 className="font-semibold">Access</h2>
            {[
              c.profile.blockedFromBooking ? ['allowBooking', 'Allow online booking again', 'btn-ghost'] : ['blockBooking', 'Block from booking online', 'btn-ghost'],
              c.blocked ? ['unblock', 'Restore account access', 'btn-ghost'] : ['block', 'Block account access', 'btn-danger'],
              c.active ? ['deactivate', 'Deactivate customer', 'btn-danger'] : ['activate', 'Reactivate customer', 'btn-ghost'],
            ].map(([op, label, cls]) => (
              <form key={op} action={accessAction}><input type="hidden" name="userId" value={c.id} /><input type="hidden" name="op" value={op} /><button className={`${cls} w-full`}>{label}</button></form>
            ))}
            {c.profile.deactivationRequested && <p className="text-amber-700">Asked to deactivate on {new Date(c.profile.deactivationRequested).toLocaleDateString()}.</p>}
          </div>
        </div>
      )}
    </>
  );
}
