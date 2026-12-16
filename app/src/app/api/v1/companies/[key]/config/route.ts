import { withCompany, json, corsHeaders } from '@/lib/api';
import { companyByKey } from '@/lib/company';
import { withDefaults } from '@/lib/settings';
import { locationsForWidget } from '@/lib/locations';
import { photoQuoteMode } from '@/lib/photoquote';

export async function OPTIONS(req: Request, { params }: { params: Promise<{ key: string }> }) {
  return new Response(null, { status: 204, headers: corsHeaders(await companyByKey((await params).key), req.headers.get('origin')) });
}

export async function GET(req: Request, { params }: { params: Promise<{ key: string }> }) {
  return withCompany(req, (await params).key, async (company, headers) => {
    const s = withDefaults(company.settings);
    const config = structuredClone(company.config);
    // Tell the form how payment works for this company without exposing any secret.
    if (!s.payment.stripeSecretKey) config.payment = { ...config.payment, mode: s.general.acceptCash ? 'none' : config.payment.mode, note: config.payment.note ?? `Pay by ${s.general.cashLabel.toLowerCase()} after your clean.` };
    const growth = {
      waitlist: s.scheduling.waitlist, dailyDiscounts: s.marketing.dailyDiscounts, referralsEnabled: s.marketing.referralsEnabled,
      refereeDiscountCents: Math.round(s.marketing.refereeDiscount * 100), codes: true,
      portalUrl: `${(process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, '')}/portal/${company.key}`,
      locations: await locationsForWidget(company),
      photoQuote: await photoQuoteMode(company), photoMax: s.photoQuotes.maxPhotos,
    };
    return json({ ...config, growth }, { headers });
  });
}
