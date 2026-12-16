import { getDb, schema } from '@/db';
import { runCron } from '@/lib/bookings';
import { json } from '@/lib/api';

// Call every 15 minutes (Vercel Cron, cron-job.org, or a server crontab):
//   curl -H "Authorization: Bearer $CRON_SECRET" https://APP/api/cron
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get('authorization')?.replace('Bearer ', '') ?? new URL(req.url).searchParams.get('secret');
  if (!secret || given !== secret) return json({ error: 'unauthorized' }, { status: 401 });
  const db = await getDb();
  const companies = await db.select().from(schema.companies);
  const results: Record<string, unknown> = {};
  for (const c of companies) {
    try { results[c.key] = await runCron(c); } catch (e) { results[c.key] = { error: (e as Error).message }; }
  }
  return json({ ok: true, results });
}
