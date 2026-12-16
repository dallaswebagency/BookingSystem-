import Link from 'next/link';
import { and, asc, desc, eq, gte, lt } from 'drizzle-orm';
import { requireProvider } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { today } from '@/lib/queries';
import { PublicShell } from '@/components/PublicShell';
import { Flash, Empty, StatusPill } from '@/components/ui';
import { longDate, moneyFor, selectionSummary, windowLabel, duration } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { proNav, ProRight } from './nav';

export const metadata = { title: 'My jobs' };

export default async function ProHome({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: SP }) {
  const key = (await params).key;
  const { company, user, settings, impersonatorId } = await requireProvider(key);
  const sp = await searchParams;
  const db = await getDb();
  const b = schema.bookings, t = today(company);
  const [upcoming, recent] = await Promise.all([
    db.select({ b, c: schema.users }).from(b).innerJoin(schema.users, eq(b.customerId, schema.users.id)).where(and(eq(b.providerId, user.id), eq(b.status, 'scheduled'), gte(b.date, t))).orderBy(asc(b.date), asc(b.windowId)).limit(100),
    db.select({ b, c: schema.users }).from(b).innerJoin(schema.users, eq(b.customerId, schema.users.id)).where(and(eq(b.providerId, user.id), eq(b.status, 'completed'), lt(b.date, t))).orderBy(desc(b.date)).limit(10),
  ]);
  const fmt = moneyFor(company.config);
  const todays = upcoming.filter((r) => r.b.date === t);
  const later = upcoming.filter((r) => r.b.date !== t);
  const Item = ({ r }: { r: (typeof upcoming)[number] }) => {
    const s = selectionSummary(company.config, r.b.selection);
    return (
      <Link href={`/pro/${key}/jobs/${r.b.id}`} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 last:border-0 hover:bg-canvas/60">
        <div><div className="font-semibold">{r.b.date === t ? 'Today' : longDate(r.b.date, company.config.company.locale)}, {windowLabel(company.config, r.b.windowId)}</div>
          <div className="text-muted">{r.c.firstName} {r.c.lastName.slice(0, 1)}. · {r.b.address.line1}, {r.b.address.city}</div>
          <div className="text-[13px] text-muted">{s.service} · {s.rooms} · {duration(r.b.durationMin + r.b.timeAdjustMin)}</div></div>
        <div className="text-right">{r.b.startedAt && r.b.status === 'scheduled' ? <span className="pill bg-sky-50 text-sky-700">In progress</span> : <StatusPill status={r.b.status} />}{r.b.providerPayCents != null && <div className="mt-1 font-medium">{fmt(r.b.providerPayCents)}</div>}</div>
      </Link>
    );
  };
  return (
    <PublicShell company={company} nav={proNav(key, 'jobs', settings.scheduling.providersSeeUnassigned && user.profile.canGrabUnassigned !== false)} right={<ProRight k={key} name={user.firstName} impersonating={!!impersonatorId} />}>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <h1 className="mb-5 text-[22px] font-semibold">Hi {user.firstName}</h1>
      <section className="card mb-5 overflow-hidden"><h2 className="border-b border-line px-4 py-3 font-semibold">Today ({todays.length})</h2>{todays.length ? todays.map((r) => <Item key={r.b.id} r={r} />) : <Empty>No jobs today.</Empty>}</section>
      <section className="card mb-5 overflow-hidden"><h2 className="border-b border-line px-4 py-3 font-semibold">Coming up</h2>{later.length ? later.map((r) => <Item key={r.b.id} r={r} />) : <Empty>Nothing else scheduled.</Empty>}</section>
      <section className="card overflow-hidden"><h2 className="border-b border-line px-4 py-3 font-semibold">Recently done</h2>{recent.length ? recent.map((r) => <Item key={r.b.id} r={r} />) : <Empty>None yet.</Empty>}</section>
    </PublicShell>
  );
}
