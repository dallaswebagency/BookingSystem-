import 'server-only';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { CompanyConfig } from '@engine/types.ts';
import sample from '../../../fixtures/sample-company.json';
import { DEFAULT_SETTINGS } from './settings';
import { hashPassword } from './auth';
import { logActivity } from './log';

export async function companyByKey(key: string) {
  const db = await getDb();
  const [c] = await db.select().from(schema.companies).where(eq(schema.companies.key, key));
  return c ?? null;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'company';

export async function uniqueKey(name: string) {
  const base = slug(name);
  for (let i = 0; i < 50; i++) {
    const key = i ? `${base}-${i + 1}` : base;
    if (!(await companyByKey(key))) return key;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/** Start a new company from the sample setup (services, prices, areas, time windows), all editable later. */
export async function createCompany(input: { companyName: string; firstName: string; lastName: string; email: string; password: string; phone?: string; timezone?: string; currency?: string }) {
  const db = await getDb();
  const key = await uniqueKey(input.companyName);
  const config = structuredClone(sample) as unknown as CompanyConfig;
  config.id = key;
  config.company = { ...config.company, name: input.companyName.trim(), email: input.email.trim().toLowerCase(), phone: input.phone ?? '', timezone: input.timezone || config.company.timezone, currency: input.currency || config.company.currency };
  const [company] = await db.insert(schema.companies).values({ key, name: input.companyName.trim(), config, settings: structuredClone(DEFAULT_SETTINGS) }).returning();
  const [owner] = await db.insert(schema.users).values({
    companyId: company.id, role: 'owner', email: input.email.trim().toLowerCase(), passwordHash: await hashPassword(input.password),
    firstName: input.firstName.trim(), lastName: input.lastName.trim(), phone: input.phone ?? '',
  }).returning();
  await logActivity(company.id, owner, 'Created company', 'company', company.id, { key });
  return { company, owner };
}
