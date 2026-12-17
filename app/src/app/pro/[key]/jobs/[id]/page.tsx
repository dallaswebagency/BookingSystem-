import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { requireProvider } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { PublicShell } from '@/components/PublicShell';
import { Flash, StatusPill } from '@/components/ui';
import { duration, longDate, moneyFor, selectionSummary, windowLabel } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { proNav, ProRight } from '../../nav';
import { OfflineForm } from '@/components/ProApp';
import { proStartAction, proFinishAction, proRunningLateAction, proOnMyWayAction, tickAction, uploadAction } from '../../actions';

export const metadata = { title: 'Job' };
const ACCESS: Record<string, string> = { home: 'Someone will be home', key: 'Key left for you', hidden: 'Key hidden', keep: 'You keep a key', code: 'Door / lockbox code', lockbox: 'Lockbox', concierge: 'Concierge / building manager' };

export default async function ProJob({ params, searchParams }: { params: Promise<{ key: string; id: string }>; searchParams: SP }) {
  const { key, id } = await params;
  const { company, user, settings, impersonatorId } = await requireProvider(key);
  const sp = await searchParams;
  const db = await getDb();
  const [b] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.id, Number(id)), eq(schema.bookings.providerId, user.id)));
  if (!b) notFound();
  const [[c], [progress], media] = await Promise.all([
    db.select().from(schema.users).where(eq(schema.users.id, b.customerId)),
    db.select().from(schema.jobChecklists).where(eq(schema.jobChecklists.bookingId, b.id)),
    db.select().from(schema.jobMedia).where(eq(schema.jobMedia.bookingId, b.id)),
  ]);
  const cfg = company.config;
  const s = selectionSummary(cfg, b.selection);
  const fmt = moneyFor(cfg);
  const open = b.status === 'scheduled';
  const checklist = settings.checklists.find((x) => x.id === (progress?.checklistId ?? '')) ?? settings.checklists.find((x) => !x.serviceIds.length || x.serviceIds.includes(b.selection.serviceId));
  const addr = `${b.address.line1}${b.address.unit ? ` #${b.address.unit}` : ''}, ${b.address.city} ${b.address.postalCode}`;
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex justify-between gap-4 py-1.5"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>;
  const H = () => <><input type="hidden" name="key" value={key} /><input type="hidden" name="id" value={b.id} /></>;
  return (
    <PublicShell company={company} nav={proNav(key, 'jobs', settings.scheduling.providersSeeUnassigned)} right={<ProRight k={key} name={user.firstName} impersonating={!!impersonatorId} />}>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <Link href={`/pro/${key}`} className="text-muted hover:underline">← My jobs</Link>
      <div className="mb-4 mt-2 flex flex-wrap items-center gap-2"><h1 className="text-[22px] font-semibold">{longDate(b.date, cfg.company.locale)}</h1>{b.startedAt && open ? <span className="pill bg-sky-50 text-sky-700">In progress since {b.startedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span> : <StatusPill status={b.status} />}</div>

      {open && <div className="mb-5 flex flex-wrap gap-2">
        {!b.startedAt && !b.flags.onTheWayAt && <OfflineForm k={key} type="onmyway" bookingId={b.id} action={proOnMyWayAction} className="flex gap-1"><H /><select name="eta" className="input w-auto"><option value="10">10 min</option><option value="20">20 min</option><option value="30">30 min</option><option value="45">45 min</option></select><button className="btn-ghost">I&apos;m on my way</button></OfflineForm>}
        {!b.startedAt && <OfflineForm k={key} type="start" bookingId={b.id} action={proStartAction}><H /><button className="btn-primary">Clock in / start job</button></OfflineForm>}
        <OfflineForm k={key} type="finish" bookingId={b.id} action={proFinishAction}><H /><button className={b.startedAt ? 'btn-primary' : 'btn-ghost'}>Clock out / job done</button></OfflineForm>
        <OfflineForm k={key} type="late" bookingId={b.id} action={proRunningLateAction} className="flex gap-1"><H /><select name="minutes" className="input w-auto"><option value="15">15 min</option><option value="30">30 min</option><option value="60">1 hour</option></select><button className="btn-ghost">Tell customer I&apos;m late</button></OfflineForm>
      </div>}

      <div className="grid gap-5 md:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <section className="card p-5">
            <dl>
              <Row k="Arrival" v={windowLabel(cfg, b.windowId)} />
              <Row k="Job" v={`${s.service}, ${s.freq.toLowerCase()}`} />
              <Row k="Home" v={s.rooms} />
              <Row k="Extras" v={s.extras.join(', ') || 'None'} />
              <Row k="Time" v={duration(b.durationMin + b.timeAdjustMin)} />
              <Row k="Getting in" v={ACCESS[b.access] ?? b.access} />
              {b.providerPayCents != null && <Row k="Your pay" v={<b>{fmt(b.providerPayCents)}{b.flags.tipCents ? ` incl. ${fmt(b.flags.tipCents)} tip` : ''}</b>} />}
              {settings.provider.showPrice && <Row k="Job price" v={fmt(b.totalCents)} />}
            </dl>
            {c.profile.homeNotes && <p className="mt-3 rounded-lg bg-sky-50 px-3 py-2"><b>Home notes:</b> {c.profile.homeNotes}</p>}
            {(b.customerNote || b.providerNote) && <div className="mt-3 space-y-2">{b.customerNote && <p className="rounded-lg bg-canvas px-3 py-2"><b>Customer:</b> {b.customerNote}</p>}{b.providerNote && <p className="rounded-lg bg-amber-50 px-3 py-2"><b>Office:</b> {b.providerNote}</p>}</div>}
            {!!b.flags.answers?.length && <dl className="mt-3 grid gap-x-4 gap-y-1.5 rounded-lg border border-line px-3 py-2.5 text-[14px] sm:grid-cols-[minmax(0,40%)_1fr]">{b.flags.answers.map((x, i) => <div key={i} className="contents"><dt className="text-muted">{x.q}</dt><dd className="font-medium">{x.a}</dd></div>)}</dl>}
          </section>

          {checklist && (
            <section className="card p-5">
              <h2 className="mb-3 text-[16px] font-semibold">Checklist: {checklist.name}</h2>
              <OfflineForm k={key} type="tick" bookingId={b.id} action={tickAction} className="space-y-2">
                <H /><input type="hidden" name="checklistId" value={checklist.id} />
                {checklist.items.map((it) => <label key={it.id} className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2.5"><input type="checkbox" name={`item.${it.id}`} defaultChecked={!!progress?.done[it.id]} className="h-5 w-5" /> {it.label}</label>)}
                <button className="btn-primary" disabled={!open}>Save progress</button>
              </OfflineForm>
            </section>
          )}

          <section className="card p-5">
            <h2 className="mb-3 text-[16px] font-semibold">Photos</h2>
            {media.length > 0 && <div className="mb-3 grid grid-cols-3 gap-2">{media.map((m) => <a key={m.id} href={`/media/${m.id}`} target="_blank"><img src={`/media/${m.id}`} alt={m.caption || m.kind} className="aspect-square w-full rounded-lg object-cover" /><span className="text-[12px] capitalize text-muted">{m.kind}</span></a>)}</div>}
            <form action={uploadAction} className="space-y-2">
              <H />
              <input type="file" name="files" accept="image/*" capture="environment" multiple className="block w-full text-[14px]" />
              <div className="flex gap-2"><select name="kind" className="input w-auto"><option value="before">Before</option><option value="after">After</option><option value="other">Other</option></select><input name="caption" placeholder="Caption (optional)" className="input" /></div>
              <button className="btn-ghost">Upload</button>
            </form>
          </section>
        </div>

        <section className="card h-fit p-5">
          <h2 className="mb-2 text-[16px] font-semibold">{c.firstName} {c.lastName}</h2>
          <p>{addr}</p>
          <a className="btn-ghost btn-sm mt-3 w-full" target="_blank" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(addr)}`}>Directions</a>
          {settings.provider.showCustomerPhone && c.phone && <a href={`tel:${c.phone}`} className="btn-ghost btn-sm mt-2 w-full">Call {c.phone}</a>}
          {settings.provider.showCustomerPhone && c.phone && <a href={`sms:${c.phone}`} className="btn-ghost btn-sm mt-2 w-full">Text</a>}
          {settings.provider.showCustomerEmail && <p className="mt-2 text-muted">{c.email}</p>}
        </section>
      </div>
    </PublicShell>
  );
}
