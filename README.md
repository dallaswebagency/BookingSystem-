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
| `app/` | Laravel backend: API, admin dashboard, Stripe, emails, recurring visits. | Next. Needs packagist.org reachable from the build machine. |

## Booking flow

1. Your home: postal code check, service, home type, bedrooms, bathrooms, size
2. Extras and frequency: discounts per frequency, extras with prices on the tiles, supplies and pets options
3. Date and time: calendar of open days, arrival windows with spots left
4. Your details: contact and address, how to get in, notes
5. Review and book: edit any section, terms, optional marketing consent, payment

A live total with a full breakdown stays visible on every step, plus the recurring price after the first visit.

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
