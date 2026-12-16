# Feature map: BookingKoala reference vs CleanBook

Taken from the 42-minute BookingKoala demo and a read-only walk through a live BookingKoala admin (Dec 2026). CleanBook copies the features, not their wording, design or code. The difference we sell: CleanBook drops into any existing website, BookingKoala pushes owners onto its own site builder.

Status: **R1** = built in round 1 (core), **R2** = next round (money makers), **R3** = later, **Skip** = not planned.

## Build status (16 Dec 2026)

Built and tested end to end: everything marked R1 and R2 below, plus these R3 items: checklists with live progress, job photos, hiring funnel with one-click "hire as provider", email/SMS campaigns, staff members. Also built: quotes the customer books with one click, invoices, gift card sales page, waiting list, daily discounts, tips, referral links, contact form, public reviews page, "running late" message, provider open-jobs board, CSV import and export, reports.

Added in v3 (beyond BookingKoala):
- **Review booster**: one-tap star links in the thank-you email and text, happy customers go to Google with their words copied, low ratings go privately to the owner and into Leads, a second ask if not rated, click tracking.
- **Two-way text inbox**: Twilio replies land in Admin > Text inbox, threaded and matched to the customer or provider, reply from the dashboard, STOP/START respected, signed webhooks.
- **Google Calendar two-way sync**: bookings on office calendars, each provider's jobs on theirs, providers' own events block availability and auto-assign. Needs GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET.
- **Win-back**: lapsed customers get a nudge, then an offer with a coupon; they also show up in Leads > Lapsed.
- **Memberships**: monthly plans with a discount on every clean, card billed monthly, 3 failed tries cancels, upcoming visits re-priced on join/cancel, public sign-up page.
- **Multiple locations**: postal-code routing, per-location price adjustment, phone and email, providers and staff tied to a location, location switcher across the dashboard.
- **Staff app**: installable on the phone, works offline (taps queue and send later), push alerts for new and changed jobs.
- **AI photo quotes**: customers upload photos on the booking form; an AI model (ANTHROPIC_API_KEY) reads them against the company's price list and fills in the form. Without a key, photos go to the office as a lead.

Not built yet: map view on the calendar, teams (two providers as one crew), automatic provider payouts (Stripe Connect), translation, per-location spot limits, provider pairing and split job length, customer picking a specific provider. Skip as planned: website builder, blog, powered-by badges.

## Admin navigation

| BookingKoala area | What it does | CleanBook |
| --- | --- | --- |
| Dashboard: calendar, list, map views | Month, week, day and list of all bookings, provider sidebar to filter, frequency filter, search by name/email/phone/id/address, "send schedule" to providers | R1 calendar + list + provider filter + search. Map view R2 (needs geocoding) |
| Add booking | Admin booking form, see "Admin booking form" below | R1 |
| Bookings: today, upcoming, unassigned, job history, cancellations | Folders of bookings | R1 |
| Booking charges | Pending (done, not charged), declined, all charges, card holds, invoices. Charge, void ($0), mark cash/check, bulk charge | R1 pending, declined, all, holds. Invoices R2 |
| Draft / quote | Save a booking as draft or send it as a quote link the customer finishes | R2 |
| Booking time logs | Provider clock in and out per job | R1 (start/finish from provider portal) |
| Job media | Photos providers upload per job | R3 |
| Download CSV | Export customers and bookings | R1 export |
| Checklist progress | Checklists providers tick off live | R3 |
| Leads | Funnels: abandoned booking forms (hot leads), cancelled bookings, poor ratings, one-time to recurring. Call/text steps per lead | R2 (abandoned form capture first) |
| Customers | List, add, import, export, deactivation requests. Profile tabs: dashboard, profile, gift cards, referrals, my drive, invoices, notifications. Deactivate, block access, block from booking, log in as user, new booking prefilled | R1 list, add, export, profile, notes, block, log in as user, new booking. Gift cards and referrals R2 |
| Providers | Individuals and teams. Profile (photo, name, email, phone, address, gender, priority, contractor or employee, note), schedule, settings, payments, reviews, log in as provider, deactivate, block | R1 individuals, profile, weekly hours + days off, services and areas they cover, pay (fixed, % or hourly), reviews, log in as provider, deactivate. Teams R3 |
| Provider payments / logs | Payouts calculated from bookings | R2 report of what each provider earned; actual payouts R3 |
| Manage availability / schedule requests | Providers change their own hours, optionally with admin approval | R1 providers edit own hours (setting), approval R2 |
| Hiring | Applicant forms and funnels for new providers | R3 |
| Marketing: coupons, campaigns, daily discounts, gift cards, ratings, blog | Promo codes, email/SMS campaigns, discounts for slow weekdays, gift cards, all ratings | Coupons + ratings R2, daily discounts + gift cards R2, campaigns R3, blog Skip |
| Reports | Revenue, bookings, payments, ratings, referrals, cancellations | R2 |
| Logs | System log of every change (who, what, where) and email log | R1 both |
| Settings | See below | R1 core sections |
| Website builder, themes, domain, FAQ/services/apply pages | Their own hosted website | Skip (our angle is embed anywhere) |
| Earn rewards, powered-by badge | Affiliate program | Skip |

## Admin booking form (Add booking)

