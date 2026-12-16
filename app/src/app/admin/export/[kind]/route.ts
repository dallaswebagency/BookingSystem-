import { and, eq, desc } from 'drizzle-orm';
import { currentUser, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { folderWhere, listBookings, type Folder } from '@/lib/queries';
import { selectionSummary, windowLabel } from '@/lib/format';
import { creditBalance } from '@/lib/discounts';

const csv = (rows: (string | number | null | undefined)[][]) => rows.map((r) => r.map((v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}).join(',')).join('\n');

export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const ctx = await currentUser('admin');
  if (!ctx) return new Response('Log in first', { status: 401 });
  const { company } = ctx;
  const kind = (await params).kind;
  const url = new URL(req.url);
  const db = await getDb();
  let out: (string | number | null | undefined)[][] = [];
  if (kind === 'bookings') {
    const { where, order } = folderWhere(company, (url.searchParams.get('folder') || 'all') as Folder);
    const rows = await listBookings(company.id, where, order, 20000);
    out = [['Reference', 'Date', 'Arrival', 'Status', 'Payment', 'Customer', 'Email', 'Phone', 'Address', 'City', 'Postal', 'Service', 'Frequency', 'Rooms', 'Extras', 'Provider', 'Total', 'Provider pay', 'Created']];
    for (const { b, c, p } of rows) {
      const s = selectionSummary(company.config, b.selection);
      out.push([b.reference, b.date, windowLabel(company.config, b.windowId), b.status, b.paymentStatus, fullName(c), c.email, c.phone, b.address.line1, b.address.city, b.address.postalCode, s.service, s.freq, s.rooms, s.extras.join('; '), p ? fullName(p) : '', (b.totalCents / 100).toFixed(2), b.providerPayCents != null ? (b.providerPayCents / 100).toFixed(2) : '', b.createdAt.toISOString()]);
    }
  } else if (kind === 'customers' || kind === 'providers') {
    const rows = await db.select().from(schema.users).where(and(eq(schema.users.companyId, company.id), eq(schema.users.role, kind === 'customers' ? 'customer' : 'provider'))).orderBy(desc(schema.users.createdAt));
    out = [['First name', 'Last name', 'Email', 'Phone', 'Address', 'City', 'Postal', 'Active', 'Blocked', ...(kind === 'customers' ? ['Credit'] : []), 'Created']];
    for (const u of rows) out.push([u.firstName, u.lastName, u.email, u.phone, u.address?.line1, u.address?.city, u.address?.postalCode, u.active ? 'yes' : 'no', u.blocked ? 'yes' : 'no', ...(kind === 'customers' ? [((await creditBalance(company.id, u.id)) / 100).toFixed(2)] : []), u.createdAt.toISOString()]);
  } else if (kind === 'leads') {
    const rows = await db.select().from(schema.leads).where(eq(schema.leads.companyId, company.id)).orderBy(desc(schema.leads.createdAt));
    out = [['Type', 'Status', 'Step', 'First name', 'Last name', 'Email', 'Phone', 'Created']];
    for (const l of rows) out.push([l.kind, l.status, l.stage, l.firstName, l.lastName, l.email, l.phone, l.createdAt.toISOString()]);
  } else return new Response('Unknown export', { status: 404 });
  return new Response(csv(out), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${company.key}-${kind}-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
