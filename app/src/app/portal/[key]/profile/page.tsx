import { and, desc, eq } from 'drizzle-orm';
import { requireCustomer } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { PublicShell } from '@/components/PublicShell';
import { Flash } from '@/components/ui';
import { PersonFields } from '@/components/PersonForm';
import { creditBalance, referralCodeFor } from '@/lib/discounts';
import { moneyFor } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { portalNav, PortalRight } from '../nav';
import { profileAction, deactivateRequestAction, homeNotesAction, cancelMyMembershipAction } from '../actions';
import { activeMembership } from '@/lib/memberships';

export const metadata = { title: 'Profile' };

export default async function Profile({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: SP }) {
  const key = (await params).key;
  const { company, user, settings, impersonatorId } = await requireCustomer(key);
  const sp = await searchParams;
  const db = await getDb();
  const fmt = moneyFor(company.config);
  const [credit, ledger] = await Promise.all([creditBalance(company.id, user.id), db.select().from(schema.credits).where(and(eq(schema.credits.customerId, user.id), eq(schema.credits.companyId, company.id))).orderBy(desc(schema.credits.createdAt)).limit(20)]);
  const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  const share = `${appUrl}/book/${key}?ref=${referralCodeFor(user)}`;
  const member = await activeMembership(company.id, user.id);
  return (
    <PublicShell company={company} install={`/portal/${key}`} nav={portalNav(key, 'profile')} right={<PortalRight k={key} name={user.firstName} impersonating={!!impersonatorId} />}>
      <Flash msg={one(sp.msg) || undefined} />
      <h1 className="mb-5 text-[22px] font-semibold">Profile & credit</h1>
      <div className="grid gap-5 md:grid-cols-[1fr_320px]">
        <form action={profileAction} className="card space-y-4 p-5">
          <input type="hidden" name="key" value={key} />
          <PersonFields u={user} />
          <p className="text-[13px] text-muted">To change your email, call or email us.</p>
          <div className="flex flex-wrap gap-5">
            <label className="flex items-center gap-2"><input type="checkbox" name="emailOptIn" defaultChecked={user.profile.emailOptIn !== false} /> Booking emails</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="smsOptIn" defaultChecked={user.profile.smsOptIn !== false} /> Text reminders</label>
          </div>
          <button className="btn-primary">Save</button>
        </form>
        <div className="space-y-5">
          <form action={homeNotesAction} className="card space-y-2 p-5">
            <input type="hidden" name="key" value={key} />
            <h2 className="font-semibold">Home notes for your cleaner</h2>
            <p className="text-muted">Door or alarm codes, pets, parking, rooms to skip. Shown on every visit.</p>
            <textarea name="homeNotes" rows={4} defaultValue={user.profile.homeNotes} className="input" />
            <button className="btn-ghost btn-sm">Save notes</button>
          </form>
          {(member || settings.memberships.enabled) && (
            <section className="card p-5">
              {member ? <>
                <h2 className="font-semibold">{member.planName} member</h2>
                <p className="mt-1 text-muted">{member.discountBps / 100}% off every clean, {fmt(member.priceCents)} a month. Next billing {member.nextBillingDate}.</p>
                {member.status === 'past_due' && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-900">Your last payment didn&apos;t go through. We&apos;ll try again soon; call us if your card changed.</p>}
                <form action={cancelMyMembershipAction} className="mt-3"><input type="hidden" name="key" value={key} /><button className="btn-ghost btn-sm">Cancel membership</button></form>
              </> : <>
                <h2 className="font-semibold">Save on every clean</h2>
                <p className="mt-1 text-muted">Members get up to {Math.max(...settings.memberships.plans.map((p) => p.discountPct), 0)}% off every visit.</p>
                <a href={`/member/${key}`} className="btn-primary btn-sm mt-3">See plans</a>
              </>}
            </section>
          )}
          <section className="card p-5">
            <h2 className="font-semibold">Your credit: {fmt(credit)}</h2>
            <p className="mt-1 text-muted">Credit comes off your next visit automatically.</p>
            {ledger.length > 0 && <ul className="mt-3 space-y-1 text-[13px]">{ledger.map((l) => <li key={l.id} className="flex justify-between gap-2"><span>{l.reason}</span><span>{fmt(l.amountCents)}</span></li>)}</ul>}
          </section>
          {settings.marketing.referralsEnabled && (
            <section className="card p-5">
              <h2 className="font-semibold">Give {fmt(settings.marketing.refereeDiscount * 100)}, get {fmt(settings.marketing.referrerCredit * 100)}</h2>
              <p className="mt-1 text-muted">Friends get {fmt(settings.marketing.refereeDiscount * 100)} off their first clean. You get {fmt(settings.marketing.referrerCredit * 100)} credit when it&apos;s done.</p>
              <p className="mt-3 rounded-lg bg-canvas px-3 py-2 font-mono text-[12.5px] break-all">{share}</p>
              <p className="mt-2 text-[13px] text-muted">Your code: <b>{referralCodeFor(user)}</b></p>
            </section>
          )}
          {settings.marketing.giftCardsEnabled && <a href={`/gift/${key}`} className="card block p-5 hover:border-brand-500"><b>Send a gift card</b><span className="block text-muted">A clean makes a great gift.</span></a>}
          <form action={deactivateRequestAction} className="card p-5"><input type="hidden" name="key" value={key} /><h2 className="font-semibold">Close my account</h2><p className="mt-1 text-muted">We&apos;ll contact you about any upcoming visits.</p><button className="btn-ghost btn-sm mt-3">Ask to close my account</button></form>
        </div>
      </div>
    </PublicShell>
  );
}
