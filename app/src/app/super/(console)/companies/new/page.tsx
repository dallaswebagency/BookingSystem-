import { PageHeader, Flash } from '@/components/ui';
import { one, type SP } from '@/lib/params';
import { createCompanyAction } from '../../../actions';

export const metadata = { title: 'Add company' };

export default async function SuperNewCompany({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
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
        <button className="btn-primary">Create company</button>
      </form>
    </>
  );
}
