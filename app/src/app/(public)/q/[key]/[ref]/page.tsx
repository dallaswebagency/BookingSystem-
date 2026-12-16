import { and, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { companyByKey } from '@/lib/company';
import { getDb, schema } from '@/db';
import { verify } from '@/lib/sign';
import { PublicShell } from '@/components/PublicShell';
import { Flash } from '@/components/ui';
import { duration, longDate, moneyFor, selectionSummary, windowLabel } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { acceptQuoteAction } from '../../../actions';

export const metadata = { title: 'Your quote' };

export default async function Quote({ params, searchParams }: { params: Promise<{ key: string; ref: string }>; searchParams: SP }) {
  const { key, ref } = await params;
  const sp = await searchParams;
  const t = one(sp.t);
  const company = await companyByKey(key);
  if (!company || !verify('quote', ref, t)) notFound();
  const db = await getDb();
  const [b] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.companyId, company.id), eq(schema.bookings.reference, ref)));
  if (!b) notFound();
  const c = company.config, fmt = moneyFor(c), s = selectionSummary(c, b.selection);
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex justify-between gap-4 py-1.5"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>;
  return (
    <PublicShell company={company}>
      <Flash error={one(sp.error) || undefined} msg={one(sp.booked) ? 'Booked! We emailed you the confirmation.' : undefined} />
      <div className="card mx-auto max-w-lg p-6">
        <h1 className="mb-3 text-[22px] font-semibold">Your quote</h1>
        <dl>
          <Row k="Service" v={`${s.service}, ${s.freq.toLowerCase()}`} />
          <Row k="Home" v={s.rooms} />
          <Row k="Extras" v={s.extras.join(', ') || 'None'} />
          <Row k="When" v={`${longDate(b.date, c.company.locale)}, ${windowLabel(c, b.windowId)}`} />
          <Row k="About" v={duration(b.durationMin + b.timeAdjustMin)} />
          {b.quote.lines.map((l, i) => <Row key={i} k={l.label} v={fmt(l.cents)} />)}
          {b.priceAdjustCents !== 0 && <Row k={b.adjustNote || 'Adjustment'} v={fmt(b.priceAdjustCents)} />}
          <div className="mt-2 flex justify-between border-t border-line pt-2 text-[18px] font-semibold"><span>Total</span><span>{fmt(b.totalCents)}</span></div>
          {b.quote.recurring && <p className="mt-1 text-muted">Then {fmt(b.quote.recurring.totalCents + b.priceAdjustCents)} per visit.</p>}
        </dl>
        {b.status === 'draft' ? (
          <form action={acceptQuoteAction} className="mt-5"><input type="hidden" name="key" value={key} /><input type="hidden" name="ref" value={ref} /><input type="hidden" name="t" value={t} /><button className="btn-primary w-full">Book it</button></form>
        ) : <p className="mt-5 rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">This quote is booked. See it in <a href={`/portal/${key}`} className="underline">your account</a>.</p>}
      </div>
    </PublicShell>
  );
}
