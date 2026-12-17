import { notFound } from 'next/navigation';
import { and, eq, inArray } from 'drizzle-orm';
import { requireAdmin, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { PageHeader, Flash } from '@/components/ui';
import { ListEditor } from '@/components/ListEditor';
import { PersonFields } from '@/components/PersonForm';
import { TEMPLATES, SHORT_CODES, sampleEmails } from '@/lib/notify';
import { EmailDesigner } from '@/components/EmailDesigner';
import { ColorField, LogoField } from '@/components/SettingsFields';
import { featureOn } from '@/lib/platform';
import { brandForCompany } from '@/lib/brand';
import { LEAD_KINDS } from '@/lib/leads';
import { WEEKDAYS } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { saveSettingsAction, requestOnlinePaymentsAction } from '../actions';
import { createPersonAction, staffRoleAction } from '../../people-actions';
import { calendarLink } from '@/lib/sign';
import { listLocations } from '@/lib/locations';
import { webhookUrl } from '@/lib/inbox';
import { calendarLinksFor, googleConfigured, redirectUri } from '@/lib/gcal';
import { assignLocationAction, disconnectCalendarAction, syncCalendarsAction } from '../../feature-actions';

export const metadata = { title: 'Settings' };

function Card({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="card overflow-hidden">
      <header className="border-b border-line bg-[#fcfcfe] px-5 py-4 lg:px-6"><h2 className="text-[16px] font-bold tracking-[-0.01em]">{title}</h2>{sub && <p className="mt-0.5 text-[13.5px] text-muted">{sub}</p>}</header>
      <div className="space-y-4 px-5 py-5 lg:px-6">{children}</div>
    </section>
  );
}
function Toggle({ name, label, hint, on }: { name: string; label: string; hint?: string; on: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="hidden" name={`_b.${name}`} value="1" />
      <input type="checkbox" name={name} defaultChecked={on} role="switch"
        className="relative mt-0.5 h-[22px] w-[40px] shrink-0 cursor-pointer appearance-none rounded-full bg-[#d0d5dd] transition-colors before:absolute before:left-[3px] before:top-[3px] before:size-4 before:rounded-full before:bg-white before:shadow-sm before:transition-transform checked:bg-brand-600 checked:before:translate-x-[18px] focus-visible:ring-4 focus-visible:ring-brand-100" />
      <span><span className="font-semibold">{label}</span>{hint && <span className="block text-[13px] text-muted">{hint}</span>}</span>
    </label>
  );
}
function F({ name, label, value, type = 'text', hint, step, className, placeholder }: { name: string; label: string; value: string | number | undefined; type?: string; hint?: string; step?: string; className?: string; placeholder?: string }) {
  return <label className={`block ${className ?? ''}`}><span className="label">{label}</span><input name={name} type={type} step={step} defaultValue={value ?? ''} placeholder={placeholder} className="input" />{hint && <span className="mt-1 block text-[12.5px] text-muted">{hint}</span>}</label>;
}
function Sel({ name, label, value, options, hint }: { name: string; label: string; value: string; options: [string, string][]; hint?: string }) {
  return <label className="block"><span className="label">{label}</span><select name={name} defaultValue={value} className="input">{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>{hint && <span className="mt-1 block text-[12.5px] text-muted">{hint}</span>}</label>;
}

export default async function SettingsSection({ params, searchParams }: { params: Promise<{ section: string }>; searchParams: SP }) {
  const { company, settings: s, user } = await requireAdmin();
  const section = (await params).section;
  const sp = await searchParams;
  const c = company.config;
  const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  const freqOpts = c.frequencies.map((f) => ({ value: f.id, label: f.label }));
  const svcOpts = c.services.map((x) => ({ value: x.id, label: x.name }));
  const withCur = <T,>(list: T[], v: T) => (list.includes(v) ? list : [v, ...list]);
  const zones = withCur(Intl.supportedValuesOf('timeZone'), c.company.timezone);
  const currencies = withCur(['CAD', 'USD', 'GBP', 'AUD', 'NZD', 'EUR', 'INR', 'ZAR', 'AED', 'SGD'], c.company.currency);
  const LOCALES: [string, string][] = [['en-CA', 'English (Canada)'], ['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['en-AU', 'English (Australia)'], ['en-NZ', 'English (New Zealand)'], ['en-IN', 'English (India)'], ['fr-CA', 'French (Canada)']];
  const locales = LOCALES.some(([v]) => v === c.company.locale) ? LOCALES : [[c.company.locale, c.company.locale] as [string, string], ...LOCALES];
  const Save = ({ label = 'Save changes' }: { label?: string }) => (
    <div className="sticky bottom-[calc(72px+env(safe-area-inset-bottom))] z-10 lg:bottom-4">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white/95 px-4 py-3 shadow-[0_12px_32px_-12px_rgba(20,26,43,0.25)] backdrop-blur">
        <span className="hidden text-[13.5px] text-muted sm:block">Changes apply to your whole team and your booking form.</span>
        <button className="btn-primary px-5 max-sm:w-full">{label}</button>
      </div>
    </div>
  );

  let title = '', sub = '', body: React.ReactNode = null;

  switch (section) {
    case 'general':
      title = 'General'; sub = 'Your business details, how dates and money look, and the payment types you take.';
      body = <>
        <Card title="Business" sub="How customers see and reach you.">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <F name="name" label="Business name" value={c.company.name} />
            <F name="email" label="Business email" value={c.company.email} type="email" hint="Customer replies go here." />
            <F name="phone" label="Phone" value={c.company.phone} />
          </div>
        </Card>
        <Card title="Brand" sub="Your logo and colour on the booking form, customer portal and emails.">
          <div className="grid gap-5 lg:grid-cols-2">
            <LogoField name="logo" label="Logo" value={c.company.logo} />
            <ColorField name="brandColor" label="Brand colour" value={c.company.brandColor} hint="Used for buttons and highlights on your booking form." />
          </div>
        </Card>
        <Card title="Region" sub="Time zone, money and how dates and times are shown.">
          <div className="grid gap-4 sm:grid-cols-3">
            <Sel name="timezone" label="Time zone" value={c.company.timezone} options={zones.map((z) => [z, z.replace(/_/g, ' ')])} />
            <Sel name="currency" label="Currency" value={c.company.currency} options={currencies.map((x) => [x, x])} />
            <Sel name="locale" label="Language and region" value={c.company.locale} options={locales} />
          </div>
          <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-3">
            <Sel name="general.dateFormat" label="Date format" value={s.general.dateFormat} options={[['MM/DD/YYYY', 'MM/DD/YYYY'], ['DD/MM/YYYY', 'DD/MM/YYYY'], ['YYYY-MM-DD', 'YYYY-MM-DD']]} />
            <Sel name="general.timeFormat" label="Time format" value={s.general.timeFormat} options={[['12h', '12 hour'], ['24h', '24 hour']]} />
            <Sel name="general.calendarDefault" label="Dashboard calendar opens on" value={s.general.calendarDefault} options={[['month', 'Month'], ['week', 'Week'], ['day', 'Day'], ['list', 'List']]} />
          </div>
        </Card>
        <Card title="Payment types" sub="How customers can pay when they book.">
          <div className="grid gap-3 sm:grid-cols-2">
            {company.onlinePayments
              ? <div className="rounded-xl border border-line p-4"><Toggle name="general.acceptCard" label="Credit card" hint="Card saved at booking, charged when the job is done." on={s.general.acceptCard} /></div>
              : <div className="rounded-xl border border-dashed border-line bg-canvas p-4 text-[13.5px] text-muted"><b className="block text-ink">Credit card: off</b>Online payments aren&apos;t on for your account. <a href="/admin/settings/payments" className="font-semibold text-brand-600 underline">Request them</a></div>}
            <div className="rounded-xl border border-line p-4"><Toggle name="general.acceptCash" label="Cash or cheque" hint="Customer pays the cleaner or by invoice." on={s.general.acceptCash} /></div>
          </div>
          <F name="general.cashLabel" label="Name for cash payments" value={s.general.cashLabel} className="max-w-xs" />
        </Card>
        <Card title="Links" sub="Pages we send customers to.">
          <F name="general.googleReviewUrl" label="Google review link" value={s.general.googleReviewUrl} hint="Happy customers are asked to paste their review here after rating you." placeholder="https://g.page/r/.../review" />
          <F name="general.supportUrl" label="Help / FAQ page" value={s.general.supportUrl} placeholder="https://yoursite.com/faq" />
        </Card>
        <Save />
        <Card title="Your data" sub="Download everything in your account: a full backup, or customers and bookings for a spreadsheet.">
          {user.role === 'owner' ? <div className="flex flex-wrap gap-2"><a href="/admin/export-data" className="btn-ghost">Full backup (JSON)</a><a href="/admin/export-data?what=customers" className="btn-ghost">Customers (CSV)</a><a href="/admin/export-data?what=bookings" className="btn-ghost">Bookings (CSV)</a></div> : <p className="text-muted">Only the account owner can download all data.</p>}
        </Card>
      </>;
      break;

    case 'scheduling':
      title = 'Scheduling & time spots'; sub = 'When customers can book, how many jobs fit in each time spot, and how jobs reach providers.';
      body = <>
        <Card title="Booking spots" sub="The arrival times customers pick from. Each spot takes up to the number of jobs below.">
          <ListEditor name="windows" initial={c.schedule.windows.map((w) => ({ ...w }))} blank={{ id: '', start: '09:00', end: '11:00' }} addLabel="Add time spot" minRows={1}
            columns={[{ key: 'start', label: 'Arrive from', type: 'time' }, { key: 'end', label: 'Arrive by', type: 'time' }]} />
          <div className="grid gap-3 sm:grid-cols-3">
            <F name="crews" label="Jobs per time spot" value={c.schedule.crews} type="number" hint="Usually the number of teams you have." />
            <F name="leadHours" label="Book at least (hours ahead)" value={c.schedule.leadHours} type="number" />
            <F name="maxDaysAhead" label="Book up to (days ahead)" value={c.schedule.maxDaysAhead} type="number" />
          </div>
          <fieldset><legend className="label">Working days</legend>
            <div className="flex flex-wrap gap-4">{WEEKDAYS.map((d, i) => <label key={d} className="flex items-center gap-1.5"><input type="checkbox" name="workingDays" value={i} defaultChecked={c.schedule.workingDays.includes(i)} />{d}</label>)}</div></fieldset>
          <label className="block"><span className="label">Holidays and closed days (YYYY-MM-DD, one per line)</span><textarea name="blockedDates" rows={4} defaultValue={c.schedule.blockedDates.join('\n')} className="input font-mono text-[13px]" /></label>
        </Card>
        <Card title="Assigning jobs">
          <Sel name="scheduling.assign" label="New online bookings" value={s.scheduling.assign} options={[['manual', 'Go to the Unassigned folder, the office assigns'], ['auto', 'Are given to the best free provider automatically']]} />
          <Toggle name="scheduling.spotsFromProviders" label="Only show spots where a provider is free" hint="Uses each provider's hours, days off, services and areas. Off = only the jobs-per-spot limit counts." on={s.scheduling.spotsFromProviders} />
          <Toggle name="scheduling.providersSeeUnassigned" label="Providers can see and take unassigned jobs" hint="Only jobs that fit their hours, services and areas." on={s.scheduling.providersSeeUnassigned} />
          <Toggle name="scheduling.waitlist" label="Waiting list on the booking form" hint="When a day is full, customers can still request it. It lands in Unassigned marked Waiting list." on={s.scheduling.waitlist} />
          <Toggle name="scheduling.sameDay" label="Allow same-day bookings" on={s.scheduling.sameDay} />
          <F name="scheduling.recurringWeeksAhead" label="Create recurring visits this many weeks ahead" value={s.scheduling.recurringWeeksAhead} type="number" className="max-w-xs" />
        </Card>
        <Save />
      </>;
      break;

    case 'cancellation':
      title = 'Cancellations & policies'; sub = 'What customers can change themselves, the cancellation fee, and the policy text on your booking form.';
      body = <>
        <Card title="Customer changes">
          <Toggle name="cancellation.customerCanReschedule" label="Customers can reschedule from their dashboard" on={s.cancellation.customerCanReschedule} />
          <Toggle name="cancellation.customerCanCancel" label="Customers can cancel from their dashboard" on={s.cancellation.customerCanCancel} />
        </Card>
        <Card title="Cancellation fee">
          <Toggle name="cancellation.feeEnabled" label="Charge a fee for late cancellations" on={s.cancellation.feeEnabled} />
          <div className="grid gap-3 sm:grid-cols-4">
            <Sel name="cancellation.feeType" label="Fee type" value={s.cancellation.feeType} options={[['flat', 'Flat amount'], ['percent', '% of booking']]} />
            <F name="cancellation.feeAmount" label="Amount ($ or %)" value={s.cancellation.feeAmount} type="number" step="0.01" />
            <F name="cancellation.feeHoursBefore" label="Within (hours of arrival)" value={s.cancellation.feeHoursBefore} type="number" />
            <F name="providerSharePct" label="Share paid to provider (%)" value={s.cancellation.providerShareBps / 100} type="number" />
          </div>
          <label className="block"><span className="label">Cancellation reasons (one per line)</span><textarea name="cancellation.reasons" rows={5} defaultValue={s.cancellation.reasons.join('\n')} className="input" /></label>
        </Card>
        <Card title="Policy text on the booking form">
          <label className="block"><span className="label">What&apos;s included (one per line)</span><textarea name="included" rows={4} defaultValue={(c.policies?.included ?? []).join('\n')} className="input" /></label>
          <label className="block"><span className="label">Not included (one per line)</span><textarea name="notIncluded" rows={3} defaultValue={(c.policies?.notIncluded ?? []).join('\n')} className="input" /></label>
          <label className="block"><span className="label">Cancellation policy</span><textarea name="policyText" rows={3} defaultValue={c.policies?.cancellation ?? ''} className="input" /></label>
        </Card>
        <Save />
      </>;
      break;

    case 'payments':
      title = 'Payments';
      if (!company.onlinePayments) {
        sub = 'Customers pay you after the clean, by cash, cheque or e-transfer.';
        body = <>
          <Card title="Online card payments" sub="Off">
            <div className="flex flex-wrap items-start gap-4 rounded-xl bg-canvas p-4">
              <span className="pill bg-zinc-200 text-zinc-700">Offline payments only</span>
              <p className="min-w-0 flex-1 text-[14px] text-muted">Your booking form doesn&apos;t ask for a card. Mark jobs paid by hand when the customer pays. Want to save cards when people book and charge after the clean? Ask us to turn on online payments, and we&apos;ll set it up with you.</p>
            </div>
            {one(sp.requested) === '1'
              ? <p className="text-[14px] font-semibold text-emerald-700">Request sent. We&apos;ll get back to you by email, usually within a day.</p>
              : <button formAction={requestOnlinePaymentsAction} formNoValidate className="btn-primary w-fit">Request online payments</button>}
          </Card>
          <Card title="What customers see">
            <F name="paymentNote" label="Payment note on the booking form" value={c.payment.note && !/card/i.test(c.payment.note) ? c.payment.note : ''} placeholder={`Pay by ${s.general.cashLabel.toLowerCase()} after your clean.`} hint="Shown under the price, for example: Pay by cash, cheque or e-transfer after your clean." />
            <F name="general.cashLabel" label="Name for offline payments" value={s.general.cashLabel} className="max-w-xs" />
          </Card>
          <Save />
        </>;
        break;
      }
      sub = 'Connect Stripe to save cards when customers book and charge after the job.';
      body = <>
        <Card title="Stripe" sub={s.payment.stripeSecretKey ? `Connected (${s.payment.stripeSecretKey.slice(0, 8)}…${s.payment.stripeSecretKey.slice(-4)})` : 'Not connected. Until you connect, card bookings are saved without a card and you can mark jobs paid by hand.'}>
          <div className="grid gap-3 sm:grid-cols-2">
            <F name="payment.stripePublishableKey" label="Publishable key" value={s.payment.stripePublishableKey} placeholder="pk_live_..." />
            <F name="payment.stripeSecretKey" label="Secret key" value="" type="password" placeholder={s.payment.stripeSecretKey ? 'Leave blank to keep the current key' : 'sk_live_...'} />
          </div>
          {s.payment.stripeSecretKey && <label className="flex items-center gap-2 text-red-700"><input type="checkbox" name="clearStripe" /> Disconnect Stripe</label>}
          <p className="text-[13px] text-muted">Find these in Stripe under Developers &gt; API keys. Test keys (sk_test_) work for trying it out.</p>
        </Card>
        <Card title="When to charge">
          <Sel name="paymentMode" label="Booking form payment" value={c.payment.mode} options={[['after_job', 'Save the card, charge after the job'], ['none', "Don't ask for a card online"]]} />
          <F name="paymentNote" label="Payment note on the form" value={c.payment.note} placeholder="Your card is saved securely and charged after the clean." />
          <Toggle name="payment.autoChargeAfterJob" label="Charge automatically when a job is completed" hint="Off = jobs wait in Booking charges until you charge them." on={s.payment.autoChargeAfterJob} />
          <F name="payment.holdHoursBefore" label="Put a hold on the card this many hours before the job (0 = no hold)" value={s.payment.holdHoursBefore} type="number" className="max-w-md" hint="Like a deposit without taking money upfront. If the hold fails you see it under Declined." />
          <Toggle name="payment.chargeUnassigned" label="Auto-charge jobs even if no provider was assigned" on={s.payment.chargeUnassigned} />
        </Card>
        <Save />
      </>;
      break;

    case 'providers':
      title = 'Provider options'; sub = 'Default pay and what providers can see and change.';
      body = <>
        <Card title="Default pay" sub="Used for providers who don't have their own rate.">
          <div className="grid gap-3 sm:grid-cols-3">
            <Sel name="provider.defaultPayType" label="Pay type" value={s.provider.defaultPayType} options={[['percent', '% of job'], ['hourly', 'Hourly'], ['fixed', 'Fixed per job']]} />
            <F name="provider.defaultPayRate" label="Rate" value={s.provider.defaultPayRate} type="number" step="0.01" />
            <Sel name="provider.payOn" label="% is worked out on" value={s.provider.payOn} options={[['adjusted', 'Final price (after adjustments)'], ['original', 'Original price']]} />
          </div>
        </Card>
        <Card title="What providers see">
          <Toggle name="provider.showPrice" label="Job price" on={s.provider.showPrice} />
          <Toggle name="provider.showCustomerPhone" label="Customer phone" on={s.provider.showCustomerPhone} />
          <Toggle name="provider.showCustomerEmail" label="Customer email" on={s.provider.showCustomerEmail} />
          <Toggle name="provider.seeRatings" label="Their ratings and reviews" on={s.provider.seeRatings} />
          <Toggle name="provider.canEditHours" label="Providers can change their own working hours and days off" on={s.provider.canEditHours} />
        </Card>
        <Save />
      </>;
      break;

    case 'customers':
      title = 'Customer options'; sub = 'What customers see in their dashboard and after a job.';
      body = <>
        <Card title="Dashboard">
          <Toggle name="customer.showProviderName" label="Show the assigned provider's name" on={s.customer.showProviderName} />
        </Card>
        <Card title="Ratings">
          <Toggle name="customer.askForRating" label="Ask customers to rate each completed job" on={s.customer.askForRating} />
          <F name="customer.reviewCopyMinStars" label="Send customers to Google from this many stars" value={s.customer.reviewCopyMinStars} type="number" className="max-w-xs" hint="Set the Google review link in General." />
        </Card>
        <Card title="Review booster" sub="The thank-you email and text have one-tap star links. Happy customers get a big 'Post on Google' button with their words copied for them; anyone below that goes to a private 'what went wrong?' form, the owner is alerted and it lands in Leads > Poor ratings.">
          <Toggle name="customer.reviewGate" label="Show the private feedback form first for low ratings" hint="They still get a small link to Google, so you're not hiding the option (Google doesn't allow review gating)." on={s.customer.reviewGate} />
          <F name="customer.rateReminderHours" label="Ask again if not rated after (hours)" value={s.customer.rateReminderHours} type="number" className="max-w-xs" hint="0 = never. Sent once, within a week of the job." />
        </Card>
        <Save />
      </>;
      break;

    case 'services':
      title = 'Services & pricing'; sub = 'Price = base + per bedroom + per bathroom + size + home type + extras, never below the minimum. Time works the same way and decides how long the job blocks a provider.';
      body = <>
        <Card title="Services">
          <ListEditor name="services" addLabel="Add service" minRows={1} layout="cards"
            initial={c.services.map((x) => ({ id: x.id, name: x.name, description: x.description ?? '', base: x.base, perBedroom: x.perBedroom, perBathroom: x.perBathroom, minimum: x.minimum, mBase: x.minutes.base, mBed: x.minutes.perBedroom, mBath: x.minutes.perBathroom, frequencies: x.frequencies }))}
            blank={{ id: '', name: '', description: '', base: 100, perBedroom: 20, perBathroom: 25, minimum: 120, mBase: 90, mBed: 30, mBath: 30, frequencies: [c.frequencies[0]?.id] }}
            columns={[
              { key: 'name', label: 'Name', width: 'wide' }, { key: 'base', label: 'Base price $', type: 'number' }, { key: 'minimum', label: 'Minimum $', type: 'number' },
              { key: 'perBedroom', label: '+ $ per bedroom', type: 'number' }, { key: 'perBathroom', label: '+ $ per bathroom', type: 'number' },
              { key: 'mBase', label: 'Base time (min)', type: 'number' }, { key: 'mBed', label: '+ min per bedroom', type: 'number' }, { key: 'mBath', label: '+ min per bathroom', type: 'number' },               { key: 'description', label: 'Description on the form', type: 'textarea' }, { key: 'frequencies', label: 'Frequencies offered', type: 'multi', options: freqOpts },
            ]} />
        </Card>
        <Save />
      </>;
      break;

    case 'frequencies':
      title = 'Frequencies'; sub = 'How often customers can book, and the discount for each. The discount applies to every visit.';
      body = <><Card title="Frequencies">
        <ListEditor name="frequencies" addLabel="Add frequency" minRows={1} initial={c.frequencies.map((f) => ({ id: f.id, label: f.label, pct: f.discountBps / 100, popular: !!f.popular }))} blank={{ id: '', label: '', pct: 0, popular: false }}
          columns={[{ key: 'id', label: 'Id (used for scheduling: once, weekly, biweekly, every4)', width: '260px' }, { key: 'label', label: 'Name' }, { key: 'pct', label: 'Discount %', type: 'number', width: '100px' }, { key: 'popular', label: 'Most popular', type: 'checkbox', width: '100px' }]} />
        <p className="text-[13px] text-muted">The id sets the gap between visits: once, weekly, biweekly, every3, every4 or monthly. Names can be anything.</p>
      </Card><Save /></>;
      break;

    case 'home':
      title = 'Rooms & home size'; sub = 'The bedroom and bathroom range, and the size and home-type options with what each adds to the price.';
      body = <>
        <Card title="Rooms">
          <div className="grid gap-3 sm:grid-cols-5">
            <F name="bedMin" label="Bedrooms from" value={c.home.bedrooms.min} type="number" />
            <F name="bedMax" label="Bedrooms up to" value={c.home.bedrooms.max} type="number" />
            <F name="zeroLabel" label="Name for 0 bedrooms" value={c.home.bedrooms.zeroLabel} />
            <F name="bathMin" label="Bathrooms from" value={c.home.bathrooms.min} type="number" />
            <F name="bathMax" label="Bathrooms up to" value={c.home.bathrooms.max} type="number" />
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" name="halfBaths" defaultChecked={c.home.bathrooms.step === 0.5} /> Allow half bathrooms (charged at half price)</label>
        </Card>
        <Card title="Home size"><ListEditor name="sqftBands" addLabel="Add size" minRows={1} initial={c.home.sqftBands.map((o) => ({ ...o }))} blank={{ id: '', label: '', add: 0 }} columns={[{ key: 'label', label: 'Label' }, { key: 'add', label: 'Adds $', type: 'number', width: '120px' }]} /></Card>
        <Card title="Home type"><ListEditor name="homeTypes" addLabel="Add home type" minRows={1} initial={c.home.homeTypes.map((o) => ({ ...o }))} blank={{ id: '', label: '', add: 0 }} columns={[{ key: 'label', label: 'Label' }, { key: 'add', label: 'Adds $', type: 'number', width: '120px' }]} /></Card>
        <Save />
      </>;
      break;

    case 'extras':
      title = 'Extras & options'; sub = 'Add-ons with their own price and time, and yes/no options that change the price (own supplies, pets).';
      body = <>
        <Card title="Extras">
          <ListEditor name="extras" addLabel="Add extra" layout="cards" initial={c.extras.map((e) => ({ ...e, maxQty: e.maxQty ?? 1, unit: e.unit ?? '', repeat: !!e.repeat, icon: e.icon ?? '' }))} blank={{ id: '', label: '', price: 25, minutes: 30, repeat: false, maxQty: 1, unit: '', icon: '' }}
            columns={[{ key: 'label', label: 'Name', width: 'wide' }, { key: 'price', label: 'Price $', type: 'number', width: '80px' }, { key: 'minutes', label: 'Minutes', type: 'number', width: '80px' }, { key: 'maxQty', label: 'Max qty', type: 'number', width: '72px' }, { key: 'unit', label: 'Unit (load, room)', width: '110px' },
              { key: 'repeat', label: 'Every visit', type: 'checkbox', width: '80px' }, { key: 'icon', label: 'Icon', type: 'select', width: '120px', options: [['', 'Default'], ['fridge', 'Fridge'], ['oven', 'Oven'], ['cabinets', 'Cabinets'], ['windows', 'Windows'], ['baseboards', 'Baseboards'], ['blinds', 'Blinds'], ['laundry', 'Laundry'], ['dishes', 'Dishes'], ['walls', 'Walls']].map(([value, label]) => ({ value, label })) }]} />
          <p className="text-[13px] text-muted">Extras are charged on the first visit only unless &quot;Every visit&quot; is ticked.</p>
        </Card>
        <Card title="Options">
          <ListEditor name="modifiers" addLabel="Add option" initial={c.modifiers.map((m) => ({ ...m, hint: m.hint ?? '', minutes: m.minutes ?? 0 }))} blank={{ id: '', label: '', hint: '', amount: 0, minutes: 0 }}
            columns={[{ key: 'label', label: 'Question' }, { key: 'hint', label: 'Hint' }, { key: 'amount', label: '$ (minus = discount)', type: 'number', width: '130px' }, { key: 'minutes', label: 'Minutes', type: 'number', width: '80px' }]} />
        </Card>
        <Save />
      </>;
      break;

    case 'areas':
      title = 'Service areas & tax'; sub = 'Postal or zip code prefixes you serve. The longest matching prefix wins, so T4A can have a different tax from T4.';
      body = <><Card title="Areas">
        <ListEditor name="areas" addLabel="Add area" minRows={1} initial={c.serviceAreas.map((a) => ({ prefix: a.prefix, label: a.label, pct: a.taxRateBps / 100, taxLabel: a.taxLabel ?? '' }))} blank={{ prefix: '', label: '', pct: 0, taxLabel: '' }}
          columns={[{ key: 'prefix', label: 'Postal / zip prefix', width: '160px' }, { key: 'label', label: 'Area name' }, { key: 'pct', label: 'Tax %', type: 'number', step: '0.001', width: '100px' }, { key: 'taxLabel', label: 'Tax label (GST 5%)', width: '160px' }]} />
      </Card><Save /></>;
      break;

    case 'checklists':
      title = 'Checklists'; sub = 'Lists providers tick off during a job. You can follow along live from the booking.';
      body = <><Card title="Checklists">
        <ListEditor name="checklists" addLabel="Add checklist" layout="cards" initial={s.checklists.map((x) => ({ id: x.id, name: x.name, serviceIds: x.serviceIds, items: x.items.map((i) => i.label).join('\n') }))} blank={{ id: '', name: '', serviceIds: [], items: '' }}
          columns={[{ key: 'name', label: 'Name', width: 'wide' }, { key: 'serviceIds', label: 'For services (none = all)', type: 'multi', options: svcOpts, width: '200px' }, { key: 'items', label: 'Items, one per line', type: 'textarea' }]} />
      </Card><Save /></>;
      break;

    case 'marketing':
      title = 'Referrals, gift cards & discounts'; sub = 'Ways to bring in new customers and fill slow days.';
      body = <>
        <Card title="Referrals" sub="Each customer gets a share link in their dashboard. Their friend gets money off the first booking; they get credit when the friend's first job is done.">
          <Toggle name="marketing.referralsEnabled" label="Referral program on" on={s.marketing.referralsEnabled} />
          <div className="grid gap-3 sm:grid-cols-2">
            <F name="marketing.referrerCredit" label="Credit for the customer who refers ($)" value={s.marketing.referrerCredit} type="number" />
            <F name="marketing.refereeDiscount" label="Discount for the friend's first booking ($)" value={s.marketing.refereeDiscount} type="number" />
          </div>
        </Card>
        <Card title="Gift cards">
          <Toggle name="marketing.giftCardsEnabled" label="Sell gift cards" hint={`Gift card page: ${appUrl}/gift/${company.key}`} on={s.marketing.giftCardsEnabled} />
          <F name="marketing.giftCardMin" label="Minimum amount ($)" value={s.marketing.giftCardMin} type="number" className="max-w-xs" />
        </Card>
        <Card title="Tips"><Toggle name="marketing.tipsEnabled" label="Customers can add a tip after a job" hint="Tips go to the provider in full and are charged with the job." on={s.marketing.tipsEnabled} /></Card>
        <Card title="Daily discounts" sub="Percent off for bookings on slow days. Shown on the booking form calendar.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {WEEKDAYS.map((d, i) => <F key={d} name={`daily${i}`} label={`${d.slice(0, 3)} %`} value={s.marketing.dailyDiscounts[String(i)] ?? ''} type="number" />)}
          </div>
        </Card>
        <Save />
      </>;
      break;

    case 'leads':
      title = 'Leads & follow-ups'; sub = 'Catch visitors who leave the booking form, and set the steps for each lead list.';
      body = <>
        <Card title="Abandoned booking forms">
          <Toggle name="leads.captureAbandoned" label="Save visitors who leave the form as hot leads" hint="Saved as soon as they type an email or phone number." on={s.leads.captureAbandoned} />
          <Toggle name="leads.autoFollowUp" label="Send automatic follow-ups" on={s.leads.autoFollowUp} />
          <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
            <F name="leads.followUp1Minutes" label="First nudge after (min)" value={s.leads.followUp1Minutes} type="number" />
            <label className="block"><span className="label">First nudge (email + SMS)</span><textarea name="leads.followUp1" rows={2} defaultValue={s.leads.followUp1} className="input" /></label>
            <F name="leads.followUp2Hours" label="Offer after (hours)" value={s.leads.followUp2Hours} type="number" />
            <label className="block"><span className="label">Offer message (blank = no second message)</span><textarea name="leads.followUp2" rows={2} defaultValue={s.leads.followUp2} className="input" /></label>
          </div>
          <F name="leads.followUp2Coupon" label="Coupon code used in {{coupon}}" value={s.leads.followUp2Coupon} className="max-w-xs" hint="Create it under Marketing > Coupons." />
          <p className="text-[13px] text-muted">Short codes: {'{{first_name}} {{company_name}} {{resume_link}} {{coupon}}'}</p>
        </Card>
        <Card title="Funnel steps" sub="One step per line. The office marks each step done as they work a lead.">
          <div className="grid gap-3 md:grid-cols-2">
            {LEAD_KINDS.map((k) => <label key={k.kind} className="block"><span className="label">{k.label}</span><textarea name={`steps.${k.kind}`} rows={4} defaultValue={(s.leads.steps[k.kind] ?? []).join('\n')} className="input" /></label>)}
            <label className="block"><span className="label">Provider applicants (Hiring)</span><textarea name="steps.applicant" rows={4} defaultValue={(s.leads.steps.applicant ?? []).join('\n')} className="input" /></label>
          </div>
        </Card>
        <Save />
      </>;
      break;

    case 'notifications':
      title = 'Email & SMS templates'; sub = 'Switch each message on or off and change the wording. Blank boxes use the default text.';
      body = <>
        <p className="card px-4 py-3 text-[13px] text-muted">Short codes: {SHORT_CODES.map((x) => `{{${x}}}`).join(' ')}</p>
        {(['customer', 'provider', 'admin'] as const).map((aud) => (
          <Card key={aud} title={{ customer: 'To customers', provider: 'To providers', admin: 'To you and your staff' }[aud]}>
            {TEMPLATES.filter((t) => t.audience === aud).map((t) => {
              const cur = s.notifications[t.key] ?? {};
              return (
                <details key={t.key} className="rounded-lg border border-line">
                  <summary className="flex cursor-pointer flex-wrap items-center gap-4 px-3 py-2.5">
                    <span className="min-w-56 flex-1 font-medium">{t.name}</span>
                    <label className="flex items-center gap-1.5"><input type="checkbox" name={`${t.key}.email`} defaultChecked={cur.email ?? true} /> Email</label>
                    {t.sms && <label className="flex items-center gap-1.5"><input type="checkbox" name={`${t.key}.sms`} defaultChecked={cur.sms ?? true} /> SMS</label>}
                  </summary>
                  <div className="space-y-2 border-t border-line p-3">
                    <input name={`${t.key}.subject`} defaultValue={cur.subject ?? t.subject} className="input" />
                    <textarea name={`${t.key}.body`} defaultValue={cur.body ?? t.body} rows={6} className="input font-mono text-[13px]" />
                    {t.sms && <p className="text-[13px] text-muted">SMS text: {t.sms}</p>}
                  </div>
                </details>
              );
            })}
          </Card>
        ))}
        <Save />
      </>;
      break;

    case 'sms':
      title = 'SMS (Twilio)'; sub = 'Text reminders and alerts. Without Twilio, texts are only written to the message log.';
      body = <><Card title="Twilio">
        <div className="grid gap-3 sm:grid-cols-3">
          <F name="sms.twilioSid" label="Account SID" value={s.sms.twilioSid} />
          <F name="sms.twilioToken" label="Auth token" value="" type="password" placeholder={s.sms.twilioToken ? 'Leave blank to keep' : ''} />
          <F name="sms.from" label="From number" value={s.sms.from} placeholder="+14035550100" />
        </div>
      </Card>
      <Card title="Two-way texting" sub="So customer replies land in your Inbox: in Twilio, open Phone Numbers, pick your number, and under Messaging set 'A message comes in' to Webhook, HTTP POST, with this link:">
        <p className="break-all rounded-lg bg-canvas px-3 py-2 font-mono text-[13px]">{webhookUrl(company)}</p>
        <p className="text-[13px] text-muted">Replies are matched to the customer or provider by phone number. STOP and START are respected automatically.</p>
      </Card><Save /></>;
      break;

    case 'fields': {
      title = 'Form fields'; sub = 'Every field on your booking form. Choose which ones customers fill in, and add your own questions.';
      const f = c.form ?? {};
      const Mode = ({ name, label, hint, value, modes }: { name: string; label: string; hint: string; value: string; modes: [string, string][] }) => (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 first:border-t-0 first:pt-0">
          <div className="min-w-0"><b className="block text-[14.5px]">{label}</b><span className="text-[13px] text-muted">{hint}</span></div>
          <select name={name} defaultValue={value} className="input w-auto">{modes.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </div>
      );
      const all: [string, string][] = [['required', 'Required'], ['optional', 'Optional'], ['hidden', 'Hidden']];
      const always = (label: string, hint: string) => (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 first:border-t-0 first:pt-0">
          <div className="min-w-0"><b className="block text-[14.5px]">{label}</b><span className="text-[13px] text-muted">{hint}</span></div>
          <span className="pill bg-canvas text-muted">Always required</span>
        </div>
      );
      body = <>
        <Card title="Step 1 to 3" sub="Home details, extras and date are set in Industry & form and Scheduling.">
          <p className="text-[14px] text-muted">Postal code, service, home type, bedrooms, bathrooms, home size, frequency, extras and arrival time always show. Edit their choices and prices under <a href="/admin/settings/services" className="font-semibold text-brand-700 underline">Services & pricing</a>, <a href="/admin/settings/home" className="font-semibold text-brand-700 underline">Rooms & home size</a> and <a href="/admin/settings/extras" className="font-semibold text-brand-700 underline">Extras & options</a>.</p>
        </Card>
        <Card title="Step 4: Customer details" sub="What customers fill in before they book.">
          {always('First name', 'Used in every email and text.')}
          <Mode name="f_lastName" label="Last name" hint="Helps your team tell customers apart." value={f.lastName ?? 'required'} modes={all} />
          {always('Email', 'Where the confirmation and receipts go.')}
          <Mode name="f_phone" label="Mobile phone" hint="Needed for text reminders and on-the-way messages." value={f.phone ?? 'required'} modes={all} />
          {always('Street address and city', 'Where the clean happens.')}
          <Mode name="f_unit" label="Unit or suite" hint="Apartment or suite number." value={f.unit ?? 'optional'} modes={all} />
          <Mode name="f_access" label="How do we get in?" hint="Someone home, key, lockbox code or concierge." value={f.access ?? 'optional'} modes={[['optional', 'Shown'], ['hidden', 'Hidden']]} />
          <Mode name="f_notes" label="Notes for your cleaner" hint="A free text box for parking, pets and so on." value={f.notes ?? 'optional'} modes={all} />
          <label className="mt-3 block max-w-md"><span className="label">Label for the notes box</span><input name="f_notesLabel" defaultValue={f.notesLabel ?? ''} placeholder="Notes for your cleaner" className="input" /></label>
        </Card>
        <Card title="Your own questions" sub="Shown after the contact details. Answers appear on the booking, the cleaner's job and the review step.">
          <ListEditor name="questions" addLabel="Add question" layout="cards" initial={(f.questions ?? []).map((q) => ({ id: q.id, label: q.label, type: q.type, options: (q.options ?? []).join('\n'), required: !!q.required, help: q.help ?? '' }))}
            blank={{ id: '', label: '', type: 'text', options: '', required: false, help: '' }}
            columns={[{ key: 'label', label: 'Question', width: 'wide', placeholder: 'Do you have pets?' },
              { key: 'type', label: 'Answer type', type: 'select', width: '170px', options: [{ value: 'text', label: 'Short text' }, { value: 'textarea', label: 'Long text' }, { value: 'select', label: 'Dropdown' }, { value: 'yesno', label: 'Yes or no' }] },
              { key: 'required', label: 'Required', type: 'checkbox', width: '80px' },
              { key: 'help', label: 'Help text (optional)', width: 'wide' },
              { key: 'options', label: 'Dropdown choices, one per line', type: 'textarea' }]} />
          <p className="mt-2 text-[13px] text-muted">Dropdown choices are only used when the answer type is Dropdown.</p>
        </Card>
        <Save />
      </>;
      break;
    }
    case 'form': {
      title = 'Booking form & embed code'; sub = 'Put your booking form on any website: WordPress, Wix, Squarespace, Webflow, Shopify, or plain HTML.';
      const embed = `<div id="cleanbook" data-company="${company.key}" data-api="${appUrl}"></div>\n<script src="${appUrl}/widget.js" async></script>`;
      body = <>
        <Card title="Links to share" sub="Use these in Google Business, ads, texts and emails. They are forms, not a website: your site stays where it is.">
          <a href={`${appUrl}/book/${company.key}`} target="_blank" className="font-medium text-brand-700 underline">{appUrl}/book/{company.key}</a>
          <div className="flex flex-wrap gap-2 text-[13px]">
            <a className="btn-ghost btn-sm" target="_blank" href={`${appUrl}/portal/${company.key}`}>Customer login</a>
            <a className="btn-ghost btn-sm" target="_blank" href={`${appUrl}/pro/${company.key}`}>Provider login</a>
            <a className="btn-ghost btn-sm" target="_blank" href={`${appUrl}/gift/${company.key}`}>Gift cards</a>
            <a className="btn-ghost btn-sm" target="_blank" href={`${appUrl}/contact/${company.key}`}>Contact / quote form</a>
            <a className="btn-ghost btn-sm" target="_blank" href={`${appUrl}/apply/${company.key}`}>Become a cleaner</a>
            <a className="btn-ghost btn-sm" target="_blank" href={`${appUrl}/reviews/${company.key}?embed=1`}>Reviews widget</a>
          </div>
        </Card>
        <Card title="Office calendar feed" sub="Every job in Google Calendar, Outlook or Apple Calendar. Subscribe by URL; it updates on its own.">
          <p className="break-all rounded-lg bg-canvas px-3 py-2 font-mono text-[12.5px]">{calendarLink('company', company.id)}</p>
        </Card>
        <Card title="Embed code" sub="Paste this where the form should appear on your site.">
          <pre className="overflow-x-auto rounded-lg bg-zinc-900 p-4 text-[12.5px] text-zinc-100">{embed}</pre>
          <p className="text-[13px] text-muted">WordPress: install the Cleaning Digital plugin and use the shortcode [cleanbook company=&quot;{company.key}&quot;]. React/Next.js: &lt;CleanBook company=&quot;{company.key}&quot; /&gt; from @cleanbook/react. Reviews widget: &lt;iframe src=&quot;{appUrl}/reviews/{company.key}?embed=1&quot;&gt;. Contact form widget: &lt;iframe src=&quot;{appUrl}/contact/{company.key}?embed=1&quot;&gt;.</p>
        </Card>
        <Card title="Allowed websites" sub="Only these sites can load your form. Leave empty while you set up.">
          <textarea name="allowedOrigins" rows={3} defaultValue={company.allowedOrigins.join('\n')} placeholder="https://www.yourcleaning.com" className="input font-mono text-[13px]" />
        </Card>
        <Save />
      </>;
      break;
    }

    case 'staff': {
      title = 'Staff members'; sub = 'Office staff log in to this dashboard with their own account. Everything they change is in Logs.';
      const db = await getDb();
      const staff = await db.select().from(schema.users).where(and(eq(schema.users.companyId, company.id), inArray(schema.users.role, ['owner', 'staff'])));
      const locs = await listLocations(company.id);
      return (
        <>
          <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
          <PageHeader title={title} sub={sub} />
          <div className="space-y-5">
            <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th>{locs.length > 0 && <th>Location</th>}<th /></tr></thead>
              <tbody>{staff.map((m) => <tr key={m.id}><td>{fullName(m)}</td><td>{m.email}</td><td className="capitalize">{m.role}</td><td>{m.active ? (m.passwordHash ? 'Active' : 'Invited') : 'Removed'}</td>
                {locs.length > 0 && <td>{m.role === 'staff' && user.role === 'owner' ? <form action={assignLocationAction} className="flex gap-1"><input type="hidden" name="userId" value={m.id} /><input type="hidden" name="back" value="/admin/settings/staff" /><select name="locationId" defaultValue={m.locationId ?? ''} className="input w-auto py-1"><option value="">All locations</option>{locs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select><button className="btn-ghost btn-sm">Save</button></form> : 'All locations'}</td>}
                <td className="text-right">{m.role === 'staff' && user.role === 'owner' && <form action={staffRoleAction}><input type="hidden" name="userId" value={m.id} /><input type="hidden" name="op" value={m.active ? 'remove' : 'restore'} /><button className={m.active ? 'btn-danger btn-sm' : 'btn-ghost btn-sm'}>{m.active ? 'Remove access' : 'Restore'}</button></form>}</td></tr>)}</tbody></table></div>
            {user.role === 'owner' && <form action={createPersonAction} className="card space-y-4 p-5">
              <h2 className="text-[16px] font-semibold">Add staff member</h2>
              <input type="hidden" name="role" value="staff" /><input type="hidden" name="invite" value="1" />
              <PersonFields address={false} />
              <button className="btn-primary">Add and send invite</button>
            </form>}
          </div>
        </>
      );
    }

    case 'winback':
      title = 'Win-back'; sub = 'Bring back customers who stopped booking. When someone has had no clean for a while and nothing booked, they get a friendly message, then an offer. They also show up in Leads > Lapsed customers for a call.';
      body = <>
        <Card title="Messages">
          <Toggle name="winback.enabled" label="Send win-back messages" on={s.winback.enabled} />
          <Toggle name="winback.sms" label="Also send by text (when they have a mobile number and haven't opted out)" on={s.winback.sms} />
          <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
            <F name="winback.firstDays" label="First message after (days)" value={s.winback.firstDays} type="number" />
            <label className="block"><span className="label">First message</span><textarea name="winback.firstMessage" rows={3} defaultValue={s.winback.firstMessage} className="input" /></label>
            <F name="winback.secondDays" label="Offer after (days, 0 = none)" value={s.winback.secondDays} type="number" />
            <label className="block"><span className="label">Offer message</span><textarea name="winback.secondMessage" rows={3} defaultValue={s.winback.secondMessage} className="input" /></label>
          </div>
          <F name="winback.coupon" label="Coupon for the offer" value={s.winback.coupon} className="max-w-xs" hint="Create it under Marketing > Coupons. The link in the offer applies it for them." />
          <p className="text-[13px] text-muted">Short codes: {'{{first_name}} {{company_name}} {{book_link}} {{coupon}} {{offer}}'}</p>
        </Card>
        <Save />
      </>;
      break;

    case 'memberships':
      title = 'Memberships'; sub = 'Monthly plans that give members a discount on every clean. The card is charged each month automatically; after 3 failed tries the plan ends. Customers join from their dashboard or your membership page.';
      body = <>
        <Card title="Plans">
          <Toggle name="memberships.enabled" label="Offer memberships" hint={`Membership page: ${appUrl}/member/${company.key}`} on={s.memberships.enabled} />
          <ListEditor name="plans" addLabel="Add plan" layout="cards" initial={s.memberships.plans.map((x) => ({ ...x }))} blank={{ id: '', name: '', monthly: 29, discountPct: 10, perks: '' }}
            columns={[{ key: 'name', label: 'Name', width: 'wide' }, { key: 'monthly', label: 'Price per month ($)', type: 'number', step: '0.01' }, { key: 'discountPct', label: 'Discount on every clean (%)', type: 'number' }, { key: 'perks', label: 'Perks shown to customers, one per line', type: 'textarea' }]} />
          <p className="text-[13px] text-muted">Changing a price only affects new members; current members keep the price they joined at.</p>
        </Card>
        <Save />
      </>;
      break;

    case 'emails': {
      title = 'Email design'; sub = 'Make every email look like it came from your business: your logo, colours, buttons and footer. Changes apply to all emails to customers, providers and your team.';
      const co = c.company;
      const [canRemove, pb] = await Promise.all([featureOn(company, 'removeBranding'), brandForCompany(company)]);
      body = <EmailDesigner initial={s.emailBrand} company={{ name: co.name, logo: co.logo, brandColor: co.brandColor, phone: co.phone, email: co.email }} samples={sampleEmails(company)} userEmail={user.email} canRemoveBranding={canRemove} poweredBy={pb.poweredBy} />;
      break;
    }

    case 'locations': {
      title = 'Locations'; sub = 'Run more than one branch from one account. Each location covers its own postal codes, can price higher or lower than your main price list, and has its own phone, email and providers. Bookings go to the location that covers their postal code.';
      const locs = await listLocations(company.id);
      body = <><Card title="Locations" sub="Leave empty if you have one location.">
        <ListEditor name="locations" addLabel="Add location" layout="cards" initial={locs.map((l) => ({ id: String(l.id), name: l.name, prefixes: l.postalPrefixes.join(' '), pct: l.priceAdjustBps / 100, phone: l.phone, email: l.email, address: l.address, active: l.active }))}
          blank={{ id: '', name: '', prefixes: '', pct: 0, phone: '', email: '', address: '', active: true }}
          columns={[{ key: 'name', label: 'Name', width: 'wide' }, { key: 'pct', label: 'Price vs main list (%)', type: 'number', step: '0.5', placeholder: '0' }, { key: 'active', label: 'Active', type: 'checkbox' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' }, { key: 'address', label: 'Office address', width: 'wide' }, { key: 'prefixes', label: 'Postal / zip prefixes it covers (space separated, like T2 T3A)', type: 'textarea' }]} />
        <p className="text-[13px] text-muted">Example: +10 makes this location 10% dearer, -5 makes it 5% cheaper. Customers see the right price on the booking form as soon as they enter their postal code. Assign providers and staff to a location on their page.</p>
      </Card><Save /></>;
      break;
    }

    case 'calendar': {
      title = 'Google Calendar'; sub = 'Two-way sync. Every booking appears on the office calendars, each provider\'s jobs appear on their own calendar, and changes or cancellations follow automatically. Providers\' own Google events block those times, so they aren\'t offered or auto-assigned then.';
      const db = await getDb();
      const links = await calendarLinksFor(company.id);
      const people = links.length ? await db.select().from(schema.users).where(inArray(schema.users.id, links.map((l) => l.userId))) : [];
      const mine = links.find((l) => l.userId === user.id);
      return (
        <>
          <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
          <PageHeader title={title} sub={sub} />
          <div className="space-y-5">
            {!googleConfigured() ? (
              <Card title="Set up once" sub="Google Calendar needs a free Google Cloud login for this app.">
                <ol className="list-decimal space-y-1 pl-5">
                  <li>In Google Cloud Console, create a project and turn on the <b>Google Calendar API</b>.</li>
                  <li>Under APIs &amp; Services &gt; Credentials, create an <b>OAuth client ID</b> (Web application).</li>
                  <li>Add this as an authorised redirect URI: <code className="rounded bg-canvas px-1.5 py-0.5">{redirectUri()}</code></li>
                  <li>In Vercel, add <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> to the project&apos;s environment variables and redeploy.</li>
                </ol>
              </Card>
            ) : <>
              <Card title="Your calendar">
                {mine ? <p>Connected to <b>{mine.googleEmail}</b>. All bookings are on it.{mine.lastError && <span className="mt-2 block rounded-lg bg-amber-50 px-3 py-2 text-amber-900">Last problem: {mine.lastError}</span>}</p>
                  : <><p className="text-muted">Connect your Google account to see every booking in your own calendar.</p><a href="/api/google/connect?area=admin" className="btn-primary w-fit">Connect Google Calendar</a></>}
              </Card>
              <Card title="Connected calendars" sub="Providers connect theirs from My hours in the staff app.">
                {links.length === 0 ? <p className="text-muted">None yet.</p> : (
                  <div className="overflow-x-auto"><table className="table"><thead><tr><th>Person</th><th>Google account</th><th>Shows</th><th>Status</th><th /></tr></thead>
                    <tbody>{links.map((l) => { const p = people.find((x) => x.id === l.userId); return (
                      <tr key={l.id}><td>{p ? fullName(p) : l.userId}</td><td>{l.googleEmail}</td><td>{l.kind === 'office' ? 'All bookings' : `Their jobs; ${l.busy.length} busy times pulled in`}</td>
                        <td>{l.lastError ? <span className="text-pink-700">{l.lastError}</span> : 'OK'}</td>
                        <td className="text-right"><form action={disconnectCalendarAction}><input type="hidden" name="userId" value={l.userId} /><input type="hidden" name="back" value="/admin/settings/calendar" /><button className="btn-ghost btn-sm">Disconnect</button></form></td></tr>); })}</tbody></table></div>
                )}
                {links.length > 0 && <form action={syncCalendarsAction}><button className="btn-ghost w-fit">Sync now</button></form>}
              </Card>
            </>}
          </div>
        </>
      );
    }
    default: notFound();
  }

  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <PageHeader title={title} sub={sub} />
      <form action={saveSettingsAction} className="space-y-5">
        <input type="hidden" name="section" value={section} />
        {body}
      </form>
    </>
  );
}
