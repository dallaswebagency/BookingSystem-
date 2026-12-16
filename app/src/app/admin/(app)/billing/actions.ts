'use server';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { billingPortal, startCheckout } from '@/lib/billing';

const back = (msg: string, error = false) => redirect(`/admin/billing?${error ? 'error' : 'msg'}=${encodeURIComponent(msg)}`);

export async function choosePlanAction(fd: FormData) {
  const { company, user } = await requireAdmin({ allowPaused: true });
  if (user.role !== 'owner') back('Only the owner can change the plan.', true);
  let url = '';
  try { url = await startCheckout(company, String(fd.get('plan') ?? ''), user.email); } catch (e) { back((e as Error).message, true); }
  redirect(url);
}

export async function manageCardAction() {
  const { company, user } = await requireAdmin({ allowPaused: true });
  if (user.role !== 'owner') back('Only the owner can change the card.', true);
  const url = await billingPortal(company);
  if (!url) back('Card details are managed by support for your account. Use Help to contact us.', true);
  redirect(url!);
}
