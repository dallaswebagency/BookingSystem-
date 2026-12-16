import 'server-only';
import { and, eq, gte, inArray, lte } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Booking, Company, User } from '@/db/schema';
import { companyNow, monthSlots, daySlots, type DaySlots } from '@engine/availability.ts';
import { normalizePostal } from '@engine/pricing.ts';
import { withDefaults } from './settings';
import { toMin, weekdayOf } from './format';
import { busyClash, refreshBusySoon } from './gcal';

const ACTIVE = ['scheduled', 'pending_payment'] as const;

export async function activeBookings(companyId: number, from: string, to: string) {
  const db = await getDb();
  return db.select().from(schema.bookings).where(and(
    eq(schema.bookings.companyId, companyId), gte(schema.bookings.date, from), lte(schema.bookings.date, to),
    inArray(schema.bookings.status, [...ACTIVE]),
  ));
}

/** Active providers, with their Google Calendar busy times attached (when they've connected a calendar). */
export async function providersOf(companyId: number) {
  const db = await getDb();
  const [people, links] = await Promise.all([
    db.select().from(schema.users).where(and(eq(schema.users.companyId, companyId), eq(schema.users.role, 'provider'), eq(schema.users.active, true))),
    db.select({ userId: schema.calendarLinks.userId, busy: schema.calendarLinks.busy }).from(schema.calendarLinks).where(and(eq(schema.calendarLinks.companyId, companyId), eq(schema.calendarLinks.kind, 'provider'))),
  ]);
  return people.map((p) => {
    const l = links.find((x) => x.userId === p.id);
    return l?.busy.length ? { ...p, profile: { ...p.profile, calendarBusy: l.busy } } : p;
  });
}

export interface JobShape { date: string; windowId: string; serviceId?: string; postalCode?: string; frequencyId?: string; excludeBookingId?: number; locationId?: number | null }

/** Why a provider can't take a job, or null when they can. */
export function providerBlocker(company: Company, p: User, job: JobShape, bookings: Booking[]): string | null {
  const prof = p.profile ?? {};
  const w = company.config.schedule.windows.find((x) => x.id === job.windowId);
  if (!w) return 'Unknown time';
  if (prof.daysOff?.some((d) => d.date === job.date)) return 'Day off';
  if (job.locationId && p.locationId && p.locationId !== job.locationId) return 'Works at another location';
  const hours = prof.hours?.[String(weekdayOf(job.date))];
  if (prof.hours && !hours) return 'Not working that day';
  if (hours && (toMin(w.start) < toMin(hours.start) || toMin(w.start) >= toMin(hours.end))) return 'Outside working hours';
  if (job.serviceId && prof.serviceIds?.length && !prof.serviceIds.includes(job.serviceId)) return "Doesn't do this service";
  if (job.frequencyId && prof.frequencyIds?.length && !prof.frequencyIds.includes(job.frequencyId)) return "Doesn't do this frequency";
  if (job.postalCode && prof.areaPrefixes?.length) {
    const pc = normalizePostal(job.postalCode);
    if (!prof.areaPrefixes.some((a) => pc.startsWith(normalizePostal(a)))) return "Doesn't cover this area";
  }
  if (bookings.some((b) => b.providerId === p.id && b.date === job.date && b.windowId === job.windowId && b.id !== job.excludeBookingId)) return 'Already booked then';
  if (busyClash(company, prof.calendarBusy, job.date, w.start, w.end)) return 'Busy in Google Calendar';
  return null;
}

export async function providerOptions(company: Company, job: JobShape) {
  await refreshBusySoon(company);
  const [providers, bookings] = await Promise.all([providersOf(company.id), activeBookings(company.id, job.date, job.date)]);
  return providers
    .map((p) => ({ provider: p, blocker: providerBlocker(company, p, job, bookings), jobsThatDay: bookings.filter((b) => b.providerId === p.id).length }))
    .sort((a, b) => (a.blocker ? 1 : 0) - (b.blocker ? 1 : 0) || (b.provider.profile.priority ?? 0) - (a.provider.profile.priority ?? 0) || a.jobsThatDay - b.jobsThatDay);
}

/** Pick the best free provider: highest priority, then the lightest day. */
export async function pickProvider(company: Company, job: JobShape): Promise<User | null> {
  const opts = await providerOptions(company, job);
  return opts.find((o) => !o.blocker)?.provider ?? null;
}

/**
 * Spots for a month, for the booking form. Each arrival window takes `crews` jobs a day.
 * With "spots from providers" on, a window also needs a free provider, so capacity is the smaller of the two.
 */
export async function monthAvailability(company: Company, yearMonth: string, opts: { admin?: boolean } = {}) {
  const settings = withDefaults(company.settings);
  const config = structuredClone(company.config);
  if (opts.admin) { config.schedule.leadHours = 0; config.schedule.maxDaysAhead = 730; }
  else if (!settings.scheduling.sameDay) config.schedule.leadHours = Math.max(config.schedule.leadHours, 0);
  const now = companyNow(config.company.timezone);
  const from = `${yearMonth}-01`, to = `${yearMonth}-31`;
  const bookings = await activeBookings(company.id, from, to);
  const counts: Record<string, number> = {};
  for (const b of bookings) counts[`${b.date}|${b.windowId}`] = (counts[`${b.date}|${b.windowId}`] ?? 0) + 1;

  if (settings.scheduling.spotsFromProviders) {
    await refreshBusySoon(company);
    const providers = await providersOf(company.id);
    const [y, m] = yearMonth.split('-').map(Number);
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    for (let d = 1; d <= days; d++) {
      const date = `${yearMonth}-${String(d).padStart(2, '0')}`;
      for (const w of config.schedule.windows) {
        const key = `${date}|${w.id}`;
        const free = providers.filter((p) => !providerBlocker(company, p, { date, windowId: w.id }, bookings)).length;
        const capacity = Math.min(config.schedule.crews - (counts[key] ?? 0), free);
        counts[key] = config.schedule.crews - Math.max(0, capacity);
      }
    }
  }
  return { now, days: monthSlots(config, yearMonth, now, counts) as DaySlots[], counts, config };
}

export async function isBookable(company: Company, date: string, windowId: string, opts: { admin?: boolean } = {}) {
  const { days } = await monthAvailability(company, date.slice(0, 7), opts);
  return !!days.find((d) => d.date === date)?.windows.find((w) => w.id === windowId)?.available;
}

export { companyNow, daySlots };
