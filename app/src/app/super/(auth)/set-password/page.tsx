import { AuthForm } from '@/app/admin/(auth)/AuthForm';
import { AuthHeading } from '@/components/AuthSplit';
import { superSetPasswordAction } from '../../auth-actions';
import { one, type SP } from '@/lib/params';

export const metadata = { title: 'Set your password' };

export default async function SuperSetPassword({ searchParams }: { searchParams: SP }) {
  const token = one((await searchParams).token);
  return (
    <>
      <AuthHeading eyebrow="Platform admin" title="Set your password" />
      <AuthForm action={superSetPasswordAction} submit="Save and log in">
        <input type="hidden" name="token" value={token} />
        <label className="block"><span className="label">New password (10+ characters)</span><input className="input" name="password" type="password" autoComplete="new-password" minLength={10} required /></label>
      </AuthForm>
    </>
  );
}
