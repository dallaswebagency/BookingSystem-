import Link from 'next/link';
import type { CSSProperties } from 'react';
import type { Metadata } from 'next';
import { brandForHost } from '@/lib/brand';
import { platformSettings, type Plan } from '@/lib/platform';
import { Icon, type IconName } from '@/components/Icon';

// The public home page. Prices come straight from the platform Plans editor, and on an agency's
// own domain the page carries the agency's name and colour and leaves out the white-label pitch.

export async function generateMetadata(): Promise<Metadata> {
  const b = await brandForHost();
  const title = `${b.name}: booking, scheduling and payments for cleaning companies`;
  const description = 'Online booking with instant prices, a cleaner phone app, card payments and growth tools, built only for cleaning companies. Free trial, no card needed.';
  return { title: { absolute: title }, description, openGraph: { title, description, images: ['/home/dashboard.webp'] } };
}

const money = (n: number, cur: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency: cur || 'USD', maximumFractionDigits: 0 }).format(n);

function planLines(p: Plan, brand: string) {
  return [
    p.maxProviders ? `Up to ${p.maxProviders} cleaners` : 'Unlimited cleaners',
    p.maxBookingsMonth ? `${p.maxBookingsMonth} bookings a month` : 'Unlimited bookings',
    p.maxLocations ? `${p.maxLocations} location${p.maxLocations === 1 ? '' : 's'}` : 'Unlimited locations',
    ...(p.sms ? ['Text messages and two-way inbox'] : []),
    ...(p.ai ? ['AI price from photos'] : []),
    ...(p.removeBranding ? [`Remove "Booking by ${brand}"`] : []),
  ];
}

const DAY: { time: string; title: string; text: string; icon: IconName }[] = [
  { time: '9:42 PM', title: 'A new booking comes in', text: 'A customer picks a clean on your website, sees the exact price, chooses a time and saves a card. You were asleep.', icon: 'globe' },
  { time: '7:30 AM', title: 'Your cleaner sees the job', text: 'The job, address, home notes and checklist are on their phone. No group chat, no printed schedule.', icon: 'phone' },
  { time: '8:05 AM', title: 'They clock in on site', text: 'Hours are tracked from the app, even with no signal, so pay and lateness are never a guess.', icon: 'clock' },
  { time: '11:20 AM', title: 'Job done, card charged', text: 'Mark it complete and the saved card is charged. The customer gets a clean receipt in your colours.', icon: 'card' },
  { time: '2:00 PM', title: 'A review lands on Google', text: 'Happy customers are sent to your Google page. Unhappy ones come to you first, so you can fix it.', icon: 'star' },
  { time: 'Next month', title: 'Quiet customers come back', text: 'Anyone who stops booking gets a friendly win-back offer, without you remembering to send it.', icon: 'heart' },
];

const GROUPS: { title: string; icon: IconName; items: string[] }[] = [
  { title: 'Get booked', icon: 'globe', items: ['Booking form for any website, with instant prices', 'Price by rooms, size, extras and frequency', 'AI price from photos the customer sends', 'Leads saved when someone leaves the form', 'Weekly, biweekly and monthly plans'] },
  { title: 'Run the day', icon: 'calendar', items: ['Calendar by cleaner, day, week or month', 'Unassigned jobs flagged until someone takes them', 'Cleaner phone app with checklists and clock-in', 'Two-way text inbox with every customer', 'Google Calendar sync and multiple locations'] },
  { title: 'Get paid', icon: 'dollar', items: ['Cards saved at booking and charged when done', 'Invoices for commercial and pay-later clients', 'Cancellation and late fees from your policy', 'Payments go straight to your own Stripe', 'Reports on sales, jobs and cleaners'] },
  { title: 'Grow', icon: 'chart', items: ['Review booster for Google reviews', 'Referral rewards, gift cards and discount codes', 'Memberships with member pricing', 'Win-back offers for quiet customers', 'Emails and texts in your own brand'] },
];

const TYPES = ['House cleaning', 'Carpet and upholstery', 'Window cleaning', 'Commercial and janitorial', 'Move-out and rental turnover'];

