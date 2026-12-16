import Link from 'next/link';
import { AuthForm } from '../AuthForm';
import { signupAction } from '../actions';

export const metadata = { title: 'Create your company' };

const ZONES = ['America/Edmonton', 'America/Vancouver', 'America/Toronto', 'America/Winnipeg', 'America/Halifax', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'Europe/London', 'Australia/Sydney', 'Asia/Kolkata'];

export default function Signup() {
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Create your company</h1>
      <p className="mb-4 text-muted">You start with sample services, prices and time slots. Change them all in Settings.</p>
      <AuthForm action={signupAction} submit="Create company">
        <label className="block"><span className="label">Company name</span><input className="input" name="companyName" required /></label>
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
