'use client';
import { useEffect, useRef, useState } from 'react';

type StripeJs = { elements: (o: object) => { create: (t: string) => { mount: (el: HTMLElement) => void } }; confirmSetup: (o: object) => Promise<{ error?: { message: string }; setupIntent?: { id: string } }>; confirmPayment: (o: object) => Promise<{ error?: { message: string }; paymentIntent?: { id: string } }> };
declare global { interface Window { Stripe?: (key: string) => StripeJs } }

function loadStripe(): Promise<NonNullable<Window['Stripe']>> {
  if (window.Stripe) return Promise.resolve(window.Stripe);
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://js.stripe.com/v3/'; s.onload = () => res(window.Stripe!); s.onerror = rej; document.head.appendChild(s); });
}

/** Stripe's card field. On success it POSTs the intent id to `confirmUrl` and then goes to `doneUrl`. */
export function StripeForm({ publishableKey, clientSecret, mode, confirmUrl, doneUrl, button, brand }: { publishableKey: string; clientSecret: string; mode: 'setup' | 'payment'; confirmUrl: string; doneUrl: string; button: string; brand?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [stripe, setStripe] = useState<StripeJs | null>(null);
  const [elements, setElements] = useState<ReturnType<StripeJs['elements']> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    loadStripe().then((S) => {
      const st = S(publishableKey);
      const els = st.elements({ clientSecret, appearance: { variables: { colorPrimary: brand ?? '#0f766e', borderRadius: '10px' } } });
      els.create('payment').mount(box.current!);
      setStripe(st); setElements(els);
    }).catch(() => setError('The secure card form could not load. Please refresh.'));
  }, [publishableKey, clientSecret, brand]);
  async function submit() {
    if (!stripe || !elements) return;
    setBusy(true); setError('');
    const r = mode === 'setup'
      ? await stripe.confirmSetup({ elements, redirect: 'if_required', confirmParams: { return_url: location.href } })
      : await stripe.confirmPayment({ elements, redirect: 'if_required', confirmParams: { return_url: location.href } });
    if (r.error) { setError(r.error.message); setBusy(false); return; }
    const id = 'setupIntent' in r ? r.setupIntent?.id : (r as { paymentIntent?: { id: string } }).paymentIntent?.id;
    const res = await fetch(confirmUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ setupIntentId: id, paymentIntentId: id }) });
    if (!res.ok) { setError((await res.json().catch(() => ({}))).message ?? 'Something went wrong.'); setBusy(false); return; }
    location.href = doneUrl;
  }
  return (
    <div>
      <div ref={box} className="min-h-24" />
      {error && <p className="mt-2 text-red-700">{error}</p>}
      <button type="button" onClick={submit} disabled={busy || !stripe} className="btn-primary mt-4 w-full">{busy ? 'Please wait...' : button}</button>
    </div>
  );
}
