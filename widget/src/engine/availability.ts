import type { CompanyConfig } from './types.ts';

// Arrival-window scheduling: each window can take `crews` bookings per day.
// Dates are plain 'YYYY-MM-DD' strings in the company's own time zone, so no
// browser or server time zone can shift a booking to the wrong day.

export interface WindowSlot { id: string; start: string; end: string; spotsLeft: number; available: boolean }
export interface DaySlots { date: string; available: boolean; reason?: 'past' | 'closed' | 'blocked' | 'too_far' | 'full' | 'lead_time'; windows: WindowSlot[] }
export interface LocalNow { date: string; minutes: number } // wall-clock now in the company's zone

const dayNumber = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd) / 86400000; };
const weekday = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)).getUTCDay(); };
const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const pad = (n: number) => String(n).padStart(2, '0');

export function companyNow(timezone: string, at: Date = new Date()): LocalNow {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(at).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** bookedCounts keys look like '2026-12-14|w08' */
export function daySlots(config: CompanyConfig, date: string, now: LocalNow, bookedCounts: Record<string, number> = {}): DaySlots {
  const s = config.schedule;
  const ahead = dayNumber(date) - dayNumber(now.date);
  const base = { date, windows: [] as WindowSlot[] };
  if (ahead < 0) return { ...base, available: false, reason: 'past' };
  if (ahead > s.maxDaysAhead) return { ...base, available: false, reason: 'too_far' };
  if (s.blockedDates.includes(date)) return { ...base, available: false, reason: 'blocked' };
  if (!s.workingDays.includes(weekday(date))) return { ...base, available: false, reason: 'closed' };

  const windows = s.windows.map((w) => {
    const minutesUntil = ahead * 1440 + toMin(w.start) - now.minutes;
    const spotsLeft = Math.max(0, s.crews - (bookedCounts[`${date}|${w.id}`] ?? 0));
    return { ...w, spotsLeft, available: spotsLeft > 0 && minutesUntil >= s.leadHours * 60 };
  });
  if (windows.some((w) => w.available)) return { ...base, available: true, windows };
  const anyLead = windows.some((w) => w.spotsLeft > 0);
  return { ...base, available: false, reason: anyLead ? 'lead_time' : 'full', windows };
}

export function monthSlots(config: CompanyConfig, yearMonth: string, now: LocalNow, bookedCounts: Record<string, number> = {}): DaySlots[] {
  const [y, m] = yearMonth.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: days }, (_, i) => daySlots(config, `${y}-${pad(m)}-${pad(i + 1)}`, now, bookedCounts));
}

export function isWindowBookable(config: CompanyConfig, date: string, windowId: string, now: LocalNow, bookedCounts: Record<string, number> = {}): boolean {
  return !!daySlots(config, date, now, bookedCounts).windows.find((w) => w.id === windowId && w.available);
}
