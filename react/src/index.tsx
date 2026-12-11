'use client';

import { useEffect, useRef } from 'react';

/**
 * <CleanBook company="sparkle-calgary" appUrl="https://app.example.com" />
 *
 * Works in Next.js (App Router and Pages Router), Remix, Vite and Create React App.
 * The widget script loads once per page, after hydration, so it never blocks rendering.
 */
export interface CleanBookProps {
  company: string;
  /** Your CleanBook app address, e.g. https://app.example.com */
  appUrl: string;
  className?: string;
  /** Fires once a booking is confirmed. Good place for a conversion tag. */
  onBookingCompleted?: (detail: { reference: string; value: number; currency: string; recurring: boolean }) => void;
  /** Fires on every step change (1 to 5). */
  onStep?: (detail: { step: number; name: string }) => void;
}

declare global {
  interface Window { CleanBook?: { mount: (el: HTMLElement, opts: { company: string; api: string }) => unknown } }
}

const loading = new Map<string, Promise<void>>();

function loadWidget(appUrl: string): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.CleanBook) return Promise.resolve();
  const src = `${appUrl.replace(/\/$/, '')}/widget.js`;
  if (!loading.has(src)) {
    loading.set(src, new Promise<void>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { loading.delete(src); reject(new Error(`CleanBook: could not load ${src}`)); };
      document.head.appendChild(s);
    }));
  }
  return loading.get(src)!;
}

export function CleanBook({ company, appUrl, className, onBookingCompleted, onStep }: CleanBookProps) {
  const ref = useRef<HTMLDivElement>(null);
  const handlers = useRef({ onBookingCompleted, onStep });
  handlers.current = { onBookingCompleted, onStep };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    loadWidget(appUrl)
      .then(() => { if (!cancelled && window.CleanBook) window.CleanBook.mount(el, { company, api: appUrl }); })
      .catch((e) => console.error(e));
    const done = (e: Event) => handlers.current.onBookingCompleted?.((e as CustomEvent).detail);
    const step = (e: Event) => handlers.current.onStep?.((e as CustomEvent).detail);
    el.addEventListener('cleanbook:booking_completed', done);
    el.addEventListener('cleanbook:step', step);
    return () => {
      cancelled = true;
      el.removeEventListener('cleanbook:booking_completed', done);
      el.removeEventListener('cleanbook:step', step);
    };
  }, [company, appUrl]);

  // key forces a fresh host element (and Shadow DOM) if the company changes
  return <div key={`${appUrl}|${company}`} ref={ref} className={className} data-company={company} />;
}

export default CleanBook;
