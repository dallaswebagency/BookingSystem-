'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { rateByLinkAction } from '../../../actions';

// Stars from the email are saved by this page's script, not by opening the link, so email link scanners can't rate a job.
export function RateFlow(p: { k: string; reference: string; t: string; company: string; when: string; initialStars: number; saved: { rating: number; comment: string } | null; googleUrl: string; minStars: number; gate: boolean; done: boolean }) {
  const [stars, setStars] = useState(p.initialStars);
  const [savedStars, setSavedStars] = useState(p.saved?.rating ?? 0);
  const [comment, setComment] = useState(p.saved?.comment ?? '');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const [pending, start] = useTransition();
  const first = useRef(true);

  const save = (n: number, text: string | null) => start(async () => {
    const r = await rateByLinkAction(p.k, p.reference, p.t, n, text);
    if (!r.ok) { setErr(r.message); return; }
    setErr(''); setSavedStars(n); if (text !== null) setSent(true);
  });
  useEffect(() => {
    if (first.current && p.initialStars && p.initialStars !== p.saved?.rating && p.done) save(p.initialStars, null);
    first.current = false;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!p.done) return <p className="text-muted">You can rate this visit once it's done. Thanks for booking with {p.company}!</p>;
  const happy = savedStars >= p.minStars;
  const Star = ({ n }: { n: number }) => (
    <button type="button" aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => { setStars(n); setSent(false); save(n, null); }}
      className={`text-[40px] leading-none transition ${n <= stars ? 'text-amber-400' : 'text-slate-300 hover:text-amber-200'}`}>★</button>
  );
  const copyAndGo = () => { if (comment) navigator.clipboard?.writeText(comment).catch(() => undefined); };

  return (
    <div>
      <h1 className="text-[22px] font-semibold">How was your clean?</h1>
      <p className="mt-1 text-muted">{p.company}, {p.when}</p>
      <div className="my-4 flex gap-1">{[1, 2, 3, 4, 5].map((n) => <Star key={n} n={n} />)}</div>
      {err && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-red-700">{err}</p>}
      {pending && <p className="text-muted">Saving...</p>}

      {!!savedStars && !pending && happy && (
        <div className="space-y-3">
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">Thank you! We're so glad you're happy.</p>
          {p.googleUrl && <>
            <p className="font-medium">Would you share that on Google? It really helps a local business like ours.</p>
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} className="input" placeholder="What did you like? (optional, we'll copy it for you)" />
            <a href={p.googleUrl} onClick={() => { copyAndGo(); if (comment) save(savedStars, comment); }} target="_blank" rel="noopener" className="btn-primary w-full">Post my review on Google</a>
            <p className="text-center text-[13px] text-muted">Your words are copied, so you can paste them straight in.</p>
          </>}
          {!p.googleUrl && !sent && <form onSubmit={(e) => { e.preventDefault(); save(savedStars, comment); }} className="space-y-2">
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} className="input" placeholder="Anything you'd like to add? (optional)" />
            <button className="btn-primary">Send</button></form>}
        </div>
      )}

      {!!savedStars && !pending && !happy && (
        sent ? <p className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">Thank you for telling us. Someone from {p.company} will be in touch to make it right.</p> : (
          <form onSubmit={(e) => { e.preventDefault(); save(savedStars, comment); }} className="space-y-3">
            <p className="font-medium">We're sorry it wasn't great. What went wrong?</p>
            <p className="text-[14px] text-muted">This goes straight to the owner, and we'll make it right.</p>
            <textarea required value={comment} onChange={(e) => setComment(e.target.value)} rows={4} className="input" placeholder="Tell us what we missed" />
            <button className="btn-primary w-full">Send to {p.company}</button>
            {p.googleUrl && <p className="text-center text-[13px] text-muted">{p.gate ? 'Prefer to post publicly? ' : ''}<a href={p.googleUrl} target="_blank" rel="noopener" className="underline">Leave a Google review</a></p>}
          </form>
        )
      )}
    </div>
  );
}
