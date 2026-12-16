import { notFound } from 'next/navigation';
import { companyByKey } from '@/lib/company';
import { PublicShell } from '@/components/PublicShell';
import { Flash } from '@/components/ui';
import { one, type SP } from '@/lib/params';
import { contactAction } from '../../actions';

export const metadata = { title: 'Contact us' };

export default async function Contact({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: SP }) {
  const key = (await params).key;
  const sp = await searchParams;
  const company = await companyByKey(key);
  if (!company) notFound();
  const embed = !!one(sp.embed);
  const form = one(sp.sent) ? <div className="card p-6"><h1 className="text-[20px] font-semibold">Thanks, we got it</h1><p className="mt-2">We&apos;ll get back to you shortly.</p></div> : (
    <form action={contactAction} className="card mx-auto max-w-xl space-y-4 p-6">
      <input type="hidden" name="key" value={key} /><input type="hidden" name="kind" value="contact" />
      <h1 className="text-[22px] font-semibold">Ask a question or get a quote</h1>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="label">First name</span><input name="firstName" required className="input" /></label>
        <label><span className="label">Last name</span><input name="lastName" className="input" /></label>
        <label><span className="label">Email</span><input name="email" type="email" className="input" /></label>
        <label><span className="label">Phone</span><input name="phone" className="input" /></label>
        <label className="sm:col-span-2"><span className="label">What do you need?</span><select name="service" className="input"><option value="">Choose</option>{company.config.services.map((s) => <option key={s.id}>{s.name}</option>)}<option>Commercial / office</option><option>Something else</option></select></label>
      </div>
      <label className="block"><span className="label">Message</span><textarea name="message" rows={4} className="input" /></label>
      <div className="hidden"><input name="website" tabIndex={-1} autoComplete="off" /></div>
      <button className="btn-primary w-full">Send</button>
    </form>
  );
  if (embed) return <div className="p-3"><Flash error={one(sp.error) || undefined} />{form}</div>;
  return <PublicShell company={company}><Flash error={one(sp.error) || undefined} />{form}</PublicShell>;
}
