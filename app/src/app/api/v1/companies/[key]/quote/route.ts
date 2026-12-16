import { withCompany, json, corsHeaders } from '@/lib/api';
import { companyByKey } from '@/lib/company';
import { quote } from '@engine/pricing.ts';
import type { Selection } from '@engine/types.ts';

export async function OPTIONS(req: Request, { params }: { params: Promise<{ key: string }> }) {
  return new Response(null, { status: 204, headers: corsHeaders(await companyByKey((await params).key), req.headers.get('origin')) });
}

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  return withCompany(req, (await params).key, async (company, headers) => {
    const sel = (await req.json()) as Selection;
    return json(quote(company.config, sel), { headers });
  });
}
