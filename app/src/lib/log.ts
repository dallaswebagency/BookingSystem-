import 'server-only';
import { getDb, schema } from '@/db';
import type { User } from '@/db/schema';
import { fullName } from './auth';

/** Every change anyone makes goes here, so the owner can see who did what (System Logs). */
export async function logActivity(
  companyId: number,
  actor: User | null,
  action: string,
  entity: string,
  entityId: number | null,
  details: Record<string, unknown> = {},
) {
  const db = await getDb();
  await db.insert(schema.activityLogs).values({
    companyId, actorId: actor?.id ?? null, actorName: actor ? `${fullName(actor)} (${actor.role})` : 'System', action, entity, entityId, details,
  });
}
