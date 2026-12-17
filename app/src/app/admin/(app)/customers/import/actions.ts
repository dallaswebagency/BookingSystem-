'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireAdmin } from '@/lib/auth';
import { logActivity } from '@/lib/log';

interface Row { firstName: string; lastName: string; email: string; phone: string; line1: string; unit: string; city: string; postalCode: string; frequency: string; nextDate: string; notes: string; tags: string }
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const cut = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);

/** Adds customers from a CSV export. Existing customers (same email) are never changed. */
export async function importCustomersAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  let rows: Row[] = [];
  try { rows = JSON.parse(String(fd.get('rows') ?? '[]')); } catch { /* bad payload */ }
  if (!Array.isArray(rows) || !rows.length) redirect('/admin/customers/import?error=' + encodeURIComponent('No customers to import.'));
  if (rows.length > 10000) redirect('/admin/customers/import?error=' + encodeURIComponent('Import up to 10,000 customers at a time.'));
  const source = cut(fd.get('source'), 30) || 'CSV';
  const byEmail = new Map<string, Row>();
  for (const r of rows) { const e = cut(r.email, 200).toLowerCase(); if (EMAIL.test(e) && !byEmail.has(e)) byEmail.set(e, r); }
  const db = await getDb();
  const emails = [...byEmail.keys()];
  const existing = new Set<string>();
  for (let i = 0; i < emails.length; i += 500) {
    const got = await db.select({ email: schema.users.email }).from(schema.users)
      .where(and(eq(schema.users.companyId, company.id), eq(schema.users.role, 'customer'), inArray(schema.users.email, emails.slice(i, i + 500))));
    got.forEach((g) => existing.add(g.email));
  }
  const fresh = emails.filter((e) => !existing.has(e)).map((e) => {
    const r = byEmail.get(e)!;
    const tags = ['imported', ...cut(r.tags, 300).split(/[,;|]/).map((t) => t.trim()).filter(Boolean)].slice(0, 12);
    const note = [r.frequency && `Plan from ${source}: ${cut(r.frequency, 60)}`, r.nextDate && `Next clean in ${source}: ${cut(r.nextDate, 40)}`, cut(r.notes, 2000)].filter(Boolean).join('\n');
    const line1 = cut(r.line1, 200);
    return {
      companyId: company.id, role: 'customer' as const, email: e, firstName: cut(r.firstName, 80) || e.split('@')[0], lastName: cut(r.lastName, 80), phone: cut(r.phone, 40),
      address: line1 ? { line1, unit: cut(r.unit, 40) || undefined, city: cut(r.city, 80), postalCode: cut(r.postalCode, 12).toUpperCase() } : null,
      note, profile: { smsOptIn: true, emailOptIn: true, tags: [...new Set(tags)] },
    };
  });
  for (let i = 0; i < fresh.length; i += 200) await db.insert(schema.users).values(fresh.slice(i, i + 200));
  const plans = fresh.filter((f) => f.note.startsWith('Plan from')).length;
  await logActivity(company.id, user, 'Imported customers', 'customer', null, { source, added: fresh.length, skipped: existing.size });
  revalidatePath('/admin/customers');
  const msg = `Imported ${fresh.length} customer${fresh.length === 1 ? '' : 's'} from ${source}.` + (existing.size ? ` ${existing.size} already existed and were left as they are.` : '')
    + (plans ? ` ${plans} had a regular plan: it's saved in their notes so you can book their next visit.` : '');
  redirect('/admin/customers?tab=all&msg=' + encodeURIComponent(msg));
}
