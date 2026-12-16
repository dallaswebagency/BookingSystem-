'use server';
import { assertCanAddProvider } from '@/lib/platform';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { User, WeeklyHours } from '@/db/schema';
import { requireAdmin, hashPassword, fullName } from '@/lib/auth';
import { logActivity } from '@/lib/log';
import { inviteLink } from '@/lib/bookings';
import { notify } from '@/lib/notify';
import { addCredit } from '@/lib/discounts';

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const go = (path: string, msg: string, error = false): never => {
  revalidatePath('/admin', 'layout');
  redirect(`${path}${path.includes('?') ? '&' : '?'}${error ? 'error' : 'msg'}=${encodeURIComponent(msg)}`);
};

async function target(companyId: number, id: number) {
  const db = await getDb();
  const [u] = await db.select().from(schema.users).where(and(eq(schema.users.id, id), eq(schema.users.companyId, companyId)));
  if (!u) redirect('/admin');
  return u;
}
const pathOf = (u: User) => `/admin/${u.role === 'provider' ? 'providers' : u.role === 'customer' ? 'customers' : 'settings/staff'}${u.role === 'staff' ? '' : `/${u.id}`}`;

function personFields(fd: FormData) {
  return {
    firstName: str(fd, 'firstName'), lastName: str(fd, 'lastName'), email: str(fd, 'email').toLowerCase(), phone: str(fd, 'phone'),
    address: str(fd, 'line1') ? { line1: str(fd, 'line1'), unit: str(fd, 'unit') || undefined, city: str(fd, 'city'), postalCode: str(fd, 'postalCode') } : null,
    note: str(fd, 'note'),
  };
}

export async function createPersonAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const role = str(fd, 'role') as 'customer' | 'provider' | 'staff';
  if (!['customer', 'provider', 'staff'].includes(role)) redirect('/admin');
  if (role === 'staff' && user.role !== 'owner') go('/admin/settings/staff', 'Only the owner can add staff.', true);
  const f = personFields(fd);
  const list = role === 'provider' ? '/admin/providers/new' : role === 'staff' ? '/admin/settings/staff' : '/admin/customers/new';
  if (!f.firstName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) go(list, 'Add a first name and a valid email.', true);
  const db = await getDb();
  if (role === 'provider') {
    try { await assertCanAddProvider(company); } catch (e) { go(list, (e as Error).message, true); }
  }
  const [dupe] = await db.select().from(schema.users).where(and(eq(schema.users.companyId, company.id), eq(schema.users.role, role), eq(schema.users.email, f.email)));
  if (dupe) go(pathOf(dupe), 'That email already exists, opened the existing profile.', true);
  const s = (await import('@/lib/settings')).withDefaults(company.settings);
  const profile = role === 'provider'
    ? { payType: s.provider.defaultPayType, payRate: s.provider.defaultPayRate, category: (str(fd, 'category') || 'contractor') as 'contractor' | 'employee', priority: 0, canGrabUnassigned: true,
        hours: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), d === 0 ? null : { start: '08:00', end: '17:00' }])) as WeeklyHours }
    : role === 'customer' ? { smsOptIn: true, emailOptIn: true, privateNote: f.note } : {};
  const [u] = await db.insert(schema.users).values({ companyId: company.id, role, email: f.email, firstName: f.firstName, lastName: f.lastName, phone: f.phone, address: f.address, note: f.note, profile }).returning();
  await logActivity(company.id, user, `Added ${role}`, role, u.id, { email: f.email });
  if (fd.get('invite')) {
    const link = await inviteLink(company, u);
    if (role === 'staff') {
      await notify(company, 'provider_welcome', { email: u.email }, { company_name: company.name, provider_first_name: u.firstName, set_password_link: link });
    } else await notify(company, role === 'provider' ? 'provider_welcome' : 'customer_welcome', { email: u.email }, { company_name: company.name, customer_first_name: u.firstName, provider_first_name: u.firstName, set_password_link: link });
  }
  go(pathOf(u), `${role === 'provider' ? 'Provider' : role === 'staff' ? 'Staff member' : 'Customer'} added.${fd.get('invite') ? ' Invite sent.' : ''}`);
}

