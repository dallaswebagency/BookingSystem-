import { pgTable, serial, integer, text, boolean, timestamp, jsonb, index, uniqueIndex } from 'drizzle-orm/pg-core';
import type { CompanyConfig, Quote, Selection } from '@engine/types.ts';
import type { CompanySettings } from '@/lib/settings';

export type Role = 'owner' | 'staff' | 'customer' | 'provider';

export const companies = pgTable('companies', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(), // public, sits in the embed code
  name: text('name').notNull(),
  config: jsonb('config').$type<CompanyConfig>().notNull(), // pricing + form, same shape as fixtures/sample-company.json
  settings: jsonb('settings').$type<CompanySettings>().notNull(), // store options
  allowedOrigins: jsonb('allowed_origins').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  // Set by the platform super admin: a suspended company can't log in or take online bookings.
  status: text('status').$type<'active' | 'suspended'>().notNull().default('active'),
  suspendedReason: text('suspended_reason'),
  suspendedAt: timestamp('suspended_at', { withTimezone: true }),
  // Subscription to CleanBook itself (Settings > Billing), managed from the platform admin.
  plan: text('plan').notNull().default('trial'),
  billingStatus: text('billing_status').$type<BillingStatus>().notNull().default('trialing'),
  trialEndsAt: timestamp('trial_ends_at', { withTimezone: true }),
  currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
  pastDueSince: timestamp('past_due_since', { withTimezone: true }),
  stripeCustomerId: text('stripe_customer_id'),
  stripeSubscriptionId: text('stripe_subscription_id'),
  billingFlags: jsonb('billing_flags').$type<Record<string, string>>().notNull().default({}),
  agencyId: integer('agency_id'), // white label: the agency that resells to this company
  lastActiveAt: timestamp('last_active_at', { withTimezone: true }),
  // Card payments through the company's own Stripe. Off until the platform admin turns it on.
  onlinePayments: boolean('online_payments').notNull().default(false),
});
export type BillingStatus = 'trialing' | 'active' | 'past_due' | 'cancelled' | 'expired' | 'comped';

export interface Address { line1: string; unit?: string; city: string; postalCode: string }
export interface WeeklyHours { [weekday: string]: { start: string; end: string } | null } // '0'..'6'
export interface ProviderProfile {
  serviceIds?: string[]; // empty or missing = all services
  areaPrefixes?: string[]; // empty or missing = all areas
  frequencyIds?: string[]; // empty or missing = all frequencies (e.g. untick recurring)
  payType?: 'fixed' | 'percent' | 'hourly';
  payRate?: number; // dollars, percent, or dollars per hour
  category?: 'contractor' | 'employee';
  priority?: number;
  color?: string;
  hours?: WeeklyHours;
  daysOff?: { date: string; note?: string }[];
  canGrabUnassigned?: boolean;
  calendarBusy?: { s: string; e: string }[]; // filled at runtime from Google Calendar, never stored
}
export interface CustomerProfile {
  privateNote?: string;
  smsOptIn?: boolean;
  emailOptIn?: boolean;
  stripeCustomerId?: string;
  blockedFromBooking?: boolean;
  tags?: string[];
  referralCode?: string;
  referredBy?: number;
  deactivationRequested?: string;
  homeNotes?: string; // access codes, pets, parking: shown to the cleaner on every job
  winback?: { lastJob: string; sent: number[] }; // win-back messages already sent since their last job
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  role: text('role').$type<Role>().notNull(),
  email: text('email').notNull(),
  passwordHash: text('password_hash'),
  firstName: text('first_name').notNull().default(''),
  lastName: text('last_name').notNull().default(''),
  phone: text('phone').notNull().default(''),
  address: jsonb('address').$type<Address | null>(),
  active: boolean('active').notNull().default(true),
  blocked: boolean('blocked').notNull().default(false),
  locationId: integer('location_id'), // providers and staff can belong to one location; null = all
  note: text('note').notNull().default(''),
  profile: jsonb('profile').$type<ProviderProfile & CustomerProfile>().notNull().default({}),
  twoFactor: jsonb('two_factor').$type<{ secret: string; backup: string[]; enabledAt: string } | null>(),
  inviteToken: text('invite_token'),
  inviteExpires: timestamp('invite_expires', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('users_company_role_email').on(t.companyId, t.role, t.email)]);

