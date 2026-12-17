import { Fragment } from 'react';
import Link from 'next/link';
import { and, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { requireCustomer } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { cancellationFee } from '@/lib/bookings';
import { PublicShell } from '@/components/PublicShell';
import { Flash, StatusPill, PaymentPill } from '@/components/ui';
import { SlotPicker } from '@/components/SlotPicker';
import { CopyReview } from '@/components/CopyReview';
import { duration, longDate, moneyFor, selectionSummary, windowLabel } from '@/lib/format';
import { cardLink } from '@/lib/sign';
import { today } from '@/lib/queries';
import { one, type SP } from '@/lib/params';
import { portalNav, PortalRight } from '../../nav';
import { rescheduleAction, cancelAction, rateAction, tipAction, skipVisitAction, pausePlanAction, bookAgainAction } from '../../actions';

export const metadata = { title: 'Booking' };

export default async function PortalBooking({ params, searchParams }: { params: Promise<{ key: string; id: string }>; searchParams: SP }) {
  const { key, id } = await params;
  const { company, user, settings, impersonatorId } = await requireCustomer(key);
  const sp = await searchParams;
  const db = await getDb();
  const [b] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.id, Number(id)), eq(schema.bookings.customerId, user.id)));
  if (!b) notFound();
  const [provider] = b.providerId ? await db.select().from(schema.users).where(eq(schema.users.id, b.providerId)) : [];
  const [review] = await db.select().from(schema.reviews).where(eq(schema.reviews.bookingId, b.id));
  const c = company.config;
  const fmt = moneyFor(c);
  const sum = selectionSummary(c, b.selection);
  const open = b.status === 'scheduled' || b.status === 'pending_payment';
  const fee = open ? cancellationFee(company, b) : 0;
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex justify-between gap-4 py-1.5"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>;
  const H = ({ k, id: hid }: { k: string; id?: string }) => <input type="hidden" name={k} value={hid} />;

  return (
    <PublicShell company={company} install={`/portal/${key}`} nav={portalNav(key, 'home')} right={<PortalRight k={key} name={user.firstName} impersonating={!!impersonatorId} />}>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      {one(sp.copy) && settings.general.googleReviewUrl && review && <CopyReview text={review.comment} url={settings.general.googleReviewUrl} company={c.company.name} />}
      <Link href={`/portal/${key}`} className="text-muted hover:underline">← All bookings</Link>
      <div className="mb-5 mt-2 flex flex-wrap items-center gap-2"><h1 className="text-[22px] font-semibold">{longDate(b.date, c.company.locale)}</h1><StatusPill status={b.status} waitlist={b.flags.waitlist} /></div>

      <div className="grid gap-5 md:grid-cols-[1fr_300px]">
        <div className="space-y-5">
          <section className="card p-5">
            <dl>
              <Row k="Arrival" v={windowLabel(c, b.windowId)} />
              <Row k="Service" v={`${sum.service}, ${sum.freq.toLowerCase()}`} />
              <Row k="Home" v={sum.rooms} />
              <Row k="Extras" v={sum.extras.join(', ') || 'None'} />
              <Row k="About" v={duration(b.durationMin + b.timeAdjustMin)} />
              <Row k="Address" v={`${b.address.line1}${b.address.unit ? ` #${b.address.unit}` : ''}, ${b.address.city}`} />
              {settings.customer.showProviderName && provider && <Row k="Your cleaner" v={provider.firstName} />}
              <Row k="Reference" v={b.reference} />
            </dl>
            {(open || b.status === 'completed') && !b.flags.waitlist && (() => {
              const steps = [
                { label: 'Booked', at: b.createdAt.toISOString(), done: true },
                { label: provider ? `${provider.firstName} assigned` : 'Finding your cleaner', done: !!provider },
                { label: b.flags.onTheWayAt ? `On the way${b.flags.etaMinutes ? `, about ${b.flags.etaMinutes} min` : ''}` : 'On the way', done: !!b.flags.onTheWayAt || !!b.startedAt },
                { label: 'Cleaning', done: !!b.startedAt },
                { label: 'Done', done: b.status === 'completed' },
              ];
              return <ol className="mt-4 grid grid-cols-5 gap-1 text-center text-[12px]">{steps.map((st, i) => (
                <li key={i}><span className={`mx-auto mb-1 block h-1.5 rounded-full ${st.done ? 'bg-brand-600' : 'bg-line'}`} /><span className={st.done ? 'font-medium' : 'text-muted'}>{st.label}</span></li>))}</ol>;
            })()}
            {b.flags.waitlist && open && <p className="mt-3 rounded-lg bg-violet-50 px-3 py-2 text-violet-800">You&apos;re on the waiting list for this time. We&apos;ll email you as soon as it&apos;s confirmed.</p>}
          </section>

          {b.status === 'completed' && settings.customer.askForRating && (
            <section className="card p-5" id="rate">
              <h2 className="mb-3 text-[16px] font-semibold">{review ? 'Your rating' : 'How did we do?'}</h2>
              <form action={rateAction} className="space-y-3">
                <H k="key" id={key} /><H k="id" id={String(b.id)} />
                <div className="flex flex-row-reverse justify-end gap-1 text-[30px] [&>input]:hidden">
                  {[5, 4, 3, 2, 1].map((n) => <Fragment key={n}><input type="radio" name="rating" value={n} id={`r${n}`} defaultChecked={review?.rating === n} className="peer" /><label htmlFor={`r${n}`} className="cursor-pointer text-zinc-300 hover:text-amber-400 peer-checked:text-amber-500 [&:hover~label]:text-amber-400" aria-label={`${n} stars`}>★</label></Fragment>)}
                </div>
                <textarea name="comment" rows={3} defaultValue={review?.comment} placeholder="Anything we did great, or should do better?" className="input" />
                <button className="btn-primary">{review ? 'Update rating' : 'Send rating'}</button>
              </form>
            </section>
          )}

          {(b.status === 'completed' || b.status === 'cancelled') && (
            <section className="card p-5">
              <h2 className="mb-1 text-[16px] font-semibold">Book this again</h2>
              <p className="mb-3 text-muted">Same home, extras, address and card. Just pick a time.</p>
              <form action={bookAgainAction} className="space-y-3">
                <H k="key" id={key} /><H k="id" id={String(b.id)} />
                <SlotPicker companyKey={key} initialMonth={today(company).slice(0, 7)} />
                <select name="frequencyId" defaultValue={b.selection.frequencyId} className="input">{(c.services.find((x) => x.id === b.selection.serviceId)?.frequencies ?? [b.selection.frequencyId]).map((f) => <option key={f} value={f}>{c.frequencies.find((x) => x.id === f)?.label ?? f}</option>)}</select>
                <button className="btn-primary">Book it</button>
              </form>
            </section>
          )}

          {open && settings.cancellation.customerCanReschedule && (
            <section className="card p-5">
              <h2 className="mb-3 text-[16px] font-semibold">Change the date</h2>
              <form action={rescheduleAction} className="space-y-3">
                <H k="key" id={key} /><H k="id" id={String(b.id)} />
                <SlotPicker companyKey={key} initialMonth={today(company).slice(0, 7)} current={{ date: b.date, windowId: b.windowId }} />
                {b.seriesId && <select name="scope" className="input"><option value="this">Only this visit</option><option value="future">This and all later visits</option></select>}
                <button className="btn-primary">Reschedule</button>
              </form>
            </section>
          )}
        </div>

        <div className="space-y-5">
          <section className="card p-5">
            <h2 className="mb-2 text-[16px] font-semibold">Price</h2>
            <dl>
              {b.quote.lines.map((l, i) => <Row key={i} k={l.label} v={fmt(l.cents)} />)}
              {b.priceAdjustCents !== 0 && <Row k="Adjustment" v={fmt(b.priceAdjustCents)} />}
              {!!b.flags.couponCents && <Row k={`Code ${b.flags.couponCode}`} v={`-${fmt(b.flags.couponCents)}`} />}
              {!!b.flags.locationAdjustCents && <Row k="Area pricing" v={fmt(b.flags.locationAdjustCents)} />}
              {!!b.flags.memberCents && <Row k="Member discount" v={`-${fmt(b.flags.memberCents)}`} />}
              {!!b.flags.dailyDiscountCents && <Row k="Day discount" v={`-${fmt(b.flags.dailyDiscountCents)}`} />}
              {!!b.flags.tipCents && <Row k="Tip" v={fmt(b.flags.tipCents)} />}
              <div className="mt-2 flex justify-between border-t border-line pt-2 font-semibold"><span>Total</span><span>{fmt(b.totalCents)}</span></div>
            </dl>
            <div className="mt-3"><PaymentPill status={b.paymentStatus} /></div>
            {open && b.paymentMethod === 'card' && !b.stripePaymentMethod && company.onlinePayments && settings.payment.stripeSecretKey && <a href={cardLink(key, b.reference)} className="btn-ghost btn-sm mt-3 w-full">Add a card</a>}
          </section>

          {settings.marketing.tipsEnabled && b.status === 'completed' && !['charged', 'cash_paid', 'void'].includes(b.paymentStatus) && (
            <section className="card p-5">
              <h2 className="mb-2 text-[16px] font-semibold">Add a tip</h2>
              <p className="mb-3 text-muted">100% goes to your cleaner, charged with this visit.</p>
              <form action={tipAction} className="space-y-2">
                <H k="key" id={key} /><H k="id" id={String(b.id)} />
                <div className="grid grid-cols-3 gap-2">{[10, 15, 20].map((p) => { const v = Math.round(b.totalCents * p / 100) / 100; return <button key={p} name="tip" value={v} className="rounded-lg border border-line bg-white py-1.5 text-[14px] font-medium hover:bg-canvas">{p}%<span className="block text-[12px] font-normal text-muted">{fmt(Math.round(v * 100))}</span></button>; })}</div>
                <div className="flex gap-2"><input name="tip" type="number" step="0.01" min="1" placeholder="Other amount" className="input" /><button className="btn-primary">Tip</button></div>
              </form>
            </section>
          )}

          {open && b.seriesId && settings.cancellation.customerCanCancel && (
            <section className="card p-5">
              <h2 className="mb-2 text-[16px] font-semibold">Your plan</h2>
              <p className="mb-3 text-muted">Away or don&apos;t need this one? Skip it for free and the plan carries on.</p>
              <form action={skipVisitAction}><H k="key" id={key} /><H k="id" id={String(b.id)} /><button className="btn-ghost w-full">Skip this visit</button></form>
              <form action={pausePlanAction} className="mt-2"><H k="key" id={key} /><H k="id" id={String(b.id)} /><button className="btn-ghost w-full">Pause my plan</button></form>
            </section>
          )}

          {open && settings.cancellation.customerCanCancel && (
            <section className="card p-5">
              <h2 className="mb-2 text-[16px] font-semibold">Cancel</h2>
              <p className="mb-3 text-muted">{fee ? `A late cancellation fee of ${fmt(fee)} applies.` : 'No fee if you cancel now.'}</p>
              <form action={cancelAction} className="space-y-2">
                <H k="key" id={key} /><H k="id" id={String(b.id)} />
                <select name="reason" className="input">{settings.cancellation.reasons.map((r) => <option key={r}>{r}</option>)}</select>
                {b.seriesId && <select name="scope" className="input"><option value="this">Only this visit</option><option value="future">This and all later visits</option></select>}
                <button className="btn-danger w-full">Cancel booking</button>
              </form>
            </section>
          )}
        </div>
      </div>
    </PublicShell>
  );
}
