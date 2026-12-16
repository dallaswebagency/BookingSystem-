import { and, eq } from 'drizzle-orm';
import { withCompany, json, corsHeaders, apiError, rateLimited } from '@/lib/api';
import { companyByKey } from '@/lib/company';
import { getDb, schema } from '@/db';
import { checkCoupon, findGiftCard, customerByReferral, DiscountError, normalizeCode } from '@/lib/discounts';
import { withDefaults } from '@/lib/settings';
import { moneyFor } from '@/lib/format';

// Check a promo code, gift card or referral code typed on the booking form.
export async function OPTIONS(req: Request, { params }: { params: Promise<{ key: string }> }) {
  return new Response(null, { status: 204, headers: corsHeaders(await companyByKey((await params).key), req.headers.get('origin')) });
}

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return withCompany(req, key, async (company, headers) => {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
    if (rateLimited(`code|${key}|${ip}`, 20)) return apiError('rate_limited', 'Too many tries. Please wait a few minutes.', 429, headers);
    const b = await req.json().catch(() => ({}));
    const code = normalizeCode(String(b.code ?? ''));
    const fmt = moneyFor(company.config);
    if (!code) return apiError('invalid_coupon', 'Enter a code.', 422, headers);
    const db = await getDb();
    const email = String(b.email ?? '').trim().toLowerCase();
    const [customer] = email ? await db.select().from(schema.users).where(and(eq(schema.users.companyId, company.id), eq(schema.users.role, 'customer'), eq(schema.users.email, email))) : [];

    const gift = await findGiftCard(company.id, code);
    if (gift) {
      if (gift.balanceCents <= 0) return apiError('invalid_coupon', 'That gift card has been used up.', 422, headers);
      return json({ kind: 'gift', code: gift.code, label: `Gift card with ${fmt(gift.balanceCents)} left. It's used when your visit is charged.`, balanceCents: gift.balanceCents }, { headers });
    }
    try {
      const c = await checkCoupon(company, code, { date: String(b.date ?? '') || new Date().toISOString().slice(0, 10), customer: customer ?? null });
      const label = c.type === 'percent' ? `${c.amount / 100}% off${c.recurringToo ? ' every visit' : ' your first visit'}` : `${fmt(c.amount)} off${c.recurringToo ? ' every visit' : ' your first visit'}`;
      return json({ kind: 'coupon', code: c.code, label, type: c.type, amount: c.amount }, { headers });
    } catch (e) {
      if (!(e instanceof DiscountError)) throw e;
      const s = withDefaults(company.settings).marketing;
      const referrer = s.referralsEnabled ? await customerByReferral(company.id, code) : null;
      if (referrer && !customer) {
        const cents = Math.round(s.refereeDiscount * 100);
        return json({ kind: 'referral', code, label: `${referrer.firstName}'s referral: ${fmt(cents)} off your first clean`, type: 'flat', amount: cents, discountCents: cents }, { headers });
      }
      return apiError('invalid_coupon', e.message, 422, headers);
    }
  });
}