export const sessions = pgTable('sessions', {
  id: text('id').primaryKey(), // random token, stored hashed would be nicer; sessions expire after 30 days
  userId: integer('user_id').notNull().references(() => users.id),
  impersonatorId: integer('impersonator_id'), // admin who used "log in as"
  superAdminId: integer('super_admin_id'), // platform super admin who opened this company's dashboard
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export type BookingStatus = 'scheduled' | 'completed' | 'cancelled' | 'draft' | 'pending_payment';
export type PaymentStatus = 'unpaid' | 'held' | 'charged' | 'declined' | 'void' | 'cash_paid' | 'refunded';
export interface BookingFlags {
  noCustomerEmails?: boolean; noProviderEmails?: boolean; noCancellationFee?: boolean;
  alertBeforeCharge?: boolean; waitlist?: boolean; remindedAt?: string; adminReminder?: string;
  couponCode?: string; couponCents?: number; dailyDiscountCents?: number; giftCardCode?: string; giftCardCents?: number; creditCents?: number; tipCents?: number;
  quoteToken?: string; quoteSentAt?: string; onTheWayAt?: string; etaMinutes?: number; skipped?: boolean; checklistId?: string; providerBonusCents?: number; cardLinkSentAt?: string;
  memberCents?: number; locationAdjustCents?: number; rateReminderAt?: string; photoQuoteId?: number;
  /** Answers to the company's own form questions, with the question text as it was when they booked. */
  answers?: { q: string; a: string }[];
}

export const recurringSeries = pgTable('recurring_series', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  customerId: integer('customer_id').notNull().references(() => users.id),
  providerId: integer('provider_id'),
  frequencyId: text('frequency_id').notNull(),
  intervalWeeks: integer('interval_weeks').notNull(),
  windowId: text('window_id').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const bookings = pgTable('bookings', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  reference: text('reference').notNull().unique(),
  customerId: integer('customer_id').notNull().references(() => users.id),
  providerId: integer('provider_id').references(() => users.id),
  seriesId: integer('series_id').references(() => recurringSeries.id),
  locationId: integer('location_id'),
  status: text('status').$type<BookingStatus>().notNull(),
  date: text('date').notNull(), // YYYY-MM-DD in the company's zone
  windowId: text('window_id').notNull(),
  durationMin: integer('duration_min').notNull(),
  selection: jsonb('selection').$type<Selection>().notNull(),
  quote: jsonb('quote').$type<Quote>().notNull(), // price at booking time; admin price changes never touch it
  priceAdjustCents: integer('price_adjust_cents').notNull().default(0),
  timeAdjustMin: integer('time_adjust_min').notNull().default(0),
  adjustNote: text('adjust_note').notNull().default(''),
  totalCents: integer('total_cents').notNull(),
  providerPayCents: integer('provider_pay_cents'),
  address: jsonb('address').$type<Address>().notNull(),
  access: text('access').notNull().default('home'),
  customerNote: text('customer_note').notNull().default(''),
  privateNote: text('private_note').notNull().default(''),
  providerNote: text('provider_note').notNull().default(''),
  paymentMethod: text('payment_method').$type<'card' | 'cash'>().notNull().default('card'),
  paymentStatus: text('payment_status').$type<PaymentStatus>().notNull().default('unpaid'),
  stripePaymentMethod: text('stripe_payment_method'),
  stripeHoldIntent: text('stripe_hold_intent'),
  flags: jsonb('flags').$type<BookingFlags>().notNull().default({}),
  cancelReason: text('cancel_reason'),
  cancelFeeCents: integer('cancel_fee_cents').notNull().default(0),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  idempotencyKey: text('idempotency_key'),
  source: jsonb('source').$type<{ channel: 'form' | 'admin' | 'customer' | 'recurring'; url?: string; referrer?: string; utm?: Record<string, string> }>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('bookings_company_date').on(t.companyId, t.date),
  uniqueIndex('bookings_idem').on(t.companyId, t.idempotencyKey),
]);

export const charges = pgTable('charges', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  bookingId: integer('booking_id').notNull().references(() => bookings.id),
  kind: text('kind').$type<'hold' | 'charge' | 'refund' | 'void' | 'cash' | 'release'>().notNull(),
  amountCents: integer('amount_cents').notNull(),
  status: text('status').$type<'succeeded' | 'failed'>().notNull(),
  stripeId: text('stripe_id'),
  error: text('error'),
  byUserId: integer('by_user_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  bookingId: integer('booking_id').notNull().references(() => bookings.id).unique(),
  customerId: integer('customer_id').notNull(),
  providerId: integer('provider_id'),
  rating: integer('rating').notNull(),
  comment: text('comment').notNull().default(''),
  source: text('source').notNull().default('portal'), // portal | link (one-tap from email/SMS) | admin
  googleClickedAt: timestamp('google_clicked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const activityLogs = pgTable('activity_logs', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull(),
  actorId: integer('actor_id'),
  actorName: text('actor_name').notNull(),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: integer('entity_id'),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('logs_company').on(t.companyId, t.createdAt)]);

export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull(),
  channel: text('channel').$type<'email' | 'sms'>().notNull(),
  template: text('template').notNull(),
  to: text('to').notNull(),
  subject: text('subject').notNull().default(''),
  body: text('body').notNull(),
  status: text('status').$type<'sent' | 'logged' | 'failed'>().notNull(),
  error: text('error'),
  bookingId: integer('booking_id'),
  direction: text('direction').$type<'out' | 'in'>().notNull().default('out'),
  peer: text('peer'), // last 10 digits of the other phone, groups texts into threads
  userId: integer('user_id'),
  readAt: timestamp('read_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('messages_company').on(t.companyId, t.createdAt), index('messages_peer').on(t.companyId, t.peer)]);

// ---------- Growth modules ----------

export type LeadKind = 'abandoned' | 'cancelled' | 'poor_rating' | 'one_time' | 'contact' | 'manual' | 'applicant' | 'lapsed' | 'photo_quote';
export interface LeadNote { at: string; by: string; text: string; step?: string }
export const leads = pgTable('leads', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  kind: text('kind').$type<LeadKind>().notNull(),
  stage: text('stage').notNull().default('new'), // funnel step id from settings.leads.funnels
  status: text('status').$type<'open' | 'won' | 'lost'>().notNull().default('open'),
  firstName: text('first_name').notNull().default(''),
  lastName: text('last_name').notNull().default(''),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}), // what they filled in, quote, step reached
  customerId: integer('customer_id'),
  bookingId: integer('booking_id'),
  sessionKey: text('session_key'), // the form session, so one visitor is one lead
  notes: jsonb('notes').$type<LeadNote[]>().notNull().default([]),
  nextActionAt: timestamp('next_action_at', { withTimezone: true }),
  followUps: jsonb('follow_ups').$type<string[]>().notNull().default([]), // automatic follow-ups already sent
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('leads_company').on(t.companyId, t.kind, t.status), uniqueIndex('leads_session').on(t.companyId, t.sessionKey)]);

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  code: text('code').notNull(),
  type: text('type').$type<'flat' | 'percent'>().notNull(),
  amount: integer('amount').notNull(), // cents for flat, basis points for percent
  maxUses: integer('max_uses'),
  uses: integer('uses').notNull().default(0),
  oncePerCustomer: boolean('once_per_customer').notNull().default(true),
  newCustomersOnly: boolean('new_customers_only').notNull().default(false),
  recurringToo: boolean('recurring_too').notNull().default(false), // discount every visit, not just the first
  validFrom: text('valid_from'),
  validTo: text('valid_to'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('coupons_code').on(t.companyId, t.code)]);

