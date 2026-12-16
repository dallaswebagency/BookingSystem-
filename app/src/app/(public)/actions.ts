'use server';
import { redirect } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { companyByKey } from '@/lib/company';
import { createLead } from '@/lib/leads';
import { notifyAdmins } from '@/lib/notify';
import { withDefaults } from '@/lib/settings';
import { giftCode } from '@/lib/discounts';
import { stripeFor } from '@/lib/payments';
import { sign, verify } from '@/lib/sign';
import { rateLimited } from '@/lib/api';
import { headers } from 'next/headers';
import { promoteDraft } from '@/lib/bookings';
import { isBookable } from '@/lib/schedule';
import { logActivity } from '@/lib/log';

const str = (fd: FormData, k: string, n = 500) => String(fd.get(k) ?? '').trim().slice(0, n);
const appUrl = () => (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
async function ipLimited(tag: string) { const h = await headers(); return rateLimited(`${tag}|${h.get('x-forwarded-for')?.split(',')[0] ?? 'local'}`, 8); }

export async function contactAction(fd: FormData) {
  const key = str(fd, 'key'), kind = str(fd, 'kind') === 'applicant' ? 'applicant' : 'contact';
  const page = kind === 'applicant' ? 'apply' : 'contact';
  const company = await companyByKey(key);
  if (!company) redirect('/');
  if (str(fd, 'website') || (await ipLimited(`contact|${key}`))) redirect(`/${page}/${key}?sent=1`);
  const firstName = str(fd, 'firstName', 80), email = str(fd, 'email', 200).toLowerCase(), phone = str(fd, 'phone', 40), message = str(fd, 'message', 3000);
  if (!firstName || (!EMAIL.test(email) && phone.replace(/\D/g, '').length < 7)) redirect(`/${page}/${key}?error=${encodeURIComponent('Please add your name and an email or phone number.')}`);
  const data: Record<string, unknown> = { message };
  for (const k of ['service', 'city', 'experience', 'availability', 'car', 'bedrooms']) if (fd.get(k)) data[k] = str(fd, k, 300);
  const lead = await createLead(company, { kind, firstName, lastName: str(fd, 'lastName', 80), email, phone, data, note: message || undefined }, null);
  await notifyAdmins(company, 'admin_new_lead', { lead_kind: kind === 'applicant' ? 'provider applicant' : 'contact request', lead_name: `${firstName} ${str(fd, 'lastName', 80)}`.trim(), lead_email: email, lead_phone: phone, lead_message: [message, ...Object.entries(data).filter(([k]) => k !== 'message').map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join('\n'), lead_link: `${appUrl()}/admin/leads/${lead.id}` });
  redirect(`/${page}/${key}?sent=1`);
}

export async function buyGiftCardAction(fd: FormData) {
  const key = str(fd, 'key');
  const company = await companyByKey(key);
  if (!company) redirect('/');
  const s = withDefaults(company.settings).marketing;
  const amount = Math.round(Number(fd.get('amount')) * 100);
  const back = (e: string): never => redirect(`/gift/${key}?error=${encodeURIComponent(e)}`);
  if (!s.giftCardsEnabled) back('Gift cards are not available right now.');
  if (!(amount >= s.giftCardMin * 100) || amount > 500000) back(`Choose an amount of at least ${s.giftCardMin}.`);
  const purchaserEmail = str(fd, 'purchaserEmail', 200).toLowerCase(), recipientEmail = str(fd, 'recipientEmail', 200).toLowerCase();
  if (!str(fd, 'purchaserName') || !EMAIL.test(purchaserEmail) || !str(fd, 'recipientName') || !EMAIL.test(recipientEmail)) back('Add both names and valid emails.');
  if (await ipLimited(`gift|${key}`)) back('Too many tries. Please wait a few minutes.');
  const db = await getDb();
  const [g] = await db.insert(schema.giftCards).values({ companyId: company.id, code: giftCode(), initialCents: amount, balanceCents: amount, purchaserName: str(fd, 'purchaserName', 120), purchaserEmail, recipientName: str(fd, 'recipientName', 120), recipientEmail, message: str(fd, 'message', 1000), paid: false }).returning();
  redirect(`/gift/${key}?pay=${g.id}&t=${sign('gift', String(g.id))}`);
}

/** Quote link: the customer books the saved quote with one click. */
export async function acceptQuoteAction(fd: FormData) {
  const key = str(fd, 'key'), ref = str(fd, 'ref'), t = str(fd, 't');
  const company = await companyByKey(key);
  if (!company || !verify('quote', ref, t)) redirect('/');
  const db = await getDb();
  const [b] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.companyId, company.id), eq(schema.bookings.reference, ref)));
  const back = (q: string): never => redirect(`/q/${key}/${ref}?t=${t}&${q}`);
  if (!b || b.status !== 'draft') back('error=' + encodeURIComponent('This quote has already been booked or has expired.'));
  if (!(await isBookable(company, b.date, b.windowId))) back('error=' + encodeURIComponent('That time is no longer free. Call us and we will find another.'));
  const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  await logActivity(company.id, customer, 'Accepted quote', 'booking', b.id);
  await promoteDraft(company, b.id, customer);
  back('booked=1');
}

/** Rating from the one-tap link in the thank-you email or text. */
export async function rateByLinkAction(key: string, ref: string, t: string, stars: number, comment: string | null): Promise<{ ok: boolean; message: string }> {
  const company = await companyByKey(key);
  if (!company || !verify('rate', ref, t)) return { ok: false, message: 'This link is not valid any more.' };
  const n = Math.round(Number(stars));
  if (!(n >= 1 && n <= 5)) return { ok: false, message: 'Pick a star rating.' };
  if (await ipLimited(`rate|${ref}`)) return { ok: false, message: 'Too many tries. Please wait a minute.' };
  const db = await getDb();
  const [b] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.companyId, company.id), eq(schema.bookings.reference, ref)));
  if (!b || b.status !== 'completed') return { ok: false, message: 'You can rate this visit once it is done.' };
  const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  const { recordRating } = await import('@/lib/reviews');
  await recordRating(company, b, customer, n, comment === null ? null : String(comment).slice(0, 2000), 'link');
  return { ok: true, message: 'Saved' };
}
