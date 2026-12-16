import { and, eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { companyByKey } from '@/lib/company';
import { getDb, schema } from '@/db';
import { verify } from '@/lib/sign';
import { withDefaults } from '@/lib/settings';
import { markGoogleClick } from '@/lib/reviews';

/** Counts the click, then sends the customer to the company's Google review page. */
export async function GET(req: Request, { params }: { params: Promise<{ key: string; ref: string }> }) {
  const { key, ref } = await params;
  const t = new URL(req.url).searchParams.get('t') ?? '';
  const company = await companyByKey(key);
  if (!company || !verify('rate', ref, t)) return new NextResponse('Not found', { status: 404 });
  const url = withDefaults(company.settings).general.googleReviewUrl;
  if (!url) return new NextResponse('No review page set up', { status: 404 });
  const db = await getDb();
  const [b] = await db.select({ id: schema.bookings.id }).from(schema.bookings).where(and(eq(schema.bookings.companyId, company.id), eq(schema.bookings.reference, ref)));
  if (b) await markGoogleClick(b.id);
  return NextResponse.redirect(url, 302);
}
