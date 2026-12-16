'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { and, asc, eq, ne } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { endSession, randomToken, startSession } from '@/lib/auth';
import { createCompany } from '@/lib/company';
import { inviteLink } from '@/lib/bookings';
import { logActivity } from '@/lib/log';
import { audit, requireSuper, superAppUrl } from '@/lib/super';

const owner = async (companyId: number) => {
  const db = await getDb();
  const [o] = await db.select().from(schema.users).where(and(eq(schema.users.companyId, companyId), eq(schema.users.role, 'owner'))).orderBy(asc(schema.users.id));
  return o ?? null;
};
const companyById = async (id: number) => {
  const sa = await requireSuper();
  const db = await getDb();
  const [c] = await db.select().from(schema.companies).where(eq(schema.companies.id, id));
  // An agency's own admins only reach that agency's companies.
  return c && (!sa.agencyId || c.agencyId === sa.agencyId) ? c : null;
};

/** Opens the company's dashboard as its owner, for 2 hours, with a banner and a way back. Logged on both sides. */
export async function openCompanyAction(fd: FormData) {
  const sa = await requireSuper();
  const id = Number(fd.get('id'));
  const [c, o] = [await companyById(id), await owner(id)];
  if (!c || !o) redirect(`/super/companies/${id}?error=${encodeURIComponent('This company has no owner account.')}`);
  await startSession('admin', o.id, undefined, sa.id);
  await audit(sa, 'Opened company dashboard', c.id, { company: c.name });
  await logActivity(c.id, null, `Platform support (${sa.name || sa.email}) opened the dashboard`, 'company', c.id, {});
  redirect('/admin');
}

export async function exitCompanyAction(fd: FormData) {
  await endSession('admin');
  const id = Number(fd.get('id'));
  redirect(id ? `/super/companies/${id}` : '/super');
}

export async function suspendCompanyAction(fd: FormData) {
  const sa = await requireSuper();
  const id = Number(fd.get('id'));
  if (!(await companyById(id))) redirect('/super');
  const reason = String(fd.get('reason') ?? '').trim().slice(0, 300);
  const db = await getDb();
  await db.update(schema.companies).set({ status: 'suspended', suspendedReason: reason || null, suspendedAt: new Date() }).where(eq(schema.companies.id, id));
  await audit(sa, 'Suspended company', id, { reason });
  revalidatePath('/super', 'layout');
  redirect(`/super/companies/${id}?msg=${encodeURIComponent('Company suspended. Its team can no longer log in and online booking is paused.')}`);
}

export async function reactivateCompanyAction(fd: FormData) {
  const sa = await requireSuper();
  const id = Number(fd.get('id'));
  if (!(await companyById(id))) redirect('/super');
  const db = await getDb();
  await db.update(schema.companies).set({ status: 'active', suspendedReason: null, suspendedAt: null }).where(eq(schema.companies.id, id));
  await audit(sa, 'Reactivated company', id);
  revalidatePath('/super', 'layout');
  redirect(`/super/companies/${id}?msg=${encodeURIComponent('Company is active again.')}`);
}

/** A fresh "set your password" link for the company owner, to send them yourself. */
export async function ownerLinkAction(fd: FormData) {
  const sa = await requireSuper();
  const id = Number(fd.get('id'));
  const [c, o] = [await companyById(id), await owner(id)];
  if (!c || !o) redirect(`/super/companies/${id}?error=${encodeURIComponent('This company has no owner account.')}`);
  const link = await inviteLink(c, o);
  await audit(sa, 'Made owner password link', id, { owner: o.email });
  redirect(`/super/companies/${id}?link=${encodeURIComponent(link)}&msg=${encodeURIComponent(`Password link for ${o.email}. It works for 7 days.`)}`);
}

export async function createCompanyAction(fd: FormData) {
  const sa = await requireSuper();
  const get = (k: string) => String(fd.get(k) ?? '').trim();
  const input = { companyName: get('companyName'), firstName: get('firstName'), lastName: get('lastName'), email: get('email').toLowerCase(), phone: get('phone'), timezone: get('timezone'), currency: get('currency'), password: randomToken(24), template: get('template'), agencyId: sa.agencyId ?? (Number(get('agencyId')) || null) };
  if (!input.companyName || !input.firstName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email)) redirect(`/super/companies/new?error=${encodeURIComponent('Fill in the company name, the owner name and a valid email.')}`);
  const { company, owner: o } = await createCompany(input);
  const link = await inviteLink(company, o);
  await audit(sa, 'Created company', company.id, { company: company.name, owner: o.email });
  redirect(`/super/companies/${company.id}?link=${encodeURIComponent(link)}&msg=${encodeURIComponent(`Created. Send ${o.email} this link to set their password.`)}`);
}

export async function addSuperAdminAction(fd: FormData) {
  const sa = await requireSuper();
  const email = String(fd.get('email') ?? '').trim().toLowerCase();
  const name = String(fd.get('name') ?? '').trim();
  const agencyId = sa.agencyId ?? (Number(fd.get('agencyId')) || null);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect(`/super/admins?error=${encodeURIComponent('Enter a valid email.')}`);
  const db = await getDb();
  const token = randomToken(24);
  const [existing] = await db.select().from(schema.superAdmins).where(eq(schema.superAdmins.email, email));
  if (existing && sa.agencyId && existing.agencyId !== sa.agencyId) redirect(`/super/admins?error=${encodeURIComponent('That email belongs to another team.')}`);
  if (existing) await db.update(schema.superAdmins).set({ active: true, inviteToken: token, inviteExpires: new Date(Date.now() + 7 * 86400_000), name: name || existing.name, agencyId }).where(eq(schema.superAdmins.id, existing.id));
  else await db.insert(schema.superAdmins).values({ email, name, agencyId, inviteToken: token, inviteExpires: new Date(Date.now() + 7 * 86400_000) });
  await audit(sa, 'Added super admin', null, { email });
  const link = `${superAppUrl()}/super/set-password?token=${token}`;
  redirect(`/super/admins?link=${encodeURIComponent(link)}&msg=${encodeURIComponent(`Send ${email} this link to set their password. It works for 7 days.`)}`);
}

export async function removeSuperAdminAction(fd: FormData) {
  const sa = await requireSuper();
  const id = Number(fd.get('id'));
  if (id === sa.id) redirect(`/super/admins?error=${encodeURIComponent("You can't remove yourself.")}`);
  const db = await getDb();
  const [t] = await db.select().from(schema.superAdmins).where(and(eq(schema.superAdmins.id, id), ne(schema.superAdmins.id, sa.id)));
  if (!t || (sa.agencyId && t.agencyId !== sa.agencyId)) redirect('/super/admins');
  await db.update(schema.superAdmins).set({ active: false, inviteToken: null }).where(eq(schema.superAdmins.id, id));
  await db.delete(schema.superSessions).where(eq(schema.superSessions.superAdminId, id));
  await audit(sa, 'Removed super admin', null, { email: t.email });
  redirect(`/super/admins?msg=${encodeURIComponent(`${t.email} can no longer log in.`)}`);
}
