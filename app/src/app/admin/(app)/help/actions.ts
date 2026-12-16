'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { companyReply, createTicket } from '@/lib/support';

export async function newTicketAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const subject = String(fd.get('subject') ?? '').trim(), body = String(fd.get('body') ?? '').trim();
  if (!subject || !body) redirect(`/admin/help?error=${encodeURIComponent('Add a subject and a message.')}`);
  const t = await createTicket(company, user, subject, body);
  redirect(`/admin/help/${t.id}?msg=${encodeURIComponent("Sent. We'll reply here and by email.")}`);
}

export async function replyTicketAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const id = Number(fd.get('id')), body = String(fd.get('body') ?? '').trim();
  if (body) await companyReply(company, user, id, body);
  revalidatePath(`/admin/help/${id}`);
  redirect(`/admin/help/${id}`);
}
