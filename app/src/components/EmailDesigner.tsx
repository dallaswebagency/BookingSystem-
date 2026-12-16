'use client';
import { useMemo, useState } from 'react';
import { renderEmailHtml, type EmailBrand, type EmailCompany } from '@/lib/email-html';

type Sample = { key: string; name: string; subject: string; body: string };

/** Settings > Email design: logo, colours, button style and footer, with a live preview of real emails. */
export function EmailDesigner({ initial, company, samples, userEmail, canRemoveBranding = true, poweredBy = 'Cleaning Digital' }: { initial: EmailBrand; company: EmailCompany; samples: Sample[]; userEmail: string; canRemoveBranding?: boolean; poweredBy?: string }) {
  const [b, setB] = useState<EmailBrand>(initial);
  const [logoData, setLogoData] = useState('');
  const [logoRemove, setLogoRemove] = useState(false);
  const [sample, setSample] = useState(samples[0]?.key ?? '');
  const [phone, setPhone] = useState(false);
  const [logoError, setLogoError] = useState('');
  const set = <K extends keyof EmailBrand>(k: K, v: EmailBrand[K]) => setB((x) => ({ ...x, [k]: v }));

  const brandDefault = company.brandColor || '#0f766e';
  const shownLogo = logoRemove ? (company.logo ?? '') : logoData || b.logoUrl;
  const s = samples.find((x) => x.key === sample) ?? samples[0];
  const html = useMemo(() => renderEmailHtml({ brand: { ...b, logoUrl: shownLogo, poweredBy, showPoweredBy: canRemoveBranding ? b.showPoweredBy : true }, company, subject: s?.subject ?? '', body: s?.body ?? '' }), [b, shownLogo, company, s, poweredBy, canRemoveBranding]);

  async function pickLogo(file?: File) {
    setLogoError('');
    if (!file) return;
    if (!file.type.startsWith('image/')) return setLogoError('Pick an image file (PNG or JPG).');
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      // Shrink to at most 640px wide so the logo loads fast in every inbox, and keep transparency.
      const scale = Math.min(1, 640 / img.width);
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
      cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
      const data = cv.toDataURL('image/png');
      URL.revokeObjectURL(url);
      if (data.length > 700_000) return setLogoError('That logo is too big. Try a smaller image.');
      setLogoData(data); setLogoRemove(false);
    };
    img.onerror = () => setLogoError('Could not read that image.');
    img.src = url;
  }

  const Color = ({ k, label, fallback }: { k: 'brandColor' | 'buttonColor' | 'background'; label: string; fallback: string }) => (
    <label className="block">
      <span className="label">{label}</span>
      <span className="flex items-center gap-2">
        <input type="color" value={b[k] || fallback} onChange={(e) => set(k, e.target.value)} className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-line bg-white p-1" />
        <input name={`emailBrand.${k}`} value={b[k]} onChange={(e) => set(k, e.target.value)} placeholder={fallback} className="input font-mono" />
      </span>
    </label>
  );
  const Text = ({ k, label, placeholder, hint }: { k: 'fromName' | 'signature' | 'website' | 'facebook' | 'instagram' | 'google'; label: string; placeholder?: string; hint?: string }) => (
    <label className="block"><span className="label">{label}</span><input name={`emailBrand.${k}`} value={b[k]} onChange={(e) => set(k, e.target.value)} placeholder={placeholder} className="input" />{hint && <span className="mt-1 block text-[12.5px] text-muted">{hint}</span>}</label>
  );
  const Choice = <K extends 'header' | 'buttonShape'>({ k, options }: { k: K; options: [EmailBrand[K], string, string][] }) => (
    <div className="grid gap-2 sm:grid-cols-3">
      {options.map(([v, l, hint]) => (
        <label key={String(v)} className={`cursor-pointer rounded-xl border p-3 transition ${b[k] === v ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-line bg-white hover:border-brand-500'}`}>
          <input type="radio" name={`emailBrand.${k}`} value={String(v)} checked={b[k] === v} onChange={() => set(k, v)} className="sr-only" />
          <span className="block font-medium">{l}</span><span className="block text-[12.5px] text-muted">{hint}</span>
        </label>
      ))}
    </div>
  );
  const card = 'card space-y-4 p-5';

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
      <div className="space-y-5">
        <section className={card}>
          <h2 className="text-[16px] font-semibold">Style</h2>
          <label className="flex items-start gap-2.5">
            <input type="hidden" name="_b.emailBrand.html" value="1" />
            <input type="checkbox" name="emailBrand.html" checked={b.html} onChange={(e) => set('html', e.target.checked)} className="mt-1" />
            <span><span className="font-medium">Send designed emails</span><span className="block text-[13px] text-muted">Your logo, colours and buttons. Untick to send plain text only.</span></span>
          </label>
          {Text({ k: "fromName", label: "Sender name people see in their inbox", placeholder: company.name })}
        </section>

        <section className={card}>
          <h2 className="text-[16px] font-semibold">Logo</h2>
          <div className="flex flex-wrap items-center gap-4">
            <div className="grid h-20 w-44 place-items-center overflow-hidden rounded-xl border border-dashed border-line bg-canvas">
              {shownLogo ? <img src={shownLogo} alt="" className="max-h-16 max-w-40 object-contain" /> : <span className="text-[13px] text-muted">No logo yet</span>}
            </div>
            <div className="space-y-2">
              <label className="btn-ghost btn-sm cursor-pointer">Upload logo<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void pickLogo(e.target.files?.[0])} /></label>
              {(b.logoUrl || logoData) && !logoRemove && <button type="button" className="btn-ghost btn-sm ml-2" onClick={() => { setLogoRemove(true); setLogoData(''); }}>Remove</button>}
              <p className="text-[12.5px] text-muted">PNG with a clear background works best.</p>
              {logoError && <p className="text-[13px] text-red-700">{logoError}</p>}
            </div>
          </div>
          <input type="hidden" name="logoData" value={logoData} />
          <input type="hidden" name="logoRemove" value={logoRemove ? '1' : ''} />
          <label className="block"><span className="label">Logo width: {b.logoWidth}px</span>
            <input type="range" min={60} max={320} step={10} name="emailBrand.logoWidth" value={b.logoWidth} onChange={(e) => set('logoWidth', Number(e.target.value))} className="w-full accent-brand-600" /></label>
          <span className="label">Header</span>
          {b.header === 'band' && <p className="-mt-2 text-[12.5px] text-muted">Tip: the colour band looks best with a white or light logo.</p>}
          {Choice({ k: "header", options: [['logo', 'Logo on white', 'Colour line on top'], ['band', 'Colour band', 'Logo on your colour'], ['centered', 'Centred', 'Logo in the middle']] })}
        </section>

        <section className={card}>
          <h2 className="text-[16px] font-semibold">Colours and buttons</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {Color({ k: "brandColor", label: "Brand colour", fallback: brandDefault })}
            {Color({ k: "buttonColor", label: "Button colour", fallback: b.brandColor || brandDefault })}
            {Color({ k: "background", label: "Background", fallback: "#f4f7f6" })}
          </div>
          <span className="label">Button shape</span>
          {Choice({ k: "buttonShape", options: [['rounded', 'Rounded', 'Soft corners'], ['pill', 'Pill', 'Fully round'], ['square', 'Square', 'Sharp corners']] })}
          <label className="block"><span className="label">Font</span>
            <select name="emailBrand.font" value={b.font} onChange={(e) => set('font', e.target.value as EmailBrand['font'])} className="input">
              <option value="system">Modern (phone default)</option><option value="arial">Arial</option><option value="verdana">Verdana</option><option value="trebuchet">Trebuchet</option><option value="georgia">Georgia (classic)</option>
            </select>
            <span className="mt-1 block text-[12.5px] text-muted">Email programs only show fonts that are already on the reader&apos;s device.</span></label>
        </section>

        <section className={card}>
          <h2 className="text-[16px] font-semibold">Sign-off and footer</h2>
          <label className="block"><span className="label">Sign-off at the end of every email</span>
            <textarea name="emailBrand.signature" rows={2} value={b.signature} onChange={(e) => set('signature', e.target.value)} className="input" placeholder="The {{company_name}} team" /></label>
          <label className="block"><span className="label">Business address</span>
            <textarea name="emailBrand.address" rows={2} value={b.address} onChange={(e) => set('address', e.target.value)} className="input" placeholder="123 Main St, Calgary AB" /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            {Text({ k: "website", label: "Website", placeholder: "https://yourwebsite.com" })}
            {Text({ k: "google", label: "Google reviews link", placeholder: "https://g.page/r/..." })}
            {Text({ k: "facebook", label: "Facebook", placeholder: "https://facebook.com/..." })}
            {Text({ k: "instagram", label: "Instagram", placeholder: "https://instagram.com/..." })}
          </div>
          <label className="block"><span className="label">Extra footer note</span>
            <textarea name="emailBrand.footerText" rows={2} value={b.footerText} onChange={(e) => set('footerText', e.target.value)} className="input" placeholder="Licensed, bonded and insured." /></label>
          <label className="flex items-start gap-2.5">
            <input type="hidden" name="_b.emailBrand.showPoweredBy" value="1" />
            <input type="checkbox" name="emailBrand.showPoweredBy" checked={canRemoveBranding ? b.showPoweredBy : true} disabled={!canRemoveBranding} onChange={(e) => set('showPoweredBy', e.target.checked)} className="mt-1" />
            <span><span className="font-medium">Show &quot;Booking by {poweredBy}&quot; at the bottom</span>{!canRemoveBranding && <span className="block text-[12.5px] text-muted">Removing it is part of the Pro plan. <a href="/admin/billing" className="text-brand-700 underline">See plans</a></span>}</span>
          </label>
        </section>
      </div>

      <div className="space-y-3 xl:sticky xl:top-20 xl:h-fit">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <select value={sample} onChange={(e) => setSample(e.target.value)} className="input w-auto max-w-full">
            {samples.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
          </select>
          <div className="flex rounded-lg border border-line bg-white p-0.5 text-[13px]">
            <button type="button" onClick={() => setPhone(false)} className={`rounded-md px-3 py-1 ${!phone ? 'bg-brand-600 text-white' : 'text-muted'}`}>Desktop</button>
            <button type="button" onClick={() => setPhone(true)} className={`rounded-md px-3 py-1 ${phone ? 'bg-brand-600 text-white' : 'text-muted'}`}>Phone</button>
          </div>
        </div>
        <div className="card overflow-hidden">
          <div className="border-b border-line px-4 py-2.5 text-[13px]">
            <div className="truncate"><span className="text-muted">From: </span><b>{b.fromName || company.name}</b></div>
            <div className="truncate"><span className="text-muted">Subject: </span>{s?.subject}</div>
          </div>
          <div className="flex justify-center bg-canvas p-3">
            {b.html
              ? <iframe title="Email preview" srcDoc={html} sandbox="" className={`h-[640px] rounded-lg border border-line bg-white ${phone ? 'w-[375px] max-w-full' : 'w-full'}`} />
              : <pre className="h-[640px] w-full overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-white p-4 font-sans text-[14px]">{s?.body}</pre>}
          </div>
        </div>
        <div className="sticky bottom-[calc(64px+env(safe-area-inset-bottom))] -mx-1 flex flex-wrap gap-2 bg-canvas/90 px-1 py-3 backdrop-blur lg:bottom-0">
          <button className="btn-primary">Save changes</button>
          <button name="sendTest" value={sample} className="btn-ghost">Save and email me a test</button>
          <span className="w-full text-[12.5px] text-muted">The test goes to {userEmail}.</span>
        </div>
      </div>
    </div>
  );
}
