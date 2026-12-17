import 'server-only';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Booking, Company, User } from '@/db/schema';
import { withDefaults } from './settings';
import { duration, longDate, moneyFor, selectionSummary, windowLabel } from './format';
import { fullName } from './auth';
import { cardLink, quoteLink, rateLink } from './sign';
import { renderEmailHtml } from './email-html';
import { featureOn } from './platform';

// Email and SMS templates with short codes like {{customer_first_name}}.
// Each template can be switched off or rewritten per company (Settings > Notifications).
// Without SMTP or Twilio set up, messages are only written to the email log so nothing is lost while testing.

export type Audience = 'customer' | 'provider' | 'admin';
export interface Template { key: string; audience: Audience; name: string; subject: string; body: string; sms?: string }

export const TEMPLATES: Template[] = [
  { key: 'customer_welcome', audience: 'customer', name: 'New account / set password', subject: 'Set up your {{company_name}} account',
    body: 'Hi {{customer_first_name}},\n\nYour account with {{company_name}} is ready. Set your password to see and manage your bookings:\n{{set_password_link}}\n\nThis link works for 7 days.' },
  { key: 'customer_booking_confirmed', audience: 'customer', name: 'Booking confirmed', subject: 'Your cleaning is booked for {{booking_date}}',
    body: 'Hi {{customer_first_name}},\n\nThanks for booking with {{company_name}}. Here are the details:\n\n{{booking_details}}\n\nManage your booking: {{portal_link}}',
    sms: '{{company_name}}: you are booked for {{booking_date}}, arrival {{booking_time}}. Ref {{booking_ref}}.' },
  { key: 'customer_booking_modified', audience: 'customer', name: 'Booking modified', subject: 'Your booking {{booking_ref}} was updated',
    body: 'Hi {{customer_first_name}},\n\nYour booking was updated. The details now are:\n\n{{booking_details}}\n\nManage your booking: {{portal_link}}' },
  { key: 'customer_booking_cancelled', audience: 'customer', name: 'Booking cancelled', subject: 'Your booking {{booking_ref}} was cancelled',
    body: 'Hi {{customer_first_name}},\n\nYour booking on {{booking_date}} has been cancelled.{{cancel_fee_line}}\n\nBook again any time: {{portal_link}}' },
  { key: 'customer_reminder', audience: 'customer', name: 'Booking reminder (day before)', subject: 'Reminder: {{company_name}} visit {{booking_date}}',
    body: 'Hi {{customer_first_name}},\n\nA quick reminder that we arrive {{booking_date}} between {{booking_time}}.\n\n{{booking_details}}\n\nNeed to change something? {{portal_link}}',
    sms: 'Reminder from {{company_name}}: we arrive {{booking_date}}, {{booking_time}}. Reply or call {{company_phone}} with questions.' },
  { key: 'customer_rate_us', audience: 'customer', name: 'Rate us after the job', subject: 'How did we do?',
    body: 'Hi {{customer_first_name}},\n\nThanks for having us. How was your clean today? Tap a rating, it takes 5 seconds:\n\n{{rate_stars}}',
    sms: 'Thanks for choosing {{company_name}}! How was your clean? Tap to rate: {{rate_link}}' },
  { key: 'customer_rate_reminder', audience: 'customer', name: 'Rating reminder (not rated yet)', subject: 'Quick favour: how was your clean?',
    body: 'Hi {{customer_first_name}},\n\nWe would love to hear how your clean on {{booking_date}} went. One tap is all it takes:\n\n{{rate_stars}}',
    sms: '{{company_name}}: how did we do on {{booking_date}}? Tap to rate: {{rate_link}}' },
  { key: 'customer_win_back', audience: 'customer', name: 'Win-back (lapsed customer)', subject: 'We miss you at {{company_name}}', body: '{{message}}', sms: '{{message}}' },
  { key: 'customer_membership_started', audience: 'customer', name: 'Membership started', subject: 'Welcome to {{plan_name}}',
    body: 'Hi {{customer_first_name}},\n\nYou are now a {{plan_name}} member of {{company_name}} for {{plan_price}} a month. You get {{plan_discount}} off every clean, applied automatically.\n\nManage your plan: {{portal_link}}' },
  { key: 'customer_membership_receipt', audience: 'customer', name: 'Membership renewed', subject: 'Your {{plan_name}} membership renewed',
    body: 'Hi {{customer_first_name}},\n\nWe charged {{plan_price}} for this month of your {{plan_name}} membership. Thanks for being a member!\n\n{{portal_link}}' },
  { key: 'customer_membership_failed', audience: 'customer', name: 'Membership payment failed', subject: 'Please update your card for {{plan_name}}',
    body: 'Hi {{customer_first_name}},\n\nWe could not charge {{plan_price}} for your {{plan_name}} membership ({{error}}). Please update your card here: {{portal_link}}',
    sms: '{{company_name}}: your membership payment did not go through. Update your card: {{portal_link}}' },
  { key: 'customer_receipt', audience: 'customer', name: 'Receipt after charge', subject: 'Receipt for booking {{booking_ref}}',
    body: 'Hi {{customer_first_name}},\n\nWe charged {{charge_amount}} for your visit on {{booking_date}}.\n\n{{booking_details}}\n\nThank you!' },
  { key: 'customer_card_declined', audience: 'customer', name: 'Card declined', subject: 'Payment for booking {{booking_ref}} did not go through',
    body: 'Hi {{customer_first_name}},\n\nWe could not charge your card for {{booking_date}}. Please update your card here: {{portal_link}}' },

  { key: 'customer_add_card', audience: 'customer', name: 'Add card link', subject: 'Please add a card for your {{company_name}} booking',
    body: 'Hi {{customer_first_name}},\n\nPlease add a card for your booking on {{booking_date}}. You will only be charged after the job:\n{{card_link}}' },
  { key: 'customer_quote', audience: 'customer', name: 'Quote', subject: 'Your quote from {{company_name}}: {{booking_total}}',
    body: 'Hi {{customer_first_name}},\n\nHere is your quote:\n\n{{booking_details}}\n\nBook it in one click: {{quote_link}}' },
  { key: 'customer_invoice', audience: 'customer', name: 'Invoice', subject: 'Invoice {{invoice_number}} from {{company_name}}',
    body: 'Hi {{customer_first_name}},\n\nYour invoice {{invoice_number}} for {{invoice_total}} is ready{{invoice_due}}.\n\nView it: {{invoice_link}}' },
  { key: 'customer_gift_card', audience: 'customer', name: 'Gift card received', subject: '{{purchaser_name}} sent you a {{company_name}} gift card',
    body: 'Hi {{recipient_name}},\n\n{{purchaser_name}} sent you a {{gift_amount}} gift card for {{company_name}}.\n\n{{gift_message}}\n\nYour code: {{gift_code}}\nBook here: {{book_link}}' },
  { key: 'customer_referral_credit', audience: 'customer', name: 'Referral credit earned', subject: 'You earned {{credit_amount}} with {{company_name}}',
    body: 'Hi {{customer_first_name}},\n\nYour friend just had their first clean with us, so we added {{credit_amount}} to your account. It comes off your next booking automatically.' },
  { key: 'lead_follow_up', audience: 'customer', name: 'Abandoned booking follow-up', subject: '{{subject}}', body: '{{message}}', sms: '{{message}}' },
  { key: 'provider_welcome', audience: 'provider', name: 'New provider account', subject: 'Your {{company_name}} provider account',
    body: 'Hi {{provider_first_name}},\n\nYou have been added as a service provider at {{company_name}}. Set your password to see your jobs:\n{{set_password_link}}' },
  { key: 'provider_new_job', audience: 'provider', name: 'New job assigned', subject: 'New job {{booking_date}}',
    body: 'Hi {{provider_first_name}},\n\nYou have a new job:\n\n{{booking_details}}\n\nSee it in your dashboard: {{pro_link}}',
    sms: 'New {{company_name}} job: {{booking_date}} {{booking_time}}, {{booking_city}}.' },
  { key: 'provider_job_modified', audience: 'provider', name: 'Job modified', subject: 'Job {{booking_ref}} changed',
    body: 'Hi {{provider_first_name}},\n\nOne of your jobs changed:\n\n{{booking_details}}\n\n{{pro_link}}' },
  { key: 'provider_job_cancelled', audience: 'provider', name: 'Job cancelled', subject: 'Job {{booking_ref}} cancelled',
    body: 'Hi {{provider_first_name}},\n\nThe job on {{booking_date}} ({{booking_time}}) was cancelled or moved to someone else.' },
  { key: 'provider_unassigned_job', audience: 'provider', name: 'New job in unassigned folder', subject: 'Open job {{booking_date}}: want it?',
    body: 'Hi {{provider_first_name}},\n\nA job is open on {{booking_date}} ({{booking_time}}) in {{booking_city}}. First to take it gets it:\n{{pro_link}}' },
  { key: 'provider_reminder', audience: 'provider', name: 'One day reminder', subject: 'Tomorrow: {{booking_time}}',
    body: 'Hi {{provider_first_name}},\n\nReminder for tomorrow:\n\n{{booking_details}}' },

  { key: 'admin_new_booking', audience: 'admin', name: 'New booking', subject: 'New booking {{booking_ref}}: {{customer_name}}',
    body: 'New booking from {{customer_name}} ({{customer_email}}, {{customer_phone}}).\n\n{{booking_details}}\n\nOpen: {{admin_link}}' },
  { key: 'admin_unassigned', audience: 'admin', name: 'New booking in unassigned folder', subject: 'Unassigned: {{booking_date}} {{customer_name}}',
    body: 'A booking needs a provider.\n\n{{booking_details}}\n\nAssign it: {{admin_link}}' },
  { key: 'admin_booking_modified', audience: 'admin', name: 'Booking modified', subject: 'Booking {{booking_ref}} changed',
    body: '{{actor_name}} changed booking {{booking_ref}}.\n\n{{booking_details}}\n\n{{admin_link}}' },
  { key: 'admin_booking_cancelled', audience: 'admin', name: 'Booking cancelled', subject: 'Cancelled: {{booking_ref}} {{customer_name}}',
    body: '{{actor_name}} cancelled booking {{booking_ref}} on {{booking_date}}. Reason: {{cancel_reason}}.{{cancel_fee_line}}\n\n{{admin_link}}' },
  { key: 'admin_unassigned_soon', audience: 'admin', name: 'Unassigned booking starts in under 12 hours', subject: 'Still unassigned: {{booking_date}} {{booking_time}}',
    body: 'Booking {{booking_ref}} for {{customer_name}} starts soon and has no provider.\n\n{{admin_link}}' },
  { key: 'admin_card_declined', audience: 'admin', name: 'Declined card', subject: 'Card declined: {{booking_ref}}',
    body: 'Charging {{charge_amount}} for {{customer_name}} failed: {{error}}\n\n{{admin_link}}' },
  { key: 'admin_new_lead', audience: 'admin', name: 'New lead (contact form, quote request, applicant)', subject: 'New {{lead_kind}}: {{lead_name}}',
    body: '{{lead_name}} ({{lead_email}}, {{lead_phone}}) sent:\n\n{{lead_message}}\n\nOpen: {{lead_link}}' },
  { key: 'admin_gift_card', audience: 'admin', name: 'Gift card sold', subject: 'Gift card sold: {{gift_amount}}',
    body: '{{purchaser_name}} bought a {{gift_amount}} gift card for {{recipient_name}}. Code {{gift_code}}.' },
  { key: 'admin_sms_received', audience: 'admin', name: 'New text message from a customer', subject: 'Text from {{from_name}}',
    body: '{{from_name}} ({{from_phone}}) texted:\n\n"{{text}}"\n\nReply from your inbox: {{inbox_link}}' },
  { key: 'admin_membership_started', audience: 'admin', name: 'New member', subject: 'New {{plan_name}} member: {{customer_name}}',
    body: '{{customer_name}} joined {{plan_name}} at {{plan_price}} a month.' },
  { key: 'admin_membership_manual', audience: 'admin', name: 'Membership due (paid by cash/invoice)', subject: 'Collect {{plan_price}} from {{customer_name}}',
    body: '{{customer_name}} is on {{plan_name}}, billed by the office. This month\'s {{plan_price}} is due.' },
  { key: 'admin_membership_failed', audience: 'admin', name: 'Membership payment failed', subject: 'Membership payment failed: {{customer_name}}',
    body: 'Charging {{plan_price}} for {{customer_name}} ({{plan_name}}) failed: {{error}}. The plan {{status}}.' },
  { key: 'admin_poor_rating', audience: 'admin', name: 'Poor rating (3 stars or lower)', subject: '{{rating}} star rating from {{customer_name}}',
    body: '{{customer_name}} rated booking {{booking_ref}} {{rating}}/5.\n\n"{{review}}"\n\nProvider: {{provider_name}}\n{{admin_link}}' },
];

