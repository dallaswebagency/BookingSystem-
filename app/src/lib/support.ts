import 'server-only';
import { asc, desc, eq, isNull, or } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Company, SuperAdmin, User } from '@/db/schema';
import { fullName } from './auth';
import { sendSystemEmail } from './notify';
import { brandForCompany } from './brand';
import { superAppUrl } from './super';

// Help inside the dashboard: a company writes to the platform team, the team answers from the super admin.

export async function createTicket(company: Company, user: User, subject: string, body: string) {
  const db = await getDb();
  const [t] = await db.insert(schema.supportTickets).values({ companyId: company.id, userId: user.id, subject: subject.slice(0, 160), unreadBySupport: true }).returning();
  await db.insert(schema.supportMessages).values({ ticketId: t.id, authorName: `${fullName(user)} (${company.name})`, body });
  // Tell the platform team (and the reselling agency's admins, if any).
  const admins = await db.select().from(schema.superAdmins).where(or(isNull(schema.superAdmins.agencyId), eq(schema.superAdmins.agencyId, company.agencyId ?? -1)));
  for (const a of admins.filter((x) => x.active)) await sendSystemEmail(a.email, `Support: ${subject} (${company.name})`, `${fullName(user)} at ${company.name} wrote:\n\n${body}\n\nReply: ${superAppUrl()}/super/support/${t.id}`);
  return t;
}

export async function companyReply(company: Company, user: User, ticketId: number, body: string) {
  const db = await getDb();
  const [t] = await db.select().from(schema.supportTickets).where(eq(schema.supportTickets.id, ticketId));
  if (!t || t.companyId !== company.id) throw new Error('Not found');
  await db.insert(schema.supportMessages).values({ ticketId, authorName: `${fullName(user)} (${company.name})`, body });
  await db.update(schema.supportTickets).set({ status: 'open', unreadBySupport: true, updatedAt: new Date() }).where(eq(schema.supportTickets.id, ticketId));
}

export async function supportReply(sa: SuperAdmin, ticketId: number, body: string, close: boolean) {
  const db = await getDb();
  const [t] = await db.select().from(schema.supportTickets).where(eq(schema.supportTickets.id, ticketId));
  if (!t) throw new Error('Not found');
  const [c] = await db.select().from(schema.companies).where(eq(schema.companies.id, t.companyId));
  const b = await brandForCompany(c);
  if (body.trim()) await db.insert(schema.supportMessages).values({ ticketId, fromSupport: true, authorName: `${sa.name || 'Support'} (${b.name})`, body });
  await db.update(schema.supportTickets).set({ status: close ? 'closed' : 'open', unreadBySupport: false, unreadByCompany: !!body.trim(), updatedAt: new Date() }).where(eq(schema.supportTickets.id, ticketId));
  if (body.trim() && t.userId) {
    const [u] = await db.select().from(schema.users).where(eq(schema.users.id, t.userId));
    if (u) await sendSystemEmail(u.email, `Re: ${t.subject}`, `Hi ${u.firstName || 'there'},\n\n${body}\n\nSee the conversation: ${superAppUrl()}/admin/help/${t.id}`, { companyId: c.id, brandName: b.name, brandColor: b.color, logoUrl: b.logoUrl, template: 'support_reply' });
  }
}

export async function ticketWithMessages(ticketId: number) {
  const db = await getDb();
  const [t] = await db.select().from(schema.supportTickets).where(eq(schema.supportTickets.id, ticketId));
  if (!t) return null;
  const messages = await db.select().from(schema.supportMessages).where(eq(schema.supportMessages.ticketId, ticketId)).orderBy(asc(schema.supportMessages.createdAt));
  return { t, messages };
}

export async function ticketsForCompany(companyId: number) {
  const db = await getDb();
  return db.select().from(schema.supportTickets).where(eq(schema.supportTickets.companyId, companyId)).orderBy(desc(schema.supportTickets.updatedAt));
}
