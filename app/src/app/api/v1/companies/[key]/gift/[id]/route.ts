import { and, eq } from 'drizzle-orm';
import { withCompany, json, apiError } from '@/lib/api';
import { getDb, schema } from '@/db';
import { stripeFor } from '@/lib/payments';
import { verify } from '@/lib/sign';
import { notify, notifyAdmins } from '@/lib/notify';
import { moneyFor } from '@/lib/format';
import { logActivity } from '@/lib/log';

/** Called by the gift card page after Stripe confirms the payment. Checks with Stripe, then sends the card. */
export async function POST(req: Request, { params }: { params: Promise<{ key: string; id: string }> }) {
  const { key, id } = await params;
  return withCompany(req, key, async (company, headers) => {
    if (!verify('gift', id, new URL(req.url).searchParams.get('t') ?? '')) return apiError('forbidden', 'Link not valid.', 403, headers);
    const { paymentIntentId } = await req.json().catch(() => ({}));
    const stripe = stripeFor(company);
    const db = await getDb();
    const [g] = await db.select().from(schema.giftCards).where(and(eq(schema.giftCards.id, Number(id)), eq(schema.giftCards.companyId, company.id)));
    if (!g || !stripe || !paymentIntentId) return apiError('not_found', 'Gift card not found.', 404, headers);
    if (g.paid) return json({ ok: true }, { headers });
    const pi = await stripe.paymentIntents.retrieve(String(paymentIntentId));
    if (pi.status !== 'succeeded' || pi.metadata.gift !== String(g.id) || pi.amount !== g.initialCents) return apiError('payment_failed', 'Payment did not go through.', 422, headers);
    await db.update(schema.giftCards).set({ paid: true }).where(eq(schema.giftCards.id, g.id));
    const fmt = moneyFor(company.config);
    const vars = { company_name: company.name, purchaser_name: g.purchaserName, recipient_name: g.recipientName, gift_amount: fmt(g.initialCents), gift_message: g.message, gift_code: g.code, book_link: `${(process.env.APP_URL || '').replace(/\/$/, '')}/book/${key}` };
    await notify(company, 'customer_gift_card', { email: g.recipientEmail }, vars);
    await notify(company, 'customer_gift_card', { email: g.purchaserEmail }, vars);
    await notifyAdmins(company, 'admin_gift_card', vars);
    await logActivity(company.id, null, 'Gift card sold', 'gift_card', g.id, { amount: fmt(g.initialCents) });
    return json({ ok: true }, { headers });
  });
}
