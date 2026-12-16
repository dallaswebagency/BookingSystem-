import { and, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { companyByKey } from '@/lib/company';
import { getDb, schema } from '@/db';
import { PublicShell } from '@/components/PublicShell';
import { moneyFor } from '@/lib/format';
import { fullName } from '@/lib/auth';
import { one, type SP } from '@/lib/params';

export const metadata = { title: 'Invoice' };

export default async function PublicInvoice({ params, searchParams }: { params: Promise<{ key: string; number: string }>; searchParams: SP }) {
  const { key, number } = await params;
  const company = await companyByKey(key);
  if (!company) notFound();
  const db = await getDb();
  const [i] = await db.select().from(schema.invoices).where(and(eq(schema.invoices.companyId, company.id), eq(schema.invoices.number, number)));
  if (!i || i.token !== one((await searchParams).t) || i.status === 'draft') notFound();
  const [c] = await db.select().from(schema.users).where(eq(schema.users.id, i.customerId));
  const fmt = moneyFor(company.config);
  return (
    <PublicShell company={company}>
      <div className="card mx-auto max-w-2xl p-6 print:border-0">
        <div className="mb-5 flex justify-between gap-4"><div><h1 className="text-[22px] font-semibold">Invoice {i.number}</h1><p className="text-muted">{i.createdAt.toLocaleDateString()}{i.dueDate ? ` · due ${i.dueDate}` : ''}</p></div>
          <span className={`pill h-fit capitalize ${i.status === 'paid' ? 'bg-emerald-50 text-emerald-700' : i.status === 'void' ? 'bg-zinc-100' : 'bg-amber-50 text-amber-700'}`}>{i.status === 'sent' ? 'Due' : i.status}</span></div>
        <p className="mb-4 text-muted">Bill to {fullName(c)}, {c.email}</p>
        <table className="table"><tbody>{i.items.map((it, k) => <tr key={k}><td>{it.label}</td><td className="text-right">{fmt(it.cents)}</td></tr>)}<tr><td className="text-right font-semibold">Total</td><td className="text-right text-[18px] font-semibold">{fmt(i.totalCents)}</td></tr></tbody></table>
        {i.note && <p className="mt-4">{i.note}</p>}
        {i.status === 'sent' && <p className="mt-5 rounded-lg bg-canvas px-4 py-3">To pay, call {company.config.company.phone} or reply to the invoice email. Your card on file can be charged on request.</p>}
        <button className="btn-ghost mt-5 print:hidden" type="button">Print or save as PDF: use your browser&apos;s print</button>
      </div>
    </PublicShell>
  );
}
