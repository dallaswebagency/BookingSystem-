import { and, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { companyByKey } from '@/lib/company';
import { getDb, schema } from '@/db';
import { verify } from '@/lib/sign';
import { setupIntentFor } from '@/lib/payments';
import { AuthCard } from '@/components/PublicShell';
import { StripeForm } from '@/components/StripeForm';
import { longDate, moneyFor } from '@/lib/format';
import { one, type SP } from '@/lib/params';

export const metadata = { title: 'Add a card' };

/** Signed link from the "add card" email: save a card for a booking without logging in. */
export default async function CardPage({ params, searchParams }: { params: Promise<{ key: string; ref: string }>; searchParams: SP }) {
  const { key, ref } = await params;
  const sp = await searchParams;
  const company = await companyByKey(key);
  if (!company || !verify('card', ref, one(sp.t))) notFound();
  const db = await getDb();
  const [b] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.companyId, company.id), eq(schema.bookings.reference, ref)));
  if (!b) notFound();
  const done = one(sp.done) || b.stripePaymentMethod;
  if (done) return <AuthCard company={company} title="Card saved"><p>Thanks! Your card is saved for your visit on {longDate(b.date, company.config.company.locale)}. It&apos;s charged after the job.</p></AuthCard>;
  const [customer] = await db.select().from(schema.users).where(eq(schema.users.id, b.customerId));
  const si = await setupIntentFor(company, customer, b.reference).catch(() => null);
  if (!si) return <AuthCard company={company} title="Add a card"><p>Online card payments aren&apos;t set up yet. Please call us at {company.config.company.phone}.</p></AuthCard>;
  return (
    <AuthCard company={company} title="Add a card for your booking">
      <p className="mb-4 text-muted">{longDate(b.date, company.config.company.locale)} · {moneyFor(company.config)(b.totalCents)}. Nothing is charged until after the job.</p>
      <StripeForm publishableKey={si.publishableKey} clientSecret={si.clientSecret} mode="setup" confirmUrl={`/api/v1/companies/${key}/bookings/${ref}/payment-confirmed`} doneUrl={`/card/${key}/${ref}?t=${one(sp.t)}&done=1`} button="Save card" brand={company.config.company.brandColor} />
    </AuthCard>
  );
}
