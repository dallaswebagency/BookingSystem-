import { withCompany, json, corsHeaders, apiError, rateLimited } from '@/lib/api';
import { companyByKey } from '@/lib/company';
import { createPhotoQuote, type PhotoQuoteInput } from '@/lib/photoquote';

export const maxDuration = 60;

export async function OPTIONS(req: Request, { params }: { params: Promise<{ key: string }> }) {
  return new Response(null, { status: 204, headers: corsHeaders(await companyByKey((await params).key), req.headers.get('origin')) });
}

/** Photos of the home in, an estimate (or a promise of a quote from the office) out. */
export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return withCompany(req, key, async (company, headers) => {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
    if (rateLimited(`photo|${key}|${ip}`, 6, 3600_000)) return apiError('rate_limited', 'Too many photo quotes from this connection. Please call us.', 429, headers);
    const body = (await req.json().catch(() => ({}))) as PhotoQuoteInput;
    const r = await createPhotoQuote(company, body);
    return json(r, { headers });
  });
}
