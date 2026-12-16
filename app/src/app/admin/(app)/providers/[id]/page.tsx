import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { requireAdmin, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { listBookings, today } from '@/lib/queries';
import { PageHeader, Tabs, Flash, Avatar, StatusPill, Empty, Stat } from '@/components/ui';
import { PersonFields } from '@/components/PersonForm';
import { providerColor } from '@/components/Calendar';
import { addDays, formatDate, moneyFor, selectionSummary, windowLabel, WEEKDAYS, duration } from '@/lib/format';
import { withDefaults } from '@/lib/settings';
import { one, type SP } from '@/lib/params';
import { impersonateAction } from '../../actions';
import { assignLocationAction, disconnectCalendarAction } from '../../feature-actions';
import { listLocations } from '@/lib/locations';
import { updatePersonAction, accessAction, inviteAction, passwordAction, providerScheduleAction, providerServicesAction } from '../../people-actions';

export const metadata = { title: 'Provider' };

export default async function Provider({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { company, settings } = await requireAdmin();
  const sp = await searchParams;
  const id = Number((await params).id);
  const db = await getDb();
  const [p] = await db.select().from(schema.users).where(and(eq(schema.users.id, id), eq(schema.users.companyId, company.id), eq(schema.users.role, 'provider')));
  if (!p) notFound();
  const tab = one(sp.tab) || 'jobs';
  const fmt = moneyFor(company.config);
  const t = today(company);
  const b = schema.bookings;
  const s = withDefaults(company.settings);
  const from = one(sp.from) || `${t.slice(0, 7)}-01`, to = one(sp.to) || t;

  const [upcoming, past, reviews, [earn], [stats]] = await Promise.all([
    listBookings(company.id, [eq(b.providerId, p.id), eq(b.status, 'scheduled'), gte(b.date, t)], 'asc', 100),
    listBookings(company.id, [eq(b.providerId, p.id), eq(b.status, 'completed')], 'desc', 100),
    db.select({ r: schema.reviews, c: schema.users }).from(schema.reviews).innerJoin(schema.users, eq(schema.reviews.customerId, schema.users.id)).where(eq(schema.reviews.providerId, p.id)).orderBy(desc(schema.reviews.createdAt)),
    db.select({ jobs: sql<number>`count(*)`, pay: sql<number>`coalesce(sum(${b.providerPayCents}),0)`, tips: sql<number>`coalesce(sum((${b.flags}->>'tipCents')::int),0)`, revenue: sql<number>`coalesce(sum(${b.totalCents}),0)`, minutes: sql<number>`coalesce(sum(${b.durationMin} + ${b.timeAdjustMin}),0)` })
      .from(b).where(and(eq(b.providerId, p.id), eq(b.status, 'completed'), gte(b.date, from), lte(b.date, to))),
    db.select({ week: sql<number>`count(*) filter (where ${b.status} = 'scheduled' and ${b.date} between ${t} and ${addDays(t, 6)})`, done: sql<number>`count(*) filter (where ${b.status} = 'completed')`, cancelled: sql<number>`count(*) filter (where ${b.status} = 'cancelled')` }).from(b).where(eq(b.providerId, p.id)),
  ]);
  const [locations, [gcal]] = await Promise.all([listLocations(company.id), db.select().from(schema.calendarLinks).where(eq(schema.calendarLinks.userId, p.id))]);
  const avg = reviews.length ? (reviews.reduce((a, r) => a + r.r.rating, 0) / reviews.length).toFixed(1) : '–';
  const base = `/admin/providers/${p.id}`;
  const tabs = [
    { key: 'jobs', label: 'Jobs', href: base },
    { key: 'profile', label: 'Profile & pay', href: `${base}?tab=profile` },
    { key: 'schedule', label: 'Schedule', href: `${base}?tab=schedule` },
    { key: 'services', label: 'Services & areas', href: `${base}?tab=services` },
    { key: 'earnings', label: 'Earnings', href: `${base}?tab=earnings` },
    { key: 'reviews', label: 'Reviews', href: `${base}?tab=reviews`, count: reviews.length },
    { key: 'account', label: 'Account', href: `${base}?tab=account` },
  ];
  const JobTable = ({ rows }: { rows: typeof upcoming }) => rows.length === 0 ? <Empty>No jobs.</Empty> : (
    <table className="table min-w-[680px]"><thead><tr><th>Date</th><th>Customer</th><th>Service</th><th>Status</th><th className="text-right">Pay</th></tr></thead>
      <tbody>{rows.map(({ b: bk, c }) => { const sm = selectionSummary(company.config, bk.selection); return (
        <tr key={bk.id}><td><Link href={`/admin/bookings/${bk.id}`} className="font-medium text-brand-700 hover:underline">{formatDate(bk.date, settings.general.dateFormat)}</Link><div className="text-muted">{windowLabel(company.config, bk.windowId)}</div></td>
          <td>{fullName(c)}<div className="text-muted">{bk.address.line1}, {bk.address.city}</div></td><td>{sm.service}<div className="text-muted">{sm.rooms}</div></td>
          <td><StatusPill status={bk.status} /></td><td className="text-right">{bk.providerPayCents != null ? fmt(bk.providerPayCents) : '–'}</td></tr>); })}</tbody></table>
  );

  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <PageHeader title={fullName(p)}
        sub={<span className="flex flex-wrap items-center gap-2"><Avatar name={fullName(p)} color={providerColor(p)} />{p.email}{p.phone && <> · {p.phone}</>}<span className="pill bg-canvas capitalize">{p.profile.category ?? 'contractor'}</span>{!p.active && <span className="pill bg-zinc-100">Deactivated</span>}</span>}
        actions={<form action={impersonateAction}><input type="hidden" name="userId" value={p.id} /><button className="btn-ghost">Log in as provider</button></form>} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Jobs next 7 days" value={Number(stats.week)} />
        <Stat label="Jobs done" value={Number(stats.done)} />
        <Stat label="Average rating" value={`${avg} ★`} href={`${base}?tab=reviews`} />
        <Stat label="Cancelled on them" value={Number(stats.cancelled)} />
      </div>
      <div className="mb-5 flex flex-wrap gap-3">
        {locations.length > 0 && <form action={assignLocationAction} className="card flex items-center gap-2 px-4 py-2.5"><span className="text-muted">Location</span><input type="hidden" name="userId" value={p.id} /><input type="hidden" name="back" value={base} />
          <select name="locationId" defaultValue={p.locationId ?? ''} className="input w-auto py-1"><option value="">Any location</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}{l.active ? '' : ' (off)'}</option>)}</select><button className="btn-ghost btn-sm">Save</button></form>}
        <div className="card flex items-center gap-2 px-4 py-2.5"><span className="text-muted">Google Calendar</span>{gcal ? <><b>{gcal.googleEmail || 'Connected'}</b><span className="text-[13px] text-muted">{gcal.busy.length} busy times{gcal.lastError ? `, problem: ${gcal.lastError}` : ''}</span>
          <form action={disconnectCalendarAction}><input type="hidden" name="userId" value={p.id} /><input type="hidden" name="back" value={base} /><button className="btn-ghost btn-sm">Disconnect</button></form></> : <span>Not connected (they connect it from My hours in the staff app)</span>}</div>
      </div>
      <Tabs items={tabs} current={tab} />

      {tab === 'jobs' && <div className="space-y-5">
        <div className="card overflow-x-auto"><h2 className="border-b border-line px-4 py-3 font-semibold">Upcoming</h2><JobTable rows={upcoming} /></div>
        <div className="card overflow-x-auto"><h2 className="border-b border-line px-4 py-3 font-semibold">Recent completed</h2><JobTable rows={past.slice(0, 30)} /></div>
      </div>}

      {tab === 'profile' && (
        <form action={updatePersonAction} className="card max-w-3xl space-y-4 p-5">
          <input type="hidden" name="userId" value={p.id} />
          <PersonFields u={p} />
          <div className="grid gap-3 sm:grid-cols-3">
            <label><span className="label">Type</span><select name="category" defaultValue={p.profile.category ?? 'contractor'} className="input"><option value="contractor">Contractor</option><option value="employee">Employee</option></select></label>
            <label><span className="label">Priority (higher gets jobs first)</span><input name="priority" type="number" defaultValue={p.profile.priority ?? 0} className="input" /></label>
            <label><span className="label">Calendar colour</span><input name="color" type="color" defaultValue={p.profile.color || providerColor(p)} className="input h-10 p-1" /></label>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label><span className="label">Pay type</span><select name="payType" defaultValue={p.profile.payType ?? ''} className="input"><option value="">Company default ({s.provider.defaultPayType})</option><option value="percent">% of job</option><option value="hourly">Hourly</option><option value="fixed">Fixed per job</option></select></label>
            <label><span className="label">Rate (%, $/hr or $)</span><input name="payRate" type="number" step="0.01" defaultValue={p.profile.payRate ?? ''} placeholder={String(s.provider.defaultPayRate)} className="input" /></label>
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" name="canGrabUnassigned" defaultChecked={p.profile.canGrabUnassigned !== false} /> Can see and take jobs from the Unassigned folder</label>
          <label className="block"><span className="label">Note (office only)</span><textarea name="note" defaultValue={p.note} rows={2} className="input" /></label>
          <button className="btn-primary">Save</button>
        </form>
      )}

      {tab === 'schedule' && (
        <form action={providerScheduleAction} className="card max-w-3xl space-y-4 p-5">
          <input type="hidden" name="userId" value={p.id} />
          <p className="text-muted">Jobs are only offered to this provider inside these hours. Untick a day they don&apos;t work.</p>
          <div className="space-y-2">
            {WEEKDAYS.map((name, d) => { const h = p.profile.hours ? p.profile.hours[String(d)] : { start: '08:00', end: '17:00' }; return (
              <div key={d} className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-2 gap-y-1 border-b border-line pb-2 last:border-0 sm:flex sm:flex-wrap sm:gap-3 sm:border-0 sm:pb-0">
                <label className="col-span-3 flex items-center gap-2 font-medium sm:w-36 sm:font-normal"><input type="checkbox" name={`on${d}`} defaultChecked={!!h} /> {name}</label>
                <input type="time" name={`start${d}`} defaultValue={h?.start ?? '08:00'} className="input sm:w-36" />
                <span className="text-muted">to</span>
                <input type="time" name={`end${d}`} defaultValue={h?.end ?? '17:00'} className="input sm:w-36" />
              </div>); })}
          </div>
          <label className="block"><span className="label">Days off (one per line: 2026-12-24 Christmas Eve)</span>
            <textarea name="daysOff" rows={4} defaultValue={(p.profile.daysOff ?? []).map((d) => `${d.date}${d.note ? ` ${d.note}` : ''}`).join('\n')} className="input font-mono text-[13px]" /></label>
          <button className="btn-primary">Save schedule</button>
        </form>
      )}

      {tab === 'services' && (
        <form action={providerServicesAction} className="card max-w-3xl space-y-5 p-5">
          <input type="hidden" name="userId" value={p.id} />
          <fieldset><legend className="label">Services they do</legend>
            <div className="grid gap-1.5 sm:grid-cols-2">{company.config.services.map((sv) => <label key={sv.id} className="flex items-center gap-2"><input type="checkbox" name="serviceIds" value={sv.id} defaultChecked={!p.profile.serviceIds?.length || p.profile.serviceIds.includes(sv.id)} /> {sv.name}</label>)}</div></fieldset>
          <fieldset><legend className="label">Frequencies they take (untick recurring to keep them on one-time jobs)</legend>
            <div className="grid gap-1.5 sm:grid-cols-2">{company.config.frequencies.map((f) => <label key={f.id} className="flex items-center gap-2"><input type="checkbox" name="frequencyIds" value={f.id} defaultChecked={!p.profile.frequencyIds?.length || p.profile.frequencyIds.includes(f.id)} /> {f.label}</label>)}</div></fieldset>
          <label className="block"><span className="label">Areas they cover: postal/zip prefixes, blank = all areas</span>
            <input name="areaPrefixes" defaultValue={(p.profile.areaPrefixes ?? []).join(', ')} className="input" placeholder={company.config.serviceAreas.slice(0, 4).map((a) => a.prefix).join(', ')} /></label>
          <p className="text-[13px] text-muted">Your areas: {company.config.serviceAreas.map((a) => `${a.prefix} (${a.label})`).join(', ')}</p>
          <button className="btn-primary">Save</button>
        </form>
      )}

      {tab === 'earnings' && (
        <div className="space-y-5">
          <form className="flex flex-wrap items-end gap-2"><input type="hidden" name="tab" value="earnings" />
            <label><span className="label">From</span><input type="date" name="from" defaultValue={from} className="input" /></label>
            <label><span className="label">To</span><input type="date" name="to" defaultValue={to} className="input" /></label>
            <button className="btn-ghost">Show</button></form>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Stat label="Jobs" value={Number(earn.jobs)} />
            <Stat label="Hours" value={duration(Number(earn.minutes))} />
            <Stat label="Pay" value={fmt(Number(earn.pay))} />
            <Stat label="Tips" value={fmt(Number(earn.tips))} />
            <Stat label="Job revenue" value={fmt(Number(earn.revenue))} />
          </div>
          <p className="text-muted">Pay is worked out from each job using their pay setting at the time the job was saved. Tips go to the provider in full.</p>
        </div>
      )}

      {tab === 'reviews' && (
        <div className="card">{reviews.length === 0 ? <Empty>No ratings yet.</Empty> : <ul>{reviews.map(({ r, c }) => (
          <li key={r.id} className="border-b border-line px-5 py-3 last:border-0"><div className="flex justify-between"><span className="text-amber-500">{'★'.repeat(r.rating)}<span className="text-zinc-300">{'★'.repeat(5 - r.rating)}</span></span><span className="text-muted">{r.createdAt.toLocaleDateString()}</span></div>
            <p className="mt-1">{r.comment || <span className="text-muted">No comment</span>}</p><p className="text-[13px] text-muted">{fullName(c)} · <Link href={`/admin/bookings/${r.bookingId}`} className="hover:underline">booking</Link></p></li>))}</ul>}</div>
      )}

      {tab === 'account' && (
        <div className="grid max-w-4xl gap-5 md:grid-cols-2">
          <div className="card space-y-3 p-5">
            <h2 className="font-semibold">Login</h2>
            <p className="text-muted">Provider dashboard: {(process.env.APP_URL || 'http://localhost:3000')}/pro/{company.key}</p>
            <form action={inviteAction}><input type="hidden" name="userId" value={p.id} /><button className="btn-ghost">Send set-password email</button></form>
            <form action={passwordAction} className="flex gap-2"><input type="hidden" name="userId" value={p.id} /><input name="password" type="password" placeholder="New password" className="input" /><button className="btn-ghost">Set</button></form>
          </div>
          <div className="card space-y-3 p-5">
            <h2 className="font-semibold">Access</h2>
            <form action={accessAction}><input type="hidden" name="userId" value={p.id} /><input type="hidden" name="op" value={p.active ? 'deactivate' : 'activate'} /><button className={`${p.active ? 'btn-danger' : 'btn-ghost'} w-full`}>{p.active ? 'Deactivate provider' : 'Reactivate provider'}</button></form>
            <p className="text-[13px] text-muted">Deactivated providers can&apos;t log in and get no new jobs. Their upcoming jobs stay assigned, so move them first.</p>
          </div>
        </div>
      )}
    </>
  );
}
