import Link from 'next/link';
import { AuthHeading } from '@/components/AuthSplit';
import { PasswordField } from '@/components/AuthFields';
import { Icon, type IconName } from '@/components/Icon';
import { TimeZoneField } from '@/components/TimeZoneField';
import { AuthForm } from '../AuthForm';
import { signupAction } from '../actions';
import { TEMPLATES } from '@/lib/templates';
import { platformSettings } from '@/lib/platform';

export const metadata = { title: 'Create your company' };

const ICONS: Record<string, IconName> = { house: 'home', carpet: 'sparkle', windows: 'grid', janitorial: 'briefcase', moveout: 'calendar' };
const SHORT: Record<string, string> = { house: 'House cleaning', carpet: 'Carpet & upholstery', windows: 'Window cleaning', janitorial: 'Commercial', moveout: 'Move-out & rentals' };

export default async function Signup() {
  const p = await platformSettings();
  return (
    <>
      <AuthHeading eyebrow={`${p.trialDays}-day free trial`} title="Create your company" sub="No card needed. We set up services, prices and time slots for your kind of cleaning. Change anything later." />
      <AuthForm action={signupAction} submit="Start my free trial">
        <label className="block"><span className="label">Company name</span><input className="input" name="companyName" placeholder="Maid Green Cleaning" autoComplete="organization" required /></label>
        <fieldset><legend className="label">What do you clean?</legend>
          <div className="grid grid-cols-2 gap-2">{TEMPLATES.map((t, i) => (
            <label key={t.id} title={t.blurb} className={`group flex cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-white px-3 py-2.5 transition hover:border-brand-300 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 has-[:checked]:ring-1 has-[:checked]:ring-brand-600 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-300 ${i === TEMPLATES.length - 1 && TEMPLATES.length % 2 ? 'col-span-2' : ''}`}>
              <input type="radio" name="template" value={t.id} defaultChecked={i === 0} className="sr-only" />
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-canvas text-muted group-has-[:checked]:bg-brand-600 group-has-[:checked]:text-white"><Icon name={ICONS[t.id] ?? 'sparkle'} className="size-[17px]" /></span>
              <b className="text-[13.5px] leading-tight">{SHORT[t.id] ?? t.name}</b>
            </label>))}</div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">First name</span><input className="input" name="firstName" autoComplete="given-name" required /></label>
          <label className="block"><span className="label">Last name</span><input className="input" name="lastName" autoComplete="family-name" /></label>
        </div>
        <label className="block"><span className="label">Work email</span><input className="input" name="email" type="email" autoComplete="email" placeholder="you@yourcompany.com" required /></label>
        <PasswordField name="password" minLength={8} autoComplete="new-password" placeholder="At least 8 characters" required />
        <TimeZoneField />
      </AuthForm>
      <p className="mt-3 text-center text-[12.5px] text-muted">We set your time zone and currency from your location. You can change them in Settings.</p>
      <p className="mt-4 text-center text-[13.5px] text-muted">Have an account? <Link className="font-semibold text-brand-600 hover:text-brand-700" href="/admin/login">Sign in</Link></p>
    </>
  );
}
