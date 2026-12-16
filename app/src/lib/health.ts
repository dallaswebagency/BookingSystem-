import 'server-only';
import { eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { companyRows, superAppUrl, type CompanyRow } from './super';
import { sendSystemEmail } from './notify';

// Usage health: which companies are going quiet, so the platform team can call them before they cancel.

export interface Risk { row: CompanyRow; reasons: string[]; score: number }

const days = (d: Date | null | undefined) => (d ? Math.floor((Date.now() - d.getTime()) / 86400_000) : null);

export async function healthList(agencyId?: number | null): Promise<Risk[]> {
  const db = await getDb();
  const rows = (await companyRows()).filter((r) => r.status === 'active' && (!agencyId || r.agencyId === agencyId));
  const extra = new Map((await db.select({ id: schema.companies.id, lastActiveAt: schema.companies.lastActiveAt, billingStatus: schema.companies.billingStatus, trialEndsAt: schema.companies.trialEndsAt }).from(schema.companies)).map((c) => [c.id, c]));
  const out: Risk[] = [];
  for (const r of rows) {
    const x = extra.get(r.id);
    const reasons: string[] = [];
    let score = 0;
    const sinceBooking = days(r.lastBooking), sinceLogin = days(x?.lastActiveAt), age = days(r.createdAt) ?? 0;
    if (r.bookings === 0 && age >= 3) { reasons.push(`No bookings yet (joined ${age} days ago)`); score += 3; }
    else if (sinceBooking !== null && sinceBooking >= 14) { reasons.push(`No new booking in ${sinceBooking} days`); score += 2; }
    if (sinceLogin === null ? age >= 3 : sinceLogin >= 14) { reasons.push(sinceLogin === null ? 'Never logged in after sign-up' : `No login in ${sinceLogin} days`); score += 2; }
    if (r.providers === 0 && age >= 3) { reasons.push('No cleaners added'); score += 1; }
    if (x?.billingStatus === 'past_due') { reasons.push('Payment failed'); score += 3; }
    if (x?.billingStatus === 'trialing' && x.trialEndsAt && x.trialEndsAt.getTime() - Date.now() < 4 * 86400_000) { reasons.push('Trial ends within 4 days'); score += 1; }
    if (reasons.length) out.push({ row: r, reasons, score });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Mondays: email every platform admin the companies to call this week (once per week). */
export async function runHealthAlert(force = false) {
  const now = new Date();
  if (!force && now.getUTCDay() !== 1) return { sent: 0 };
  const db = await getDb();
  const week = `${now.getUTCFullYear()}-${Math.floor((now.getTime() - Date.UTC(now.getUTCFullYear(), 0, 1)) / (7 * 86400_000))}`;
  const [last] = await db.select().from(schema.appKeys).where(eq(schema.appKeys.key, 'health-alert'));
  if (!force && last?.value?.week === week) return { sent: 0 };
  const risks = await healthList();
  const admins = await db.select().from(schema.superAdmins).where(isNull(schema.superAdmins.agencyId));
  const body = risks.length
    ? `These ${risks.length} companies are going quiet. A quick call this week can save them:\n\n${risks.slice(0, 25).map((r) => `${r.row.name} (${r.row.ownerEmail ?? 'no owner'}): ${r.reasons.join(', ')}`).join('\n')}\n\nSee them all: ${superAppUrl()}/super/health`
    : 'Every company was active this week. Nothing to follow up on.';
  let sent = 0;
  for (const a of admins.filter((x) => x.active)) { await sendSystemEmail(a.email, `Weekly health: ${risks.length} compan${risks.length === 1 ? 'y' : 'ies'} to call`, body); sent++; }
  const value = { week };
  await db.insert(schema.appKeys).values({ key: 'health-alert', value }).onConflictDoUpdate({ target: schema.appKeys.key, set: { value } });
  return { sent, risks: risks.length };
}
