'use client';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { CompanyConfig, Quote, Selection } from '@engine/types.ts';
import { quote as priceQuote } from '@engine/pricing.ts';
import { saveBookingAction, slotsAction, providerOptionsAction, customerSearchAction, type BookingPayload } from '@/app/admin/(app)/actions';

type Slots = Awaited<ReturnType<typeof slotsAction>>;
type ProviderOpt = Awaited<ReturnType<typeof providerOptionsAction>>[number];
type CustomerHit = Awaited<ReturnType<typeof customerSearchAction>>[number];

export interface BookingFormInit extends Partial<BookingPayload> { customerLabel?: string; isRecurring?: boolean; isDraft?: boolean }

const money = (config: CompanyConfig, cents: number) => new Intl.NumberFormat(config.company.locale, { style: 'currency', currency: config.company.currency }).format(cents / 100);
const t12 = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const hm = (min: number) => `${Math.floor(min / 60)} hr${min % 60 ? ` ${min % 60} min` : ''}`;

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="card p-5">
      <div className="mb-4 flex items-center justify-between"><h2 className="text-[16px] font-semibold">{title}</h2>{aside}</div>
      {children}
    </section>
  );
}

export function BookingForm({ config, today, init, acceptCard, acceptCash, cashLabel }: { config: CompanyConfig; today: string; init: BookingFormInit; acceptCard: boolean; acceptCash: boolean; cashLabel: string }) {
  const router = useRouter();
  const editing = !!init.id;
  const [mode, setMode] = useState<'new' | 'existing'>(init.customerId ? 'existing' : 'new');
  const [customer, setCustomer] = useState<{ id: number; label: string } | null>(init.customerId ? { id: init.customerId, label: init.customerLabel ?? '' } : null);
  const [newCustomer, setNewCustomer] = useState(init.newCustomer ?? { firstName: '', lastName: '', email: '', phone: '' });
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const [search, setSearch] = useState('');
  const [address, setAddress] = useState(init.address ?? { line1: '', unit: '', city: '', postalCode: '' });
  const firstService = config.services[0];
  const [sel, setSel] = useState<Selection>(init.selection ?? {
    postalCode: '', serviceId: firstService?.id ?? '', bedrooms: Math.max(1, config.home.bedrooms.min), bathrooms: config.home.bathrooms.min,
    sqftBandId: config.home.sqftBands[0]?.id ?? '', homeTypeId: config.home.homeTypes[0]?.id ?? '', frequencyId: firstService?.frequencies[0] ?? '', extras: [], modifiers: [],
  });
  const [date, setDate] = useState(init.date ?? '');
  const [windowId, setWindowId] = useState(init.windowId ?? '');
  const [month, setMonth] = useState((init.date ?? today).slice(0, 7));
  const [slots, setSlots] = useState<Slots>([]);
  const [provider, setProvider] = useState<BookingPayload['provider']>(init.provider ?? 'none');
  const [providers, setProviders] = useState<ProviderOpt[]>([]);
  const [adj, setAdj] = useState({ price: (init.priceAdjustCents ?? 0) / 100, time: init.timeAdjustMin ?? 0, note: init.adjustNote ?? '' });
  const [showAdj, setShowAdj] = useState(!!(init.priceAdjustCents || init.timeAdjustMin));
  const [notes, setNotes] = useState({ access: init.access ?? 'home', customerNote: init.customerNote ?? '', privateNote: init.privateNote ?? '', providerNote: init.providerNote ?? '' });
  const [payment, setPayment] = useState<'card' | 'cash'>(init.paymentMethod ?? (acceptCard ? 'card' : 'cash'));
  const [flags, setFlags] = useState(init.flags ?? {});
  const [scope, setScope] = useState<'this' | 'future'>('this');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();

  const service = config.services.find((s) => s.id === sel.serviceId);
  const postal = address.postalCode || sel.postalCode;

  // Live price from the same engine the server uses.
  const q = useMemo<{ quote?: Quote; error?: string }>(() => {
    if (!postal) return { error: 'Add the postal code to see the price.' };
    try { return { quote: priceQuote(config, { ...sel, postalCode: postal }) }; } catch (e) { return { error: (e as Error).message }; }
  }, [config, sel, postal]);

  useEffect(() => { slotsAction(month).then(setSlots); }, [month]);
  useEffect(() => {
    if (!date || !windowId || !sel.serviceId) { setProviders([]); return; }
    providerOptionsAction({ date, windowId, serviceId: sel.serviceId, postalCode: postal, frequencyId: sel.frequencyId, excludeBookingId: init.id }).then(setProviders);
  }, [date, windowId, sel.serviceId, sel.frequencyId, postal, init.id]);
  useEffect(() => {
    if (mode !== 'existing') return;
    const t = setTimeout(() => customerSearchAction(search).then(setHits), 200);
    return () => clearTimeout(t);
  }, [search, mode]);

  const set = <K extends keyof Selection>(k: K, v: Selection[K]) => setSel((s) => ({ ...s, [k]: v }));
  const extraQty = (id: string) => sel.extras.find((e) => e.id === id)?.qty ?? 0;
  const setExtra = (id: string, qty: number) => set('extras', [...sel.extras.filter((e) => e.id !== id), ...(qty > 0 ? [{ id, qty }] : [])]);
  const baths: number[] = [];
  for (let b = config.home.bathrooms.min; b <= config.home.bathrooms.max + 1e-9; b += config.home.bathrooms.step) baths.push(Math.round(b * 10) / 10);
  const day = slots.find((d) => d.date === date);
  const pickCustomer = (h: CustomerHit) => {
    setCustomer({ id: h.id, label: `${h.name} (${h.email})` });
    if (h.address) setAddress({ line1: h.address.line1, unit: h.address.unit ?? '', city: h.address.city, postalCode: h.address.postalCode });
    setHits([]); setSearch('');
  };

  function submit(saveAs: 'booking' | 'draft') {
    setError('');
    if (mode === 'existing' && !customer) return setError('Pick a customer, or switch to New customer.');
    if (saveAs === 'booking' && (!date || !windowId)) return setError('Pick a date and arrival time.');
    if (saveAs === 'booking' && q.error) return setError(q.error);
    const payload: BookingPayload = {
      id: init.id, scope, customerId: mode === 'existing' ? customer?.id : undefined, newCustomer: mode === 'new' ? newCustomer : undefined,
      address, selection: { ...sel, postalCode: postal }, date: date || today, windowId: windowId || config.schedule.windows[0].id, provider,
      priceAdjustCents: Math.round(adj.price * 100), timeAdjustMin: Math.round(adj.time), adjustNote: adj.note, ...notes, paymentMethod: payment, flags, saveAs,
    };
    start(async () => {
      const r = await saveBookingAction(payload);
      if (!r.ok) { setError(r.error); return; }
      router.push(`/admin/bookings/${r.id}?msg=${encodeURIComponent(saveAs === 'draft' ? 'Draft saved.' : editing ? 'Booking updated.' : 'Booking created.')}`);
    });
  }

  // Month grid for the date picker
  const [y, m] = month.split('-').map(Number);
  const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const shiftMonth = (d: number) => { const t = new Date(Date.UTC(y, m - 1 + d, 1)); setMonth(t.toISOString().slice(0, 7)); };

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
      <div className="space-y-5">
        <Section title="Customer" aside={!editing && (
          <div className="flex rounded-lg border border-line p-0.5 text-[13px]">
            {(['new', 'existing'] as const).map((k) => <button key={k} type="button" onClick={() => setMode(k)} className={`rounded-md px-3 py-1 ${mode === k ? 'bg-brand-600 text-white' : 'text-muted'}`}>{k === 'new' ? 'New customer' : 'Existing customer'}</button>)}
          </div>
        )}>
          {editing ? <p className="font-medium">{init.customerLabel}</p> : mode === 'existing' ? (
            <div>
              {customer ? (
                <div className="flex items-center justify-between rounded-lg bg-canvas px-3 py-2"><span className="font-medium">{customer.label}</span><button type="button" className="text-brand-700 underline" onClick={() => setCustomer(null)}>Change</button></div>
              ) : (
                <div className="relative">
                  <input className="input" placeholder="Search name, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} autoFocus />
                  {hits.length > 0 && (
                    <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-line bg-white shadow-lg">
                      {hits.map((h) => <button type="button" key={h.id} onClick={() => pickCustomer(h)} className="block w-full px-3 py-2 text-left hover:bg-canvas"><b>{h.name}</b> <span className="text-muted">{h.email} {h.phone}</span></button>)}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {(['firstName', 'lastName', 'email', 'phone'] as const).map((k) => (
                <label key={k}><span className="label">{{ firstName: 'First name', lastName: 'Last name', email: 'Email', phone: 'Phone' }[k]}</span>
                  <input className="input" type={k === 'email' ? 'email' : 'text'} value={newCustomer[k]} onChange={(e) => setNewCustomer({ ...newCustomer, [k]: e.target.value })} /></label>
              ))}
            </div>
          )}
          <div className="mt-4 grid gap-3 sm:grid-cols-[2fr_1fr]">
            <label><span className="label">Street address</span><input className="input" value={address.line1} onChange={(e) => setAddress({ ...address, line1: e.target.value })} /></label>
            <label><span className="label">Unit</span><input className="input" value={address.unit ?? ''} onChange={(e) => setAddress({ ...address, unit: e.target.value })} /></label>
            <label><span className="label">City</span><input className="input" value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} /></label>
            <label><span className="label">Postal / zip code</span><input className="input" value={address.postalCode} onChange={(e) => setAddress({ ...address, postalCode: e.target.value.toUpperCase() })} /></label>
          </div>
        </Section>

        <Section title="Service">
          <div className="grid gap-2 sm:grid-cols-3">
            {config.services.map((s) => (
              <button type="button" key={s.id} onClick={() => setSel((x) => ({ ...x, serviceId: s.id, frequencyId: s.frequencies.includes(x.frequencyId) ? x.frequencyId : s.frequencies[0] }))}
                className={`rounded-lg border px-3 py-2.5 text-left ${sel.serviceId === s.id ? 'border-brand-600 bg-brand-50' : 'border-line hover:border-brand-500'}`}>
                <div className="font-medium">{s.name}</div><div className="text-[12.5px] text-muted">from {money(config, Math.round(s.minimum * 100))}</div>
              </button>
            ))}
          </div>
          <div className="mt-4">
            <span className="label">Frequency</span>
            <div className="flex flex-wrap gap-2">
              {config.frequencies.filter((f) => service?.frequencies.includes(f.id)).map((f) => (
                <button type="button" key={f.id} onClick={() => set('frequencyId', f.id)} className={`rounded-lg border px-3 py-1.5 ${sel.frequencyId === f.id ? 'border-brand-600 bg-brand-50 font-medium' : 'border-line'}`}>
                  {f.label}{f.discountBps > 0 && <span className="ml-1 text-[12px] text-brand-700">{f.discountBps / 100}% off</span>}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <label><span className="label">Bedrooms</span><select className="input" value={sel.bedrooms} onChange={(e) => set('bedrooms', Number(e.target.value))}>
              {Array.from({ length: config.home.bedrooms.max - config.home.bedrooms.min + 1 }, (_, i) => config.home.bedrooms.min + i).map((n) => <option key={n} value={n}>{n === 0 ? (config.home.bedrooms.zeroLabel ?? '0') : n}</option>)}</select></label>
            <label><span className="label">Bathrooms</span><select className="input" value={sel.bathrooms} onChange={(e) => set('bathrooms', Number(e.target.value))}>{baths.map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
            <label><span className="label">Size</span><select className="input" value={sel.sqftBandId} onChange={(e) => set('sqftBandId', e.target.value)}>{config.home.sqftBands.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></label>
            <label><span className="label">Home type</span><select className="input" value={sel.homeTypeId} onChange={(e) => set('homeTypeId', e.target.value)}>{config.home.homeTypes.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></label>
          </div>
          {config.extras.length > 0 && (
            <div className="mt-4">
              <span className="label">Extras</span>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {config.extras.map((x) => {
                  const qty = extraQty(x.id);
                  return (
                    <div key={x.id} className={`flex items-center justify-between rounded-lg border px-3 py-2 ${qty ? 'border-brand-600 bg-brand-50' : 'border-line'}`}>
                      <button type="button" className="flex-1 text-left" onClick={() => setExtra(x.id, qty ? 0 : 1)}>{x.label}<div className="text-[12px] text-muted">{money(config, Math.round(x.price * 100))}{x.unit ? ` / ${x.unit}` : ''}</div></button>
                      {(x.maxQty ?? 1) > 1 && qty > 0 && (
                        <span className="flex items-center gap-1"><button type="button" className="btn-ghost btn-sm" onClick={() => setExtra(x.id, qty - 1)}>-</button><span className="w-5 text-center">{qty}</span><button type="button" className="btn-ghost btn-sm" onClick={() => setExtra(x.id, Math.min(x.maxQty ?? 1, qty + 1))}>+</button></span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {config.modifiers.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-4">
              {config.modifiers.map((md) => (
                <label key={md.id} className="flex items-center gap-2"><input type="checkbox" checked={sel.modifiers.includes(md.id)} onChange={(e) => set('modifiers', e.target.checked ? [...sel.modifiers, md.id] : sel.modifiers.filter((x) => x !== md.id))} />{md.label}</label>
              ))}
            </div>
          )}
          <button type="button" className="mt-4 text-[13px] text-brand-700 underline" onClick={() => setShowAdj(!showAdj)}>{showAdj ? 'Hide' : 'Adjust price or time'}</button>
          {showAdj && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label><span className="label">Price adjustment (+ or -)</span><input className="input" type="number" step="0.01" value={adj.price} onChange={(e) => setAdj({ ...adj, price: Number(e.target.value) })} /></label>
              <label><span className="label">Extra minutes (+ or -)</span><input className="input" type="number" step="15" value={adj.time} onChange={(e) => setAdj({ ...adj, time: Number(e.target.value) })} /></label>
              <label><span className="label">Reason</span><input className="input" value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} /></label>
            </div>
          )}
        </Section>

        <Section title="Date and provider">
          <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <button type="button" className="btn-ghost btn-sm" onClick={() => shiftMonth(-1)}>&lsaquo;</button>
                <span className="font-semibold">{new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</span>
                <button type="button" className="btn-ghost btn-sm" onClick={() => shiftMonth(1)}>&rsaquo;</button>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-[12px]">
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <div key={i} className="py-1 text-muted">{d}</div>)}
                {Array.from({ length: firstDow }, (_, i) => <div key={'e' + i} />)}
                {slots.map((d) => {
                  const past = d.date < today;
                  const open = d.windows.some((w) => w.spotsLeft > 0) && d.reason !== 'closed' && d.reason !== 'blocked';
                  return (
                    <button type="button" key={d.date} disabled={past} onClick={() => { setDate(d.date); setWindowId(''); }}
                      className={`rounded-md py-1.5 ${d.date === date ? 'bg-brand-600 font-semibold text-white' : past ? 'text-zinc-300' : open ? 'hover:bg-brand-50' : 'text-zinc-400 line-through'}`}>
                      {Number(d.date.slice(8))}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[12px] text-muted">Crossed-out days are closed or full. As admin you can still book them.</p>
            </div>
            <div>
              <span className="label">Arrival time {date && <span className="font-normal">for {date}</span>}</span>
              <div className="grid gap-2 sm:grid-cols-2">
                {config.schedule.windows.map((w) => {
                  const ws = day?.windows.find((x) => x.id === w.id);
                  return (
                    <button type="button" key={w.id} disabled={!date} onClick={() => setWindowId(w.id)}
                      className={`rounded-lg border px-3 py-2 text-left disabled:opacity-40 ${windowId === w.id ? 'border-brand-600 bg-brand-50' : 'border-line'}`}>
                      <div className="font-medium">{t12(w.start)} to {t12(w.end)}</div>
                      <div className={`text-[12px] ${ws && ws.spotsLeft <= 0 ? 'text-pink-700' : 'text-muted'}`}>{ws ? (ws.spotsLeft > 0 ? `${ws.spotsLeft} spot${ws.spotsLeft > 1 ? 's' : ''} left` : 'Full (admin override)') : ''}</div>
                    </button>
                  );
                })}
              </div>
              <span className="label mt-4">Provider</span>
              <select className="input" value={String(provider)} onChange={(e) => { const v = e.target.value; setProvider(v === 'auto' || v === 'none' || v === 'waitlist' ? v : Number(v)); }}>
                <option value="none">Leave unassigned</option>
                {!editing && <option value="auto">Pick the best available automatically</option>}
                <option value="waitlist">Waiting list (unassigned, customer told we will confirm)</option>
                {providers.map((p) => <option key={p.id} value={p.id}>{p.name}{p.blocker ? ` (${p.blocker})` : ` (free, ${p.jobsThatDay} job${p.jobsThatDay === 1 ? '' : 's'} that day)`}</option>)}
              </select>
              {!date && <p className="mt-1 text-[12px] text-muted">Pick a date and time to see who is free.</p>}
            </div>
          </div>
        </Section>

        <Section title="Access and notes">
          <div className="flex flex-wrap gap-4">
            {[['home', 'Someone will be home'], ['key', 'I will hide a key'], ['code', 'Door or lockbox code'], ['concierge', 'Concierge or building staff']].map(([v, l]) => (
              <label key={v} className="flex items-center gap-2"><input type="radio" name="access" checked={notes.access === v} onChange={() => setNotes({ ...notes, access: v })} />{l}</label>
            ))}
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <label><span className="label">Customer note (seen by provider)</span><textarea className="input min-h-20" value={notes.customerNote} onChange={(e) => setNotes({ ...notes, customerNote: e.target.value })} /></label>
            <label><span className="label">Note for provider</span><textarea className="input min-h-20" value={notes.providerNote} onChange={(e) => setNotes({ ...notes, providerNote: e.target.value })} /></label>
            <label><span className="label">Private booking note (office only)</span><textarea className="input min-h-20" value={notes.privateNote} onChange={(e) => setNotes({ ...notes, privateNote: e.target.value })} /></label>
          </div>
        </Section>
      </div>

      <aside id="booking-summary" className="scroll-mt-20 space-y-4 xl:sticky xl:top-20 xl:h-fit">
        <section className="card p-5">
          <h2 className="mb-3 text-[16px] font-semibold">Summary</h2>
          {q.quote ? (
            <div className="space-y-1.5 text-[14px]">
              {q.quote.lines.map((l, i) => <div key={i} className="flex justify-between gap-3"><span className="text-muted">{l.label}</span><span>{money(config, l.cents)}</span></div>)}
              {adj.price !== 0 && <div className="flex justify-between"><span className="text-muted">Adjustment</span><span>{money(config, Math.round(adj.price * 100))}</span></div>}
              <div className="flex justify-between border-t border-line pt-2 text-[16px] font-semibold"><span>Total</span><span>{money(config, q.quote.totalCents + Math.round(adj.price * 100))}</span></div>
              {q.quote.recurring && <div className="text-[13px] text-muted">Then {money(config, q.quote.recurring.totalCents + Math.round(adj.price * 100))} per visit</div>}
              <div className="text-[13px] text-muted">Length about {hm(q.quote.minutes + adj.time)}</div>
            </div>
          ) : <p className="text-muted">{q.error}</p>}
        </section>
        <section className="card space-y-3 p-5">
          <span className="label">Payment</span>
          <div className="flex gap-4">
            {acceptCard && <label className="flex items-center gap-2"><input type="radio" checked={payment === 'card'} onChange={() => setPayment('card')} />Card</label>}
            {acceptCash && <label className="flex items-center gap-2"><input type="radio" checked={payment === 'cash'} onChange={() => setPayment('cash')} />{cashLabel}</label>}
          </div>
          <div className="space-y-1.5 border-t border-line pt-3 text-[13.5px]">
            {([['noCustomerEmails', "Don't email the customer"], ['noProviderEmails', "Don't email the provider"], ['noCancellationFee', 'No cancellation fee'], ['alertBeforeCharge', 'Alert me before charging']] as const).map(([k, l]) => (
              <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={!!flags[k]} onChange={(e) => setFlags({ ...flags, [k]: e.target.checked })} />{l}</label>
            ))}
          </div>
          {editing && init.isRecurring && (
            <div className="border-t border-line pt-3"><span className="label">Apply changes to</span>
              <select className="input" value={scope} onChange={(e) => setScope(e.target.value as 'this' | 'future')}><option value="this">This visit only</option><option value="future">This and all future visits</option></select></div>
          )}
          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800">{error}</div>}
          <button type="button" className="btn-primary w-full" disabled={pending} onClick={() => submit('booking')}>{pending ? 'Saving...' : editing && !init.isDraft ? 'Save changes' : 'Save booking'}</button>
          {(!editing || init.isDraft) && <button type="button" className="btn-ghost w-full" disabled={pending} onClick={() => submit('draft')}>Save as draft</button>}
        </section>
      </aside>
      {/* Phones and tablets: the total stays in view at the bottom while you fill in the form. */}
      <div className="h-16 xl:hidden" />
      <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 border-t border-line bg-white/95 px-4 py-2.5 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur lg:bottom-0 lg:left-60 xl:hidden">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div className="leading-tight">{q.quote ? <><div className="text-[12px] text-muted">Total{q.quote.recurring ? ', first visit' : ''}</div><div className="text-[18px] font-semibold">{money(config, q.quote.totalCents + Math.round(adj.price * 100))}</div></> : <div className="text-[13px] text-muted">{q.error}</div>}</div>
          <button type="button" className="btn-primary" onClick={() => document.getElementById('booking-summary')?.scrollIntoView({ behavior: 'smooth' })}>Review and save</button>
        </div>
      </div>
    </div>
  );
}
