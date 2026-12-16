import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { createCompany, companyByKey } from '@/lib/company';
import { createBooking, completeBooking } from '@/lib/bookings';
import { hashPassword } from '@/lib/auth';
import { companyNow } from '@engine/availability.ts';
import { addDays, weekdayOf } from '@/lib/format';
import { createLead } from '@/lib/leads';
import { json } from '@/lib/api';
import type { WeeklyHours } from '@/db/schema';

// Demo data for trying the app: GET /api/dev/seed?secret=CRON_SECRET
// Creates "Sparkle Demo Cleaning" (owner demo@cleanbook.test / demo12345) with providers, customers and bookings.
export async function GET(req: Request) {
  const url = new URL(req.url);
  if (process.env.NODE_ENV === 'production' && url.searchParams.get('secret') !== process.env.CRON_SECRET) return json({ error: 'unauthorized' }, { status: 401 });
  if (await companyByKey('sparkle-demo-cleaning')) return json({ ok: true, message: 'Already seeded. Log in as demo@cleanbook.test / demo12345' });
  const { company } = await createCompany({ companyName: 'Sparkle Demo Cleaning', firstName: 'Dana', lastName: 'Owner', email: 'demo@cleanbook.test', password: 'demo12345', phone: '(403) 555-0100' });
  const db = await getDb();
  const pw = await hashPassword('demo12345');
  // Two branches: Calgary at list price, Airdrie & Cochrane 5% higher.
  const [yyc] = await db.insert(schema.locations).values({ companyId: company.id, name: 'Calgary', phone: '(403) 555-0100', postalPrefixes: ['T2', 'T3'], priceAdjustBps: 0 }).returning();
  const [north] = await db.insert(schema.locations).values({ companyId: company.id, name: 'Airdrie & Cochrane', phone: '(403) 555-0199', postalPrefixes: ['T4A', 'T4B', 'T4C'], priceAdjustBps: 500 }).returning();
  const settings0 = (await db.select().from(schema.companies).where(eq(schema.companies.id, company.id)))[0].settings;
  await db.update(schema.companies).set({ settings: { ...settings0, memberships: { enabled: true, plans: [
    { id: 'essential', name: 'Essential', monthly: 19, discountPct: 10, perks: '10% off every clean\nPriority booking' },
    { id: 'premium', name: 'Premium', monthly: 39, discountPct: 20, perks: '20% off every clean\nPriority booking\nFree fridge clean each quarter' },
  ] }, general: { ...(settings0.general ?? {}), googleReviewUrl: 'https://g.page/r/sparkle-demo/review' } } as never }).where(eq(schema.companies.id, company.id));
  Object.assign(company, (await db.select().from(schema.companies).where(eq(schema.companies.id, company.id)))[0]);
  const hours = (days: number[]): WeeklyHours => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), days.includes(d) ? { start: '08:00', end: '18:00' } : null]));
  const pros = [
    ['Maria', 'Lopez', '#0f766e', [1, 2, 3, 4, 5], 3], ['James', 'Chen', '#7c3aed', [1, 2, 3, 4, 5, 6], 2],
    ['Aisha', 'Khan', '#ea580c', [2, 3, 4, 5, 6], 1], ['Tom', 'Walsh', '#2563eb', [1, 3, 5], 0],
  ] as const;
  const providerIds: number[] = [];
  for (const [fn, ln, color, days, priority] of pros) {
    const [p] = await db.insert(schema.users).values({ companyId: company.id, role: 'provider', email: `${fn.toLowerCase()}@cleanbook.test`, passwordHash: pw, firstName: fn, lastName: ln, phone: '(403) 555-01' + (10 + providerIds.length),
      profile: { color, priority, hours: hours([...days]), payType: 'percent', payRate: 50, category: 'contractor', canGrabUnassigned: true } }).returning();
    providerIds.push(p.id);
  }
  await db.update(schema.users).set({ locationId: north.id }).where(eq(schema.users.id, providerIds[3]));
  void yyc;
  const people = [['Olivia', 'Brown'], ['Liam', 'Wilson'], ['Emma', 'Taylor'], ['Noah', 'Martin'], ['Ava', 'Thompson'], ['Lucas', 'White'], ['Mia', 'Harris'], ['Ethan', 'Clark'], ['Sophia', 'Lewis'], ['Mason', 'Young'], ['Isla', 'King'], ['Leo', 'Scott']];
  const areas = company.config.serviceAreas;
  const now = companyNow(company.config.company.timezone);
  const svc = company.config.services;
  let made = 0;
  for (let i = 0; i < people.length; i++) {
    const [fn, ln] = people[i];
    const area = areas[i % areas.length];
    const service = svc[i % Math.min(svc.length, 2)];
    const freq = service.frequencies[i % service.frequencies.length];
    let date = addDays(now.date, 2 + (i % 12));
    while (!company.config.schedule.workingDays.includes(weekdayOf(date)) || company.config.schedule.blockedDates.includes(date)) date = addDays(date, 1);
    const selection = { postalCode: (area.prefix + 'A1A1B1'.slice(area.prefix.length)).replace(/(...)(...)/, '$1 $2'), serviceId: service.id, bedrooms: 1 + (i % 4), bathrooms: 1 + (i % 3), sqftBandId: company.config.home.sqftBands[i % company.config.home.sqftBands.length].id, homeTypeId: company.config.home.homeTypes[0].id, frequencyId: freq, extras: i % 3 === 0 ? [{ id: company.config.extras[0].id, qty: 1 }] : [], modifiers: [] };
    try {
      const { booking } = await createBooking(company, {
        customer: { firstName: fn, lastName: ln, email: `${fn.toLowerCase()}.${ln.toLowerCase()}@example.com`, phone: `(403) 555-02${10 + i}`, address: { line1: `${100 + i * 7} ${['Maple', 'Oak', 'Cedar', 'Birch'][i % 4]} St`, city: area.label, postalCode: selection.postalCode } },
        selection, date, windowId: company.config.schedule.windows[i % company.config.schedule.windows.length].id, provider: i % 4 === 3 ? 'none' : providerIds[i % providerIds.length],
        paymentMethod: i % 3 === 0 ? 'cash' : 'card', source: { channel: i % 2 ? 'form' : 'admin' }, flags: { noCustomerEmails: true, noProviderEmails: true },
      }, null, { adminOverride: true });
      made++;
      // A past, completed visit for most customers so history, charges and reviews have something in them.
      if (i % 4 !== 1) {
        const pastDate = addDays(now.date, -3 - i);
        const [past] = await db.insert(schema.bookings).values({ ...booking, id: undefined, reference: `${booking.reference.slice(0, 4)}P${i}${Date.now().toString(36).slice(-3).toUpperCase()}`, seriesId: null, date: pastDate, status: 'scheduled', idempotencyKey: null, createdAt: new Date(Date.now() - 86400_000 * (10 + i)), source: { channel: 'admin' } } as never).returning();
        await completeBooking(company, past.id, null);
        if (i % 2 === 0) await db.insert(schema.reviews).values({ companyId: company.id, bookingId: past.id, customerId: past.customerId, providerId: past.providerId, rating: i === 6 ? 2 : 5 - (i % 2), comment: i === 6 ? 'Missed the bathroom mirrors and arrived late.' : 'Great job, the kitchen looks brand new!' });
      }
    } catch (e) { console.error('seed booking', i, (e as Error).message); }
  }
  await db.insert(schema.coupons).values([
    { companyId: company.id, code: 'WELCOME20', type: 'percent', amount: 2000, newCustomersOnly: true },
    { companyId: company.id, code: 'SPRING25', type: 'flat', amount: 2500, maxUses: 100 },
  ]);
  // A member, a lapsed customer and a couple of text conversations.
  const [olivia] = await db.select().from(schema.users).where(eq(schema.users.email, 'olivia.brown@example.com'));
  if (olivia) await (await import('@/lib/memberships')).joinMembership(company, olivia, 'premium', { billing: 'manual', actor: null }).catch(() => undefined);
  const [grace] = await db.insert(schema.users).values({ companyId: company.id, role: 'customer', email: 'grace.hall@example.com', firstName: 'Grace', lastName: 'Hall', phone: '(403) 555-0240', address: { line1: '42 Elm St', city: 'Calgary', postalCode: 'T2A 1B1' }, profile: { smsOptIn: true, emailOptIn: true } }).returning();
  const tmpl = (await db.select().from(schema.bookings).where(eq(schema.bookings.companyId, company.id)).limit(1))[0];
  if (tmpl) {
    const [old] = await db.insert(schema.bookings).values({ ...tmpl, id: undefined, customerId: grace.id, providerId: providerIds[0], seriesId: null, reference: `SPA-OLD${Date.now().toString(36).slice(-3).toUpperCase()}`, date: addDays(now.date, -75), status: 'scheduled', idempotencyKey: null, flags: { noCustomerEmails: true }, source: { channel: 'admin' } } as never).returning();
    await completeBooking(company, old.id, null);
  }
  const ava = (await db.select().from(schema.users).where(eq(schema.users.email, 'ava.thompson@example.com')))[0];
  if (ava) await db.insert(schema.messages).values([
    { companyId: company.id, channel: 'sms', template: 'customer_reminder', to: ava.phone, body: 'Reminder from Sparkle Demo Cleaning: we arrive tomorrow, 9:00 AM to 11:00 AM.', status: 'logged', direction: 'out', peer: ava.phone.replace(/\D/g, '').slice(-10), userId: ava.id, createdAt: new Date(Date.now() - 3 * 3600_000) },
    { companyId: company.id, channel: 'sms', template: 'inbound', to: ava.phone, body: 'Hi! Can the cleaner also do the inside of the fridge this time? And the gate code is 4412.', status: 'sent', direction: 'in', peer: ava.phone.replace(/\D/g, '').slice(-10), userId: ava.id, createdAt: new Date(Date.now() - 2 * 3600_000) },
  ]);
  await createLead(company, { kind: 'abandoned', firstName: 'Harper', lastName: 'Reid', email: 'harper.reid@example.com', phone: '(403) 555-0301', data: { step: 'Date and time', quoteCents: 18900 } }, null);
  await createLead(company, { kind: 'contact', firstName: 'Owen', lastName: 'Price', email: 'owen@example.com', phone: '(403) 555-0302', note: 'Asked for a move-out quote, 3 bed townhouse.' }, null);
  const fresh = (await db.select().from(schema.companies).where(eq(schema.companies.id, company.id)))[0];
  return json({ ok: true, company: fresh.key, bookings: made, login: 'demo@cleanbook.test / demo12345', providers: 'maria@cleanbook.test / demo12345' });
}
