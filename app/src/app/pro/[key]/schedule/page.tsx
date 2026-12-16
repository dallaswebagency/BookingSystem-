import { requireProvider } from '@/lib/auth';
import { PublicShell } from '@/components/PublicShell';
import { Flash } from '@/components/ui';
import { WEEKDAYS } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { proNav, ProRight } from '../nav';
import { proHoursAction, proDisconnectCalendarAction } from '../actions';
import { calendarLink } from '@/lib/sign';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { googleConfigured } from '@/lib/gcal';

export const metadata = { title: 'My hours' };

export default async function ProSchedule({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: SP }) {
  const key = (await params).key;
  const { company, user, settings, impersonatorId } = await requireProvider(key);
  const sp = await searchParams;
  const p = user.profile;
  const canEdit = settings.provider.canEditHours;
  const db = await getDb();
  const [gcal] = await db.select().from(schema.calendarLinks).where(and(eq(schema.calendarLinks.companyId, company.id), eq(schema.calendarLinks.userId, user.id)));
  return (
    <PublicShell company={company} nav={proNav(key, 'schedule', settings.scheduling.providersSeeUnassigned)} right={<ProRight k={key} name={user.firstName} impersonating={!!impersonatorId} />}>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <h1 className="mb-1 text-[22px] font-semibold">My hours</h1>
      <p className="mb-5 text-muted">{canEdit ? 'You only get jobs inside these hours. Jobs already booked stay with you, so tell the office if you need one moved.' : 'Ask the office to change your hours or add a day off.'}</p>
      <form action={proHoursAction} className="card space-y-4 p-5">
        <input type="hidden" name="key" value={key} />
        <fieldset disabled={!canEdit} className="space-y-2">
          {WEEKDAYS.map((name, d) => { const h = p.hours ? p.hours[String(d)] : { start: '08:00', end: '17:00' }; return (
            <div key={d} className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-2 gap-y-1 border-b border-line pb-2 last:border-0 sm:flex sm:flex-wrap sm:gap-3 sm:border-0 sm:pb-0">
              <label className="col-span-3 flex items-center gap-2 font-medium sm:w-32 sm:font-normal"><input type="checkbox" name={`on${d}`} defaultChecked={!!h} /> {name}</label>
              <input type="time" name={`start${d}`} defaultValue={h?.start ?? '08:00'} className="input sm:w-32" /><span className="text-muted">to</span><input type="time" name={`end${d}`} defaultValue={h?.end ?? '17:00'} className="input sm:w-32" />
            </div>); })}
          <label className="block pt-2"><span className="label">Days off (one per line, like 2026-12-24 family day)</span><textarea name="daysOff" rows={4} defaultValue={(p.daysOff ?? []).map((x) => `${x.date}${x.note ? ` ${x.note}` : ''}`).join('\n')} className="input font-mono text-[13px]" /></label>
        </fieldset>
        {canEdit && <button className="btn-primary">Save</button>}
      </form>
      {googleConfigured() && <section className="card mt-5 p-5">
        <h2 className="font-semibold">Google Calendar</h2>
        {gcal ? <>
          <p className="mt-1">Connected to <b>{gcal.googleEmail || 'your Google account'}</b>. Your jobs show up there, and your own events (appointments, school runs) block those times so you aren&apos;t booked then.</p>
          {gcal.lastError && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-900">Last sync problem: {gcal.lastError}</p>}
          <p className="mt-2 text-[13px] text-muted">{gcal.busy.length} busy time{gcal.busy.length === 1 ? '' : 's'} found in the next 60 days{gcal.busyAt ? `, checked ${gcal.busyAt.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}.</p>
          <form action={proDisconnectCalendarAction} className="mt-3"><input type="hidden" name="key" value={key} /><button className="btn-ghost btn-sm">Disconnect</button></form>
        </> : <>
          <p className="mt-1 text-muted">Connect your Google Calendar: your jobs appear on it automatically, and anything you put in it blocks that time for new jobs.</p>
          <a href="/api/google/connect?area=pro" className="btn-primary mt-3">Connect Google Calendar</a>
        </>}
      </section>}
      <section className="card mt-5 p-5">
        <h2 className="font-semibold">Put your jobs in your phone&apos;s calendar</h2>
        <p className="mt-1 text-muted">In Google Calendar choose Other calendars, then From URL. On iPhone: Settings, Calendar, Accounts, Add subscribed calendar. Paste this link:</p>
        <p className="mt-2 break-all rounded-lg bg-canvas px-3 py-2 font-mono text-[12.5px]">{calendarLink('pro', user.id)}</p>
        <a href={calendarLink('pro', user.id).replace(/^https?:/, 'webcal:')} className="btn-ghost btn-sm mt-3">Add to my calendar</a>
      </section>
    </PublicShell>
  );
}
