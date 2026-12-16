import { redirect } from 'next/navigation';
import { AuthHeading } from '@/components/AuthSplit';
import { IconField, PasswordField } from '@/components/AuthFields';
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
      <AuthHeading eyebrow="Platform admin" title="Welcome back" sub="Sign in to manage companies, plans and support." />
      <AuthForm action={superLoginAction} submit="Sign in">
        <IconField label="Email" icon="mail" name="email" type="email" autoComplete="email" placeholder="you@company.com" required />
        <PasswordField name="password" autoComplete="current-password" placeholder="Your password" required />
      </AuthForm>
    </>
  );
}