export const templateByKey = (k: string) => TEMPLATES.find((t) => t.key === k)!;

const appUrl = () => (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');

export function bookingVars(company: Company, b: Booking, customer?: User | null, provider?: User | null): Record<string, string> {
  const config = company.config;
  const fmt = moneyFor(config);
  const s = selectionSummary(config, b.selection);
  const details = [
    `Reference: ${b.reference}`,
    `Date: ${longDate(b.date, config.company.locale)}`,
    `Arrival: ${windowLabel(config, b.windowId)}`,
    `Service: ${s.service}, ${s.freq}`,
    `Home: ${s.rooms}`,
    s.extras.length ? `Extras: ${s.extras.join(', ')}` : '',
    `Length: about ${duration(b.durationMin + b.timeAdjustMin)}`,
    `Address: ${b.address.line1}${b.address.unit ? ' #' + b.address.unit : ''}, ${b.address.city} ${b.address.postalCode}`,
    `Total: ${fmt(b.totalCents)}`,
  ].filter(Boolean).join('\n');
  return {
    company_name: config.company.name, company_phone: config.company.phone ?? '', company_email: config.company.email ?? '',
    booking_ref: b.reference, booking_date: longDate(b.date, config.company.locale), booking_time: windowLabel(config, b.windowId),
    booking_city: b.address.city, booking_total: fmt(b.totalCents), booking_details: details,
    customer_first_name: customer?.firstName ?? '', customer_name: customer ? fullName(customer) : '', customer_email: customer?.email ?? '', customer_phone: customer?.phone ?? '',
    provider_first_name: provider?.firstName ?? '', provider_name: provider ? fullName(provider) : 'Unassigned',
    portal_link: `${appUrl()}/portal/${company.key}`, pro_link: `${appUrl()}/pro/${company.key}`, admin_link: `${appUrl()}/admin/bookings/${b.id}`,
    rate_link: rateLink(company.key, b.reference),
    rate_stars: [5, 4, 3, 2, 1].map((n) => `${'★'.repeat(n)}${'☆'.repeat(5 - n)}  ${['', 'Poor', 'Not great', 'Okay', 'Good', 'Loved it'][n]}: ${rateLink(company.key, b.reference, n)}`).join('\n'),
    card_link: cardLink(company.key, b.reference), quote_link: quoteLink(company.key, b.reference), book_link: `${appUrl()}/book/${company.key}`,
    cancel_reason: b.cancelReason ?? '', cancel_fee_line: b.cancelFeeCents ? ` A cancellation fee of ${fmt(b.cancelFeeCents)} applies.` : '',
  };
}

const fill = (text: string, vars: Record<string, string>) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '');

