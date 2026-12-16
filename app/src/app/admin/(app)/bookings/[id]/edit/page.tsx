import { notFound } from 'next/navigation';
import { requireAdmin, fullName } from '@/lib/auth';
import { getBookingFull, today } from '@/lib/queries';
import { BookingForm } from '@/components/BookingForm';
import { PageHeader } from '@/components/ui';

export const metadata = { title: 'Edit booking' };

export default async function EditBooking({ params }: { params: Promise<{ id: string }> }) {
  const { company, settings } = await requireAdmin();
  const row = await getBookingFull(company.id, Number((await params).id));
  if (!row) notFound();
  const { b, c } = row;
  return (
    <>
      <PageHeader title={b.status === 'draft' ? 'Finish draft' : `Edit booking #${b.reference}`} />
      <BookingForm config={company.config} today={today(company)} acceptCard={settings.general.acceptCard} acceptCash={settings.general.acceptCash} cashLabel={settings.general.cashLabel}
        init={{
          id: b.id, customerId: c.id, customerLabel: `${fullName(c)} (${c.email})`, address: { ...b.address, unit: b.address.unit ?? '' }, selection: b.selection, date: b.date, windowId: b.windowId,
          provider: b.flags.waitlist ? 'waitlist' : b.providerId ?? 'none', priceAdjustCents: b.priceAdjustCents, timeAdjustMin: b.timeAdjustMin, adjustNote: b.adjustNote,
          access: b.access, customerNote: b.customerNote, privateNote: b.privateNote, providerNote: b.providerNote, paymentMethod: b.paymentMethod, flags: b.flags,
          isRecurring: !!b.seriesId, isDraft: b.status === 'draft',
        }} />
    </>
  );
}
