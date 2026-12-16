import { withCompany, json, corsHeaders, apiError } from '@/lib/api';
import { companyByKey } from '@/lib/company';
import { attachSetupIntent } from '@/lib/payments';
import { getDb, schema } from '@/db';
import { and, eq } from 'drizzle-orm';

export async function OPTIONS(req: Request, { params }: { params: Promise<{ key: string }> }) {
  return new Response(null, { status: 204, headers: corsHeaders(await companyByKey((await params).key), req.headers.get('origin')) });
}

export async function POST(req: Request, { params }: { params: Promise<{ key: string; reference: string }> }) {
  const { key, reference } = await params;
  return withCompany(req, key, async (company, headers) => {
    const { setupIntentId } = (await req.json()) as { setupIntentId: string };
    const db = await getDb();
    const [b] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.companyId, company.id), eq(schema.bookings.reference, reference)));
    if (!b) return apiError('not_found', 'Booking not found.', 404, headers);
    const ok = await attachSetupIntent(company, b, setupIntentId);
    if (!ok) return apiError('payment_failed', 'We could not save your card. Please try again.', 422, headers);
    return json({ reference: b.reference, status: 'confirmed', quote: b.quote }, { headers });
  });
}