- Customer: new or existing (search), first name, last name, email.
- Service category, frequency, bedrooms, bathrooms (half steps), sq ft band, extras (some by quantity).
- Booking adjustments: adjust service total, adjust price, adjust time (with optional note).
- Provider: from schedule (available ones), manual pick, or waiting list. Date and time spot.
- Provider bonus.
- Key information: someone home, hide keys, keep key with provider. Customer note for provider, special notes.
- Coupon code (amount or %).
- Reminder: "alert before charge", email reminder to admin.
- Payment: new card, saved card, or cash/check.
- Summary: service total, frequency discount, discounted total, total, length.
- Private booking note, private customer note, note for provider.
- Flags: exclude cancellation fee, exclude customer notification, exclude provider notification, hide checklist.
- Save booking, save as draft, save as quote.

CleanBook R1: all of the above except coupons (R2), quote/draft (R2), bonus (R2), checklist (R3).

## Booking detail panel

Customer card, booking id, service, frequency, rooms, professionals, length, date and time, assigned to (with "invited" state), provider pay, address, payment method, price breakdown, notes. Actions: edit, cancel, add to leads funnel, send "add card" link, resend receipt, view booking log, send invitation, assign, view checklist, job media.

CleanBook R1: everything except leads funnel, checklist, media.

## Settings: store options

**General.** Logo, business name, currency, email, time zone, time and date format, phone and format, accepted payments (card, cash/check with custom label), calendar colours by booking type or provider, location mode (zip/postal, city name, none), calendar defaults, rescheduling fee, cancellation fee (single or by hours before job, or after a set time the day before, exclude same-day bookings, pay part to provider), cancellation reasons, payment rules (charge unassigned bookings, auto-charge after job, refunds when the price drops, what to do when pre-payment declines), card hold before job, price/time adjustment notes, quotes, invoices, multiple time zones, chat, blocked-account messages.

**Customer.** Show assigned provider (name, photo, rating, jobs done, reviews), same-day booking and how many hours ahead, show full price summary or total only, require phone, job media visible, reminders for unassigned bookings, Facebook share coupon, referral text, "pending" vs "searching" wording, FAQ link, invoices to download, card applies to which bookings, SMS opt-in default, self reschedule (one-time, recurring, which services), postpone, self cancel (single, from a date onward, whole series), approval for cancellations, refund on cancel.

**Provider.** Contractor or employee, default pay (fixed, % or hourly), pay on original or adjusted total, providers edit profile, see price, see payment method, see customer email/phone/name, see ratings and reviews, add notes, late-arrival message, provider pairing, split job length between providers, providers edit own schedule (and what happens to booked jobs: move to unassigned, ask admin, or keep with NA tag), providers edit their own services and pay (with approval), default schedule for new providers, send schedule automatically, provider sign-up.

**Admin.** Minimum gift card amount, referral credits (both sides), payment descriptions, payment gateway, connect provider payout accounts, flush test data.

**Scheduling.** Spots based on provider availability or not, manual or automatic provider pick, assignment mode (auto accepted, accept same day only, accept or decline), providers see and grab unassigned jobs, how far ahead customers can book, how far and how many recurring bookings to create, show unconfirmed recurring bookings, keep the same provider on recurring, max hours per job per provider, check availability for first or all recurring visits, spots by job length, spots per location, spot limits, skip holidays, waiting list on the form, customer picks a specific provider, recurring edit default (this one or all future).

## Settings: industry and form

- Frequencies: name, discount %, shown to customer/admin/both, default, archive.
- Service categories: name, description, display (customer + admin or admin only), show length, customer can edit, service fee, same-day charge, cancellation and reschedule fees per service, set price/time, minimum price/time, override provider pay, hourly service, which rooms, exclusions and extras apply.
- Pricing parameters: bedrooms, bathrooms, sq ft. Each option has a price **and a time**, so length drives scheduling.
- Exclude parameters: rooms the customer leaves out (bedroom, bathroom, kitchen, basement) with negative price and time, quantity based.
- Extras: price, time, quantity based or not, display.
- Custom sections: extra questions on the form.
- Booking spots: per weekday list of start times, each with max jobs per spot and who sees it. Daily overrides. Holidays.

## Notifications

Email, SMS and app notifications for admin, customer, provider and staff. Each can be switched on or off and edited with short codes. Main ones CleanBook R1 sends:

- Customer: new account / set password, booking confirmed, booking modified, booking cancelled, booking reminder (day before), rate us after the job, receipt after charge, card declined.
- Provider: new account, new booking assigned, booking modified, booking cancelled, new job in unassigned folder, one-day reminder.
- Admin: new booking, booking modified, booking cancelled, new booking in unassigned folder, unassigned booking starting in under 12 hours, declined card, poor rating (3 stars or lower).

## Customer dashboard

Book again, upcoming and past bookings, reviews, add tip, cancelled bookings (resume), gift cards, referral credits, saved cards, notification settings, rate the last job with an option to copy the review to Google.

CleanBook R1: bookings, reschedule, cancel (policy and fee shown), rate after job with "copy to Google" for 4 and 5 stars, profile, notification choices. Cards when Stripe is connected. Tips, gift cards, referrals R2.

## Provider dashboard

Jobs on schedule, view on map, pay for each job, unassigned jobs they can take, manage own availability, which services they do (e.g. untick recurring), payments, reviews.

CleanBook R1: today and upcoming jobs, job detail, start and finish job (time log), take unassigned jobs they qualify for, weekly hours and days off, earnings, reviews.
