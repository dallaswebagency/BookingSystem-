import Link from 'next/link';
import { AuthForm } from '../AuthForm';
import { signupAction } from '../actions';
import { TEMPLATES } from '@/lib/templates';
import { platformSettings } from '@/lib/platform';

export const metadata = { title: 'Create your company' };

const ZONES = ['America/Edmonton', 'America/Vancouver', 'America/Toronto', 'America/Winnipeg', 'America/Halifax', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'Europe/London', 'Australia/Sydney', 'Asia/Kolkata'];

export default async function Signup() {
  const p = await platformSettings();
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Create your company</h1>
      <p className="mb-4 text-muted">Free for {p.trialDays} days, no card needed. You start with ready services, prices and time slots for your kind of business, all editable.</p>
      <AuthForm action={signupAction} submit="Start my free trial">
        <label className="block"><span className="label">Company name</span><input className="input" name="companyName" required /></label>
        <fieldset><legend className="label">What do you clean?</legend>
          <div className="grid gap-2">{TEMPLATES.map((t, i) => (
            <label key={t.id} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line p-2.5 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
              <input type="radio" name="template" value={t.id} defaultChecked={i === 0} className="mt-1" /><span><b className="block text-[14px]">{t.name}</b><span className="text-[12.5px] text-muted">{t.blurb}</span></span>
            </label>))}</div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">First name</span><input className="input" name="firstName" required /></label>
          <label className="block"><span className="label">Last name</span><input className="input" name="lastName" /></label>
        </div>
        <label className="block"><span className="label">Email</span><input className="input" name="email" type="email" required /></label>
        <label className="block"><span className="label">Phone</span><input className="input" name="phone" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">Time zone</span><select className="input" name="timezone">{ZONES.map((z) => <option key={z}>{z}</option>)}</select></label>
          <label className="block"><span className="label">Currency</span><select className="input" name="currency">{['CAD', 'USD', 'GBP', 'AUD', 'EUR', 'INR'].map((c) => <option key={c}>{c}</option>)}</select></label>
        </div>
        <label className="block"><span className="label">Password</span><input className="input" name="password" type="password" minLength={8} required /></label>
      </AuthForm>
      <p className="mt-4 text-center text-muted">Have an account? <Link className="text-brand-700 underline" href="/admin/login">Log in</Link></p>
    </>
  );
}