export const SHORT_CODES = [
  'company_name', 'company_phone', 'company_email', 'booking_ref', 'booking_date', 'booking_time', 'booking_city', 'booking_total', 'booking_details',
  'customer_first_name', 'customer_name', 'customer_email', 'customer_phone', 'provider_first_name', 'provider_name',
  'portal_link', 'pro_link', 'admin_link', 'rate_link', 'rate_stars', 'location_name', 'card_link', 'quote_link', 'invoice_link', 'invoice_number', 'invoice_total', 'book_link', 'gift_code', 'credit_amount', 'set_password_link', 'cancel_reason', 'cancel_fee_line', 'charge_amount', 'rating', 'review',
];

/** The address emails come from. EMAIL_FROM can be "bookings@x.com" or "Name <bookings@x.com>"; the company's own name is shown. */
function fromHeader(name: string) {
  const raw = process.env.EMAIL_FROM || 'no-reply@example.com';
  const addr = raw.match(/<([^>]+)>/)?.[1] ?? raw.trim();
  return name ? `"${name.replace(/["\\]/g, '')}" <${addr}>` : raw;
}

/** How mail leaves the platform: a full SMTP_URL, or just a Resend API key (RESEND_API_KEY) using Resend's SMTP server. */
function mailTransport(): string | { host: string; port: number; secure: boolean; auth: { user: string; pass: string } } | null {
  if (process.env.SMTP_URL) return process.env.SMTP_URL;
  const key = process.env.RESEND_API_KEY?.trim();
  return key ? { host: 'smtp.resend.com', port: 465, secure: true, auth: { user: 'resend', pass: key } } : null;
}
export const emailConfigured = () => mailTransport() !== null;