export async function updatePersonAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const u = await target(company.id, Number(fd.get('userId')));
  const f = personFields(fd);
  const db = await getDb();
  const profile = { ...u.profile };
  if (u.role === 'customer') {
    profile.privateNote = str(fd, 'privateNote');
    profile.homeNotes = str(fd, 'homeNotes');
    profile.smsOptIn = !!fd.get('smsOptIn');
    profile.emailOptIn = !!fd.get('emailOptIn');
    profile.tags = str(fd, 'tags').split(',').map((t) => t.trim()).filter(Boolean);
  }
  if (u.role === 'provider') {
    profile.category = (str(fd, 'category') || 'contractor') as 'contractor' | 'employee';
    profile.priority = Number(fd.get('priority') || 0);
    profile.color = str(fd, 'color') || undefined;
    profile.payType = (str(fd, 'payType') || undefined) as 'fixed' | 'percent' | 'hourly' | undefined;
    profile.payRate = fd.get('payRate') ? Number(fd.get('payRate')) : undefined;
    profile.canGrabUnassigned = !!fd.get('canGrabUnassigned');
  }
  if (!f.firstName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) go(pathOf(u), 'Add a first name and a valid email.', true);
  await db.update(schema.users).set({ firstName: f.firstName, lastName: f.lastName, email: f.email, phone: f.phone, address: f.address, note: f.note, profile }).where(eq(schema.users.id, u.id));
  await logActivity(company.id, user, `Updated ${u.role}`, u.role, u.id);
  go(pathOf(u), 'Saved.');
}

export async function providerScheduleAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const u = await target(company.id, Number(fd.get('userId')));
  const hours: WeeklyHours = {};
  for (let d = 0; d < 7; d++) hours[String(d)] = fd.get(`on${d}`) ? { start: str(fd, `start${d}`) || '08:00', end: str(fd, `end${d}`) || '17:00' } : null;
  const daysOff = str(fd, 'daysOff').split(/[\n,]+/).map((x) => x.trim()).filter((x) => /^\d{4}-\d{2}-\d{2}/.test(x)).map((x) => ({ date: x.slice(0, 10), note: x.slice(10).replace(/^[\s:-]+/, '') || undefined }));
  const db = await getDb();
  await db.update(schema.users).set({ profile: { ...u.profile, hours, daysOff } }).where(eq(schema.users.id, u.id));
  await logActivity(company.id, user, 'Updated provider schedule', 'provider', u.id);
  go(`${pathOf(u)}?tab=schedule`, 'Schedule saved.');
}

export async function providerServicesAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const u = await target(company.id, Number(fd.get('userId')));
  const all = (k: string, n: number) => { const v = fd.getAll(k).map(String); return v.length === n ? [] : v; };
  const db = await getDb();
  await db.update(schema.users).set({ profile: {
    ...u.profile,
    serviceIds: all('serviceIds', company.config.services.length),
    frequencyIds: all('frequencyIds', company.config.frequencies.length),
    areaPrefixes: str(fd, 'areaPrefixes').split(/[\s,]+/).map((a) => a.trim().toUpperCase()).filter(Boolean),
  } }).where(eq(schema.users.id, u.id));
  await logActivity(company.id, user, 'Updated provider services and areas', 'provider', u.id);
  go(`${pathOf(u)}?tab=services`, 'Saved.');
}

export async function accessAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const u = await target(company.id, Number(fd.get('userId')));
  const op = str(fd, 'op');
  const db = await getDb();
  const patch: Partial<User> = {};
  let msg = 'Saved.';
  if (op === 'block') { patch.blocked = true; msg = 'Account access blocked.'; }
  if (op === 'unblock') { patch.blocked = false; msg = 'Access restored.'; }
  if (op === 'deactivate') { patch.active = false; msg = 'Deactivated.'; }
  if (op === 'activate') { patch.active = true; patch.profile = { ...u.profile, deactivationRequested: undefined }; msg = 'Reactivated.'; }
  if (op === 'blockBooking') { patch.profile = { ...u.profile, blockedFromBooking: true }; msg = 'Blocked from booking online.'; }
  if (op === 'allowBooking') { patch.profile = { ...u.profile, blockedFromBooking: false }; msg = 'Can book online again.'; }
  if (u.role === 'owner') go(pathOf(u), 'The owner account cannot be changed here.', true);
  await db.update(schema.users).set(patch).where(eq(schema.users.id, u.id));
  if (patch.active === false || patch.blocked) await db.delete(schema.sessions).where(eq(schema.sessions.userId, u.id));
  await logActivity(company.id, user, msg.replace(/\.$/, ''), u.role, u.id);
  go(pathOf(u), msg);
}

