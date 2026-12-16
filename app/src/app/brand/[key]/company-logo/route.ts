import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';

// The logo a company uploaded in Settings > General. Public on purpose: the booking form on their own website,
// the customer portal and email programs all load it without logging in.
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const db = await getDb();
  const [row] = await db.select().from(schema.appKeys).where(eq(schema.appKeys.key, `company-logo:${key}`));
  if (!row?.value?.data) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(Buffer.from(row.value.data, 'base64')), {
    headers: { 'Content-Type': row.value.mime || 'image/png', 'Cache-Control': 'public, max-age=86400' },
  });
}
