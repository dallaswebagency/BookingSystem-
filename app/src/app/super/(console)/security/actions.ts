'use server';
import { revalidatePath } from 'next/cache';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireSuper, audit } from '@/lib/super';

import { checkCode, newBackupCodes, seal, unseal } from '@/lib/totp';
import { passCode } from '@/lib/twostep';

type Res = { error?: string; codes?: string[] } | undefined;

export async function enableTwoFactorAction(_: Res, fd: FormData): Promise<Res> {
  const user = await requireSuper();
  if (user.twoFactor) return { error: 'Two-step login is already on.' };
  const secret = unseal(String(fd.get('sealed') ?? ''));
  if (!secret) return { error: 'The setup expired. Reload the page and scan again.' };
  if (!checkCode(secret, String(fd.get('code') ?? ''))) return { error: 'That code did not match. Check the newest code in your app.' };
  const { codes, hashes } = newBackupCodes();
  const db = await getDb();
  await db.update(schema.superAdmins).set({ twoFactor: { secret: seal(secret), backup: hashes, enabledAt: new Date().toISOString() } }).where(eq(schema.superAdmins.id, user.id));
  await audit(user, 'Turned on two-step login');
  revalidatePath('/super/security');
  return { codes };
}
export async function disableTwoFactorAction(_: Res, fd: FormData): Promise<Res> {
  const user = await requireSuper();
  if (!user.twoFactor) return { error: 'Two-step login is already off.' };
  if (!passCode(user.twoFactor, String(fd.get('code') ?? ''))) return { error: 'That code did not work.' };
  const db = await getDb();
  await db.update(schema.superAdmins).set({ twoFactor: null }).where(eq(schema.superAdmins.id, user.id));
  await audit(user, 'Turned off two-step login');
  revalidatePath('/super/security');
  return {};
}
export async function newBackupCodesAction(_: Res, fd: FormData): Promise<Res> {
  const user = await requireSuper();
  if (!user.twoFactor) return { error: 'Turn on two-step login first.' };
  const secret = unseal(user.twoFactor.secret);
  if (!secret || !checkCode(secret, String(fd.get('code') ?? ''))) return { error: 'Enter the current code from your app.' };
  const { codes, hashes } = newBackupCodes();
  const db = await getDb();
  await db.update(schema.superAdmins).set({ twoFactor: { ...user.twoFactor, backup: hashes } }).where(eq(schema.superAdmins.id, user.id));
  return { codes };
}
