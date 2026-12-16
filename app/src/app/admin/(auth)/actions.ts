'use server';
import { redirect } from 'next/navigation';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { checkPassword, startSession } from '@/lib/auth';
import { createCompany } from '@/lib/company';
import { agencyForHost } from '@/lib/brand';

export async function loginAction(_: unknown, fd: FormData) {
  const email = String(fd.get('email') ?? '').trim().toLowerCase();
  const password = String(fd.get('password') ?? '');
  const db = await getDb();
  const users = await db.select().from(schema.users).where(and(eq(schema.users.email, email), inArray(schema.users.role, ['owner', 'staff'])));
  let suspended = false;
  for (const u of users) {
    if (u.active && !u.blocked && (await checkPassword(password, u.passwordHash))) {
      const [co] = await db.select().from(schema.companies).where(eq(schema.companies.id, u.companyId));
      if (co?.status === 'suspended' && !(u.role === 'owner' && co.billingFlags?.autoSuspended === '1')) { suspended = true; continue; }
      await startSession('admin', u.id);
      redirect('/admin');
    }
  }
  return { error: suspended ? 'This account is paused. Please contact Cleaning Digital support.' : 'Email or password is wrong.' };
}

export async function signupAction(_: unknown, fd: FormData) {
  const get = (k: string) => String(fd.get(k) ?? '').trim();
  const input = { companyName: get('companyName'), firstName: get('firstName'), lastName: get('lastName'), email: get('email'), password: String(fd.get('password') ?? ''), phone: get('phone'), timezone: get('timezone'), currency: get('currency') };
  if (!input.companyName || !input.firstName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email)) return { error: 'Fill in your company name, your name and a valid email.' };
  if (input.password.length < 8) return { error: 'Use a password of at least 8 characters.' };
  const agency = await agencyForHost();
  const { owner } = await createCompany({ ...input, template: get('template'), agencyId: agency?.id ?? null });
  await startSession('admin', owner.id);
  redirect('/admin?welcome=1');
}
