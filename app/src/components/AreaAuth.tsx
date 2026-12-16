'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { areaLoginAction, setPasswordAction, forgotPasswordAction } from '@/app/account-actions';

type State = { error?: string; ok?: string } | undefined;

function Shell({ state, pending, submit, children }: { state: State; pending: boolean; submit: string; children: React.ReactNode }) {
  return <>
    {state?.error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800">{state.error}</div>}
    {state?.ok && <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">{state.ok}</div>}
    <div className="space-y-4">{children}</div>
    <button className="btn-primary mt-4 w-full" disabled={pending}>{pending ? 'Please wait...' : submit}</button>
  </>;
}

export function LoginForm({ area, companyKey, next }: { area: 'admin' | 'portal' | 'pro'; companyKey: string; next?: string }) {
  const [state, action, pending] = useActionState(areaLoginAction as (s: State, fd: FormData) => Promise<State>, undefined);
  const base = area === 'admin' ? '/admin' : `/${area}/${companyKey}`;
  return (
    <form action={action}>
      <input type="hidden" name="area" value={area} /><input type="hidden" name="key" value={companyKey} /><input type="hidden" name="next" value={next ?? ''} />
      <Shell state={state} pending={pending} submit="Log in">
        <label className="block"><span className="label">Email</span><input name="email" type="email" autoComplete="email" required className="input" /></label>
        <label className="block"><span className="label">Password</span><input name="password" type="password" autoComplete="current-password" required className="input" /></label>
      </Shell>
      <p className="mt-3 text-center"><Link href={`${base}/forgot`} className="text-brand-700 underline">Forgot password or never set one?</Link></p>
    </form>
  );
}

export function SetPasswordForm({ area, companyKey, token }: { area: 'admin' | 'portal' | 'pro'; companyKey: string; token: string }) {
  const [state, action, pending] = useActionState(setPasswordAction as (s: State, fd: FormData) => Promise<State>, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="area" value={area} /><input type="hidden" name="key" value={companyKey} /><input type="hidden" name="token" value={token} />
      <Shell state={state} pending={pending} submit="Save password">
        <label className="block"><span className="label">New password (8+ characters)</span><input name="password" type="password" autoComplete="new-password" required className="input" /></label>
        <label className="block"><span className="label">Type it again</span><input name="confirm" type="password" autoComplete="new-password" required className="input" /></label>
      </Shell>
    </form>
  );
}

export function ForgotForm({ area, companyKey }: { area: 'admin' | 'portal' | 'pro'; companyKey: string }) {
  const [state, action, pending] = useActionState(forgotPasswordAction as (s: State, fd: FormData) => Promise<State>, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="area" value={area} /><input type="hidden" name="key" value={companyKey} />
      <Shell state={state} pending={pending} submit="Email me a link">
        <label className="block"><span className="label">Email</span><input name="email" type="email" required className="input" /></label>
      </Shell>
    </form>
  );
}
