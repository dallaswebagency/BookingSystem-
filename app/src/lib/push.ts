import 'server-only';
import { eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@/db';

// Web Push for the staff app. The keys are made once and kept in the database, so there's nothing to set up.
// (Set VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY to use your own.)

let cached: { publicKey: string; privateKey: string } | null = null;

export async function vapidKeys() {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  if (cached) return cached;
  const db = await getDb();
  const [row] = await db.select().from(schema.appKeys).where(eq(schema.appKeys.key, 'vapid'));
  if (row) return (cached = { publicKey: row.value.publicKey, privateKey: row.value.privateKey });
  const webpush = (await import('web-push')).default;
  const k = webpush.generateVAPIDKeys();
  await db.insert(schema.appKeys).values({ key: 'vapid', value: { publicKey: k.publicKey, privateKey: k.privateKey } }).onConflictDoNothing();
  const [again] = await db.select().from(schema.appKeys).where(eq(schema.appKeys.key, 'vapid'));
  return (cached = { publicKey: again.value.publicKey, privateKey: again.value.privateKey });
}

export async function saveSubscription(companyId: number, userId: number, sub: { endpoint: string; keys: { p256dh: string; auth: string } }, userAgent = '') {
  if (!/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) throw new Error('Bad subscription');
  const db = await getDb();
  await db.insert(schema.pushSubscriptions).values({ companyId, userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, userAgent: userAgent.slice(0, 300) })
    .onConflictDoUpdate({ target: schema.pushSubscriptions.endpoint, set: { userId, companyId, p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
}

export async function removeSubscription(endpoint: string) {
  const db = await getDb();
  await db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.endpoint, endpoint));
}

export async function pushToUser(userId: number, msg: { title: string; body: string; url: string; tag?: string }) {
  const db = await getDb();
  const subs = await db.select().from(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.userId, userId));
  if (!subs.length) return 0;
  const webpush = (await import('web-push')).default;
  const k = await vapidKeys();
  const contact = process.env.EMAIL_FROM?.match(/[^<\s]+@[^>\s]+/)?.[0] ?? 'admin@example.com';
  webpush.setVapidDetails(`mailto:${contact}`, k.publicKey, k.privateKey);
  const dead: number[] = [];
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 86400, urgency: 'high' });
      sent++;
    } catch (e) { const code = (e as { statusCode?: number }).statusCode; if (code === 404 || code === 410) dead.push(s.id); }
  }));
  if (dead.length) await db.delete(schema.pushSubscriptions).where(inArray(schema.pushSubscriptions.id, dead));
  return sent;
}
