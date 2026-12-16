import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { companyByKey } from '@/lib/company';
import { getDb, schema } from '@/db';
import { PublicShell } from '@/components/PublicShell';
import { one, type SP } from '@/lib/params';

export const metadata = { title: 'Reviews' };

/** Public reviews (4 and 5 stars, first name and last initial only). ?embed=1 gives a bare version for an iframe. */
export default async function PublicReviews({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: SP }) {
  const key = (await params).key;
  const company = await companyByKey(key);
  if (!company) notFound();
  const db = await getDb();
  const r = schema.reviews;
  const [rows, [st]] = await Promise.all([
    db.select({ r, c: schema.users }).from(r).innerJoin(schema.users, eq(r.customerId, schema.users.id)).where(and(eq(r.companyId, company.id), gte(r.rating, 4), sql`length(${r.comment}) > 3`)).orderBy(desc(r.createdAt)).limit(30),
    db.select({ n: sql<number>`count(*)`, avg: sql<number>`coalesce(round(avg(${r.rating})::numeric,1),0)` }).from(r).where(eq(r.companyId, company.id)),
  ]);
  const list = (
    <div>
      <div className="mb-4 flex items-baseline gap-3"><span className="text-[32px] font-semibold">{st.avg}</span><span className="text-[20px] text-amber-500">★★★★★</span><span className="text-muted">from {Number(st.n)} ratings</span></div>
      <div className="grid gap-3 sm:grid-cols-2">{rows.map(({ r: x, c }) => (
        <figure key={x.id} className="card p-4"><div className="text-amber-500">{'★'.repeat(x.rating)}</div><blockquote className="mt-1">{x.comment}</blockquote><figcaption className="mt-2 text-[13px] text-muted">{c.firstName} {c.lastName.slice(0, 1)}. · {x.createdAt.toLocaleDateString('en', { month: 'short', year: 'numeric' })}</figcaption></figure>
      ))}</div>
    </div>
  );
  if (one((await searchParams).embed)) return <div className="p-3">{list}</div>;
  return <PublicShell company={company}><h1 className="mb-4 text-[22px] font-semibold">What customers say about {company.name}</h1>{list}<a href={`/book/${key}`} className="btn-primary mt-6">Book a clean</a></PublicShell>;
}
