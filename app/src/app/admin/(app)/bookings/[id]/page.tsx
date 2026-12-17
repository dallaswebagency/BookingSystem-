import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, desc, eq } from 'drizzle-orm';
import { requireAdmin, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { getBookingFull } from '@/lib/queries';
import { providerOptions } from '@/lib/schedule';
import { cancellationFee } from '@/lib/bookings';
import { PageHeader, StatusPill, PaymentPill, Flash, Avatar } from '@/components/ui';
import { duration, longDate, moneyFor, selectionSummary, windowLabel } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { providerColor } from '@/components/Calendar';
import {
  assignAction, cancelAction, resumeAction, completeAction, startAction, chargeAction, voidAction, setCashAction, notesAction,
  resendConfirmationAction, impersonateAction, sendCardLinkAction, addToLeadsAction, sendQuoteAction, confirmDraftAction,
} from '../../actions';

export const metadata = { title: 'Booking' };

const ACCESS: Record<string, string> = { home: 'Someone will be home', hidden: 'Key hidden', keep: 'Provider keeps a key', lockbox: 'Lockbox / code', other: 'Other' };

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between gap-4 py-1.5"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>;
}

export default async function BookingDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { company, settings } = await requireAdmin();
  const sp = await searchParams;
  const row = await getBookingFull(company.id, Number((await params).id));
  if (!row) notFound();
  const { b, c, p } = row;
  const config = company.config;
  const fmt = moneyFor(config);
  const sum = selectionSummary(config, b.selection);
  const db = await getDb();
  const [logs, msgs, charges, review, [progress], media] = await Promise.all([
    db.select().from(schema.activityLogs).where(and(eq(schema.activityLogs.companyId, company.id), eq(schema.activityLogs.entity, 'booking'), eq(schema.activityLogs.entityId, b.id))).orderBy(desc(schema.activityLogs.createdAt)).limit(50),
    db.select().from(schema.messages).where(and(eq(schema.messages.companyId, company.id), eq(schema.messages.bookingId, b.id))).orderBy(desc(schema.messages.createdAt)).limit(50),
    db.select().from(schema.charges).where(eq(schema.charges.bookingId, b.id)).orderBy(desc(schema.charges.createdAt)),
    db.select().from(schema.reviews).where(eq(schema.reviews.bookingId, b.id)),
    db.select().from(schema.jobChecklists).where(eq(schema.jobChecklists.bookingId, b.id)),
    db.select().from(schema.jobMedia).where(eq(schema.jobMedia.bookingId, b.id)),
  ]);
  const checklist = settings.checklists.find((x) => x.id === progress?.checklistId);
  const open = b.status === 'scheduled' || b.status === 'pending_payment';
  const options = open ? await providerOptions(company, { date: b.date, windowId: b.windowId, serviceId: b.selection.serviceId, postalCode: b.selection.postalCode, frequencyId: b.selection.frequencyId, excludeBookingId: b.id, locationId: b.locationId }) : [];
  const location = await (await import('@/lib/locations')).locationById(company.id, b.locationId);
  const fee = open ? cancellationFee(company, b) : 0;
  const settled = ['charged', 'cash_paid', 'void', 'refunded'].includes(b.paymentStatus);
  const due = b.status === 'cancelled' ? b.cancelFeeCents : b.totalCents;
  const back = `/admin/bookings/${b.id}`;

  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <PageHeader
        title={`Booking #${b.reference}`}
        sub={<span className="flex flex-wrap items-center gap-2"><StatusPill status={b.status} unassigned={!b.providerId} waitlist={b.flags.waitlist} /><PaymentPill status={b.paymentStatus} />{b.seriesId && <span className="pill bg-indigo-50 text-indigo-700">Recurring</span>}{location && <span className="pill bg-canvas">{location.name}</span>}{!!b.flags.memberCents && <span className="pill bg-violet-50 text-violet-700">Member</span>}<span>Booked {b.createdAt.toLocaleDateString()} via {b.source.channel}</span></span>}
        actions={<>
          {(open || b.status === 'draft') && <Link href={`/admin/bookings/${b.id}/edit`} className="btn-ghost">{b.status === 'draft' ? 'Finish draft' : 'Edit'}</Link>}
          {open && !b.startedAt && <form action={startAction}><input type="hidden" name="id" value={b.id} /><button className="btn-ghost">Start job</button></form>}
          {open && <form action={completeAction}><input type="hidden" name="id" value={b.id} /><button className="btn-primary">Mark completed</button></form>}
          {b.status === 'draft' && <form action={sendQuoteAction}><input type="hidden" name="id" value={b.id} /><button className="btn-ghost">{b.flags.quoteSentAt ? 'Resend quote' : 'Send as quote'}</button></form>}
          {b.status === 'draft' && <form action={confirmDraftAction}><input type="hidden" name="id" value={b.id} /><button className="btn-primary">Book it now</button></form>}
          {b.status === 'cancelled' && <form action={resumeAction}><input type="hidden" name="id" value={b.id} /><button className="btn-primary">Restore booking</button></form>}
        </>}
      />

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="space-y-5 max-xl:contents max-xl:space-y-0">
          <section className="card p-5 max-xl:order-1">
            <h2 className="mb-3 text-[16px] font-semibold">Job</h2>
            <dl className="grid gap-x-8 sm:grid-cols-2">
              <div>
                <Row k="Date" v={longDate(b.date, config.company.locale)} />
                <Row k="Arrival" v={windowLabel(config, b.windowId)} />
                <Row k="Length" v={duration(b.durationMin + b.timeAdjustMin)} />
                <Row k="Service" v={sum.service} />
                <Row k="Frequency" v={sum.freq} />
              </div>
              <div>
                <Row k="Home" v={sum.rooms} />
                <Row k="Extras" v={sum.extras.join(', ') || 'None'} />
                <Row k="Address" v={<>{b.address.line1}{b.address.unit ? ` #${b.address.unit}` : ''}<br />{b.address.city} {b.address.postalCode}</>} />
                <Row k="Access" v={ACCESS[b.access] ?? b.access} />
                {b.flags.onTheWayAt && <Row k="On the way" v={`${new Date(b.flags.onTheWayAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}${b.flags.etaMinutes ? `, ETA ${b.flags.etaMinutes} min` : ''}`} />}
                {b.startedAt && <Row k="Started" v={b.startedAt.toLocaleString()} />}
                {b.completedAt && <Row k="Finished" v={b.completedAt.toLocaleString()} />}
              </div>
            </dl>
            {b.customerNote && <div className="mt-3 rounded-lg bg-canvas px-3 py-2"><span className="text-muted">Customer note:</span> {b.customerNote}</div>}
            {!!b.flags.answers?.length && <dl className="mt-3 grid gap-x-4 gap-y-1.5 rounded-lg border border-line px-3 py-2.5 text-[14px] sm:grid-cols-[minmax(0,40%)_1fr]">{b.flags.answers.map((x, i) => <div key={i} className="contents"><dt className="text-muted">{x.q}</dt><dd className="font-medium">{x.a}</dd></div>)}</dl>}
            {b.status === 'cancelled' && <div className="mt-3 rounded-lg bg-zinc-100 px-3 py-2">Cancelled {b.cancelledAt?.toLocaleString()}: {b.cancelReason}{b.cancelFeeCents ? `, fee ${fmt(b.cancelFeeCents)}` : ''}</div>}
          </section>

          {open && (
            <section className="card p-5 max-xl:order-2">
              <h2 className="mb-1 text-[16px] font-semibold">Provider</h2>
              <p className="mb-3 text-muted">Available providers are listed first. You can still pick someone marked busy.</p>
              <form action={assignAction} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={b.id} />
                <select name="providerId" defaultValue={b.providerId ?? ''} className="input max-w-sm">
                  <option value="">Unassigned</option>
                  {options.map((o) => <option key={o.provider.id} value={o.provider.id}>{fullName(o.provider)}{o.blocker ? ` (${o.blocker})` : ` (free, ${o.jobsThatDay} jobs that day)`}</option>)}
                </select>
                {b.seriesId && <select name="scope" className="input w-auto"><option value="this">This visit</option><option value="future">This and future visits</option></select>}
                <button className="btn-primary">Save</button>
              </form>
              {p && <div className="mt-3 flex items-center gap-2"><Avatar name={fullName(p)} color={providerColor(p)} /><Link href={`/admin/providers/${p.id}`} className="font-medium hover:underline">{fullName(p)}</Link><span className="text-muted">pay {b.providerPayCents != null ? fmt(b.providerPayCents) : 'not set'}</span></div>}
            </section>
          )}

          <section className="card p-5 max-xl:order-6">
            <h2 className="mb-3 text-[16px] font-semibold">Notes</h2>
            <form action={notesAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={b.id} />
              <label><span className="label">Private note (office only)</span><textarea name="privateNote" defaultValue={b.privateNote} rows={3} className="input" /></label>
              <label><span className="label">Note for provider</span><textarea name="providerNote" defaultValue={b.providerNote} rows={3} className="input" /></label>
              <div><button className="btn-ghost" disabled={!open && b.status !== 'draft'}>Save notes</button></div>
            </form>
          </section>

          {(checklist || media.length > 0) && (
            <section className="card p-5 max-xl:order-7">
              {checklist && <>
                <h2 className="mb-2 text-[16px] font-semibold">Checklist: {checklist.name} ({Object.keys(progress!.done).length}/{checklist.items.length})</h2>
                <ul className="mb-4 space-y-1">{checklist.items.map((it) => <li key={it.id} className={progress!.done[it.id] ? '' : 'text-muted'}>{progress!.done[it.id] ? '✓' : '○'} {it.label}{progress!.done[it.id] && <span className="ml-2 text-[12px] text-muted">{new Date(progress!.done[it.id]).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>}</li>)}</ul>
              </>}
              {media.length > 0 && <>
                <h2 className="mb-2 text-[16px] font-semibold">Job photos</h2>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{media.map((m) => <a key={m.id} href={`/media/${m.id}`} target="_blank"><img src={`/media/${m.id}`} alt={m.caption || m.kind} className="aspect-square w-full rounded-lg object-cover" /><span className="text-[12px] capitalize text-muted">{m.kind}</span></a>)}</div>
              </>}
            </section>
          )}

          {review[0] && (
            <section className="card p-5 max-xl:order-8">
              <h2 className="mb-2 text-[16px] font-semibold">Rating</h2>
              <div className="text-[18px] text-amber-500">{'★'.repeat(review[0].rating)}<span className="text-zinc-300">{'★'.repeat(5 - review[0].rating)}</span></div>
              {review[0].comment && <p className="mt-1">{review[0].comment}</p>}
            </section>
          )}

          <section className="card p-5 max-xl:order-9">
            <h2 className="mb-3 text-[16px] font-semibold">Booking log</h2>
            {logs.length === 0 ? <p className="text-muted">Nothing yet.</p> : (
              <ul className="space-y-2">
                {logs.map((l) => (
                  <li key={l.id} className="flex flex-wrap justify-between gap-2 border-b border-line pb-2 last:border-0">
                    <span><b>{l.action}</b> by {l.actorName}{Array.isArray(l.details.fields) ? <span className="text-muted"> ({(l.details.fields as string[]).join(', ')})</span> : null}</span>
                    <span className="text-muted">{l.createdAt.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            )}
            {msgs.length > 0 && (
              <>
                <h3 className="mb-2 mt-5 font-semibold">Messages sent</h3>
                <ul className="space-y-1.5">
                  {msgs.map((m) => (
                    <li key={m.id} className="flex flex-wrap justify-between gap-2 text-[13.5px]">
                      <span><span className="pill mr-1.5 bg-canvas uppercase">{m.channel}</span>{m.subject || m.body.slice(0, 60)} <span className="text-muted">to {m.to}</span></span>
                      <span className={m.status === 'failed' ? 'text-red-700' : 'text-muted'}>{m.status} {m.createdAt.toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>

        <div className="space-y-5 max-xl:contents max-xl:space-y-0">
          <section className="card p-5 max-xl:order-3">
            <div className="flex items-center gap-3">
              <Avatar name={fullName(c)} />
              <div className="min-w-0">
                <Link href={`/admin/customers/${c.id}`} className="font-semibold hover:underline">{fullName(c)}</Link>
                <div className="truncate text-muted">{c.email}</div>
                <div className="text-muted">{c.phone}</div>
              </div>
            </div>
            {c.profile.homeNotes && <div className="mt-3 rounded-lg bg-sky-50 px-3 py-2 text-[13.5px] text-sky-900">{c.profile.homeNotes}</div>}
            {c.profile.privateNote && <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[13.5px] text-amber-900">{c.profile.privateNote}</div>}
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={`/admin/bookings/new?customer=${c.id}`} className="btn-ghost btn-sm">New booking</Link>
              <form action={impersonateAction}><input type="hidden" name="userId" value={c.id} /><button className="btn-ghost btn-sm">Log in as customer</button></form>
              <form action={resendConfirmationAction}><input type="hidden" name="id" value={b.id} /><button className="btn-ghost btn-sm">Resend confirmation</button></form>
              {open && <form action={addToLeadsAction}><input type="hidden" name="id" value={b.id} /><button className="btn-ghost btn-sm">Add to leads</button></form>}
            </div>
          </section>

          <section className="card p-5 max-xl:order-4">
            <h2 className="mb-3 text-[16px] font-semibold">Price</h2>
            <dl>
              {b.quote.lines.map((l, i) => <Row key={i} k={l.label} v={<span className={l.cents < 0 ? 'text-emerald-700' : ''}>{fmt(l.cents)}</span>} />)}
              {b.seriesId && b.source.channel === 'recurring' && b.quote.recurring && <Row k="Recurring visit price" v={fmt(b.quote.recurring.totalCents)} />}
              {b.priceAdjustCents !== 0 && <Row k={`Adjustment${b.adjustNote ? ` (${b.adjustNote})` : ''}`} v={fmt(b.priceAdjustCents)} />}
              {(b.flags.couponCode || b.flags.giftCardCents || b.flags.creditCents) ? <>
                {b.flags.couponCode && <Row k={`Coupon ${b.flags.couponCode}`} v={<span className="text-emerald-700">-{fmt(b.flags.couponCents ?? 0)}</span>} />}
                {!!b.flags.giftCardCents && <Row k="Gift card" v={<span className="text-emerald-700">-{fmt(b.flags.giftCardCents)}</span>} />}
                {!!b.flags.creditCents && <Row k="Referral credit" v={<span className="text-emerald-700">-{fmt(b.flags.creditCents)}</span>} />}
              </> : null}
              {!!b.flags.locationAdjustCents && <Row k={`${location?.name ?? 'Location'} pricing`} v={fmt(b.flags.locationAdjustCents)} />}
              {!!b.flags.memberCents && <Row k="Member discount" v={<span className="text-emerald-700">-{fmt(b.flags.memberCents)}</span>} />}
              {!!b.flags.dailyDiscountCents && <Row k="Day discount" v={<span className="text-emerald-700">-{fmt(b.flags.dailyDiscountCents)}</span>} />}
              {!!b.flags.tipCents && <Row k="Tip" v={fmt(b.flags.tipCents)} />}
              <div className="mt-2 flex justify-between border-t border-line pt-2 text-[16px] font-semibold"><span>Total</span><span>{fmt(b.totalCents)}</span></div>
              {b.providerPayCents != null && (() => { const profit = b.totalCents - (b.quote.taxCents ?? 0) - b.providerPayCents; const base = b.totalCents - (b.quote.taxCents ?? 0); return (
                <div className="mt-1 flex justify-between text-[13.5px]"><span className="text-muted">Job profit after pay and tax</span><span className={profit < 0 ? 'text-red-700' : 'text-emerald-700'}>{fmt(profit)}{base > 0 ? ` (${Math.round((profit / base) * 100)}%)` : ''}</span></div>); })()}
            </dl>
          </section>

          <section className="card p-5 max-xl:order-5">
            <h2 className="mb-3 text-[16px] font-semibold">Payment</h2>
            <dl>
              <Row k="Method" v={b.paymentMethod === 'cash' ? settings.general.cashLabel : b.stripePaymentMethod ? 'Card on file' : 'Card (none saved yet)'} />
              <Row k="Status" v={<PaymentPill status={b.paymentStatus} />} />
              {b.status !== 'cancelled' || b.cancelFeeCents > 0 ? <Row k="Amount due" v={fmt(due)} /> : null}
            </dl>
            {!settled && (b.status === 'completed' || (b.status === 'cancelled' && b.cancelFeeCents > 0) || open) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {b.paymentMethod === 'card' && <form action={chargeAction}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="back" value={back} /><button className="btn-primary btn-sm">Charge {fmt(due)}</button></form>}
                <form action={chargeAction}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="manual" value="1" /><input type="hidden" name="back" value={back} /><button className="btn-ghost btn-sm">Mark paid ({settings.general.cashLabel})</button></form>
                <form action={voidAction}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="back" value={back} /><button className="btn-ghost btn-sm">Void ($0)</button></form>
              </div>
            )}
            {open && (
              <div className="mt-3 flex flex-wrap gap-2">
                <form action={setCashAction}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="method" value={b.paymentMethod === 'cash' ? 'card' : 'cash'} /><button className="btn-ghost btn-sm">Switch to {b.paymentMethod === 'cash' ? 'card' : settings.general.cashLabel}</button></form>
                {b.paymentMethod === 'card' && <form action={sendCardLinkAction}><input type="hidden" name="id" value={b.id} /><button className="btn-ghost btn-sm">Send &quot;add card&quot; link</button></form>}
              </div>
            )}
            {charges.length > 0 && (
              <ul className="mt-4 space-y-1 border-t border-line pt-3 text-[13px]">
                {charges.map((ch) => <li key={ch.id} className="flex justify-between gap-2"><span className="capitalize">{ch.kind} {ch.status === 'failed' && <span className="text-red-700">failed{ch.error ? `: ${ch.error}` : ''}</span>}</span><span className="text-muted">{fmt(ch.amountCents)} · {ch.createdAt.toLocaleDateString()}</span></li>)}
              </ul>
            )}
          </section>

          {open && (
            <section className="card p-5 max-xl:order-10">
              <h2 className="mb-1 text-[16px] font-semibold">Cancel booking</h2>
              <p className="mb-3 text-muted">{fee ? `Policy fee if cancelled now: ${fmt(fee)}.` : 'No cancellation fee applies right now.'}</p>
              <form action={cancelAction} className="space-y-2">
                <input type="hidden" name="id" value={b.id} />
                <select name="reason" className="input">{settings.cancellation.reasons.map((r) => <option key={r}>{r}</option>)}<option>Cancelled by office</option></select>
                {fee > 0 && <label className="flex items-center gap-2"><input type="checkbox" name="fee" value="policy" defaultChecked /> Charge the {fmt(fee)} fee</label>}
                {b.seriesId && <select name="scope" className="input"><option value="this">Only this visit</option><option value="future">This and all future visits</option></select>}
                <button className="btn-danger w-full">Cancel booking</button>
              </form>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
