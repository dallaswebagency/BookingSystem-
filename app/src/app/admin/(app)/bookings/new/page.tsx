import { eq, and } from 'drizzle-orm';
import { requireAdmin, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { today } from '@/lib/queries';
import { BookingForm } from '@/components/BookingForm';
import { PageHeader } from '@/components/ui';
import { one, type SP } from '@/lib/params';

export const metadata = { title: 'New booking' };

export default async function NewBooking({ searchParams }: { searchParams: SP }) {
  const { company, settings } = await requireAdmin();
  const sp = await searchParams;
  const cid = Number(one(sp.customer)) || 0;
  let init = {};
  if (cid) {
    const db = await getDb();
    const [c] = await db.select().from(schema.users).where(and(eq(schema.users.id, cid), eq(schema.users.companyId, company.id)));
    if (c) init = { customerId: c.id, customerLabel: `${fullName(c)} (${c.email})`, address: c.address ?? undefined };
  }
  return (
    <>
      <PageHeader title="New booking" sub="Book a job for a customer who called, emailed or messaged. The price comes from your own price list and updates as you go." />
      <BookingForm config={company.config} today={today(company)} init={init} acceptCard={settings.general.acceptCard} acceptCash={settings.general.acceptCash} cashLabel={settings.general.cashLabel} />
    </>
  );
}