async function sendEmail(to: string, subject: string, body: string, opts: { replyTo?: string; html?: string; fromName?: string } = {}): Promise<{ status: 'sent' | 'logged' | 'failed'; error?: string }> {
  const transport = mailTransport();
  if (!transport) return { status: 'logged' };
  try {
    const nodemailer = await import('nodemailer');
    const t = nodemailer.createTransport(transport);
    await t.sendMail({ from: fromHeader(opts.fromName ?? ''), to, subject, text: body, html: opts.html, replyTo: opts.replyTo });
    return { status: 'sent' };
  } catch (e) { return { status: 'failed', error: (e as Error).message }; }
}

/** The designed HTML version of an email, in the company's logo, colours and footer (Settings > Email design). */
export function brandedHtml(company: Company, subject: string, body: string, opts: { canRemoveBranding?: boolean; poweredBy?: string } = {}) {
  const settings = withDefaults(company.settings);
  const c = company.config.company;
  const brand = { ...settings.emailBrand, showPoweredBy: opts.canRemoveBranding === false ? true : settings.emailBrand.showPoweredBy, poweredBy: opts.poweredBy };
  return renderEmailHtml({ brand, company: { name: c.name, logo: c.logo, brandColor: c.brandColor, phone: c.phone, email: c.email }, subject, body });
}
/** Branded email HTML with the plan's branding rule and the reseller's name in the footer. */
async function companyHtml(company: Company, subject: string, body: string) {
  const { brandForCompany } = await import('./brand');
  const [canRemoveBranding, b] = await Promise.all([featureOn(company, 'removeBranding'), brandForCompany(company)]);
  return brandedHtml(company, subject, body, { canRemoveBranding, poweredBy: b.poweredBy });
}

