import 'server-only';
import { and, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Company } from '@/db/schema';
import { withDefaults } from './settings';
import { notify } from './notify';
import { leadFromCustomer } from './leads';
import { findCoupon } from './discounts';
import { moneyFor } from './format';
import { companyNow } from '@engine/availability.ts';

// Win-back: customers whose last clean was N days ago and who have nothing booked get a friendly nudge,
// then an offer. Each message goes once per gap; booking again starts the clock over.

const appUrl = () => (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
const fill = (t: string, v: Record<string, string>) => t.replace(/\{\{(\w+)\}\}/g, (_, k) => v[k] ?? '');

export async function lapsedCustomers(company: Company) {
  const db = await getDb();
  const rows = await db.execute(sql`
    select u.id, max(b.date) as last_job
    from users u join bookings b on b.customer_id = u.id and b.status = 'completed'
    where u.company_id = ${company.id} and u.role = 'customer' and u.active and not u.blocked
      and not exists (select 1 from bookings f where f.customer_id = u.id and f.status in ('scheduled','pending_payment','draft'))
    group by u.id`);
  return rows.rows as { id: number; last_job: string }[];
}

export async function runWinBack(company: Company) {
  const s = withDefaults(company.settings).winback;
  if (!s.enabled || !s.firstDays) return 0;
  const db = await getDb();
  const today = companyNow(company.config.company.timezone).date;
  const coupon = s.coupon ? await findCoupon(company.id, s.coupon) : null;
  const offer = coupon ? (coupon.type === 'percent' ? `${coupon.amount / 100}% off` : `${moneyFor(company.config)(coupon.amount)} off`) : 'a special offer on';
  let sent = 0;
  for (const r of await lapsedCustomers(company)) {
    const days = Math.round((Date.parse(today) - Date.parse(String(r.last_job))) / 86400_000);
    const step = s.secondDays && s.secondMessage && days >= s.secondDays ? s.secondDays : days >= s.firstDays ? s.firstDays : 0;
    if (!step) continue;
    const [u] = await db.select().from(schema.users).where(and(eq(schema.users.id, r.id), eq(schema.users.companyId, company.id)));
    if (!u || u.profile.emailOptIn === false || u.profile.tags?.includes('no-marketing')) continue;
    const wb = u.profile.winback?.lastJob === String(r.last_job) ? u.profile.winback : { lastJob: String(r.last_job), sent: [] };
    if (wb.sent.includes(step)) continue;
    // A customer found late (already past both marks) gets only the later message.
    const message = fill(step === s.firstDays ? s.firstMessage : s.secondMessage, {
      first_name: u.firstName || 'there', company_name: company.config.company.name, coupon: coupon?.code ?? '', offer,
      book_link: `${appUrl()}/book/${company.key}${coupon && step !== s.firstDays ? `?coupon=${encodeURIComponent(coupon.code)}` : ''}`,
    });
    await notify(company, 'customer_win_back', { email: u.email, phone: s.sms ? u.phone : undefined, smsOptIn: u.profile.smsOptIn, userId: u.id }, { message, company_name: company.config.company.name });
    await db.update(schema.users).set({ profile: { ...u.profile, winback: { lastJob: wb.lastJob, sent: [...wb.sent, step] } } }).where(eq(schema.users.id, u.id));
    await leadFromCustomer(company, u, 'lapsed', { note: `No clean for ${days} days (last ${r.last_job}). Win-back message ${step === s.firstDays ? '1' : '2'} sent.` });
    sent++;
  }
  return sent;
}

export async function winBackStats(companyId: number) {
  const db = await getDb();
  const [r] = await db.select({
    sent: sql<number>`count(*) filter (where ${schema.messages.template} = 'customer_win_back' and ${schema.messages.channel} = 'email')`,
  }).from(schema.messages).where(eq(schema.messages.companyId, companyId));
  const [w] = await db.select({ won: sql<number>`count(*) filter (where ${schema.leads.status} = 'won')`, open: sql<number>`count(*) filter (where ${schema.leads.status} = 'open')` })
    .from(schema.leads).where(and(eq(schema.leads.companyId, companyId), eq(schema.leads.kind, 'lapsed')));
  return { sent: Number(r.sent), won: Number(w.won), open: Number(w.open) };
}
