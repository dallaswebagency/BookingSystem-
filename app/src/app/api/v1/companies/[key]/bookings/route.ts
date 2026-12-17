import { withCompany, json, corsHeaders, apiError, rateLimited } from '@/lib/api';
import { companyByKey } from '@/lib/company';
import { createBooking } from '@/lib/bookings';
import { setupIntentFor } from '@/lib/payments';
import { getDb, schema } from '@/db';
import { eq } from 'drizzle-orm';
import type { Selection } from '@engine/types.ts';

interface Body {
  selection: Selection; date: string; windowId: string; answers?: { id: string; value: string }[];
  customer: { firstName: string; lastName: string; email: string; phone: string; address: string; unit?: string; city: string; postalCode: string; access: string; notes?: string };
  consent: { terms: boolean; marketing: boolean }; idempotencyKey: string; source?: { url: string; referrer?: string; utm?: Record<string, string> };
  website?: string; waitlist?: boolean; photoQuoteToken?: string; couponCode?: string; giftCardCode?: string; referralCode?: string; sessionKey?: string;
}

export async function OPTIONS(req: Request, { params }: { params: Promise<{ key: string }> }) {
  return new Response(null, { status: 204, headers: corsHeaders(await companyByKey((await params).key), req.headers.get('origin')) });
}

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return withCompany(req, key, async (company, headers) => {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
    if (rateLimited(`${key}|${ip}`)) return apiError('rate_limited', 'Too many bookings from this connection. Please call us.', 429, headers);
    const body = (await req.json()) as Body;
    if (body.website) return apiError('invalid_customer', 'Please try again.', 422, headers); // honeypot
    const c = body.customer ?? ({} as Body['customer']);
    const email = String(c.email ?? '').trim();
    const form = company.config.form ?? {};
    const phoneNeeded = (form.phone ?? 'required') === 'required';
    if (!c.firstName?.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || (phoneNeeded && !c.phone?.trim()) || !c.address?.trim() || !c.city?.trim())
      return apiError('invalid_customer', phoneNeeded ? 'Please fill in your name, email, phone and address.' : 'Please fill in your name, email and address.', 422, headers);
    // Only answers to questions this company actually asks are kept, each trimmed to a sensible length.
    const given = new Map((Array.isArray(body.answers) ? body.answers : []).map((a) => [String(a?.id ?? ''), String(a?.value ?? '').trim().slice(0, 1000)]));
    const answers: { q: string; a: string }[] = [];
    for (const q of form.questions ?? []) {
      let v = given.get(q.id) ?? '';
      if (q.type === 'select' && v && !(q.options ?? []).includes(v)) v = '';
      if (q.type === 'yesno' && v && v !== 'Yes' && v !== 'No') v = '';
      if (q.required && !v) return apiError('invalid_customer', `Please answer: ${q.label}`, 422, headers);
      if (v) answers.push({ q: q.label, a: v });
    }
    if (!body.consent?.terms) return apiError('invalid_customer', 'Please accept the terms.', 422, headers);

    const { booking, created } = await createBooking(company, {
      customer: { firstName: c.firstName, lastName: c.lastName ?? '', email, phone: c.phone ?? '', address: { line1: c.address, unit: c.unit, city: c.city, postalCode: c.postalCode || body.selection.postalCode } },
      selection: body.selection, date: body.date, windowId: body.windowId, access: c.access, customerNote: c.notes ?? '',
      flags: { ...(body.waitlist ? { waitlist: true } : {}), ...(answers.length ? { answers } : {}) }, idempotencyKey: body.idempotencyKey,
      couponCode: body.couponCode, giftCardCode: body.giftCardCode, referralCode: body.referralCode, sessionKey: body.sessionKey,
      source: { channel: 'form', url: body.source?.url, referrer: body.source?.referrer, utm: body.source?.utm },
    }, null);

    if (created && body.photoQuoteToken) await (await import('@/lib/photoquote')).attachPhotoQuote(company, body.photoQuoteToken, booking.id).catch(() => undefined);
    // A card is collected after the booking is saved. If the customer closes the tab, the booking still exists
    // and the admin sees it with no card on file.
    const db = await getDb();
    const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, booking.customerId));
    if (body.consent.marketing === false && customer.profile.emailOptIn !== false && created) {
      // Booking emails still go out; marketing consent is kept for campaigns.
      await db.update(schema.users).set({ profile: { ...customer.profile, tags: [...(customer.profile.tags ?? []), 'no-marketing'] } }).where(eq(schema.users.id, customer.id));
    }
    const payment = booking.paymentMethod === 'card' && !booking.stripePaymentMethod ? await setupIntentFor(company, customer, booking.reference).catch(() => null) : null;
    return json({ reference: booking.reference, status: payment ? 'pending_payment' : 'confirmed', quote: booking.quote, totalCents: booking.totalCents, ...(payment ? { payment } : {}) }, { headers, status: created ? 201 : 200 });
  });
}