/**
 * Emails from the platform itself (trial reminders, billing, support replies, announcements) in Cleaning Digital's own
 * design, or the reseller agency's brand. Logged in the company's email log when a company is given.
 */
export async function sendSystemEmail(to: string, subject: string, body: string, opts: { companyId?: number; brandName?: string; brandColor?: string; logoUrl?: string; template?: string } = {}) {
  const name = opts.brandName || 'Cleaning Digital';
  const logo = opts.logoUrl ?? '/brand/logo.png';
  const html = renderEmailHtml({
    brand: { ...withDefaults(null).emailBrand, logoUrl: logo.startsWith('/') ? `${appUrl()}${logo}` : logo, logoWidth: 200, brandColor: opts.brandColor ?? '#C8102E', signature: `The ${name} team`, showPoweredBy: false },
    company: { name }, subject, body,
  });
  const r = await sendEmail(to, subject, body, { html, fromName: name });
  if (opts.companyId) {
    const db = await getDb();
    await db.insert(schema.messages).values({ companyId: opts.companyId, channel: 'email', template: opts.template ?? 'platform', to, subject, body, status: r.status, error: r.error ?? null });
  }
  return r;
}

/** Send any one-off email (test emails, invoices) in the company's design. */
export async function sendBrandedEmail(company: Company, to: string, subject: string, body: string) {
  const brand = withDefaults(company.settings).emailBrand;
  return sendEmail(to, subject, body, { replyTo: company.config.company.email, html: brand.html ? await companyHtml(company, subject, body) : undefined, fromName: brand.fromName || company.config.company.name });
}

