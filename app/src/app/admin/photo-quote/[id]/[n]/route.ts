import { and, eq } from 'drizzle-orm';
import { currentUser } from '@/lib/auth';
import { getDb, schema } from '@/db';

/** A customer's photo from a photo quote, for the office only. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
  const ctx = await currentUser('admin');
  if (!ctx) return new Response('Not found', { status: 404 });
  const { id, n } = await params;
  const db = await getDb();
  const [pq] = await db.select().from(schema.photoQuotes).where(and(eq(schema.photoQuotes.id, Number(id)), eq(schema.photoQuotes.companyId, ctx.company.id)));
  const p = pq?.photos[Number(n)];
  if (!p) return new Response('Not found', { status: 404 });
  return new Response(Buffer.from(p.data, 'base64'), { headers: { 'Content-Type': p.mime, 'Cache-Control': 'private, max-age=86400' } });
}
