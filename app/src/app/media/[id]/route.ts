import fs from 'node:fs/promises';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { currentUser } from '@/lib/auth';

// Job photos: visible to the company's admins, the provider on the job, and the customer.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const db = await getDb();
  const [m] = await db.select().from(schema.jobMedia).where(eq(schema.jobMedia.id, Number((await params).id)));
  if (!m) return new Response('Not found', { status: 404 });
  const [b] = await db.select().from(schema.bookings).where(eq(schema.bookings.id, m.bookingId));
  const [admin, pro, portal] = await Promise.all([currentUser('admin'), currentUser('pro'), currentUser('portal')]);
  const ok = (admin && admin.company.id === m.companyId) || (pro && pro.user.id === b?.providerId) || (portal && portal.user.id === b?.customerId);
  if (!ok) return new Response('Not allowed', { status: 403 });
  if (m.data) return new Response(new Uint8Array(Buffer.from(m.data, 'base64')), { headers: { 'Content-Type': m.mime, 'Cache-Control': 'private, max-age=3600' } });
  const file = path.join(process.cwd(), 'data', 'uploads', m.file);
  if (!file.startsWith(path.join(process.cwd(), 'data', 'uploads'))) return new Response('Bad path', { status: 400 });
  const data = await fs.readFile(file).catch(() => null);
  if (!data) return new Response('Missing', { status: 404 });
  return new Response(new Uint8Array(data), { headers: { 'Content-Type': m.mime, 'Cache-Control': 'private, max-age=3600' } });
}
