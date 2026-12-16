import 'server-only';
import crypto from 'node:crypto';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Company, User } from '@/db/schema';
import { withDefaults } from './settings';
import { notifyAdmins, phoneKey, sendSms } from './notify';
import { fullName } from './auth';
import { logActivity } from './log';

// Two-way texting. Replies to any text the company sends come back through Twilio's webhook and land in the inbox,
// threaded by phone number and matched to the customer or provider. The office answers from the dashboard.

const appUrl = () => (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');

/** Twilio signs each webhook with the account's auth token: HMAC-SHA1 over the URL plus the sorted form fields. */
export function twilioSignatureOk(token: string, url: string, params: Record<string, string>, signature: string) {
  if (!token || !signature) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join('');
  const expected = crypto.createHmac('sha1', token).update(Buffer.from(data, 'utf-8')).digest('base64');
  const a = Buffer.from(expected), b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export const webhookUrl = (company: Company) => `${appUrl()}/api/twilio/${company.key}/inbound`;

export async function personByPhone(companyId: number, phone: string): Promise<User | null> {
  const key = phoneKey(phone);
  if (key.length < 7) return null;
  const db = await getDb();
  const rows = await db.select().from(schema.users).where(and(eq(schema.users.companyId, companyId), sql`right(regexp_replace(${schema.users.phone}, '[^0-9]', '', 'g'), 10) = ${key}`));
  return rows.find((u) => u.role === 'customer') ?? rows.find((u) => u.role === 'provider') ?? rows[0] ?? null;
}

const STOP = /^(stop|stopall|unsubscribe|cancel|end|quit)$/i, START = /^(start|yes|unstop)$/i;

export async function recordInbound(company: Company, from: string, body: string, media: string[] = []) {
  const db = await getDb();
  const person = await personByPhone(company.id, from);
  const text = [body, ...media.map((m) => `[photo] ${m}`)].filter(Boolean).join('\n');
  // Latest booking of the customer, so the thread links to it.
  let bookingId: number | null = null;
  if (person?.role === 'customer') {
    const [b] = await db.select({ id: schema.bookings.id }).from(schema.bookings).where(and(eq(schema.bookings.customerId, person.id), inArray(schema.bookings.status, ['scheduled', 'completed']))).orderBy(desc(schema.bookings.date)).limit(1);
    bookingId = b?.id ?? null;
  }
  await db.insert(schema.messages).values({ companyId: company.id, channel: 'sms', template: 'inbound', to: from, body: text, status: 'sent', direction: 'in', peer: phoneKey(from), userId: person?.id ?? null, bookingId });
  // Carriers handle STOP themselves; we mirror it so the app stops texting too.
  if (person && STOP.test(body.trim())) await db.update(schema.users).set({ profile: { ...person.profile, smsOptIn: false } }).where(eq(schema.users.id, person.id));
  if (person && START.test(body.trim())) await db.update(schema.users).set({ profile: { ...person.profile, smsOptIn: true } }).where(eq(schema.users.id, person.id));
  await notifyAdmins(company, 'admin_sms_received', { company_name: company.config.company.name, from_name: person ? fullName(person) : from, from_phone: from, text, inbox_link: `${appUrl()}/admin/inbox/${phoneKey(from)}` });
}

export async function sendReply(company: Company, peer: string, body: string, actor: User) {
  const db = await getDb();
  const [last] = await db.select().from(schema.messages).where(and(eq(schema.messages.companyId, company.id), eq(schema.messages.peer, peer))).orderBy(desc(schema.messages.createdAt)).limit(1);
  const person = last?.userId ? (await db.select().from(schema.users).where(eq(schema.users.id, last.userId)))[0] : await personByPhone(company.id, peer);
  const to = person?.phone || last?.to || peer;
  if (person?.profile.smsOptIn === false) throw new Error('This person replied STOP. They need to text START before you can text them.');
  const r = await sendSms(company, to, body);
  await db.insert(schema.messages).values({ companyId: company.id, channel: 'sms', template: 'reply', to, body, status: r.status, error: r.error ?? null, direction: 'out', peer, userId: person?.id ?? null, readAt: new Date() });
  await markRead(company.id, peer);
  await logActivity(company.id, actor, 'Sent text', person?.role === 'provider' ? 'provider' : 'customer', person?.id ?? null, { to });
  return r;
}

export async function markRead(companyId: number, peer: string) {
  const db = await getDb();
  await db.update(schema.messages).set({ readAt: new Date() }).where(and(eq(schema.messages.companyId, companyId), eq(schema.messages.peer, peer), eq(schema.messages.direction, 'in'), isNull(schema.messages.readAt)));
}

export async function unreadTexts(companyId: number) {
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(distinct ${schema.messages.peer})` }).from(schema.messages)
    .where(and(eq(schema.messages.companyId, companyId), eq(schema.messages.direction, 'in'), isNull(schema.messages.readAt)));
  return Number(n);
}

/** One row per phone number, newest first. */
export async function threads(companyId: number, filter: 'all' | 'unread' = 'all') {
  const db = await getDb();
  const rows = await db.execute(sql`
    select distinct on (m.peer) m.peer, m.body, m.direction, m.created_at, m.user_id, m.to,
      (select count(*) from messages u where u.company_id = m.company_id and u.peer = m.peer and u.direction = 'in' and u.read_at is null) as unread,
      (select count(*) from messages i where i.company_id = m.company_id and i.peer = m.peer and i.direction = 'in') as inbound
    from messages m where m.company_id = ${companyId} and m.channel = 'sms' and m.peer is not null
    order by m.peer, m.created_at desc`);
  const list = (rows.rows as { peer: string; body: string; direction: string; created_at: string; user_id: number | null; to: string; unread: string; inbound: string }[])
    .map((r) => ({ peer: r.peer, body: r.body, direction: r.direction as 'in' | 'out', at: new Date(r.created_at), userId: r.user_id, to: r.to, unread: Number(r.unread), inbound: Number(r.inbound) }))
    .filter((r) => (filter === 'unread' ? r.unread > 0 : true))
    .sort((a, b) => b.at.getTime() - a.at.getTime());
  const ids = [...new Set(list.map((r) => r.userId).filter((x): x is number => !!x))];
  const people = ids.length ? await db.select().from(schema.users).where(inArray(schema.users.id, ids)) : [];
  return list.map((r) => ({ ...r, person: people.find((p) => p.id === r.userId) ?? null }));
}

export async function thread(companyId: number, peer: string) {
  const db = await getDb();
  return db.select().from(schema.messages).where(and(eq(schema.messages.companyId, companyId), eq(schema.messages.peer, peer), eq(schema.messages.channel, 'sms'))).orderBy(schema.messages.createdAt).limit(500);
}

export function smsReady(company: Company) {
  const s = withDefaults(company.settings).sms;
  return !!(s.twilioSid && s.twilioToken && s.from);
}
