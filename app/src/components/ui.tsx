import Link from 'next/link';
import type { BookingStatus, PaymentStatus } from '@/db/schema';

export function PageHeader({ title, sub, actions }: { title: string; sub?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[24px] font-extrabold leading-tight tracking-[-0.03em] lg:text-[28px]">{title}</h1>
        {sub && <p className="mt-1 max-w-3xl text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Tabs({ items, current }: { items: { key: string; label: string; href: string; count?: number }[]; current: string }) {
  return (
    <div className="mb-5 flex gap-5 overflow-x-auto border-b border-line">
      {items.map((t) => (
        <Link key={t.key} href={t.href} className={`tab ${t.key === current ? 'tab-on' : ''}`}>
          {t.label}{t.count !== undefined && <span className="ml-1.5 rounded-full bg-canvas px-1.5 text-[12px] text-muted">{t.count}</span>}
        </Link>
      ))}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-6 py-12 text-center text-muted">{children}</div>;
}

const STATUS: Record<string, [string, string]> = {
  scheduled: ['Scheduled', 'bg-sky-50 text-sky-700'],
  unassigned: ['Unassigned', 'bg-pink-50 text-pink-700'],
  completed: ['Completed', 'bg-emerald-50 text-emerald-700'],
  cancelled: ['Cancelled', 'bg-zinc-100 text-zinc-600'],
  draft: ['Draft', 'bg-amber-50 text-amber-700'],
  pending_payment: ['Waiting for card', 'bg-amber-50 text-amber-700'],
  waitlist: ['Waiting list', 'bg-violet-50 text-violet-700'],
};
export function StatusPill({ status, unassigned, waitlist }: { status: BookingStatus; unassigned?: boolean; waitlist?: boolean }) {
  const k = status === 'scheduled' && waitlist ? 'waitlist' : status === 'scheduled' && unassigned ? 'unassigned' : status;
  const [label, cls] = STATUS[k];
  return <span className={`pill ${cls}`}>{label}</span>;
}

const PAY: Record<PaymentStatus, [string, string]> = {
  unpaid: ['Not charged', 'bg-zinc-100 text-zinc-600'], held: ['Card on hold', 'bg-sky-50 text-sky-700'], charged: ['Charged', 'bg-emerald-50 text-emerald-700'],
  declined: ['Declined', 'bg-red-50 text-red-700'], void: ['Void', 'bg-zinc-100 text-zinc-500'], cash_paid: ['Paid', 'bg-emerald-50 text-emerald-700'], refunded: ['Refunded', 'bg-amber-50 text-amber-700'],
};
export function PaymentPill({ status }: { status: PaymentStatus }) {
  const [label, cls] = PAY[status];
  return <span className={`pill ${cls}`}>{label}</span>;
}

export function Stat({ label, value, href, tone }: { label: string; value: React.ReactNode; href?: string; tone?: 'warn' }) {
  const body = (
    <div className={`card relative h-full overflow-hidden px-4 py-4 ${href ? 'transition hover:-translate-y-px hover:border-brand-200 hover:shadow-md' : ''}`}>
      <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">{label}</div>
      <div className={`mt-2 text-[24px] font-extrabold tracking-[-0.03em] ${tone === 'warn' ? 'text-brand-600' : ''}`}>{value}</div>
      {tone === 'warn' && <span className="absolute inset-x-0 top-0 h-1 bg-brand-600" />}
    </div>
  );
  return href ? <Link href={href} className="block h-full">{body}</Link> : body;
}

export function Field({ label, children, hint, className }: { label: string; children: React.ReactNode; hint?: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className ?? ''}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12.5px] text-muted">{hint}</span>}
    </label>
  );
}

export function Flash({ msg, error }: { msg?: string; error?: string }) {
  if (!msg && !error) return null;
  return <div className={`mb-4 rounded-lg border px-4 py-2.5 ${error ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error ?? msg}</div>;
}

export function Avatar({ name, color }: { name: string; color?: string }) {
  const initials = name.split(/\s+/).map((p) => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
  return <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold text-white" style={{ background: color || '#0f766e' }}>{initials || '?'}</span>;
}
