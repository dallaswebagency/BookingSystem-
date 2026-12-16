import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { currentUser } from '@/lib/auth';
import { brandedHtml } from '@/lib/notify';

// Logs > Email & SMS log > "See design": shows a sent email the way it looks in the inbox (with today's email design).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await currentUser('admin');
  if (!admin) return new Response('Please log in', { status: 401 });
  const db = await getDb();
  const [m] = await db.select().from(schema.messages).where(and(eq(schema.messages.id, Number((await params).id)), eq(schema.messages.companyId, admin.company.id)));
  if (!m || m.channel !== 'email') return new Response('Not found', { status: 404 });
  return new Response(brandedHtml(admin.company, m.subject ?? '', m.body), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "script-src 'none'" } });
}
