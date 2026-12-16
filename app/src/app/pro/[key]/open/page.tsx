import { and, asc, eq, gte, isNull } from 'drizzle-orm';
import { requireProvider } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { today } from '@/lib/queries';
import { activeBookings, providerBlocker } from '@/lib/schedule';
import { PublicShell } from '@/components/PublicShell';
import { Flash, Empty } from '@/components/ui';
import { longDate, moneyFor, selectionSummary, windowLabel, duration } from '@/lib/format';
import { providerPay } from '@/lib/bookings';
import { one, type SP } from '@/lib/params';
import { proNav, ProRight } from '../nav';
import { grabAction } from '../actions';

export const metadata = { title: 'Open jobs' };

export default async function OpenJobs({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: SP }) {
  const key = (await params).key;
  const { company, user, settings, impersonatorId } = await requireProvider(key);
  const sp = await searchParams;
  const allowed = settings.scheduling.providersSeeUnassigned && user.profile.canGrabUnassigned !== false;
  const db = await getDb();
  const t = today(company);
  const b = schema.bookings;
  const rows = allowed ? await db.select().from(b).where(and(eq(b.companyId, company.id), eq(b.status, 'scheduled'), isNull(b.providerId), gte(b.date, t))).orderBy(asc(b.date)).limit(100) : [];
  const active = rows.length ? await activeBookings(company.id, t, rows[rows.length - 1].date) : [];
  const fits = rows.filter((x) => !providerBlocker(company, user, { date: x.date, windowId: x.windowId, serviceId: x.selection.serviceId, postalCode: x.selection.postalCode, frequencyId: x.selection.frequencyId }, active));
  const fmt = moneyFor(company.config);
  return (
    <PublicShell company={company} nav={proNav(key, 'open', allowed)} right={<ProRight k={key} name={user.firstName} impersonating={!!impersonatorId} />}>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <h1 className="mb-1 text-[22px] font-semibold">Open jobs</h1>
      <p className="mb-5 text-muted">Jobs without a cleaner that fit your hours, services and areas. First to take it gets it.</p>
      <div className="card overflow-hidden">
        {!allowed ? <Empty>The office assigns jobs for now.</Empty> : fits.length === 0 ? <Empty>No open jobs right now. We&apos;ll email you when one comes in.</Empty> : fits.map((x) => {
          const s = selectionSummary(company.config, x.selection);
          const pay = providerPay(company, user, x.totalCents, x.quote.totalCents, x.durationMin + x.timeAdjustMin);
          return (
            <form key={x.id} action={grabAction} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 last:border-0">
              <input type="hidden" name="key" value={key} /><input type="hidden" name="id" value={x.id} />
              <div><div className="font-semibold">{longDate(x.date, company.config.company.locale)}, {windowLabel(company.config, x.windowId)}</div>
                <div className="text-muted">{x.address.city} · {s.service} · {s.rooms} · {duration(x.durationMin + x.timeAdjustMin)}</div>
                {x.flags.waitlist && <div className="text-[13px] text-violet-700">Waiting-list request: taking it confirms the booking.</div>}</div>
              <div className="flex items-center gap-3">{pay != null && <b>{fmt(pay)}</b>}<button className="btn-primary">Take this job</button></div>
            </form>
          );
        })}
      </div>
    </PublicShell>
  );
}
