import { and, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { companyByKey } from '@/lib/company';
import { getDb, schema } from '@/db';
import { verify } from '@/lib/sign';
import { withDefaults } from '@/lib/settings';
import { PublicShell } from '@/components/PublicShell';
import { longDate } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { RateFlow } from './RateFlow';

export const metadata = { title: 'Rate your clean', robots: { index: false } };

export default async function RatePage({ params, searchParams }: { params: Promise<{ key: string; ref: string }>; searchParams: SP }) {
  const { key, ref } = await params;
  const sp = await searchParams;
  const t = one(sp.t);
  const company = await companyByKey(key);
  if (!company || !verify('rate', ref, t)) notFound();
  const db = await getDb();
  const [b] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.companyId, company.id), eq(schema.bookings.reference, ref)));
  if (!b) notFound();
  const [review] = await db.select().from(schema.reviews).where(eq(schema.reviews.bookingId, b.id));
  const s = withDefaults(company.settings);
  const stars = Number(one(sp.s)) || 0;
  return (
    <PublicShell company={company}>
      <div className="card mx-auto max-w-lg p-6">
        <RateFlow
          k={key} reference={ref} t={t} company={company.config.company.name} when={longDate(b.date, company.config.company.locale)}
          initialStars={stars >= 1 && stars <= 5 ? stars : review?.rating ?? 0} saved={review ? { rating: review.rating, comment: review.comment } : null}
          googleUrl={s.general.googleReviewUrl ? `/r/${key}/${ref}/google?t=${t}` : ''} minStars={s.customer.reviewCopyMinStars} gate={s.customer.reviewGate}
          done={b.status === 'completed'}
        />
      </div>
    </PublicShell>
  );
}
