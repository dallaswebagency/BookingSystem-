# Booking API contract (v1)

The widget talks to the booking engine only through these five endpoints. The Laravel backend implements them; the demo adapter (`widget/src/demo-adapter.ts`) fakes them in the browser.

Base URL: `https://APP_DOMAIN/api/v1/companies/{companyKey}`

`companyKey` is public (it sits in the embed code). Every request is checked against the company's allowed domains (CORS `Origin`). Prices are always recalculated on the server with `engine-php`; anything the browser sends as a price is ignored.

| Method | Path | Body or query | Returns |
| --- | --- | --- | --- |
| GET | `/config` | none | Company config: the same JSON shape as `fixtures/sample-company.json` |
| POST | `/quote` | `Selection` | `Quote` (see `widget/src/engine/types.ts`) |
| GET | `/availability` | `?month=2026-12` | `{ "now": {"date","minutes"}, "days": DaySlots[] }` |
| POST | `/bookings` | `BookingRequest` | `BookingResult` |
| POST | `/bookings/{reference}/payment-confirmed` | `{ "setupIntentId" }` | `BookingResult` |

## Shapes

```ts
interface Selection {
  postalCode: string; serviceId: string; bedrooms: number; bathrooms: number;
  sqftBandId: string; homeTypeId: string; frequencyId: string;
  extras: { id: string; qty: number }[]; modifiers: string[];
}

interface BookingRequest {
  selection: Selection;
  date: string;            // 'YYYY-MM-DD' in the company's time zone
  windowId: string;        // arrival window id from config.schedule.windows
  customer: {
    firstName: string; lastName: string; email: string; phone: string;
    address: string; unit?: string; city: string; postalCode: string;
    access: 'home' | 'key' | 'code' | 'concierge'; notes?: string;
  };
  consent: { terms: true; marketing: boolean };
  idempotencyKey: string;  // uuid from the widget; a retry with the same key returns the same booking
  source: { url: string; referrer?: string; utm?: Record<string, string> };
}

interface BookingResult {
  reference: string;       // e.g. 'SPK-7K3Q9'
  status: 'pending_payment' | 'confirmed';
  quote: Quote;            // the server's price, which the widget shows on the success screen
  payment?: { provider: 'stripe'; publishableKey: string; clientSecret: string; mode: 'setup' | 'payment'; stripeAccount?: string };
}
```

## Errors

`422` with `{ "error": "<code>", "message": "..." }`. Codes come from the pricing engine (`invalid_postal`, `area_not_served`, `invalid_service`, `invalid_frequency`, `invalid_bedrooms`, `invalid_bathrooms`, `invalid_home`, `invalid_extra`, `invalid_modifier`) plus `slot_taken` (the window filled up while the customer was typing) and `invalid_customer`.

## Server rules

1. Re-run `PriceCalculator::quote()` and `SlotFinder::isWindowBookable()` inside a database transaction that locks the day's bookings, so two customers can't take the last spot.
2. Store the quote JSON on the booking. Admin price changes never change an existing booking.
3. Rate limit `POST /bookings` per IP and per company. A hidden honeypot field `website` must be empty.
4. With `payment.mode = after_job`, create a Stripe SetupIntent on the company's connected account and charge from the admin after the clean.
