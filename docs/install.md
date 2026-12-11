# Adding the booking form to a website

Every method loads the same `widget.js` from the CleanBook app, so a price or schedule change in the dashboard shows on every site at once. Replace `sparkle-calgary` with the company key and `https://app.example.com` with the app address.

## Any website: HTML, plain PHP, Laravel Blade, Wix, Webflow, Squarespace

Paste these two lines where the form should appear:

```html
<div id="cleanbook" data-company="sparkle-calgary"></div>
<script src="https://app.example.com/widget.js" async></script>
```

- Wix: Add > Embed code > Custom code (or an HTML iframe element pointing to the hosted page).
- Webflow: Add an Embed element.
- Squarespace: Add a Code block.
- Laravel: put it in the Blade view. No package needed.

Several forms on one page, or a form that appears later (a modal, a tab):

```html
<div class="cleanbook-here" data-company="sparkle-calgary"></div>
<script>
  CleanBook.mount(document.querySelector('.cleanbook-here'), { company: 'sparkle-calgary', api: 'https://app.example.com' });
</script>
```

## WordPress (any theme or page builder)

1. Upload `wordpress-plugin/cleanbook` as a plugin (zip the folder) and activate it.
2. Settings > CleanBook: paste the company key and app address.
3. Add the `[cleanbook]` shortcode or the "CleanBook booking form" block.

The shortcode works in Elementor, Beaver Builder, Breakdance, Bricks, Divi and WPBakery. Tick "Demo mode" to preview the sample form before the company is live.

## Next.js and React

```bash
npm install @cleanbook/react
```

```tsx
import { CleanBook } from '@cleanbook/react';

export default function BookPage() {
  return (
    <CleanBook
      company="sparkle-calgary"
      appUrl="https://app.example.com"
      onBookingCompleted={(b) => window.gtag?.('event', 'purchase', { value: b.value, currency: b.currency, transaction_id: b.reference })}
    />
  );
}
```

The component is marked `'use client'`, so it works in the App Router and the Pages Router.

## No website, or a Google Business Profile

Link the "Book" button to the hosted page: `https://app.example.com/book/sparkle-calgary`

## Tracking conversions

The form sends these events to Google Tag Manager's `dataLayer` and as DOM events on the form element:

| dataLayer event | DOM event | Details |
| --- | --- | --- |
| `cleanbook_view` | `cleanbook:view` | form loaded |
| `cleanbook_step` | `cleanbook:step` | `step` (1 to 5), `name` |
| `cleanbook_area_checked` | `cleanbook:area_checked` | `served` true or false |
| `cleanbook_booking_completed` | `cleanbook:booking_completed` | `reference`, `value`, `currency`, `recurring` |

In GTM, a Custom Event trigger on `cleanbook_booking_completed` can fire the Google Ads conversion and the Meta pixel Purchase event.

## Styling

The form sits in a Shadow DOM: site CSS can't break it, and it can't break the site. It inherits the site's font. The brand colour comes from the company's dashboard settings.