export default async function Home() {
  const [b, p] = await Promise.all([brandForHost(), platformSettings()]);
  const plans = p.plans.filter((x) => x.active);
  const isAgency = !!b.agencyId;
  const faqs: [string, string][] = [
    ['Do I need a card to start the free trial?', `No. You get ${p.trialDays} days with every ${plans.find((x) => x.id === p.trialPlan)?.name ?? 'Pro'} feature, no card needed. Pick a plan whenever you are ready.`],
    [`What happens when the ${p.trialDays} days are up?`, `Choose a plan and nothing changes. If you don't, you get ${p.graceDays} extra days, then the account pauses. Your data stays safe and comes back as soon as you pick a plan.`],
    ['Can I put the booking form on my own website?', 'Yes. Copy one line of code into WordPress, Wix, Squarespace, Webflow or any other site, or share your booking link on Facebook and Google.'],
    [`Does ${b.name} take a cut of my payments?`, `No. Customer payments go straight to your own Stripe account. ${b.name} only charges the monthly plan.`],
    ['What if I go over my plan limit?', 'Bookings are never turned away. You will see a note in your dashboard asking you to move up a plan.'],
    ['Do my cleaners need to download an app?', 'No app store needed. Cleaners open a link on their phone and add it to the home screen. It works offline and sends a notification for new jobs.'],
    ['Can I bring my customers over?', 'Yes. Import them from a spreadsheet, or ask us and we will help you move.'],
    ['Can I leave whenever I want?', 'Yes. There is no contract, and you can download a full backup of your customers and bookings any time.'],
  ];
  const jsonLd = [
    { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: b.name, applicationCategory: 'BusinessApplication', operatingSystem: 'Web, iOS, Android',
      description: 'Online booking, scheduling, cleaner app and payments for cleaning companies.',
      offers: plans.map((x) => ({ '@type': 'Offer', name: x.name, price: x.price, priceCurrency: x.currency || 'USD' })) },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ];
  const nav: [string, string][] = [['#day', 'How it works'], ['#features', 'Features'], ['#pricing', 'Pricing'], ...(!isAgency ? [['#agencies', 'For agencies'] as [string, string]] : []), ['#faq', 'FAQ']];

  return (
    <div className="bg-white text-ink" style={{ '--b': b.color } as CSSProperties}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <header className="sticky top-0 z-30 border-b border-line/70 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
          <Link href="/" className="text-[20px] font-bold tracking-tight" style={{ color: b.color }}>
            {b.logoUrl ? <img src={b.logoUrl} alt={b.name} className="h-8 w-auto" /> : b.name}
          </Link>
          <nav className="hidden items-center gap-7 text-[14.5px] text-muted lg:flex">
            {nav.map(([h, l]) => <a key={h} href={h} className="hover:text-ink">{l}</a>)}
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/admin/login" className="btn-ghost">Log in</Link>
            <Link href="/admin/signup" className="btn bg-[var(--b)] text-white hover:brightness-110"><span className="hidden sm:inline">Start free trial</span><span className="sm:hidden">Try free</span></Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-[linear-gradient(180deg,color-mix(in_srgb,var(--b)_7%,white),white_70%)]">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-14 lg:grid-cols-[1fr_1.15fr] lg:pb-24 lg:pt-20">
          <div>
            <p className="pill mb-5 bg-[color-mix(in_srgb,var(--b)_12%,white)] text-[13px] text-[var(--b)]">Made only for cleaning companies</p>
            <h1 className="text-[38px] font-semibold leading-[1.08] tracking-tight sm:text-[52px]">Bookings, cleaners and payments. One calm place.</h1>
            <p className="mt-5 max-w-lg text-[18px] leading-relaxed text-muted">Customers book and pay online while you sleep. Your team gets every job on their phone. You stop chasing texts, schedules and invoices.</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/admin/signup" className="btn bg-[var(--b)] px-5 py-3 text-[16px] text-white hover:brightness-110">Start your {p.trialDays}-day free trial</Link>
              <a href="#pricing" className="btn-ghost px-5 py-3 text-[16px]">See pricing</a>
            </div>
            <p className="mt-4 text-[13.5px] text-muted">No card needed. Set up in an afternoon. Cancel any time.</p>
          </div>
          <div className="relative pb-10 lg:pb-0">
            <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_30px_80px_-30px_rgba(15,23,42,0.35)]">
              <div className="flex items-center gap-1.5 border-b border-line bg-canvas px-4 py-2.5"><span className="size-2.5 rounded-full bg-zinc-300" /><span className="size-2.5 rounded-full bg-zinc-300" /><span className="size-2.5 rounded-full bg-zinc-300" /><span className="ml-3 truncate text-[12px] text-muted">Your office dashboard</span></div>
              <img src="/home/dashboard.webp" alt={`${b.name} office dashboard with jobs, money and a calendar`} width={1600} height={1000} className="block w-full" fetchPriority="high" />
            </div>
            <div className="absolute -bottom-2 -left-3 w-[30%] min-w-[118px] overflow-hidden rounded-[22px] border-[5px] border-ink bg-white shadow-2xl sm:-left-8 lg:-bottom-10">
              <img src="/home/booking.webp" alt="Booking form on a phone with instant prices" width={585} height={1266} className="block w-full" />
            </div>
          </div>
        </div>
        <div className="border-y border-line/70 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-6 gap-y-2 px-5 py-5 text-[14px] text-muted">
            <span className="font-medium text-ink">Ready-made setup for</span>
            {TYPES.map((t) => <span key={t} className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-[var(--b)]" />{t}</span>)}
          </div>
        </div>
      </section>

      {/* A day with the app */}
      <section id="day" className="scroll-mt-16 py-20 lg:py-28">
        <div className="mx-auto max-w-6xl px-5">
          <div className="max-w-2xl">
            <h2 className="text-[32px] font-semibold leading-tight tracking-tight sm:text-[40px]">One booking, start to finish, without you touching it</h2>
            <p className="mt-4 text-[17px] text-muted">This is a normal day once {b.name} is set up. Every step below happens on its own.</p>
          </div>
          <ol className="relative mt-14 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {DAY.map((d, i) => (
              <li key={d.time} className="relative pl-14">
                <span className="absolute left-0 top-0 grid size-10 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--b)_12%,white)] text-[var(--b)]"><Icon name={d.icon} className="size-5" /></span>
                <p className="text-[13px] font-semibold uppercase tracking-wide text-[var(--b)]">{d.time}<span className="ml-2 font-normal normal-case tracking-normal text-muted">Step {i + 1}</span></p>
                <h3 className="mt-1 text-[18px] font-semibold">{d.title}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{d.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Three apps */}
      <section className="bg-canvas py-20 lg:py-28">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="max-w-2xl text-[32px] font-semibold leading-tight tracking-tight sm:text-[40px]">Three apps, one account</h2>
          <p className="mt-4 max-w-2xl text-[17px] text-muted">Your office, your cleaners and your customers each get the screen they need. Nothing to install from an app store.</p>
          <div className="mt-12 grid gap-6 lg:grid-cols-[1.6fr_1fr_1fr]">
            {[
              { img: '/home/dashboard.webp', w: 1600, h: 1000, title: 'Office dashboard', text: 'Bookings, calendar, customers, money and messages. Works on a laptop and as a phone app.', wide: true },
              { img: '/home/cleaner.webp', w: 585, h: 1266, title: 'Cleaner app', text: 'Jobs, directions, checklists, clock-in and earnings. Works offline.' },
              { img: '/home/booking.webp', w: 585, h: 1266, title: 'Customer booking and portal', text: 'Instant prices, online booking, skip or reschedule, and ratings.' },
            ].map((a) => (
              <figure key={a.title} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-white">
                <div className={`flex flex-1 items-end justify-center overflow-hidden bg-[color-mix(in_srgb,var(--b)_8%,white)] px-6 pt-6 ${a.wide ? '' : 'max-h-[360px]'}`}>
                  <img src={a.img} alt={a.title} width={a.w} height={a.h} loading="lazy" className={`block ${a.wide ? 'w-full rounded-t-lg border border-b-0 border-line' : 'w-[62%] rounded-t-[18px] border-[4px] border-b-0 border-ink'}`} />
                </div>
                <figcaption className="p-6"><h3 className="text-[18px] font-semibold">{a.title}</h3><p className="mt-1.5 text-[15px] text-muted">{a.text}</p></figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-16 py-20 lg:py-28">
        <div className="mx-auto max-w-6xl px-5">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h2 className="max-w-xl text-[32px] font-semibold leading-tight tracking-tight sm:text-[40px]">Everything a cleaning company runs on</h2>
            <p className="max-w-sm text-[16px] text-muted">Built around how cleaning jobs actually work: rooms, extras, recurring visits and teams in the field.</p>
          </div>
          <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            {GROUPS.map((g) => (
              <div key={g.title} className="bg-white p-7">
                <span className="grid size-10 place-items-center rounded-xl bg-ink text-white"><Icon name={g.icon} className="size-5" /></span>
                <h3 className="mt-5 text-[19px] font-semibold">{g.title}</h3>
                <ul className="mt-4 space-y-3 text-[14.5px] leading-snug text-muted">
                  {g.items.map((it) => <li key={it} className="flex gap-2.5"><span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[var(--b)]" />{it}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="scroll-mt-16 bg-[color-mix(in_srgb,var(--b)_6%,white)] py-20 lg:py-28">
        <div className="mx-auto max-w-6xl px-5">
          <div className="text-center">
            <h2 className="text-[32px] font-semibold leading-tight tracking-tight sm:text-[40px]">Simple monthly plans</h2>
            <p className="mx-auto mt-4 max-w-xl text-[17px] text-muted">Every plan includes the booking form, cleaner app, customer portal and card payments. Start with {p.trialDays} days free.</p>
          </div>
          <div className={`mx-auto mt-12 grid max-w-5xl gap-5 ${plans.length >= 3 ? 'lg:grid-cols-3' : 'md:grid-cols-2'}`}>
            {plans.map((x) => {
              const hot = x.id === 'pro';
              return (
                <div key={x.id} className={`relative flex flex-col rounded-2xl border bg-white p-7 ${hot ? 'border-[var(--b)] shadow-[0_20px_50px_-25px_color-mix(in_srgb,var(--b)_60%,transparent)] ring-1 ring-[var(--b)]' : 'border-line'}`}>
                  {hot && <span className="pill absolute -top-3 left-7 bg-[var(--b)] text-white">Most popular</span>}
                  <h3 className="text-[20px] font-semibold">{x.name}</h3>
                  <p className="mt-1 min-h-[44px] text-[14.5px] text-muted">{x.blurb}</p>
                  <p className="mt-4"><span className="text-[44px] font-semibold tracking-tight">{money(x.price, x.currency)}</span><span className="text-muted"> / month</span></p>
                  <ul className="mt-6 flex-1 space-y-3 text-[15px]">
                    {planLines(x, b.name).map((l) => <li key={l} className="flex gap-2.5"><svg viewBox="0 0 20 20" className="mt-0.5 size-5 shrink-0 text-[var(--b)]" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z" clipRule="evenodd" /></svg>{l}</li>)}
                  </ul>
                  <Link href="/admin/signup" className={`btn mt-8 py-3 text-[15px] ${hot ? 'bg-[var(--b)] text-white hover:brightness-110' : 'border border-line bg-white hover:bg-canvas'}`}>Start free trial</Link>
                </div>
              );
            })}
          </div>
          <div className="mx-auto mt-10 max-w-5xl rounded-2xl border border-line bg-white p-7">
            <h3 className="text-[16px] font-semibold">Included in every plan</h3>
            <ul className="mt-4 grid gap-x-6 gap-y-2.5 text-[14.5px] text-muted sm:grid-cols-2 lg:grid-cols-3">
              {['Booking form for your website', 'Calendar and dispatch', 'Cleaner phone app', 'Customer portal', 'Card payments and invoices', 'Recurring plans', 'Checklists for every job', 'Emails in your brand', 'Reviews and referrals', 'Gift cards and discount codes', 'Google Calendar sync', 'Full data export'].map((t) => <li key={t} className="flex gap-2"><span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[var(--b)]" />{t}</li>)}
            </ul>
            <p className="mt-5 border-t border-line pt-4 text-[13.5px] text-muted">Prices in {plans[0]?.currency || 'USD'}, billed monthly. No setup fee, no contract, and no cut of your customer payments.</p>
          </div>
        </div>
      </section>

      {/* Agencies (platform domain only) */}
      {!isAgency && (
        <section id="agencies" className="scroll-mt-16 bg-ink py-20 text-white lg:py-24">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-2">
            <div>
              <p className="text-[13px] font-semibold uppercase tracking-wide text-white/60">For marketing and web agencies</p>
              <h2 className="mt-3 text-[32px] font-semibold leading-tight tracking-tight sm:text-[40px]">Offer it to your clients under your own brand</h2>
              <p className="mt-4 text-[17px] text-white/70">Run {b.name} on your own domain, with your name, logo and colours. Your cleaning clients never see ours.</p>
              <a href={`mailto:${b.supportEmail}?subject=${encodeURIComponent(`${b.name} for agencies`)}`} className="btn mt-8 bg-white px-5 py-3 text-[15px] text-ink hover:bg-white/90">Talk to us about white label</a>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2">
              {[['Your brand everywhere', 'Login pages, dashboards, emails and the booking form.'], ['Your own domain', 'Clients sign up and log in at book.youragency.com.'], ['One console', 'See every client, their plan, usage and support tickets.'], ['Help them faster', 'Open any client dashboard to fix things for them.']].map(([t, d]) => (
                <li key={t} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><h3 className="font-semibold">{t}</h3><p className="mt-1.5 text-[14.5px] text-white/65">{d}</p></li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* FAQ */}
      <section id="faq" className="scroll-mt-16 py-20 lg:py-28">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <h2 className="text-[32px] font-semibold leading-tight tracking-tight sm:text-[40px]">Questions owners ask</h2>
            <p className="mt-4 text-[17px] text-muted">Something else on your mind? Email <a href={`mailto:${b.supportEmail}`} className="text-[var(--b)] underline">{b.supportEmail}</a> and a person will answer.</p>
          </div>
          <div className="divide-y divide-line border-y border-line">
            {faqs.map(([q, a]) => (
              <details key={q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-medium [&::-webkit-details-marker]:hidden">
                  {q}<span className="grid size-7 shrink-0 place-items-center rounded-full border border-line text-muted transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 pr-10 text-[15.5px] leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final call */}
      <section className="px-5 pb-20">
        <div className="mx-auto max-w-6xl rounded-3xl bg-[var(--b)] px-8 py-14 text-center text-white sm:px-14">
          <h2 className="text-[30px] font-semibold leading-tight tracking-tight sm:text-[38px]">Take your evenings back</h2>
          <p className="mx-auto mt-3 max-w-xl text-[17px] text-white/80">Pick your type of cleaning and your services, prices and time slots are ready to edit, so you can share your booking link the same day.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/admin/signup" className="btn bg-white px-5 py-3 text-[16px] text-ink hover:bg-white/90">Start your free trial</Link>
            <Link href="/admin/login" className="btn border border-white/40 px-5 py-3 text-[16px] text-white hover:bg-white/10">Log in</Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-[14px] text-muted">
          <span className="font-semibold" style={{ color: b.color }}>{b.name}</span>
          <nav className="flex flex-wrap gap-5">
            <a href="#features" className="hover:text-ink">Features</a><a href="#pricing" className="hover:text-ink">Pricing</a><a href="#faq" className="hover:text-ink">FAQ</a>
            <Link href="/admin/login" className="hover:text-ink">Log in</Link><a href={`mailto:${b.supportEmail}`} className="hover:text-ink">Contact</a>
          </nav>
          <span>© {new Date().getFullYear()} {b.name}</span>
        </div>
      </footer>
    </div>
  );
}
