import Link from 'next/link';
import { AuthHeading } from '@/components/AuthSplit';
import { PasswordField } from '@/components/AuthFields';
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
      <AuthHeading eyebrow={`${p.trialDays}-day free trial`} title="Create your company" sub="No card needed. You start with ready services, prices and time slots for your kind of business, all editable." />
      <AuthForm action={signupAction} submit="Start my free trial">
        <label className="block"><span className="label">Company name</span><input className="input" name="companyName" required /></label>
        <fieldset><legend className="label">What do you clean?</legend>
          <div className="grid gap-2">{TEMPLATES.map((t, i) => (
            <label key={t.id} className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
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
        <PasswordField name="password" minLength={8} autoComplete="new-password" placeholder="At least 8 characters" required />
      </AuthForm>
      <p className="mt-5 text-center text-[13.5px] text-muted">Have an account? <Link className="font-semibold text-brand-600 hover:text-brand-700" href="/admin/login">Sign in</Link></p>
    </>
  );
}
