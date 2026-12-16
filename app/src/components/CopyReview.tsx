'use client';
import { useState } from 'react';

/** After a good rating: copy the review and open Google so the customer can paste it there. */
export function CopyReview({ text, url, company }: { text: string; url: string; company: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="card mb-5 border-emerald-200 bg-emerald-50 p-5">
      <h2 className="text-[16px] font-semibold">Would you share that on Google?</h2>
      <p className="mt-1 text-muted">It really helps a local business like {company}. Copy your review, then paste it on the next page.</p>
      {text && <blockquote className="mt-3 rounded-lg bg-white px-3 py-2 italic">{text}</blockquote>}
      <div className="mt-3 flex flex-wrap gap-2">
        {text && <button type="button" className="btn-ghost" onClick={() => { navigator.clipboard?.writeText(text).then(() => setCopied(true)); }}>{copied ? 'Copied' : 'Copy my review'}</button>}
        <a href={url} target="_blank" rel="noopener" className="btn-primary" onClick={() => text && navigator.clipboard?.writeText(text)}>Post on Google</a>
      </div>
    </div>
  );
}