export async function inviteAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const u = await target(company.id, Number(fd.get('userId')));
  const link = await inviteLink(company, u);
  await notify(company, u.role === 'provider' ? 'provider_welcome' : 'customer_welcome', { email: u.email }, { company_name: company.name, customer_first_name: u.firstName, provider_first_name: u.firstName, set_password_link: link });
  await logActivity(company.id, user, 'Sent account invite', u.role, u.id);
  go(pathOf(u), `Invite sent to ${u.email}.`);
}

export async function passwordAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const u = await target(company.id, Number(fd.get('userId')));
  const pw = String(fd.get('password') ?? '');
  if (pw.length < 8) go(pathOf(u), 'Use at least 8 characters.', true);
  const db = await getDb();
  await db.update(schema.users).set({ passwordHash: await hashPassword(pw) }).where(eq(schema.users.id, u.id));
  await logActivity(company.id, user, 'Set password', u.role, u.id);
  go(pathOf(u), 'Password updated.');
}

export async function creditAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const u = await target(company.id, Number(fd.get('userId')));
  const dollars = Number(fd.get('amount'));
  const reason = str(fd, 'reason') || 'Added by office';
  if (!dollars) go(`${pathOf(u)}?tab=credit`, 'Enter an amount.', true);
  await addCredit(company.id, u.id, Math.round(dollars * 100), reason);
  await logActivity(company.id, user, dollars > 0 ? 'Added credit' : 'Removed credit', 'customer', u.id, { amount: dollars, reason });
  go(`${pathOf(u)}?tab=credit`, 'Credit updated.');
}

export async function importCustomersAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const file = fd.get('file') as File | null;
  if (!file || !file.size) go('/admin/customers', 'Choose a CSV file.', true);
  const text = await file!.text();
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const parse = (l: string) => { const out: string[] = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()); };
  const head = parse(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z]/g, ''));
  const idx = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const col = { first: idx('firstname', 'first'), last: idx('lastname', 'last'), name: idx('name', 'fullname'), email: idx('email', 'emailaddress'), phone: idx('phone', 'mobile', 'phonenumber'), line1: idx('address', 'street', 'addressline1'), city: idx('city'), postal: idx('postalcode', 'zip', 'zipcode', 'postal') };
  if (col.email < 0) go('/admin/customers', 'The CSV needs an "email" column.', true);
  const db = await getDb();
  let added = 0, skipped = 0;
  for (const l of lines.slice(1)) {
    const r = parse(l);
    const email = (r[col.email] ?? '').toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { skipped++; continue; }
    const [exists] = await db.select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.companyId, company.id), eq(schema.users.role, 'customer'), eq(schema.users.email, email)));
    if (exists) { skipped++; continue; }
    const [fn, ...ln] = col.name >= 0 ? (r[col.name] ?? '').split(' ') : [r[col.first] ?? ''];
    await db.insert(schema.users).values({
      companyId: company.id, role: 'customer', email, firstName: fn ?? '', lastName: col.name >= 0 ? ln.join(' ') : r[col.last] ?? '', phone: col.phone >= 0 ? r[col.phone] ?? '' : '',
      address: col.line1 >= 0 && r[col.line1] ? { line1: r[col.line1], city: r[col.city] ?? '', postalCode: r[col.postal] ?? '' } : null, profile: { smsOptIn: true, emailOptIn: true },
    });
    added++;
  }
  await logActivity(company.id, user, 'Imported customers', 'customer', null, { added, skipped });
  go('/admin/customers', `Imported ${added} customers${skipped ? `, skipped ${skipped} (duplicates or no email)` : ''}.`);
}

export async function staffRoleAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  if (user.role !== 'owner') go('/admin/settings/staff', 'Only the owner can change staff.', true);
  const u = await target(company.id, Number(fd.get('userId')));
  const db = await getDb();
  if (u.role === 'staff') {
    const op = str(fd, 'op');
    await db.update(schema.users).set({ active: op !== 'remove' }).where(eq(schema.users.id, u.id));
    if (op === 'remove') await db.delete(schema.sessions).where(eq(schema.sessions.userId, u.id));
    await logActivity(company.id, user, op === 'remove' ? 'Removed staff access' : 'Restored staff access', 'staff', u.id, { name: fullName(u) });
  }
  go('/admin/settings/staff', 'Saved.');
}
