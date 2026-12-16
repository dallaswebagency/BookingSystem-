import Link from 'next/link';
import { AuthForm } from '../AuthForm';
import { loginAction } from '../actions';

export const metadata = { title: 'Log in' };

export default function Login() {
  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">Log in to your dashboard</h1>
      <AuthForm action={loginAction} submit="Log in">
        <label className="block"><span className="label">Email</span><input className="input" name="email" type="email" autoComplete="email" required /></label>
        <label className="block"><span className="label">Password</span><input className="input" name="password" type="password" autoComplete="current-password" required /></label>
      </AuthForm>
      <p className="mt-3 text-center"><Link className="text-brand-700 underline" href="/admin/forgot">Forgot password?</Link></p>
      <p className="mt-2 text-center text-muted">New here? <Link className="text-brand-700 underline" href="/admin/signup">Create your company</Link></p>
    </>
  );
}
