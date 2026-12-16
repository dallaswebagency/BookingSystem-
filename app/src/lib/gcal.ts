import 'server-only';
import crypto from 'node:crypto';
import { and, eq, gte, inArray, lte, or } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Booking, CalendarLink, Company, User } from '@/db/schema';
import { addDays, selectionSummary, windowLabel, zonedToUtc } from './format';
import { fullName } from './auth';
import { googleOAuthState, verify } from './sign';
import { companyNow } from '@engine/availability.ts';

// Two-way Google Calendar sync.
//  Out: every booking goes onto the office calendars, and each provider's jobs onto their own calendar; changes and
//       cancellations follow automatically.
//  In:  providers' own Google events (dentist, school run) block them, so they aren't offered or auto-assigned then.
// Needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (a Google Cloud OAuth "Web application" client).

const appUrl = () => (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
export const googleConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const redirectUri = () => `${appUrl()}/api/google/callback`;
const API = 'https://www.googleapis.com/calendar/v3';
const DAYS_AHEAD = 60;

export function authUrl(userId: number, area: 'admin' | 'pro') {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(), response_type: 'code', access_type: 'offline', prompt: 'consent',
    scope: 'openid email https://www.googleapis.com/auth/calendar.events', state: googleOAuthState(userId, area), include_granted_scopes: 'true',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

export function readState(state: string): { userId: number; area: 'admin' | 'pro' } | null {
  const [uid, area, sig] = state.split('.');
  if (!uid || !area || !sig || !verify('gcal', `${uid}.${area}`, sig)) return null;
  return { userId: Number(uid), area: area === 'pro' ? 'pro' : 'admin' };
}

async function tokenCall(body: Record<string, string>) {
  const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, ...body }) });
  const j = await res.json() as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!res.ok || !j.access_token) throw new Error(j.error_description || j.error || `Google said ${res.status}`);
  return j;
}

/** Finish "Connect Google Calendar": swap the code for tokens and save the link for this person. */
export async function connectFromCode(user: User, code: string) {
  const t = await tokenCall({ code, grant_type: 'authorization_code', redirect_uri: redirectUri() });
  if (!t.refresh_token) throw new Error('Google did not give offline access. Remove Cleaning Digital from your Google account permissions and connect again.');
  const me = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${t.access_token}` } }).then((r) => r.json()).catch(() => ({})) as { email?: string };
  const db = await getDb();
  const values = {
    companyId: user.companyId, userId: user.id, kind: (user.role === 'provider' ? 'provider' : 'office') as 'provider' | 'office', googleEmail: me.email ?? '',
    refreshToken: t.refresh_token, accessToken: t.access_token!, accessExpires: new Date(Date.now() + ((t.expires_in ?? 3600) - 60) * 1000), lastError: null, busy: [], busyAt: null,
  };
  await db.insert(schema.calendarLinks).values(values).onConflictDoUpdate({ target: schema.calendarLinks.userId, set: values });
}

export async function disconnectCalendar(company: Company, userId: number) {
  const db = await getDb();
  const [link] = await db.select().from(schema.calendarLinks).where(and(eq(schema.calendarLinks.companyId, company.id), eq(schema.calendarLinks.userId, userId)));
  if (!link) return;
  // Take our events off their calendar, then forget the link.
  const events = await db.select().from(schema.calendarEvents).where(eq(schema.calendarEvents.linkId, link.id));
  try { const tok = await accessToken(link); for (const e of events) await gfetch(tok, `/calendars/${encodeURIComponent(link.calendarId)}/events/${e.eventId}`, { method: 'DELETE' }).catch(() => undefined); } catch { /* token revoked: nothing to clean */ }
  try { await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(link.refreshToken)}`, { method: 'POST' }); } catch { /* best effort */ }
  await db.delete(schema.calendarEvents).where(eq(schema.calendarEvents.linkId, link.id));
  await db.delete(schema.calendarLinks).where(eq(schema.calendarLinks.id, link.id));
}

async function accessToken(link: CalendarLink) {
  if (link.accessToken && link.accessExpires && link.accessExpires.getTime() > Date.now()) return link.accessToken;
  const t = await tokenCall({ refresh_token: link.refreshToken, grant_type: 'refresh_token' });
  const db = await getDb();
  await db.update(schema.calendarLinks).set({ accessToken: t.access_token!, accessExpires: new Date(Date.now() + ((t.expires_in ?? 3600) - 60) * 1000) }).where(eq(schema.calendarLinks.id, link.id));
  link.accessToken = t.access_token!;
  return t.access_token!;
}

async function gfetch(token: string, path: string, init: RequestInit = {}) {
  const res = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) }, signal: AbortSignal.timeout(8000) });
  if (res.status === 204 || init.method === 'DELETE') { if (!res.ok && res.status !== 404 && res.status !== 410) throw new Error(`Google ${res.status}`); return null; }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error((j as { error?: { message?: string } }).error?.message || `Google ${res.status}`), { status: res.status });
  return j as Record<string, unknown>;
}

