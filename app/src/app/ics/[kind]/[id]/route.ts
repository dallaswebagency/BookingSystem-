import { and, eq, gte, inArray } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { verify } from '@/lib/sign';
import { addDays, selectionSummary } from '@/lib/format';
import { fullName } from '@/lib/auth';

// Calendar feeds (Google Calendar, Apple, Outlook: "subscribe by URL").
//   /ics/pro/{providerId}?t=...      a cleaner's own jobs
//   /ics/company/{companyId}?t=...   every job, for the office
// The signed token makes the link private without a login.

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');

export async function GET(req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const t = new URL(req.url).searchParams.get('t') ?? '';
  if (!['pro', 'company'].includes(kind) || !verify(`ics-${kind}`, id, t)) return new Response('Not found', { status: 404 });
  const db = await getDb();
  let companyId = Number(id), providerId: number | null = null;
  if (kind === 'pro') {
    const [p] = await db.select().from(schema.users).where(eq(schema.users.id, Number(id)));
    if (!p || !p.active) return new Response('Not found', { status: 404 });
    companyId = p.companyId; providerId = p.id;
  }
  const [company] = await db.select().from(schema.companies).where(eq(schema.companies.id, companyId));
  if (!company) return new Response('Not found', { status: 404 });
  const from = addDays(new Date().toISOString().slice(0, 10), -30);
  const b = schema.bookings;
  const rows = await db.select({ b, c: schema.users }).from(b).innerJoin(schema.users, eq(b.customerId, schema.users.id))
    .where(and(eq(b.companyId, companyId), inArray(b.status, ['scheduled', 'completed']), gte(b.date, from), ...(providerId ? [eq(b.providerId, providerId)] : [])));
  const tz = company.config.company.timezone;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CleanBook//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(kind === 'pro' ? `${company.name} jobs` : `${company.name} schedule`)}`, `X-WR-TIMEZONE:${tz}`];
  for (const { b: x, c } of rows) {
    const w = company.config.schedule.windows.find((v) => v.id === x.windowId);
    if (!w) continue;
    const [h, m] = w.start.split(':').map(Number);
    const startMin = h * 60 + m, endMin = startMin + x.durationMin + x.timeAdjustMin;
    const fmt = (min: number) => `${x.date.replace(/-/g, '')}T${String(Math.floor(min / 60) % 24).padStart(2, '0')}${String(min % 60).padStart(2, '0')}00`;
    const s = selectionSummary(company.config, x.selection);
    const addr = `${x.address.line1}${x.address.unit ? ` #${x.address.unit}` : ''}, ${x.address.city} ${x.address.postalCode}`;
    lines.push('BEGIN:VEVENT', `UID:${x.reference}@cleanbook`, `DTSTAMP:${stamp(x.updatedAt)}`, `DTSTART;TZID=${tz}:${fmt(startMin)}`, `DTEND;TZID=${tz}:${fmt(endMin)}`,
      `SUMMARY:${esc(`${s.service}: ${fullName(c)}${x.providerId || kind === 'pro' ? '' : ' (unassigned)'}`)}`, `LOCATION:${esc(addr)}`,
      `DESCRIPTION:${esc([`${s.rooms}${s.extras.length ? `, ${s.extras.join(', ')}` : ''}`, `Arrival ${w.start} to ${w.end}`, x.customerNote, c.profile.homeNotes ? `Home notes: ${c.profile.homeNotes}` : '', x.providerNote ? `Office: ${x.providerNote}` : ''].filter(Boolean).join('\n'))}`,
      `STATUS:${x.status === 'completed' ? 'CONFIRMED' : 'CONFIRMED'}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return new Response(lines.join('\r\n'), { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, max-age=300' } });
}
