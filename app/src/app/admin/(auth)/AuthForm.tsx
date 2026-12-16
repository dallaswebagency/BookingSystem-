'use client';
import { useActionState } from 'react';

export function AuthForm({ action, children, submit }: { action: (s: unknown, fd: FormData) => Promise<{ error?: string } | undefined>; children: React.ReactNode; submit: string }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-4">
      {state?.error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800">{state.error}</div>}
      {children}
      <button className="btn-primary w-full" disabled={pending}>{pending ? 'Please wait...' : submit}</button>
    </form>
  );
}
