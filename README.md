# CleanBook: booking system for cleaning companies

Instant-price booking for cleaning companies: one hosted booking engine, one embed code that works on any website.

## What's in this repo

| Folder | What it is | Status |
| --- | --- | --- |
| `widget/` | The booking form customers use. TypeScript, Shadow DOM, 15 KB gzipped. Builds `dist/widget.js` (live) and `dist/widget-demo.js` (runs with no server). | Done |
| `engine-php/` | Pricing and availability rules for the server. No dependencies. The Laravel app uses it to recalculate every price. | Done |
| `fixtures/` | Sample company (Sparkle Home Cleaning, Calgary) and the test cases both engines must pass. | Done |
| `wordpress-plugin/cleanbook/` | WordPress plugin: shortcode, block, settings page, demo mode. | Done |
| `react/` | `@cleanbook/react` component for Next.js and React. | Done |
| `docs/api.md` | API contract between the form and the server. | Done |
| `docs/install.md` | How to add the form to WordPress, PHP, Laravel, Next.js, Wix, Webflow. | Done |
| `app/` | The full system (Next.js + Postgres): booking API, admin dashboard, customer portal, provider app, payments, leads, marketing, reports. | Done |

## Running the app

```bash
cd widget && npm install && npm run build   # the form script the app serves
cd ../app && npm install
cp .env.example .env.local                  # APP_URL, CRON_SECRET, optional DATABASE_URL and SMTP_URL
npm run dev                                 # http://localhost:3000
curl localhost:3000/api/dev/seed            # demo company Maid Green Cleaning: petter@maidgreen.com / demo12345, provider maria@cleanbook.test / demo12345
```

No database setup is needed to try it: without `DATABASE_URL` it uses an embedded Postgres in `app/data`. Use real Postgres in production and call `/api/cron` every 15 minutes (reminders, card holds, recurring visits, lead follow-ups).

| Area | URL |
| --- | --- |
| Admin dashboard | `/admin` |
| Hosted booking page | `/book/{company}` (same form as the embed code) |
| Customer portal | `/portal/{company}` |
| Provider app | `/pro/{company}` |
| Gift cards, contact form, job applications, reviews | `/gift/{company}`, `/contact/{company}`, `/apply/{company}`, `/reviews/{company}` |

## Booking flow

1. Your home: postal code check, service, home type, bedrooms, bathrooms, size
2. Extras and frequency: discounts per frequency, extras with prices on the tiles, supplies and pets options
3. Date and time: calendar of open days, arrival windows with spots left
4. Your details: contact and address, how to get in, notes
5. Review and book: edit any section, terms, optional marketing consent, payment

A live total with a full breakdown stays visible on every step, plus the recurring price after the first visit.

## Optional environment variables

| Variable | Turns on |
| --- | --- |
| `DATABASE_URL` or `POSTGRES_URL` | Postgres (required on Vercel; Neon works) |
| `APP_SECRET`, `CRON_SECRET` | Signed links and the cron endpoint |
| `SUPER_ADMIN_EMAILS` | Who may create the first platform super admin at `/super/setup` (comma separated, default dv@dallaswebagency.us) |
| `SUPER_SETUP_KEY` | One-time key for `/super/setup` (falls back to `CRON_SECRET`) |
| `EMAIL_FROM` | Sending address; emails show the company's own name (Settings > Email design) |
| `SMTP_URL`, `EMAIL_FROM` | Real emails (otherwise they're only logged) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Calendar two-way sync (redirect URI: `<APP_URL>/api/google/callback`) |
| `ANTHROPIC_API_KEY` (and optional `AI_MODEL`) | Instant AI prices from customer photos |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Your own Web Push keys (otherwise made once and stored in the database) |

Twilio and Stripe keys are entered per company in Settings, not as environment variables.

## Commands

```bash
cd widget && npm install
npm test             # pricing and availability tests (Node)
npm run typecheck
npm run build        # dist/widget.js and dist/widget-demo.js
python3 test/e2e.py  # full booking in Chromium, desktop and mobile (needs Playwright)

php engine-php/tests/run.php   # the same tests against the PHP engine
```

## Pricing rules

- Service price = base + per bedroom + per bathroom (half baths at half price) + size band + home type
- Plus extras (first visit only, unless marked `repeat`) and modifiers (own supplies, pets)
- Frequency discount on the whole visit, then the service's minimum charge, then tax from the service area
- All money in integer cents, half-up rounding; the browser and the server agree to the cent (checked by the shared fixtures)
