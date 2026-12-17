import { redirect } from 'next/navigation';
import { AuthHeading } from '@/components/AuthSplit';
import { IconField } from '@/components/AuthFields';
import { AuthForm } from '@/app/admin/(auth)/AuthForm';
import { readPending } from '@/lib/twostep';
import { superVerifyAction } from '../../../auth-actions';

export const metadata = { title: 'Enter your code' };
export const dynamic = 'force-dynamic';

export default async function Verify() {
  if (!(await readPending('super'))) redirect('/super/login');
  return (
    <>
      <AuthHeading eyebrow="Two-step login" title="Enter your code" sub="Open your authenticator app and type the 6-digit code for Cleaning Digital platform admin. Lost your phone? Use one of your backup codes." />
      <AuthForm action={superVerifyAction} submit="Verify and sign in">
        <IconField label="Code" icon="lock" name="code" autoComplete="one-time-code" inputMode="numeric" placeholder="123 456" autoFocus required />
      </AuthForm>
      <p className="mt-4 text-center text-[13.5px] text-muted"><a href="/super/login" className="font-semibold text-ink underline">Back to sign in</a></p>
    </>
  );
}