export const phoneKey = (p: string) => p.replace(/\D/g, '').slice(-10);

export async function sendSms(company: Company, to: string, body: string): Promise<{ status: 'sent' | 'logged' | 'failed'; error?: string }> {
  if (!(await featureOn(company, 'sms'))) return { status: 'logged', error: 'Text messages are not in your plan' };
  const { twilioSid, twilioToken, from } = withDefaults(company.settings).sms;
  if (!twilioSid || !twilioToken || !from) return { status: 'logged' };
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: to, From: from, Body: body }),
    });
    return res.ok ? { status: 'sent' } : { status: 'failed', error: `Twilio ${res.status}` };
  } catch (e) { return { status: 'failed', error: (e as Error).message }; }
}

/** Send one template to one person (email, and SMS when the template has an SMS version and it's switched on). */
export async function notify(company: Company, key: string, to: { email?: string; phone?: string; smsOptIn?: boolean; userId?: number }, vars: Record<string, string>, bookingId?: number) {
  const t = templateByKey(key);
  const settings = withDefaults(company.settings);
  const cfg = Object.assign({ email: true, sms: !!t.sms }, settings.notifications[key] ?? {}) as { email: boolean; sms: boolean; subject?: string; body?: string };
  const db = await getDb();
  if (cfg.email && to.email) {
    const subject = fill(cfg.subject || t.subject, vars), body = fill(cfg.body || t.body, vars);
    const brand = settings.emailBrand;
    const r = await sendEmail(to.email, subject, body, { replyTo: company.config.company.email, html: brand.html ? await companyHtml(company, subject, body) : undefined, fromName: brand.fromName || company.config.company.name });
    await db.insert(schema.messages).values({ companyId: company.id, channel: 'email', template: key, to: to.email, subject, body, status: r.status, error: r.error ?? null, bookingId: bookingId ?? null });
  }
  if (cfg.sms && t.sms && to.phone && to.smsOptIn !== false) {
    const body = fill(t.sms, vars);
    const r = await sendSms(company, to.phone, body);
    await db.insert(schema.messages).values({ companyId: company.id, channel: 'sms', template: key, to: to.phone, body, status: r.status, error: r.error ?? null, bookingId: bookingId ?? null, peer: phoneKey(to.phone), userId: to.userId ?? null });
  }
  // Providers also get a push alert on their phone when they've installed the staff app.
  if (t.audience === 'provider' && to.userId && (cfg.email || cfg.sms)) {
    const { pushToUser } = await import('./push');
    const title = fill(t.subject, vars);
    const url = bookingId ? `/pro/${company.key}/jobs/${bookingId}` : `/pro/${company.key}`;
    await pushToUser(to.userId, { title, body: fill(t.sms ?? t.subject, vars), url, tag: bookingId ? `job-${bookingId}` : key }).catch(() => undefined);
  }
}

/** Admin emails go to the owner and every active staff member. */
export async function notifyAdmins(company: Company, key: string, vars: Record<string, string>, bookingId?: number) {
  const db = await getDb();
  const admins = (await db.select().from(schema.users).where(eq(schema.users.companyId, company.id)))
    .filter((u) => (u.role === 'owner' || u.role === 'staff') && u.active);
  for (const a of admins) await notify(company, key, { email: a.email }, vars, bookingId);
}

