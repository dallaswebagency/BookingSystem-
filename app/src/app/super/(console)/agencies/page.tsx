import { redirect } from 'next/navigation';
import { getDb, schema } from '@/db';
import { requireSuper, companyRows } from '@/lib/super';
import { PageHeader, Flash } from '@/components/ui';
import { one, type SP } from '@/lib/params';
import { saveAgencyAction } from '../../platform-actions';
import type { Agency } from '@/db/schema';

export const metadata = { title: 'Agencies' };

function AgencyForm({ a }: { a?: Agency }) {
  return (
    <form action={saveAgencyAction} className="card space-y-3 p-5">
      <input type="hidden" name="id" value={a?.id ?? ''} />
      <h2 className="text-[16px] font-semibold">{a ? a.name : 'New agency'}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="label">Agency name</span><input name="name" defaultValue={a?.name} className="input" required /></label>
        <label><span className="label">Brand name clients see</span><input name="brandName" defaultValue={a?.brandName} className="input" placeholder="SparkleBook" /></label>
        <label><span className="label">Their domain</span><input name="domain" defaultValue={a?.domain ?? ''} className="input" placeholder="book.agency.com" /></label>
        <label><span className="label">Support email</span><input name="supportEmail" defaultValue={a?.supportEmail} className="input" /></label>
        <label><span className="label">Logo URL</span><input name="logoUrl" defaultValue={a?.logoUrl} className="input" placeholder="https://agency.com/logo.png" /></label>
        <label><span className="label">Brand colour</span><input name="brandColor" type="color" defaultValue={a?.brandColor ?? '#0f766e'} className="h-10 w-full rounded-lg border border-line p-1" /></label>
      </div>
      <button className="btn-primary">{a ? 'Save' : 'Create agency'}</button>
    </form>
  );
}

export default async function Agencies({ searchParams }: { searchParams: SP }) {
  const sa = await requireSuper();
  if (sa.agencyId) redirect('/super');
  const sp = await searchParams;
  const db = await getDb();
  const agencies = await db.select().from(schema.agencies);
  const rows = await companyRows();
  const host = (process.env.APP_URL || 'https://cleaningdigitalbooking.vercel.app').replace(/^https?:\/\//, '').replace(/\/$/, '');
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <PageHeader title="Agencies (white label)" sub="Agencies resell Cleaning Digital under their own name. Their clients see the agency's brand on the dashboard, login pages and emails, and the agency's own admins only see their own clients." />
      <div className="grid gap-5 lg:grid-cols-2">
        {agencies.map((a) => (
          <div key={a.id} className="space-y-2">
            <AgencyForm a={a} />
            <p className="px-1 text-[13px] text-muted">{rows.filter((r) => r.agencyId === a.id).length} client companies. Sign-up link: <b>https://{a.domain || host}/admin/signup</b>{!a.domain && ' (add a domain so new sign-ups join this agency)'}</p>
          </div>
        ))}
        <AgencyForm />
      </div>
      <section className="card mt-5 space-y-2 p-5 text-[14px]">
        <h2 className="text-[16px] font-semibold">Setting up an agency&apos;s domain</h2>
        <ol className="list-decimal space-y-1 pl-5 text-muted">
          <li>The agency adds a DNS record: <b>CNAME</b> from their subdomain (like book.agency.com) to <b>cname.vercel-dns.com</b>.</li>
          <li>In Vercel, open the cleanbook project, then Settings, Domains, and add the same subdomain.</li>
          <li>Enter the domain above. Anyone who signs up there becomes the agency&apos;s client and sees its brand.</li>
          <li>Under Admins, add the agency&apos;s own people and pick the agency so they only see their clients.</li>
        </ol>
      </section>
    </>
  );
}
