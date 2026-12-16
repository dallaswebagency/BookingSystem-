import { currentSuper, audit } from '@/lib/super';
import { exportResponse } from '@/lib/export';
import { getDb, schema } from '@/db';
import { eq } from 'drizzle-orm';

// Platform admin: download a company's full backup (JSON) or its customers / bookings as CSV.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sa = await currentSuper();
  if (!sa) return new Response('Please log in', { status: 401 });
  const id = Number((await params).id);
  const db = await getDb();
  const [c] = await db.select().from(schema.companies).where(eq(schema.companies.id, id));
  if (!c || (sa.agencyId && c.agencyId !== sa.agencyId)) return new Response('Not found', { status: 404 });
  const what = new URL(req.url).searchParams.get('what');
  await audit(sa, 'Exported company data', id, { what: what ?? 'backup' });
  return exportResponse(id, what);
}
