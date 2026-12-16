import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { requireAdmin } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { LEAD_KINDS, stepsFor } from '@/lib/leads';
import { PageHeader, Flash } from '@/components/ui';
import { moneyFor, selectionSummary, longDate, windowLabel } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import type { Selection } from '@engine/types.ts';
import { leadStepAction, leadToProviderAction } from '../../growth-actions';

export const metadata = { title: 'Lead' };

export default async function Lead({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { company } = await requireAdmin();
  const sp = await searchParams;
  const db = await getDb();
  const [l] = await db.select().from(schema.leads).where(and(eq(schema.leads.id, Number((await params).id)), eq(schema.leads.companyId, company.id)));
  if (!l) notFound();
  const steps = stepsFor(company, l.kind);
  const kindLabel = l.kind === 'applicant' ? 'Provider applicant' : LEAD_KINDS.find((k) => k.kind === l.kind)?.label ?? l.kind;
  const d = l.data as { step?: string; quoteCents?: number; selection?: Selection; date?: string; windowId?: string; url?: string; message?: string } & Record<string, unknown>;
  const fmt = moneyFor(company.config);
  let sel: ReturnType<typeof selectionSummary> | null = null;
  try { if (d.selection?.serviceId) sel = selectionSummary(company.config, d.selection); } catch { /* old config */ }
  const name = `${l.firstName} ${l.lastName}`.trim() || l.email || l.phone;
  const nextIdx = Math.min(steps.indexOf(l.stage) + 1, steps.length - 1);
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <Link href={`/admin/leads?kind=${l.kind}`} className="text-muted hover:underline">← {kindLabel}</Link>
      <PageHeader title={name} sub={<span className="flex flex-wrap items-center gap-2"><span className="pill bg-canvas">{kindLabel}</span><span className={`pill ${l.status === 'open' ? 'bg-sky-50 text-sky-700' : l.status === 'won' ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100'}`}>{l.status === 'won' && l.kind === 'applicant' ? 'hired' : l.status}</span>Added {l.createdAt.toLocaleString()}</span>}
        actions={<>
          {l.phone && <a href={`tel:${l.phone}`} className="btn-ghost">Call {l.phone}</a>}
          {l.phone && <a href={`sms:${l.phone}`} className="btn-ghost">Text</a>}
          {l.email && <a href={`mailto:${l.email}`} className="btn-ghost">Email</a>}
          {l.kind !== 'applicant' && <Link href={l.customerId ? `/admin/bookings/new?customer=${l.customerId}` : '/admin/bookings/new'} className="btn-primary">Book them</Link>}
          {l.kind === 'applicant' && l.status === 'open' && <form action={leadToProviderAction}><input type="hidden" name="id" value={l.id} /><button className="btn-primary">Hire as provider</button></form>}
        </>} />
      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <section className="card p-5">
            <h2 className="mb-3 text-[16px] font-semibold">Steps</h2>
            <ol className="mb-4 flex flex-wrap gap-2">{steps.map((s, i) => { const done = i < steps.indexOf(l.stage) || l.status !== 'open'; return <li key={s} className={`pill px-3 py-1 ${s === l.stage && l.status === 'open' ? 'bg-brand-600 text-white' : done ? 'bg-emerald-50 text-emerald-700' : 'bg-canvas text-muted'}`}>{i + 1}. {s}</li>; })}</ol>
            <form action={leadStepAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={l.id} />
              <label><span className="label">Step worked</span><select name="step" defaultValue={l.stage} className="input">{steps.map((s) => <option key={s}>{s}</option>)}</select></label>
              <label><span className="label">Result</span><select name="result" className="input"><option value="">Choose</option><option>Called, no answer</option><option>Left voicemail</option><option>Texted</option><option>Emailed</option><option>Spoke with them</option><option>Not interested</option></select></label>
              <label><span className="label">Move to step</span><select name="moveTo" defaultValue={steps[nextIdx]} className="input">{steps.map((s) => <option key={s}>{s}</option>)}</select></label>
              <label><span className="label">Next action</span><input type="datetime-local" name="nextActionAt" className="input" /></label>
              <label className="sm:col-span-2"><span className="label">Note</span><textarea name="note" rows={2} className="input" /></label>
              <label><span className="label">Lead is</span><select name="outcome" defaultValue={l.status} className="input"><option value="open">Still open</option><option value="won">{l.kind === 'applicant' ? 'Hired' : 'Won (booked / saved)'}</option><option value="lost">Lost</option></select></label>
              <div className="flex items-end"><button className="btn-primary">Save</button></div>
            </form>
          </section>
          <section className="card p-5">
            <h2 className="mb-3 text-[16px] font-semibold">History</h2>
            {l.notes.length === 0 ? <p className="text-muted">Nothing yet.</p> : <ul className="space-y-2">{[...l.notes].reverse().map((n, i) => <li key={i} className="border-b border-line pb-2 last:border-0"><div className="flex justify-between gap-2 text-[13px] text-muted"><span>{n.by}{n.step ? ` · ${n.step}` : ''}</span><span>{new Date(n.at).toLocaleString()}</span></div><p>{n.text}</p></li>)}</ul>}
          </section>
        </div>
        <section className="card h-fit p-5">
          <h2 className="mb-3 text-[16px] font-semibold">Details</h2>
          <dl className="space-y-1.5">
            {l.email && <div><dt className="text-muted">Email</dt><dd>{l.email}</dd></div>}
            {l.phone && <div><dt className="text-muted">Phone</dt><dd>{l.phone}</dd></div>}
            {l.customerId && <div><dt className="text-muted">Customer</dt><dd><Link className="text-brand-700 hover:underline" href={`/admin/customers/${l.customerId}`}>Open profile</Link></dd></div>}
            {l.bookingId && <div><dt className="text-muted">Booking</dt><dd><Link className="text-brand-700 hover:underline" href={`/admin/bookings/${l.bookingId}`}>Open booking</Link></dd></div>}
            {d.step && <div><dt className="text-muted">Left the form at</dt><dd>{d.step}</dd></div>}
            {sel && <div><dt className="text-muted">Wanted</dt><dd>{sel.service}, {sel.freq.toLowerCase()} · {sel.rooms}{sel.extras.length ? ` · ${sel.extras.join(', ')}` : ''}</dd></div>}
            {d.selection?.postalCode && <div><dt className="text-muted">Postal code</dt><dd>{d.selection.postalCode}</dd></div>}
            {d.date && <div><dt className="text-muted">Picked</dt><dd>{longDate(d.date)}{d.windowId ? `, ${windowLabel(company.config, d.windowId)}` : ''}</dd></div>}
            {d.quoteCents ? <div><dt className="text-muted">{l.kind === 'photo_quote' ? 'Estimated price' : 'Price shown'}</dt><dd>{fmt(d.quoteCents)}</dd></div> : null}
            {typeof d.photoQuoteId === 'number' && <div><dt className="text-muted">Photos</dt><dd className="mt-1 grid grid-cols-3 gap-1.5">{Array.from({ length: Number(d.photos ?? 0) }, (_, i) => <a key={i} href={`/admin/photo-quote/${d.photoQuoteId}/${i}`} target="_blank"><img src={`/admin/photo-quote/${d.photoQuoteId}/${i}`} alt={`Photo ${i + 1}`} className="aspect-square w-full rounded-md object-cover" /></a>)}</dd></div>}
            {d.estimate && typeof d.estimate === 'object' ? <div><dt className="text-muted">AI estimate</dt><dd>{String(d.summary ?? '')}{(d.estimate as { condition?: string }).condition ? `, ${(d.estimate as { condition?: string }).condition} condition` : ''}{(d.estimate as { confidence?: string }).confidence ? ` (${(d.estimate as { confidence?: string }).confidence} confidence)` : ''}<span className="block text-muted">{(d.estimate as { notes?: string }).notes}</span></dd></div> : null}
            {Object.entries(d).filter(([k, v]) => !['step', 'selection', 'quoteCents', 'date', 'windowId', 'url', 'photoQuoteId', 'photos', 'estimate', 'summary'].includes(k) && v).map(([k, v]) => <div key={k}><dt className="capitalize text-muted">{k}</dt><dd className="whitespace-pre-line">{String(v)}</dd></div>)}
            {d.url && <div><dt className="text-muted">Page</dt><dd className="break-all text-[13px]">{d.url}</dd></div>}
          </dl>
        </section>
      </div>
    </>
  );
}