async function setError(link: CalendarLink, error: string | null) {
  if (link.lastError === error) return;
  const db = await getDb();
  await db.update(schema.calendarLinks).set({ lastError: error }).where(eq(schema.calendarLinks.id, link.id));
}

function eventFor(company: Company, b: Booking, customer: User | null, provider: User | null, kind: 'office' | 'provider') {
  const c = company.config;
  const w = c.schedule.windows.find((x) => x.id === b.windowId);
  const tz = c.company.timezone;
  const start = zonedToUtc(b.date, w?.start ?? '09:00', tz);
  const end = new Date(start.getTime() + (b.durationMin + b.timeAdjustMin) * 60000);
  const s = selectionSummary(c, b.selection);
  const addr = `${b.address.line1}${b.address.unit ? ' #' + b.address.unit : ''}, ${b.address.city} ${b.address.postalCode}`;
  const who = customer ? fullName(customer) : 'Customer';
  const link = kind === 'office' ? `${appUrl()}/admin/bookings/${b.id}` : `${appUrl()}/pro/${company.key}/jobs/${b.id}`;
  return {
    summary: `${b.status === 'completed' ? '✓ ' : ''}${s.service}: ${who}${kind === 'office' ? ` (${provider ? provider.firstName : 'Unassigned'})` : ''}`,
    location: addr,
    description: [`Arrival window: ${windowLabel(c, b.windowId)}`, `${s.rooms}${s.extras.length ? ` + ${s.extras.join(', ')}` : ''}`, `Ref ${b.reference}`,
      kind === 'office' && customer?.phone ? `Customer phone: ${customer.phone}` : '', b.providerNote ? `Note: ${b.providerNote}` : '', link].filter(Boolean).join('\n'),
    start: { dateTime: start.toISOString(), timeZone: tz }, end: { dateTime: end.toISOString(), timeZone: tz },
    extendedProperties: { private: { cleanbook: '1', booking: b.reference } },
    reminders: { useDefault: kind === 'provider' },
    transparency: kind === 'office' ? 'transparent' : 'opaque',
  };
}

const hashOf = (o: unknown) => crypto.createHash('sha1').update(JSON.stringify(o)).digest('hex');

/** Put one booking where it belongs on every connected calendar (or take it off). Never throws. */
export async function syncBookingCalendars(company: Company, bookingId: number) {
  try {
    const db = await getDb();
    const links = await db.select().from(schema.calendarLinks).where(eq(schema.calendarLinks.companyId, company.id));
    if (!links.length || !googleConfigured()) return { created: 0, updated: 0, deleted: 0, errors: 0 };
    const [b] = await db.select().from(schema.bookings).where(eq(schema.bookings.id, bookingId));
    if (!b) return { created: 0, updated: 0, deleted: 0, errors: 0 };
    const existing = await db.select().from(schema.calendarEvents).where(eq(schema.calendarEvents.bookingId, b.id));
    return await syncOne(company, b, links, existing);
  } catch (e) { console.error('calendar sync', e); return { created: 0, updated: 0, deleted: 0, errors: 1 }; }
}

async function syncOne(company: Company, b: Booking, links: CalendarLink[], existing: (typeof schema.calendarEvents.$inferSelect)[]) {
  const db = await getDb();
  const out = { created: 0, updated: 0, deleted: 0, errors: 0 };
  const live = (b.status === 'scheduled' || b.status === 'completed') && !b.flags.skipped;
  const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  const provider = b.providerId ? (await db.select().from(schema.users).where(eq(schema.users.id, b.providerId)))[0] ?? null : null;
  for (const link of links) {
    const want = live && (link.kind === 'office' || link.userId === b.providerId);
    const row = existing.find((e) => e.linkId === link.id);
    if (!want && !row) continue;
    try {
      const tok = await accessToken(link);
      const base = `/calendars/${encodeURIComponent(link.calendarId)}/events`;
      if (!want && row) {
        await gfetch(tok, `${base}/${row.eventId}`, { method: 'DELETE' });
        await db.delete(schema.calendarEvents).where(eq(schema.calendarEvents.id, row.id));
        out.deleted++;
      } else {
        const ev = eventFor(company, b, customer ?? null, provider, link.kind);
        const hash = hashOf(ev);
        if (row?.hash === hash) continue;
        if (row) {
          try {
            await gfetch(tok, `${base}/${row.eventId}`, { method: 'PUT', body: JSON.stringify(ev) });
            await db.update(schema.calendarEvents).set({ hash }).where(eq(schema.calendarEvents.id, row.id));
            out.updated++;
            await setError(link, null);
            continue;
          } catch (e) { if ((e as { status?: number }).status !== 404 && (e as { status?: number }).status !== 410) throw e; await db.delete(schema.calendarEvents).where(eq(schema.calendarEvents.id, row.id)); }
        }
        const made = await gfetch(tok, base, { method: 'POST', body: JSON.stringify(ev) });
        await db.insert(schema.calendarEvents).values({ linkId: link.id, bookingId: b.id, eventId: String(made!.id), hash }).onConflictDoNothing();
        out.created++;
      }
      await setError(link, null);
    } catch (e) { out.errors++; await setError(link, (e as Error).message); }
  }
  return out;
}

