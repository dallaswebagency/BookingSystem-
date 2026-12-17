import { and, desc, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';

// Server errors are grouped by message and page, counted, and the platform team gets an email
// the first time a new one shows up (at most 5 emails an hour, so a bad deploy can't flood the inbox).

export async function recordError(message: string, path: string, digest?: string) {
  const msg = message.slice(0, 500) || 'Unknown error';
  const p = path.split('?')[0].slice(0, 300);
  const db = await getDb();
  const [row] = await db.insert(schema.errorLog).values({ message: msg, path: p, digest: digest ?? null })
    .onConflictDoUpdate({ target: [schema.errorLog.message, schema.errorLog.path], set: { count: sql`${schema.errorLog.count} + 1`, lastAt: new Date(), digest: digest ?? null } })
    .returning();
  if (!row || row.count !== 1) return;
  const hour = new Date().toISOString().slice(0, 13);
  const [k] = await db.select().from(schema.appKeys).where(eq(schema.appKeys.key, 'error-alert'));
  const n = k?.value?.hour === hour ? Number(k.value.n) || 0 : 0;
  if (n >= 5) return;
  await db.insert(schema.appKeys).values({ key: 'error-alert', value: { hour, n: String(n + 1) } }).onConflictDoUpdate({ target: schema.appKeys.key, set: { value: { hour, n: String(n + 1) } } });
  const { sendSystemEmail } = await import('./notify');
  const { superAppUrl } = await import('./super');
  const admins = await db.select().from(schema.superAdmins).where(and(sql`${schema.superAdmins.agencyId} is null`, eq(schema.superAdmins.active, true)));
  for (const a of admins) await sendSystemEmail(a.email, `New server error on ${p || 'the app'}`, `A new error just happened for the first time.\n\nPage: ${p}\nError: ${msg}${digest ? `\nReference: ${digest}` : ''}\n\nSee all recent errors: ${superAppUrl()}/super/health`);
}

export async function recentErrors(limit = 20) {
  const db = await getDb();
  return db.select().from(schema.errorLog).orderBy(desc(schema.errorLog.lastAt)).limit(limit);
}
export async function clearErrors() {
  const db = await getDb();
  await db.delete(schema.errorLog);
}
