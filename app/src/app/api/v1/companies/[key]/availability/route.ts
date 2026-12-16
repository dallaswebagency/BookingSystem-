import { withCompany, json, corsHeaders, apiError } from '@/lib/api';
import { companyByKey } from '@/lib/company';
import { monthAvailability } from '@/lib/schedule';

export async function OPTIONS(req: Request, { params }: { params: Promise<{ key: string }> }) {
  return new Response(null, { status: 204, headers: corsHeaders(await companyByKey((await params).key), req.headers.get('origin')) });
}

export async function GET(req: Request, { params }: { params: Promise<{ key: string }> }) {
  return withCompany(req, (await params).key, async (company, headers) => {
    const month = new URL(req.url).searchParams.get('month') ?? '';
    if (!/^\d{4}-\d{2}$/.test(month)) return apiError('invalid_month', 'Use ?month=YYYY-MM', 422, headers);
    const { now, days } = await monthAvailability(company, month);
    return json({ now, days }, { headers });
  });
}
