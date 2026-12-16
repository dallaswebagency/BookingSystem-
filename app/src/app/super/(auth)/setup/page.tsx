import { redirect } from 'next/navigation';
import { AuthHeading } from '@/components/AuthSplit';
import { AuthForm } from '@/app/admin/(auth)/AuthForm';
import { superSetupAction } from '../../auth-actions';
import { superCount } from '@/lib/super';

export const metadata = { title: 'Set up platform admin' };
export const dynamic = 'force-dynamic';

export default async function SuperSetup() {
  if ((await superCount()) > 0) redirect('/super/login');
  return (
    <>
      <AuthHeading eyebrow="Platform admin" title="Create the super admin" />
      <p className="mb-4 mt-1 text-muted">This works once. The setup key is the CRON_SECRET value in your Vercel project&apos;s environment variables.</p>
      <AuthForm action={superSetupAction} submit="Create and log in">
        <label className="block"><span className="label">Your name</span><input className="input" name="name" autoComplete="name" /></label>
        <label className="block"><span className="label">Email</span><input className="input" name="email" type="email" autoComplete="email" required /></label>
        <label className="block"><span className="label">Password (10+ characters)</span><input className="input" name="password" type="password" autoComplete="new-password" minLength={10} required /></label>
        <label className="block"><span className="label">Setup key</span><input className="input font-mono" name="setupKey" autoComplete="off" required /></label>
      </AuthForm>
    </>
  );
}
