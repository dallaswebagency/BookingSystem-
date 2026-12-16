import 'server-only';
import { and, asc, eq } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { getDb, schema } from '@/db';
import type { Company, Location, User } from '@/db/schema';
import { normalizePostal } from '@engine/pricing.ts';

// Locations (branches): each has the postal codes it covers, its own phone and email, a price adjustment
// against the main price list, and its own providers. A booking belongs to the location that covers its postal code.

export async function listLocations(companyId: number, activeOnly = false) {
  const db = await getDb();
  const rows = await db.select().from(schema.locations).where(eq(schema.locations.companyId, companyId)).orderBy(asc(schema.locations.name));
  return activeOnly ? rows.filter((l) => l.active) : rows;
}

/** Longest matching postal prefix wins, so "T3A" beats "T3". */
export function matchLocation(locations: Location[], postal: string): Location | null {
  const pc = normalizePostal(postal || '');
  if (!pc) return null;
  let best: Location | null = null, len = -1;
  for (const l of locations) {
    if (!l.active) continue;
    for (const p of l.postalPrefixes) {
      const n = normalizePostal(p);
      if (n && pc.startsWith(n) && n.length > len) { best = l; len = n.length; }
    }
  }
  return best;
}

export async function locationForPostal(companyId: number, postal: string) {
  return matchLocation(await listLocations(companyId, true), postal);
}

export async function locationById(companyId: number, id: number | null | undefined) {
  if (!id) return null;
  const db = await getDb();
  const [l] = await db.select().from(schema.locations).where(and(eq(schema.locations.companyId, companyId), eq(schema.locations.id, id)));
  return l ?? null;
}

/** The location the admin is looking at: staff tied to a location always see theirs, others pick one in the header. */
export async function adminLocationId(user: User): Promise<number | null> {
  if (user.locationId) return user.locationId;
  const v = (await cookies()).get('cb_loc')?.value;
  return v && /^\d+$/.test(v) ? Number(v) : null;
}

/** Shape the booking form needs to show the same price the server will charge. */
export async function locationsForWidget(company: Company) {
  return (await listLocations(company.id, true)).map((l) => ({ name: l.name, prefixes: l.postalPrefixes, adjustBps: l.priceAdjustBps, phone: l.phone }));
}
