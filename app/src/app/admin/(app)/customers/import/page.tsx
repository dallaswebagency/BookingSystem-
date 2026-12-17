import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { PageHeader, Flash } from '@/components/ui';
import { CsvImport } from '@/components/CsvImport';
import { one, type SP } from '@/lib/params';
import { importCustomersAction } from './actions';

export const metadata = { title: 'Import customers' };

export default async function ImportCustomers({ searchParams }: { searchParams: SP }) {
  await requireAdmin();
  const sp = await searchParams;
  return (
    <>
      <Flash error={one(sp.error) || undefined} />
      <PageHeader title="Import customers" sub="Bring your customer list over from BookingKoala, Jobber, Launch27 or a spreadsheet." actions={<Link href="/admin/customers" className="btn-ghost">Back to customers</Link>} />
      <div className="mb-5 grid gap-3 md:grid-cols-3">
        {[['1', 'Export a CSV', 'In your old tool, export customers. BookingKoala: Customers, Export. Jobber: Clients, Export. Launch27: Customers, Download CSV.'],
          ['2', 'Match the columns', 'We match names, emails, phones, addresses and plans for you. Check them before importing.'],
          ['3', 'Import', 'New customers are added with an "imported" tag. Anyone already here is left as they are.']].map(([n, t, d]) => (
          <div key={n} className="card p-4"><span className="grid size-7 place-items-center rounded-full bg-brand-600 text-[13px] font-bold text-white">{n}</span><b className="mt-2 block">{t}</b><p className="text-[13.5px] text-muted">{d}</p></div>
        ))}
      </div>
      <CsvImport action={importCustomersAction} />
      <p className="mt-4 text-[13px] text-muted">Regular plans aren&apos;t booked automatically, because prices and services differ between tools. Each customer&apos;s plan and next date are saved in their notes so you can book them in a click.</p>
    </>
  );
}
