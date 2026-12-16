'use client';
import { useState } from 'react';

const PRESETS = ['#C8102E', '#0f766e', '#2563eb', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#0f172a'];

/** Brand colour: a big swatch, the hex code you can type, and a few ready colours. */
export function ColorField({ name, label, value, hint }: { name: string; label: string; value?: string; hint?: string }) {
  const [c, setC] = useState(value && /^#[0-9a-f]{6}$/i.test(value) ? value : '#0f766e');
  const valid = /^#[0-9a-f]{6}$/i.test(c);
  return (
    <div>
      <span className="label">{label}</span>
      <input type="hidden" name={name} value={valid ? c : ''} />
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="relative size-11 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-line shadow-inner" style={{ background: valid ? c : '#fff' }} aria-label="Pick a colour">
          <input type="color" value={valid ? c : '#000000'} onChange={(e) => setC(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
        </label>
        <input value={c} onChange={(e) => setC(e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`)} maxLength={7} className={`input w-28 font-mono uppercase ${valid ? '' : 'border-red-300'}`} aria-label={`${label} hex code`} />
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p} type="button" onClick={() => setC(p)} title={p} aria-label={`Use ${p}`}
              className={`size-7 rounded-full ring-offset-2 transition hover:scale-110 ${c.toLowerCase() === p.toLowerCase() ? 'ring-2 ring-ink' : ''}`} style={{ background: p }} />
          ))}
      </div>
      {hint && <span className="mt-1.5 block text-[12.5px] text-muted">{hint}</span>}
    </div>
  );
}

/** Logo URL with a live preview next to it. */
export function LogoField({ name, label, value }: { name: string; label: string; value?: string }) {
  const [u, setU] = useState(value ?? '');
  const [bad, setBad] = useState(false);
  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-24 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-line bg-[#fafbfd] text-[11px] text-muted">
          {u && !bad ? <img src={u} alt="" className="max-h-9 max-w-[84px] object-contain" onError={() => setBad(true)} /> : bad ? 'Not found' : 'No logo'}
        </span>
        <input name={name} value={u} onChange={(e) => { setU(e.target.value); setBad(false); }} placeholder="https://yoursite.com/logo.png" className="input" />
      </div>
      <span className="mt-1.5 block text-[12.5px] text-muted">Shown on your booking form, customer portal and emails. A wide PNG with a clear background works best.</span>
    </div>
  );
}
