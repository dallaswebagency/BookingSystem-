import 'server-only';
import { and, desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Company } from '@/db/schema';

/** Announcements this company should see right now. Audience: all, trial, plan:<id> or agency:<id>. */
export async function announcementsFor(company: Company) {
  const db = await getDb();
  const rows = await db.select().from(schema.announcements).where(eq(schema.announcements.active, true)).orderBy(desc(schema.announcements.createdAt)).limit(20);
  const now = Date.now();
  return rows.filter((a) => (!a.endsAt || a.endsAt.getTime() > now) && (!a.agencyId || a.agencyId === company.agencyId) && matches(a.audience, company)).slice(0, 3);
}

export function matches(aud: string, c: Pick<Company, 'billingStatus' | 'plan' | 'agencyId'>) {
  if (aud === 'all') return true;
  if (aud === 'trial') return c.billingStatus === 'trialing';
  if (aud === 'paying') return c.billingStatus === 'active';
  if (aud.startsWith('plan:')) return c.billingStatus === 'active' && c.plan === aud.slice(5);
  if (aud.startsWith('agency:')) return c.agencyId === Number(aud.slice(7));
  return false;
}

export async function openTicketsForCompany(companyId: number) {
  const db = await getDb();
  return db.select().from(schema.supportTickets).where(and(eq(schema.supportTickets.companyId, companyId), eq(schema.supportTickets.unreadByCompany, true)));
}
