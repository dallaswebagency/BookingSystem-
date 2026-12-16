import 'server-only';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';

// Everything a company owns, as one JSON backup, or customers and bookings as CSV for a spreadsheet.
// Passwords, sign-in tokens and payment keys are never included.

const SECRET = /hash|token|secret|key$/i;
const clean = <T extends Record<string, unknown>>(rows: T[]) => rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !SECRET.test(k))));

export async function exportCompany(companyId: number) {
  const db = await getDb();
  const s = schema;
  const by = <T extends { companyId: unknown }>(t: T) => eq((t as unknown as { companyId: typeof s.users.companyId }).companyId, companyId);
  const [company] = await db.select().from(s.companies).where(eq(s.companies.id, companyId));
  const settings = { ...company.settings, payment: { ...company.settings.payment, stripeSecretKey: undefined }, sms: { ...company.settings.sms, twilioToken: undefined } };
  const tables = {
    users: await db.select().from(s.users).where(by(s.users)),
    bookings: await db.select().from(s.bookings).where(by(s.bookings)),
    charges: await db.select().from(s.charges).where(by(s.charges)),
    invoices: await db.select().from(s.invoices).where(by(s.invoices)),
    leads: await db.select().from(s.leads).where(by(s.leads)),
    reviews: await db.select().from(s.reviews).where(by(s.reviews)),
    coupons: await db.select().from(s.coupons).where(by(s.coupons)),
    giftCards: await db.select().from(s.giftCards).where(by(s.giftCards)),
    locations: await db.select().from(s.locations).where(by(s.locations)),
    memberships: await db.select().from(s.memberships).where(by(s.memberships)),
    messages: await db.select().from(s.messages).where(by(s.messages)),
    activity: await db.select().from(s.activityLogs).where(by(s.activityLogs)),
  };
  return {
    exportedAt: new Date().toISOString(),
    users: [] as Record<string, unknown>[], bookings: [] as Record<string, unknown>[],
    company: { id: company.id, key: company.key, name: company.name, createdAt: company.createdAt, plan: company.plan, billingStatus: company.billingStatus, config: company.config, settings },
    ...Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, clean(v as Record<string, unknown>[])])),
  };
}

const cell = (v: unknown) => { const t = v == null ? '' : v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export const toCsv = (rows: Record<string, unknown>[], cols: string[]) => [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n');

export async function exportResponse(companyId: number, what: string | null) {
  const data = await exportCompany(companyId);
  const stamp = new Date().toISOString().slice(0, 10);
  const name = `${data.company.key}-${stamp}`;
  if (what === 'customers') {
    const rows = (data.users as Record<string, unknown>[]).filter((u) => u.role === 'customer').map((u) => ({ ...u, address: u.address ? Object.values(u.address as object).filter(Boolean).join(', ') : '' }));
    return new Response(toCsv(rows, ['id', 'firstName', 'lastName', 'email', 'phone', 'address', 'createdAt']), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}-customers.csv"` } });
  }
  if (what === 'bookings') {
    const rows = (data.bookings as Record<string, unknown>[]).map((b) => ({ ...b, total: Number(b.totalCents) / 100 }));
    return new Response(toCsv(rows, ['reference', 'date', 'status', 'paymentStatus', 'customerId', 'providerId', 'total', 'createdAt']), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}-bookings.csv"` } });
  }
  return new Response(JSON.stringify(data, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}-backup.json"` } });
}
