'use client';
import { useEffect, useState } from 'react';

type A = { id: number; title: string; body: string; level: 'info' | 'success' | 'warning'; linkUrl: string; linkLabel: string };
const TONE = { info: 'border-sky-200 bg-sky-50 text-sky-900', success: 'border-emerald-200 bg-emerald-50 text-emerald-900', warning: 'border-amber-200 bg-amber-50 text-amber-900' };

/** News from the platform at the top of the dashboard. Closing one hides it on this device. */
export function Announcements({ items }: { items: A[] }) {
  const [hidden, setHidden] = useState<number[] | null>(null);
  useEffect(() => { try { setHidden(JSON.parse(localStorage.getItem('cb-ann-hidden') || '[]')); } catch { setHidden([]); } }, []);
  if (!hidden) return null;
  const show = items.filter((a) => !hidden.includes(a.id));
  if (!show.length) return null;
  const hide = (id: number) => { const n = [...hidden, id]; setHidden(n); try { localStorage.setItem('cb-ann-hidden', JSON.stringify(n.slice(-50))); } catch { /* private mode */ } };
  return (
    <div className="mb-4 space-y-2">
      {show.map((a) => (
        <div key={a.id} className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${TONE[a.level]}`}>
          <div className="min-w-0 flex-1"><b>{a.title}</b>{a.body && <p className="mt-0.5 whitespace-pre-line text-[14px] opacity-90">{a.body}</p>}{a.linkUrl && <a href={a.linkUrl} className="mt-1 inline-block font-semibold underline" target={a.linkUrl.startsWith('/') ? undefined : '_blank'}>{a.linkLabel || 'Learn more'}</a>}</div>
          <button type="button" onClick={() => hide(a.id)} className="shrink-0 rounded-md px-2 py-0.5 text-[18px] leading-none opacity-60 hover:opacity-100" aria-label="Close">×</button>
        </div>
      ))}
    </div>
  );
}
