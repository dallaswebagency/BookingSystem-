import Link from 'next/link';
import { AuthForm } from '../AuthForm';
import { loginAction } from '../actions';
import { AuthHeading } from '@/components/AuthSplit';
import { IconField, PasswordField } from '@/components/AuthFields';
import { brandForHost } from '@/lib/brand';

export const metadata = { title: 'Log in' };

export default async function Login() {
  const b = await brandForHost();
  return (
    <>
      <AuthHeading eyebrow="Business dashboard" title="Welcome back" sub={`Sign in to your ${b.name} dashboard.`} />
      <AuthForm action={loginAction} submit="Sign in">
        <IconField label="Email" icon="mail" name="email" type="email" autoComplete="email" placeholder="you@yourcompany.com" required />
        <PasswordField name="password" autoComplete="current-password" placeholder="Your password" required aside={<Link className="text-[13px] font-semibold text-brand-600 hover:text-brand-700" href="/admin/forgot">Forgot password?</Link>} />
      </AuthForm>
      <p className="mt-5 text-center text-[13.5px] text-muted">New to {b.name}? <Link className="font-semibold text-brand-600 hover:text-brand-700" href="/admin/signup">Start your free trial</Link></p>
    </>
  );
}