export const giftCards = pgTable('gift_cards', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  code: text('code').notNull(),
  initialCents: integer('initial_cents').notNull(),
  balanceCents: integer('balance_cents').notNull(),
  purchaserName: text('purchaser_name').notNull().default(''),
  purchaserEmail: text('purchaser_email').notNull().default(''),
  recipientName: text('recipient_name').notNull().default(''),
  recipientEmail: text('recipient_email').notNull().default(''),
  message: text('message').notNull().default(''),
  paid: boolean('paid').notNull().default(false),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('gift_cards_code').on(t.companyId, t.code)]);

/** Referral and goodwill credit. Balance = sum(amount) per customer. */
export const credits = pgTable('credits', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  customerId: integer('customer_id').notNull().references(() => users.id),
  amountCents: integer('amount_cents').notNull(),
  reason: text('reason').notNull(),
  bookingId: integer('booking_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export interface InvoiceItem { label: string; cents: number; bookingId?: number }
export const invoices = pgTable('invoices', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  customerId: integer('customer_id').notNull().references(() => users.id),
  number: text('number').notNull(),
  token: text('token').notNull(),
  items: jsonb('items').$type<InvoiceItem[]>().notNull(),
  totalCents: integer('total_cents').notNull(),
  status: text('status').$type<'draft' | 'sent' | 'paid' | 'void'>().notNull().default('draft'),
  dueDate: text('due_date'),
  note: text('note').notNull().default(''),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Checklist progress per job. The checklist templates live in settings. */
export const jobChecklists = pgTable('job_checklists', {
  id: serial('id').primaryKey(),
  bookingId: integer('booking_id').notNull().references(() => bookings.id).unique(),
  checklistId: text('checklist_id').notNull(),
  done: jsonb('done').$type<Record<string, string>>().notNull().default({}), // item id -> ISO time ticked
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const jobMedia = pgTable('job_media', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull(),
  bookingId: integer('booking_id').notNull().references(() => bookings.id),
  uploadedBy: integer('uploaded_by'),
  file: text('file').notNull(), // path under data/uploads, or 'db' when stored in `data`
  data: text('data'), // base64 image, used on hosts without a disk (Vercel)
  mime: text('mime').notNull(),
  caption: text('caption').notNull().default(''),
  kind: text('kind').$type<'before' | 'after' | 'other'>().notNull().default('other'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Locations, memberships, calendars, push, photo quotes ----------

export const locations = pgTable('locations', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  address: text('address').notNull().default(''),
  postalPrefixes: jsonb('postal_prefixes').$type<string[]>().notNull().default([]),
  priceAdjustBps: integer('price_adjust_bps').notNull().default(0), // +500 = 5% more, -500 = 5% less than the main price list
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export interface MembershipPayment { at: string; cents: number; ok: boolean; stripeId?: string; error?: string; manual?: boolean }
export const memberships = pgTable('memberships', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  customerId: integer('customer_id').notNull().references(() => users.id),
  planId: text('plan_id').notNull(),
  planName: text('plan_name').notNull(),
  priceCents: integer('price_cents').notNull(), // per month, locked when they join
  discountBps: integer('discount_bps').notNull().default(0),
  status: text('status').$type<'active' | 'past_due' | 'cancelled' | 'pending'>().notNull().default('pending'),
  billing: text('billing').$type<'card' | 'manual'>().notNull().default('card'),
  stripePaymentMethod: text('stripe_payment_method'),
  nextBillingDate: text('next_billing_date'),
  failures: integer('failures').notNull().default(0),
  payments: jsonb('payments').$type<MembershipPayment[]>().notNull().default([]),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
}, (t) => [index('memberships_customer').on(t.companyId, t.customerId)]);

export const calendarLinks = pgTable('calendar_links', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  userId: integer('user_id').notNull().references(() => users.id).unique(),
  kind: text('kind').$type<'office' | 'provider'>().notNull(),
  googleEmail: text('google_email').notNull().default(''),
  calendarId: text('calendar_id').notNull().default('primary'),
  refreshToken: text('refresh_token').notNull(),
  accessToken: text('access_token'),
  accessExpires: timestamp('access_expires', { withTimezone: true }),
  busy: jsonb('busy').$type<{ s: string; e: string }[]>().notNull().default([]),
  busyAt: timestamp('busy_at', { withTimezone: true }),
  lastError: text('last_error'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const calendarEvents = pgTable('calendar_events', {
  id: serial('id').primaryKey(),
  linkId: integer('link_id').notNull().references(() => calendarLinks.id, { onDelete: 'cascade' }),
  bookingId: integer('booking_id').notNull().references(() => bookings.id),
  eventId: text('event_id').notNull(),
  hash: text('hash').notNull(),
}, (t) => [uniqueIndex('calendar_events_link_booking').on(t.linkId, t.bookingId)]);

export const pushSubscriptions = pgTable('push_subscriptions', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull(),
  userId: integer('user_id').notNull().references(() => users.id),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  userAgent: text('user_agent').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Small app-wide values that are made once, like the Web Push keys. */
export const appKeys = pgTable('app_keys', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, string>>().notNull(),
});

export interface PhotoEstimate {
  serviceId?: string; bedrooms?: number; bathrooms?: number; sqftBandId?: string; homeTypeId?: string;
  extras?: { id: string; qty: number }[]; modifiers?: string[]; condition?: string; notes?: string; confidence?: 'low' | 'medium' | 'high';
}
export const photoQuotes = pgTable('photo_quotes', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  token: text('token').notNull().unique(),
  photos: jsonb('photos').$type<{ mime: string; data: string }[]>().notNull(),
  estimate: jsonb('estimate').$type<PhotoEstimate | null>(),
  quoteCents: integer('quote_cents'),
  mode: text('mode').$type<'ai' | 'office'>().notNull(),
  error: text('error'),
  leadId: integer('lead_id'),
  bookingId: integer('booking_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type Location = typeof locations.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
export type CalendarLink = typeof calendarLinks.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type Coupon = typeof coupons.$inferSelect;
export type GiftCard = typeof giftCards.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type Company = typeof companies.$inferSelect;
export type User = typeof users.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type Charge = typeof charges.$inferSelect;

// Platform owner ("super admin"): sits above every company, has its own login at /super.
export const superAdmins = pgTable('super_admins', {
  id: serial('id').primaryKey(),
  agencyId: integer('agency_id'), // set for an agency's own admins: they only see that agency's companies
  email: text('email').notNull().unique(),
  name: text('name').notNull().default(''),
  passwordHash: text('password_hash'),
  inviteToken: text('invite_token'),
  inviteExpires: timestamp('invite_expires', { withTimezone: true }),
  active: boolean('active').notNull().default(true),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  twoFactor: jsonb('two_factor').$type<{ secret: string; backup: string[]; enabledAt: string } | null>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
export type SuperAdmin = typeof superAdmins.$inferSelect;

export const superSessions = pgTable('super_sessions', {
  id: text('id').primaryKey(),
  superAdminId: integer('super_admin_id').notNull().references(() => superAdmins.id),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const superAudit = pgTable('super_audit', {
  id: serial('id').primaryKey(),
  superAdminId: integer('super_admin_id'),
  actorName: text('actor_name').notNull().default(''),
  action: text('action').notNull(),
  companyId: integer('company_id'),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('super_audit_created').on(t.createdAt)]);

// White label: an agency resells CleanBook to its own clients under its own name and domain.
export const agencies = pgTable('agencies', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  domain: text('domain').unique(), // like book.agency.com, pointed at this app
  brandName: text('brand_name').notNull(),
  logoUrl: text('logo_url').notNull().default(''),
  brandColor: text('brand_color').notNull().default('#0f766e'),
  supportEmail: text('support_email').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
export type Agency = typeof agencies.$inferSelect;

// Money in and out of the CleanBook subscription, and plan changes, for the revenue dashboard.
export const billingEvents = pgTable('billing_events', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull(),
  kind: text('kind').$type<'payment' | 'failed' | 'refund' | 'manual' | 'plan_change' | 'cancelled' | 'trial_started'>().notNull(),
  amountCents: integer('amount_cents').notNull().default(0),
  currency: text('currency').notNull().default('USD'),
  plan: text('plan'),
  description: text('description').notNull().default(''),
  stripeId: text('stripe_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('billing_events_company').on(t.companyId), index('billing_events_created').on(t.createdAt), uniqueIndex('billing_events_stripe').on(t.stripeId)]);

export const supportTickets = pgTable('support_tickets', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').notNull(),
  userId: integer('user_id'),
  subject: text('subject').notNull(),
  status: text('status').$type<'open' | 'closed'>().notNull().default('open'),
  unreadBySupport: boolean('unread_by_support').notNull().default(true),
  unreadByCompany: boolean('unread_by_company').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('support_tickets_company').on(t.companyId)]);

export const supportMessages = pgTable('support_messages', {
  id: serial('id').primaryKey(),
  ticketId: integer('ticket_id').notNull().references(() => supportTickets.id),
  fromSupport: boolean('from_support').notNull().default(false),
  authorName: text('author_name').notNull().default(''),
  body: text('body').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('support_messages_ticket').on(t.ticketId)]);

// News from the platform shown as a banner in every company dashboard (and optionally emailed to owners).
export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull().default(''),
  level: text('level').$type<'info' | 'success' | 'warning'>().notNull().default('info'),
  audience: text('audience').notNull().default('all'), // all | trial | plan:<id> | agency:<id>
  linkUrl: text('link_url').notNull().default(''),
  linkLabel: text('link_label').notNull().default(''),
  active: boolean('active').notNull().default(true),
  emailedAt: timestamp('emailed_at', { withTimezone: true }),
  createdBy: text('created_by').notNull().default(''),
  agencyId: integer('agency_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  endsAt: timestamp('ends_at', { withTimezone: true }),
});

/** Server errors, grouped by message and page, for the platform console's Health page. */
export const errorLog = pgTable('error_log', {
  id: serial('id').primaryKey(),
  message: text('message').notNull(),
  path: text('path').notNull().default(''),
  digest: text('digest'),
  count: integer('count').notNull().default(1),
  firstAt: timestamp('first_at', { withTimezone: true }).notNull().defaultNow(),
  lastAt: timestamp('last_at', { withTimezone: true }).notNull().defaultNow(),
});
