import { PageHeader, Flash } from '@/components/ui';
import { one, type SP } from '@/lib/params';
import { createCompanyAction } from '../../../actions';
import { TEMPLATES } from '@/lib/templates';
import { getDb, schema } from '@/db';
import { requireSuper } from '@/lib/super';

export const metadata = { title: 'Add company' };

export default async function SuperNewCompany({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const sa = await requireSuper();
  const db = await getDb();
  const agencies = sa.agencyId ? [] : await db.select().from(schema.agencies);
  return (
    <>
      <Flash error={one(sp.error) || undefined} />
      <PageHeader title="Add a company" sub="Set up a cleaning company for a client. They get a link to set their own password, with a ready-made price list they can change." />
      <form action={createCompanyAction} className="card max-w-2xl space-y-4 p-5">
        <label className="block"><span className="label">Company name</span><input name="companyName" className="input" required /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="label">Owner first name</span><input name="firstName" className="input" required /></label>
          <label className="block"><span className="label">Owner last name</span><input name="lastName" className="input" /></label>
          <label className="block"><span className="label">Owner email</span><input name="email" type="email" className="input" required /></label>
          <label className="block"><span className="label">Phone</span><input name="phone" className="input" /></label>
          <label className="block"><span className="label">Time zone</span><input name="timezone" className="input" placeholder="America/Edmonton" /></label>
          <label className="block"><span className="label">Currency</span><select name="currency" className="input" defaultValue="CAD"><option>CAD</option><option>USD</option><option>GBP</option><option>AUD</option><option>EUR</option></select></label>
        </div>
        <fieldset><legend className="label">Starting template</legend>
          <div className="grid gap-2 sm:grid-cols-2">{TEMPLATES.map((t, i) => (
            <label key={t.id} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line p-2.5 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
              <input type="radio" name="template" value={t.id} defaultChecked={i === 0} className="mt-1" /><span><b className="block text-[14px]">{t.name}</b><span className="text-[12.5px] text-muted">{t.blurb}</span></span>
            </label>))}</div>
        </fieldset>
        {agencies.length > 0 && <label className="block"><span className="label">Sold by agency (white label)</span><select name="agencyId" className="input"><option value="">CleanBook (direct)</option>{agencies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
        <button className="btn-primary">Create company</button>
      </form>
    </>
  );
}
