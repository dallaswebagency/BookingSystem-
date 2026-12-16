import Link from 'next/link';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { requireCustomer } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { PublicShell } from '@/components/PublicShell';
import { Flash, StatusPill, Empty } from '@/components/ui';
import { longDate, moneyFor, selectionSummary, windowLabel } from '@/lib/format';
import { creditBalance } from '@/lib/discounts';
import { one, type SP } from '@/lib/params';
import { portalNav, PortalRight } from './nav';

export const metadata = { title: 'My bookings' };

export default async function Portal({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: SP }) {
  const key = (await params).key;
  const { company, user, settings, impersonatorId } = await requireCustomer(key);
  const sp = await searchParams;
  const db = await getDb();
  const b = schema.bookings;
  const rows = await db.select({ b, p: schema.users }).from(b).leftJoin(schema.users, eq(b.providerId, schema.users.id)).where(and(eq(b.customerId, user.id), inArray(b.status, ['scheduled', 'completed', 'cancelled', 'pending_payment']))).orderBy(desc(b.date)).limit(200);
  const reviews = await db.select({ bookingId: schema.reviews.bookingId }).from(schema.reviews).where(eq(schema.reviews.customerId, user.id));
  const rated = new Set(reviews.map((r) => r.bookingId));
  const credit = await creditBalance(company.id, user.id);
  const fmt = moneyFor(company.config);
  const upcoming = rows.filter((r) => r.b.status === 'scheduled' || r.b.status === 'pending_payment').reverse();
  const past = rows.filter((r) => r.b.status === 'completed');
  const cancelled = rows.filter((r) => r.b.status === 'cancelled').slice(0, 10);
  const toRate = settings.customer.askForRating ? past.find((r) => !rated.has(r.b.id)) : undefined;

  const Item = ({ r }: { r: (typeof rows)[number] }) => {
    const s = selectionSummary(company.config, r.b.selection);
    return (
      <Link href={`/portal/${key}/bookings/${r.b.id}`} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 last:border-0 hover:bg-canvas/60">
        <div><div className="font-semibold">{longDate(r.b.date, company.config.company.locale)}</div><div className="text-muted">{windowLabel(company.config, r.b.windowId)} · {s.service}, {s.freq.toLowerCase()}</div>
          {settings.customer.showProviderName && r.p && r.b.status === 'scheduled' && <div className="text-[13px] text-muted">Your cleaner: {r.p.firstName}</div>}</div>
        <div className="text-right"><StatusPill status={r.b.status} waitlist={r.b.flags.waitlist} /><div className="mt-1 font-medium">{fmt(r.b.status === 'cancelled' ? r.b.cancelFeeCents : r.b.totalCents)}</div></div>
      </Link>
    );
  };

  return (
    <PublicShell company={company} install={`/portal/${key}`} nav={portalNav(key, 'home')} right={<PortalRight k={key} name={user.firstName} impersonating={!!impersonatorId} />}>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-semibold">Hi {user.firstName}</h1>
        <Link href={`/book/${key}`} className="btn-primary">Book a clean</Link>
      </div>
      {toRate && (
        <Link href={`/portal/${key}/bookings/${toRate.b.id}?rate=1`} className="card mb-5 flex items-center justify-between gap-3 border-amber-200 bg-amber-50 px-4 py-3">
          <span><b>How was your clean on {longDate(toRate.b.date, company.config.company.locale)}?</b><span className="block text-muted">Tap to rate it. It takes 10 seconds.</span></span><span className="text-[22px] text-amber-500">★★★★★</span>
        </Link>
      )}
      {credit > 0 && <div className="card mb-5 px-4 py-3">You have <b>{fmt(credit)}</b> credit. It comes off your next visit automatically.</div>}
      <section className="card mb-5 overflow-hidden"><h2 className="border-b border-line px-4 py-3 font-semibold">Upcoming</h2>{upcoming.length ? upcoming.map((r) => <Item key={r.b.id} r={r} />) : <Empty>No upcoming visits. <Link href={`/book/${key}`} className="text-brand-700 underline">Book one</Link>.</Empty>}</section>
      <section className="card mb-5 overflow-hidden"><h2 className="border-b border-line px-4 py-3 font-semibold">Past visits</h2>{past.length ? past.slice(0, 20).map((r) => <Item key={r.b.id} r={r} />) : <Empty>No past visits yet.</Empty>}</section>
      {cancelled.length > 0 && <section className="card overflow-hidden"><h2 className="border-b border-line px-4 py-3 font-semibold">Cancelled</h2>{cancelled.map((r) => <Item key={r.b.id} r={r} />)}</section>}
    </PublicShell>
  );
}
