'use client';
import { useActionState } from 'react';
import { Icon } from '@/components/Icon';

export function AuthForm({ action, children, submit }: { action: (s: unknown, fd: FormData) => Promise<{ error?: string } | undefined>; children: React.ReactNode; submit: string }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-4">
      {state?.error && <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-800">{state.error}</div>}
      {children}
      <button className="btn w-full bg-[linear-gradient(135deg,var(--color-brand-700),var(--color-brand-600))] py-3.5 text-[15px] text-white shadow-[0_12px_24px_-12px_rgba(200,16,46,0.8)] hover:brightness-110" disabled={pending}>{pending ? 'Please wait...' : <>{submit}<Icon name="arrowRight" className="size-[18px]" /></>}</button>
    </form>
  );
}