/** Full pass (daily cron and the "Sync now" button): the next 60 days, plus anything that changed state. */
export async function syncAllCalendars(company: Company) {
  const db = await getDb();
  const out = { created: 0, updated: 0, deleted: 0, errors: 0 };
  const links = await db.select().from(schema.calendarLinks).where(eq(schema.calendarLinks.companyId, company.id));
  if (!links.length || !googleConfigured()) return out;
  const today = companyNow(company.config.company.timezone).date;
  const linked = await db.select({ bookingId: schema.calendarEvents.bookingId }).from(schema.calendarEvents).where(inArray(schema.calendarEvents.linkId, links.map((l) => l.id)));
  const bookings = await db.select().from(schema.bookings).where(and(eq(schema.bookings.companyId, company.id), or(
    and(gte(schema.bookings.date, addDays(today, -1)), lte(schema.bookings.date, addDays(today, DAYS_AHEAD)), inArray(schema.bookings.status, ['scheduled', 'completed'])),
    linked.length ? inArray(schema.bookings.id, linked.map((x) => x.bookingId)) : undefined,
  )));
  const events = await db.select().from(schema.calendarEvents).where(inArray(schema.calendarEvents.linkId, links.map((l) => l.id)));
  for (const b of bookings) {
    const r = await syncOne(company, b, links, events.filter((e) => e.bookingId === b.id));
    out.created += r.created; out.updated += r.updated; out.deleted += r.deleted; out.errors += r.errors;
  }
  return out;
}

/** Pull providers' own events (not ours) as busy times. Cached for 30 minutes unless forced. */
export async function refreshBusy(company: Company, force = false) {
  if (!googleConfigured()) return;
  const db = await getDb();
  const links = (await db.select().from(schema.calendarLinks).where(and(eq(schema.calendarLinks.companyId, company.id), eq(schema.calendarLinks.kind, 'provider'))))
    .filter((l) => force || !l.busyAt || Date.now() - l.busyAt.getTime() > 30 * 60000);
  await Promise.all(links.map(async (link) => {
    try {
      const tok = await accessToken(link);
      const busy: { s: string; e: string }[] = [];
      let pageToken = '';
      for (let i = 0; i < 5; i++) {
        const q = new URLSearchParams({ timeMin: new Date().toISOString(), timeMax: new Date(Date.now() + DAYS_AHEAD * 86400_000).toISOString(), singleEvents: 'true', maxResults: '250', ...(pageToken ? { pageToken } : {}) });
        const j = await gfetch(tok, `/calendars/${encodeURIComponent(link.calendarId)}/events?${q}`) as { items?: { status?: string; transparency?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string }; extendedProperties?: { private?: Record<string, string> } }[]; nextPageToken?: string };
        for (const ev of j.items ?? []) {
          if (ev.status === 'cancelled' || ev.transparency === 'transparent' || ev.extendedProperties?.private?.cleanbook) continue;
          const s = ev.start?.dateTime ?? (ev.start?.date ? zonedToUtc(ev.start.date, '00:00', company.config.company.timezone).toISOString() : null);
          const e = ev.end?.dateTime ?? (ev.end?.date ? zonedToUtc(ev.end.date, '00:00', company.config.company.timezone).toISOString() : null);
          if (s && e) busy.push({ s: new Date(s).toISOString(), e: new Date(e).toISOString() });
        }
        if (!j.nextPageToken) break;
        pageToken = j.nextPageToken;
      }
      await db.update(schema.calendarLinks).set({ busy, busyAt: new Date(), lastError: null }).where(eq(schema.calendarLinks.id, link.id));
    } catch (e) { await db.update(schema.calendarLinks).set({ busyAt: new Date(), lastError: (e as Error).message }).where(eq(schema.calendarLinks.id, link.id)); }
  }));
}

/** Same as refreshBusy, but never makes a booking page wait more than ~2.5 seconds for Google. */
export async function refreshBusySoon(company: Company) {
  await Promise.race([refreshBusy(company).catch(() => undefined), new Promise((r) => setTimeout(r, 2500))]);
}

/** Does this window overlap the provider's own Google events? */
export function busyClash(company: Company, busy: { s: string; e: string }[] | undefined, date: string, start: string, end: string) {
  if (!busy?.length) return false;
  const tz = company.config.company.timezone;
  const a = zonedToUtc(date, start, tz).getTime(), z = zonedToUtc(date, end, tz).getTime();
  return busy.some((x) => Date.parse(x.s) < z && Date.parse(x.e) > a);
}

export async function calendarLinksFor(companyId: number) {
  const db = await getDb();
  return db.select().from(schema.calendarLinks).where(eq(schema.calendarLinks.companyId, companyId));
}
