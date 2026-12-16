import type { CompanyConfig } from '@engine/types.ts';

export const money = (cents: number, currency = 'USD', locale = 'en-US') =>
  new Intl.NumberFormat(locale, { style: 'currency', currency }).format((cents ?? 0) / 100);

export const moneyFor = (config: CompanyConfig) => (cents: number) => money(cents, config.company.currency, config.company.locale);

const pad = (n: number) => String(n).padStart(2, '0');

export function formatDate(date: string, fmt: 'MM/DD/YYYY' | 'DD/MM/YYYY' | 'YYYY-MM-DD' = 'MM/DD/YYYY') {
  const [y, m, d] = date.split('-');
  return fmt === 'DD/MM/YYYY' ? `${d}/${m}/${y}` : fmt === 'YYYY-MM-DD' ? date : `${m}/${d}/${y}`;
}

export function longDate(date: string, locale = 'en-US') {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function time12(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
}

export function windowLabel(config: CompanyConfig, windowId: string) {
  const w = config.schedule.windows.find((x) => x.id === windowId);
  return w ? `${time12(w.start)} to ${time12(w.end)}` : windowId;
}

export const duration = (min: number) => {
  const h = Math.floor(min / 60), m = min % 60;
  return h && m ? `${h} hr ${m} min` : h ? `${h} hr` : `${m} min`;
};

export function addDays(date: string, days: number) {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export const weekdayOf = (date: string) => { const [y, m, d] = date.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
export const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function selectionSummary(config: CompanyConfig, sel: { serviceId: string; bedrooms: number; bathrooms: number; frequencyId: string; extras: { id: string; qty: number }[] }) {
  const service = config.services.find((s) => s.id === sel.serviceId)?.name ?? sel.serviceId;
  const freq = config.frequencies.find((f) => f.id === sel.frequencyId)?.label ?? sel.frequencyId;
  const bed = sel.bedrooms === 0 ? (config.home.bedrooms.zeroLabel ?? '0 bed') : `${sel.bedrooms} bed`;
  const extras = sel.extras.map((e) => {
    const x = config.extras.find((c) => c.id === e.id);
    return x ? (e.qty > 1 ? `${x.label} x${e.qty}` : x.label) : e.id;
  });
  return { service, freq, rooms: `${bed}, ${sel.bathrooms} bath`, extras };
}

/** A wall-clock time in a time zone (date "2026-01-31", time "09:00") as a real instant. */
export function zonedToUtc(date: string, hhmm: string, timeZone: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const offset = (t: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(t)).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t;
  };
  let t = guess - offset(guess);
  t = guess - offset(t); // second pass settles daylight-saving edges
  return new Date(t);
}
