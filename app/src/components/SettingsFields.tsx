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
  const [data, setData] = useState('');
  const [removed, setRemoved] = useState(false);
  const [bad, setBad] = useState(false);
  const [err, setErr] = useState('');
  const shown = removed ? '' : data || u;
  const pick = (file?: File) => {
    setErr('');
    if (!file) return;
    if (!file.type.startsWith('image/')) return setErr('Pick an image file (PNG, JPG or SVG).');
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      // Keep it light: at most 800px wide or 300px tall, transparency kept.
      const scale = Math.min(1, 800 / img.width, 300 / img.height);
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(img.width * scale)); cv.height = Math.max(1, Math.round(img.height * scale));
      cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
      const d = cv.toDataURL('image/png');
      URL.revokeObjectURL(url);
      if (d.length > 700_000) return setErr('That logo is too big. Try a smaller image.');
      setData(d); setRemoved(false); setBad(false);
    };
    img.onerror = () => setErr('Could not read that image.');
    img.src = url;
  };
  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-16 w-40 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-line bg-[#fafbfd] px-2 text-[12px] text-muted">
          {shown && !bad ? <img src={shown} alt="Your logo" className="max-h-12 max-w-[144px] object-contain" onError={() => setBad(true)} /> : bad ? 'Not found' : 'No logo yet'}
        </span>
        <label className="btn-ghost btn-sm cursor-pointer">
          {shown ? 'Change logo' : 'Upload logo'}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        {shown && <button type="button" className="btn-ghost btn-sm" onClick={() => { setRemoved(true); setData(''); setU(''); }}>Remove</button>}
      </div>
      <input type="hidden" name={name} value={removed ? '' : u} />
      <input type="hidden" name={`${name}Data`} value={removed ? '' : data} />
      <input type="hidden" name={`${name}Remove`} value={removed ? '1' : ''} />
      {err && <span className="mt-1.5 block text-[12.5px] text-red-600">{err}</span>}
      <span className="mt-1.5 block text-[12.5px] text-muted">Shown in your dashboard, booking form, customer portal and emails. A wide PNG with a clear background works best. Press Save to keep it.</span>
    </div>
  );
}
