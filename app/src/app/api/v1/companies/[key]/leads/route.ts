import { withCompany, json, corsHeaders, rateLimited } from '@/lib/api';
import { companyByKey } from '@/lib/company';
import { captureAbandoned } from '@/lib/leads';

// The booking form pings this while a visitor fills in their details. Nothing is returned to the browser.
export async function OPTIONS(req: Request, { params }: { params: Promise<{ key: string }> }) {
  return new Response(null, { status: 204, headers: corsHeaders(await companyByKey((await params).key), req.headers.get('origin')) });
}

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return withCompany(req, key, async (company, headers) => {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
    if (rateLimited(`lead|${key}|${ip}`, 60)) return json({ ok: true }, { headers });
    const b = await req.json().catch(() => ({}));
    const str = (v: unknown, n = 200) => String(v ?? '').slice(0, n);
    await captureAbandoned(company, str(b.sessionKey, 80), {
      firstName: str(b.firstName, 80), lastName: str(b.lastName, 80), email: str(b.email, 200), phone: str(b.phone, 40), step: str(b.step, 40),
      selection: b.selection, quoteCents: Number(b.quoteCents) || undefined, url: str(b.url, 500), date: str(b.date, 10) || undefined, windowId: str(b.windowId, 20) || undefined,
    });
    return json({ ok: true }, { headers });
  });
}
