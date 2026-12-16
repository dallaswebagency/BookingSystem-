import { redirect } from 'next/navigation';
import { AuthForm } from '@/app/admin/(auth)/AuthForm';
import { superLoginAction } from '../../auth-actions';
import { currentSuper, superCount } from '@/lib/super';

export const metadata = { title: 'Platform admin' };
export const dynamic = 'force-dynamic';

export default async function SuperLogin() {
  if (await currentSuper()) redirect('/super');
  if ((await superCount()) === 0) redirect('/super/setup');
  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">Log in</h1>
      <AuthForm action={superLoginAction} submit="Log in">
        <label className="block"><span className="label">Email</span><input className="input" name="email" type="email" autoComplete="email" required /></label>
        <label className="block"><span className="label">Password</span><input className="input" name="password" type="password" autoComplete="current-password" required /></label>
      </AuthForm>
    </>
  );
}
