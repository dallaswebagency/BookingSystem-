import 'server-only';
import { headers } from 'next/headers';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Agency, Company } from '@/db/schema';

// White label: the name, colour and logo people see. CleanBook by default; an agency's own brand when the company
// belongs to a reselling agency, or when the app is opened on the agency's own domain.

export interface Brand { name: string; color: string; logoUrl: string; logoOnDark: string; supportEmail: string; agencyId: number | null; poweredBy: string }
export const PLATFORM_BRAND: Brand = { name: 'Cleaning Digital', color: '#C8102E', logoUrl: '/brand/logo.png', logoOnDark: '/brand/logo-white.png', supportEmail: process.env.SUPPORT_EMAIL || 'dv@dallaswebagency.us', agencyId: null, poweredBy: 'Cleaning Digital' };

const fromAgency = (a: Agency): Brand => ({ name: a.brandName || a.name, color: a.brandColor || PLATFORM_BRAND.color, logoUrl: a.logoUrl, logoOnDark: '', supportEmail: a.supportEmail || PLATFORM_BRAND.supportEmail, agencyId: a.id, poweredBy: a.brandName || a.name });

export async function agencyById(id: number | null | undefined) {
  if (!id) return null;
  const db = await getDb();
  const [a] = await db.select().from(schema.agencies).where(eq(schema.agencies.id, id));
  return a ?? null;
}

export async function brandForCompany(c: Pick<Company, 'agencyId'>): Promise<Brand> {
  const a = await agencyById(c.agencyId);
  return a ? fromAgency(a) : PLATFORM_BRAND;
}

/** The agency whose domain this request came in on, if any. */
export async function agencyForHost(): Promise<Agency | null> {
  const h = await headers();
  const host = (h.get('x-forwarded-host') || h.get('host') || '').split(':')[0].toLowerCase();
  if (!host) return null;
  const db = await getDb();
  const [a] = await db.select().from(schema.agencies).where(eq(schema.agencies.domain, host));
  return a ?? null;
}

export async function brandForHost(): Promise<Brand> {
  const a = await agencyForHost();
  return a ? fromAgency(a) : PLATFORM_BRAND;
}
