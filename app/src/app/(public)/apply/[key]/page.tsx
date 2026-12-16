import { notFound } from 'next/navigation';
import { companyByKey } from '@/lib/company';
import { PublicShell } from '@/components/PublicShell';
import { Flash } from '@/components/ui';
import { one, type SP } from '@/lib/params';
import { contactAction } from '../../actions';

export const metadata = { title: 'Become a cleaner' };

export default async function Apply({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: SP }) {
  const key = (await params).key;
  const sp = await searchParams;
  const company = await companyByKey(key);
  if (!company) notFound();
  return (
    <PublicShell company={company}>
      <Flash error={one(sp.error) || undefined} />
      {one(sp.sent) ? <div className="card p-6"><h1 className="text-[20px] font-semibold">Thanks for applying</h1><p className="mt-2">We&apos;ll be in touch about next steps.</p></div> : (
        <form action={contactAction} className="card mx-auto max-w-xl space-y-4 p-6">
          <input type="hidden" name="key" value={key} /><input type="hidden" name="kind" value="applicant" />
          <h1 className="text-[22px] font-semibold">Join the {company.name} team</h1>
          <p className="text-muted">Flexible hours, steady work, and pay on time. Tell us a little about you.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className="label">First name</span><input name="firstName" required className="input" /></label>
            <label><span className="label">Last name</span><input name="lastName" className="input" /></label>
            <label><span className="label">Email</span><input name="email" type="email" required className="input" /></label>
            <label><span className="label">Phone</span><input name="phone" required className="input" /></label>
            <label><span className="label">City / area</span><input name="city" className="input" /></label>
            <label><span className="label">Cleaning experience</span><select name="experience" className="input"><option>Less than 1 year</option><option>1 to 3 years</option><option>3+ years</option></select></label>
            <label><span className="label">Days you can work</span><input name="availability" placeholder="Mon to Fri" className="input" /></label>
            <label><span className="label">Do you have a car?</span><select name="car" className="input"><option>Yes</option><option>No</option></select></label>
          </div>
          <label className="block"><span className="label">Anything else?</span><textarea name="message" rows={3} className="input" /></label>
          <div className="hidden"><input name="website" tabIndex={-1} autoComplete="off" /></div>
          <button className="btn-primary w-full">Apply</button>
        </form>
      )}
    </PublicShell>
  );
}