/** The common case: tell the customer, the provider and the admins about a booking event. */
export async function notifyBooking(company: Company, b: Booking, events: { customer?: string; provider?: string; admin?: string }, extra: Record<string, string> = {}) {
  const db = await getDb();
  const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  const provider = b.providerId ? (await db.select().from(schema.users).where(eq(schema.users.id, b.providerId)))[0] : null;
  const vars = { ...bookingVars(company, b, customer, provider), ...extra };
  if (b.locationId) {
    const [loc] = await db.select().from(schema.locations).where(eq(schema.locations.id, b.locationId));
    if (loc) Object.assign(vars, { location_name: loc.name, ...(loc.phone ? { company_phone: loc.phone } : {}), ...(loc.email ? { company_email: loc.email } : {}) });
  }
  if (events.customer && customer && !b.flags.noCustomerEmails && customer.profile.emailOptIn !== false)
    await notify(company, events.customer, { email: customer.email, phone: customer.phone, smsOptIn: customer.profile.smsOptIn, userId: customer.id }, vars, b.id);
  if (events.provider && provider && !b.flags.noProviderEmails)
    await notify(company, events.provider, { email: provider.email, phone: provider.phone, userId: provider.id }, vars, b.id);
  if (events.admin) await notifyAdmins(company, events.admin, vars, b.id);
}

/** A few filled-in examples for the email design preview. */
export function sampleEmails(company: Company): { key: string; name: string; subject: string; body: string }[] {
  const settings = withDefaults(company.settings);
  const base = appUrl();
  const vars: Record<string, string> = {
    company_name: company.config.company.name, company_phone: company.config.company.phone ?? '', company_email: company.config.company.email ?? '',
    booking_ref: 'SPA-7Q2KX', booking_date: 'Friday, March 6, 2027', booking_time: '9:00 AM to 11:00 AM', booking_city: 'Calgary', booking_total: '$189.00',
    booking_details: ['Reference: SPA-7Q2KX', 'Date: Friday, March 6, 2027', 'Arrival: 9:00 AM to 11:00 AM', 'Service: Standard clean, every 2 weeks', 'Home: 3 bed, 2 bath', 'Extras: Inside fridge', 'Length: about 3 hr', 'Address: 100 Maple St, Calgary T2A 1B1', 'Total: $189.00'].join('\n'),
    customer_first_name: 'Olivia', customer_name: 'Olivia Brown', customer_email: 'olivia@example.com', customer_phone: '(403) 555-0210', provider_first_name: 'Maria', provider_name: 'Maria Lopez',
    portal_link: `${base}/portal/${company.key}`, admin_link: `${base}/admin/bookings/1`, pro_link: `${base}/pro/${company.key}`, quote_link: `${base}/q/${company.key}/SPA-7Q2KX`, card_link: `${base}/card/${company.key}/SPA-7Q2KX`,
    book_link: `${base}/book/${company.key}`, rate_link: `${base}/r/${company.key}/SPA-7Q2KX`,
    rate_stars: [5, 4, 3, 2, 1].map((n) => `${'★'.repeat(n)}${'☆'.repeat(5 - n)}  ${['', 'Poor', 'Not great', 'Okay', 'Good', 'Loved it'][n]}: ${base}/r/${company.key}/SPA-7Q2KX?s=${n}`).join('\n'),
    set_password_link: `${base}/portal/${company.key}/set-password?t=sample`, charge_amount: '$189.00', error: 'Your card was declined.', cancel_reason: 'Schedule change', cancel_fee_line: '',
  };
  return ['customer_booking_confirmed', 'customer_reminder', 'customer_rate_us', 'customer_quote', 'customer_welcome', 'admin_new_booking'].map((key) => {
    const t = templateByKey(key);
    const cur = settings.notifications[key] ?? {};
    return { key, name: t.name, subject: fill(cur.subject || t.subject, vars), body: fill(cur.body || t.body, vars) };
  });
}
