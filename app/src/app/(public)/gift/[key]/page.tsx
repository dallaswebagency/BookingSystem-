import { and, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { companyByKey } from '@/lib/company';
import { getDb, schema } from '@/db';
import { withDefaults } from '@/lib/settings';
import { stripeFor } from '@/lib/payments';
import { verify } from '@/lib/sign';
import { PublicShell } from '@/components/PublicShell';
import { StripeForm } from '@/components/StripeForm';
import { Flash } from '@/components/ui';
import { moneyFor } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { buyGiftCardAction } from '../../actions';

export const metadata = { title: 'Gift cards' };

export default async function Gift({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: SP }) {
  const key = (await params).key;
  const sp = await searchParams;
  const company = await companyByKey(key);
  if (!company) notFound();
  const s = withDefaults(company.settings);
  const fmt = moneyFor(company.config);
  const payId = Number(one(sp.pay));
  let body: React.ReactNode;
  if (one(sp.done)) {
    body = <div className="card p-6"><h1 className="text-[22px] font-semibold">Thank you!</h1><p className="mt-2">Your gift card is on its way to the recipient by email, with a copy of the code for you.</p></div>;
  } else if (payId && verify('gift', String(payId), one(sp.t))) {
    const db = await getDb();
    const [g] = await db.select().from(schema.giftCards).where(and(eq(schema.giftCards.id, payId), eq(schema.giftCards.companyId, company.id)));
    if (!g) notFound();
    const stripe = stripeFor(company);
    if (!stripe) {
      body = <div className="card p-6"><h1 className="text-[22px] font-semibold">Almost done</h1><p className="mt-2">We saved your {fmt(g.initialCents)} gift card for {g.recipientName}. We&apos;ll contact you at {g.purchaserEmail} to take payment, then send it.</p></div>;
    } else {
      const pi = await stripe.paymentIntents.create({ amount: g.initialCents, currency: company.config.company.currency.toLowerCase(), receipt_email: g.purchaserEmail, description: `${company.name} gift card`, metadata: { gift: String(g.id) }, automatic_payment_methods: { enabled: true } }, { idempotencyKey: `gift-${g.id}` });
      body = <div className="card mx-auto max-w-md p-6"><h1 className="mb-1 text-[20px] font-semibold">Pay {fmt(g.initialCents)}</h1><p className="mb-4 text-muted">Gift card for {g.recipientName}</p>
        <StripeForm publishableKey={s.payment.stripePublishableKey} clientSecret={pi.client_secret!} mode="payment" confirmUrl={`/api/v1/companies/${key}/gift/${g.id}?t=${one(sp.t)}`} doneUrl={`/gift/${key}?done=1`} button={`Pay ${fmt(g.initialCents)}`} brand={company.config.company.brandColor} /></div>;
    }
  } else if (!s.marketing.giftCardsEnabled) {
    body = <div className="card p-6">Gift cards aren&apos;t available right now.</div>;
  } else {
    const amounts = [s.marketing.giftCardMin, 100, 150, 200, 300].filter((a, i, arr) => a >= s.marketing.giftCardMin && arr.indexOf(a) === i);
    body = (
      <form action={buyGiftCardAction} className="card mx-auto max-w-xl space-y-4 p-6">
        <input type="hidden" name="key" value={key} />
        <h1 className="text-[22px] font-semibold">Give the gift of a clean home</h1>
        <p className="text-muted">They get a code by email to use on any booking. It never expires.</p>
        <fieldset><legend className="label">Amount</legend><div className="flex flex-wrap gap-2">{amounts.map((a, i) => <label key={a} className="cursor-pointer"><input type="radio" name="amount" value={a} defaultChecked={i === 1 || amounts.length === 1} className="peer sr-only" /><span className="block rounded-lg border border-line px-4 py-2 peer-checked:border-brand-600 peer-checked:bg-brand-50 peer-checked:font-semibold">{fmt(a * 100)}</span></label>)}</div></fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <label><span className="label">Your name</span><input name="purchaserName" required className="input" /></label>
          <label><span className="label">Your email</span><input name="purchaserEmail" type="email" required className="input" /></label>
          <label><span className="label">Their name</span><input name="recipientName" required className="input" /></label>
          <label><span className="label">Their email</span><input name="recipientEmail" type="email" required className="input" /></label>
        </div>
        <label className="block"><span className="label">Message (optional)</span><textarea name="message" rows={3} className="input" /></label>
        <button className="btn-primary w-full">Continue to payment</button>
      </form>
    );
  }
  return <PublicShell company={company}><Flash error={one(sp.error) || undefined} />{body}</PublicShell>;
}
