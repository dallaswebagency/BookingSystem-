import type { BookingAdapter, BookingResult, CodeResult, Customer, Growth, PaymentStep, PhotoQuoteResult } from './api.ts';
import { ApiError } from './api.ts';
import type { CompanyConfig, Quote, Selection } from './engine/types.ts';
import { QuoteError } from './engine/types.ts';
import { findArea, formatMinutes, normalizePostal, quote } from './engine/pricing.ts';
import type { DaySlots, LocalNow } from './engine/availability.ts';
import { css } from './styles.ts';
import { icon, icons } from './icons.ts';

const STEPS = ['Your home', 'Extras and frequency', 'Date and time', 'Your details', 'Review and book'];
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const pad = (n: number) => String(n).padStart(2, '0');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface State {
  step: number;
  sel: Selection;
  postal: { value: string; status: 'idle' | 'ok' | 'bad' | 'invalid'; area?: string };
  month: string; avail: { month: string; now: LocalNow; days: DaySlots[] } | null; availLoading: boolean; availError?: string;
  date?: string; windowId?: string;
  customer: Omit<Customer, 'postalCode'>; answers: Record<string, string>; marketing: boolean; terms: boolean; website: string;
  errors: Record<string, string>; notice?: string;
  submitting: boolean; result?: BookingResult; payment?: PaymentStep; sumOpen: boolean;
  lastRecurringFreq: string;
  waitlist: boolean; code: string; codeResult?: CodeResult; codeError?: string; codeBusy: boolean; referral?: string;
  photo: { open: boolean; shots: string[]; busy: boolean; error?: string; result?: PhotoQuoteResult; name: string; contact: string; reading: number };
}

export interface WidgetOptions { adapter: BookingAdapter; host: HTMLElement }

export class BookingWidget {
  private root: ShadowRoot;
  private host: HTMLElement;
  private adapter: BookingAdapter;
  private config!: CompanyConfig;
  private s!: State;
  private stripeEl: any;
  private stripe: any;
  private idemKey = (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);
  private growth: Growth = {};
  private leadTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(opts: WidgetOptions) {
    this.host = opts.host;
    this.adapter = opts.adapter;
    this.root = this.host.shadowRoot ?? this.host.attachShadow({ mode: 'open' });
    this.root.innerHTML = `<style>${css}</style><div class="cb"><p class="loading" style="padding:28px">Loading booking form...</p></div>`;
    this.root.addEventListener('click', (e) => this.onClick(e));
    this.root.addEventListener('input', (e) => this.onInput(e));
    this.root.addEventListener('change', (e) => this.onChange(e));
    this.root.addEventListener('keydown', (e) => this.onKey(e as KeyboardEvent));
  }

  async start() {
    try {
      this.config = await this.adapter.getConfig();
    } catch (e) {
      this.shell(`<div class="main"><p class="notice">The booking form could not load. ${esc((e as Error).message)}</p></div>`);
      return;
    }
    const c = this.config;
    this.growth = ((c as unknown as { growth?: Growth }).growth) ?? {};
    const popular = c.frequencies.find((f) => f.popular)?.id ?? c.frequencies[0].id;
    const svc = c.services[0];
    const now = new Date();
    this.s = {
      step: 0,
      sel: {
        postalCode: '', serviceId: svc.id, bedrooms: Math.min(2, c.home.bedrooms.max), bathrooms: c.home.bathrooms.min,
        sqftBandId: c.home.sqftBands[0].id, homeTypeId: c.home.homeTypes[0].id,
        frequencyId: svc.frequencies.includes(popular) ? popular : svc.frequencies[0], extras: [], modifiers: [],
      },
      postal: { value: '', status: 'idle' },
      month: `${now.getFullYear()}-${pad(now.getMonth() + 1)}`, avail: null, availLoading: false,
      customer: { firstName: '', lastName: '', email: '', phone: '', address: '', unit: '', city: '', access: 'home', notes: '' }, answers: {},
      marketing: false, terms: false, website: '', errors: {}, submitting: false, sumOpen: false, lastRecurringFreq: popular,
      waitlist: false, code: '', codeBusy: false,
      photo: { open: false, shots: [], busy: false, name: '', contact: '', reading: 0 },
    };
    try {
      const q = new URLSearchParams(location.search);
      const ref = q.get('ref') ?? q.get('referral');
      if (ref && this.growth.referralsEnabled) this.s.referral = ref.trim().toUpperCase();
      const code = q.get('coupon') ?? q.get('code');
      if (code) this.s.code = code.trim().toUpperCase();
    } catch { /* no location */ }
    this.restoreDraft();
    this.render();
    this.emit('view', { company: c.id });
  }

  // ---------- pricing ----------
  private currentQuote(): { q: Quote | null; preview: boolean } {
    const c = this.config;
    try {
      if (this.s.postal.status === 'ok') return { q: quote(c, { ...this.s.sel, postalCode: this.s.postal.value }), preview: false };
      // Before a postal code is known, price the home without tax so the total is never blank.
      const preview = { ...c, serviceAreas: [{ prefix: '', label: '', taxRateBps: 0 }] };
      return { q: quote(preview, { ...this.s.sel, postalCode: 'A1A1A1' }), preview: true };
    } catch {
      return { q: null, preview: true };
    }
  }
  private money(cents: number, whole = false) {
    const c = this.config.company;
    const opts: Intl.NumberFormatOptions = { style: 'currency', currency: c.currency };
    if (whole && cents % 100 === 0) opts.minimumFractionDigits = opts.maximumFractionDigits = 0;
    return new Intl.NumberFormat(c.locale, opts).format(cents / 100);
  }

  // ---------- rendering ----------
  private shell(inner: string) {
    const brand = this.config?.company.brandColor ?? '#0f766e';
    const container = this.root.querySelector('.cb') as HTMLElement;
    const focus = this.root.activeElement as HTMLInputElement | null;
    const fid = focus?.id;
    const caret = focus && 'selectionStart' in focus ? focus.selectionStart : null;
    container.style.setProperty('--brand', brand);
    container.style.setProperty('--brand-ink', inkFor(brand));
    container.innerHTML = inner;
    if (fid) {
      const el = this.root.getElementById(fid) as HTMLInputElement | null;
      if (el) { el.focus({ preventScroll: true }); if (caret != null && 'setSelectionRange' in el) try { el.setSelectionRange(caret, caret); } catch { /* not a text input */ } }
    }
  }

  private render() {
    const s = this.s;
    if (s.result && s.result.status === 'confirmed') return this.shell(this.vDone());
    const demo = this.adapter.demo ? '<div class="demo">Demo mode: nothing is saved and no card is charged.</div>' : '';
    const prog = `<nav class="rail" aria-label="Booking steps"><ol>${STEPS.map((name, i) => {
        const st = i < s.step ? 'r-done' : i === s.step ? 'r-now' : 'r-next';
        const dot = `<span class="dot">${i < s.step ? icons.check : i + 1}</span><span class="nm">${esc(name)}</span>`;
        return `<li class="${st}" ${i === s.step ? 'aria-current="step"' : ''}>${i < s.step ? `<button data-act="goto" data-id="${i}" aria-label="Back to ${esc(name)}">${dot}</button>` : `<span class="st">${dot}</span>`}</li>`;
      }).join('')}</ol><p class="railm"><b>Step ${s.step + 1} of ${STEPS.length}</b> ${esc(STEPS[s.step])}</p></nav>`;
    const views = [() => this.vHome(), () => this.vExtras(), () => this.vWhen(), () => this.vDetails(), () => this.vReview()];
    const { q, preview } = this.currentQuote();
    const canNext = this.canContinue();
    const nextLabel = s.step === 4 ? (s.submitting ? 'Booking...' : 'Book my clean') : 'Continue';
    const nav = `<div class="nav">
        ${s.step > 0 ? `<button class="btn back" data-act="back">${icons.chevL}Back</button>` : '<span></span>'}
        ${s.step < 4 ? `<button class="btn next" data-act="next" ${canNext ? '' : 'disabled'}>Continue ${icons.arrowR}</button>`
          : `<button class="btn next" data-act="book" ${this.canBook() && !s.submitting ? '' : 'disabled'}>${nextLabel} ${icons.arrowR}</button>`}
      </div>`;
    const bar = `<div class="bar">
        <div class="t" aria-live="polite"><small>${preview ? 'From, before tax' : 'Total'} <button class="link" data-act="toggle-sum">${s.sumOpen ? 'Hide' : 'Details'}</button></small>
        <strong>${q ? this.money(this.finalTotal(q.totalCents, preview)) : '...'}</strong></div>
        <button class="btn" data-act="${s.step === 4 ? 'book' : 'next'}" ${(s.step === 4 ? this.canBook() : canNext) && !s.submitting ? '' : 'disabled'}>${nextLabel}</button>
      </div>`;
    this.shell(`${demo}${prog}<div class="body"><div class="main">${s.notice ? `<p class="notice">${esc(s.notice)}</p>` : ''}${views[s.step]()}${nav}</div>
      ${this.vSummary(q, preview)}</div>${bar}`);
    this.mountStripe();
  }

  private vSummary(q: Quote | null, preview: boolean) {
    const s = this.s;
    const svc = this.config.services.find((x) => x.id === s.sel.serviceId)!;
    const freq = this.config.frequencies.find((f) => f.id === s.sel.frequencyId)!;
    const win = this.config.schedule.windows.find((w) => w.id === s.windowId);
    const meta = [
      s.postal.status === 'ok' ? `<div>${icons.pin}${esc(s.postal.area)} ${esc(normalizePostal(s.postal.value).replace(/^(.{3})(.{3})$/, '$1 $2'))}</div>` : '',
      s.date && win ? `<div>${icons.clock}${esc(fmtDate(s.date))}, arrive ${esc(fmtRange(win.start, win.end))}</div>` : '',
      q ? `<div>${icons.sparkle.replace('width="28" height="28"', 'width="18" height="18"')}About ${formatMinutes(q.minutes)} of cleaning</div>` : '',
    ].join('');
    const extra = q && !preview ? this.extraDiscounts(q.totalCents) : [];
    const lines = (q ? q.lines.filter((l) => !(preview && l.kind === 'tax'))
      .map((l) => `<div class="ln ${l.kind === 'discount' ? 'disc' : ''}"><span>${esc(l.label)}</span><span>${this.money(l.cents)}</span></div>`).join('') : '')
      + extra.map((x) => `<div class="ln ${x.cents > 0 ? 'disc' : ''}"><span>${esc(x.label)}</span><span>${x.cents > 0 ? '-' : '+'}${this.money(Math.abs(x.cents))}</span></div>`).join('');
    const recLoc = q?.recurring && !preview ? (this.locationAdjust(q.recurring.totalCents)?.cents ?? 0) : 0;
    const rec = q?.recurring ? `<div class="rec">Then <b>${this.money(q.recurring.totalCents + recLoc)}</b> ${esc(freq.label.toLowerCase())}${preview ? ', before tax' : ''}</div>` : '';
    const pol = this.config.policies?.cancellation, payNote = this.config.payment?.note;
    const trust = (pol || payNote) ? `<ul class="trust">${payNote ? `<li>${icons.lock}<span>${esc(payNote)}</span></li>` : ''}${pol ? `<li>${icons.shield}<span>${esc(pol)}</span></li>` : ''}</ul>` : '';
    return `<aside class="sum ${s.sumOpen ? 'open' : ''}" aria-label="Price summary"><div class="sumcard">
      <div class="sumtop"><small>${preview ? 'From, before tax' : 'Your first visit'}</small><strong>${q ? this.money(this.finalTotal(q.totalCents, preview)) : '...'}</strong>${rec}</div>
      <div class="sumbody"><h4>${esc(svc.name)}${freq.id !== 'once' ? `<span>${esc(freq.label)}</span>` : ''}</h4>
      <div class="meta">${meta}</div><div class="lines">${lines}</div>
      ${s.referral ? `<div class="rec">Friend's referral code ${esc(s.referral)}${this.growth.refereeDiscountCents ? `: ${this.money(this.growth.refereeDiscountCents, true)} off your first clean` : ''}.</div>` : ''}
      ${s.codeResult?.kind === 'gift' ? `<div class="rec">Gift card ${esc(s.codeResult.code)} (${this.money(s.codeResult.balanceCents ?? 0)}) is used when you're charged.</div>` : ''}
      ${preview ? '<div class="rec">Enter your postal code to see the exact price with tax.</div>' : ''}
      </div>${trust}</div>
    </aside>`;
  }

  private vHome() {
    const s = this.s, c = this.config, h = c.home;
    const p = s.postal;
    const status = p.status === 'ok' ? `<p class="ok-t">${icons.check} Great, we clean in ${esc(p.area)}.</p>`
      : p.status === 'bad' ? `<p class="err-t">Sorry, we don't clean in that area yet.${c.company.phone ? ` Call us at ${esc(c.company.phone)} and we'll see what we can do.` : ''}</p>`
      : p.status === 'invalid' ? '<p class="err-t">Please enter a full postal or zip code, like T2P 1J9.</p>' : '';
    const services = c.services.map((x) => {
      const from = quote({ ...c, serviceAreas: [{ prefix: '', label: '', taxRateBps: 0 }] }, { ...s.sel, serviceId: x.id, postalCode: 'A1A1A1', bedrooms: h.bedrooms.min, bathrooms: h.bathrooms.min, sqftBandId: h.sqftBands[0].id, homeTypeId: h.homeTypes[0].id, frequencyId: 'once', extras: [], modifiers: [] });
      return `<button class="card" data-act="svc" data-id="${esc(x.id)}" aria-pressed="${s.sel.serviceId === x.id}">
        <span class="radio" aria-hidden="true"></span><b>${esc(x.name)}</b><small>${esc(x.description ?? '')}</small><span class="price">from <em>${this.money(from.totalCents, true)}</em></span></button>`;
    }).join('');
    const beds = s.sel.bedrooms === 0 && h.bedrooms.zeroLabel ? h.bedrooms.zeroLabel : String(s.sel.bedrooms);
    return `<h2>Get an instant price</h2><p class="lede">Tell us about your home. Your price updates as you go.</p>
      <label class="f" for="cb-postal">Postal or zip code</label>
      <div class="postal"><input class="inp ${p.status === 'bad' || p.status === 'invalid' ? 'err' : ''}" id="cb-postal" data-field="postal" autocomplete="postal-code" inputmode="text" placeholder="T2P 1J9" value="${esc(p.value)}" maxlength="10">
      <button class="btn ghost" data-act="postal-check">Check</button></div>${status}
      <h3>What kind of clean?</h3><div class="cards three svc">${services}</div>
      ${this.vPhoto()}
      <h3>About your home</h3>
      <div class="seg" role="group" aria-label="Home type">${h.homeTypes.map((t) => `<button class="card segb" data-act="home" data-id="${esc(t.id)}" aria-pressed="${s.sel.homeTypeId === t.id}"><b>${esc(t.label)}</b></button>`).join('')}</div>
      <div class="row two" style="margin-top:14px">
        <div class="counter"><div class="lab">Bedrooms<small>Count offices and dens too</small></div><div class="ctl">
          <button class="round" data-act="bed" data-d="-1" aria-label="Fewer bedrooms" ${s.sel.bedrooms <= h.bedrooms.min ? 'disabled' : ''}>&minus;</button>
          <output aria-live="polite">${esc(beds)}</output>
          <button class="round" data-act="bed" data-d="1" aria-label="More bedrooms" ${s.sel.bedrooms >= h.bedrooms.max ? 'disabled' : ''}>+</button></div></div>
        <div class="counter"><div class="lab">Bathrooms<small>A half bath has no shower</small></div><div class="ctl">
          <button class="round" data-act="bath" data-d="-1" aria-label="Fewer bathrooms" ${s.sel.bathrooms <= h.bathrooms.min ? 'disabled' : ''}>&minus;</button>
          <output aria-live="polite">${s.sel.bathrooms}</output>
          <button class="round" data-act="bath" data-d="1" aria-label="More bathrooms" ${s.sel.bathrooms >= h.bathrooms.max ? 'disabled' : ''}>+</button></div></div>
      </div>
      <div style="margin-top:14px;max-width:420px"><label class="f" for="cb-sqft">Size of your home</label>
        <select class="inp" id="cb-sqft" data-field="sqft">${h.sqftBands.map((b) => `<option value="${esc(b.id)}" ${b.id === s.sel.sqftBandId ? 'selected' : ''}>${esc(b.label)}</option>`).join('')}</select></div>`;
  }

  private vPhoto() {
    const mode = this.growth.photoQuote;
    if (!mode || mode === 'off' || !this.adapter.photoQuote) return '';
    const ph = this.s.photo, max = this.growth.photoMax ?? 6;
    if (!ph.open && !ph.result) return `<button class="photo-cta" data-act="photo-open">${icons.sparkle.replace('width="28" height="28"', 'width="20" height="20"')}<span><b>Not sure? Get a price from photos</b><small>${mode === 'ai' ? 'Snap a few rooms and we fill in your home details for you.' : 'Send a few photos and we will reply with your exact price.'}</small></span></button>`;
    if (ph.result) {
      const r = ph.result;
      if (r.mode === 'office') return `<div class="photo-box"><p class="ok-t">${icons.check} Photos sent. We will email or text you a quote shortly.</p><p class="hint" style="margin:6px 0 0">You can keep going and book now too; the cleaner will see your photos.</p></div>`;
      return `<div class="photo-box"><p class="ok-t">${icons.check} Estimate from your photos${r.quoteCents ? `: about ${this.money(r.quoteCents)}` : ''}</p>
        ${r.notes ? `<p style="margin:6px 0 0">${esc(r.notes)}</p>` : ''}
        <p class="hint" style="margin:6px 0 0">We filled in your home details below. Check them and change anything we got wrong.${r.confidence === 'low' ? ' The photos did not show everything, so please double-check the room count.' : ''}</p>
        <button class="link" data-act="photo-reset" style="margin-top:6px">Use different photos</button></div>`;
    }
    const thumbs = ph.shots.map((src, i) => `<span class="thumb"><img src="${src}" alt="Photo ${i + 1}"><button data-act="photo-del" data-id="${i}" aria-label="Remove photo">&times;</button></span>`).join('');
    const office = mode === 'office';
    return `<div class="photo-box">
      <b>${office ? 'Send us photos for a quote' : 'Get a price from photos'}</b>
      <p class="hint" style="margin:4px 0 10px">Kitchen, bathrooms and the main living area work best. Up to ${max} photos.</p>
      <div class="thumbs">${thumbs}${ph.shots.length < max ? `<label class="thumb add">${ph.reading ? '...' : '+'}<input type="file" accept="image/*" multiple data-field="photos" style="display:none"></label>` : ''}</div>
      ${office ? `<div class="row two" style="margin-top:10px"><div><label class="f" for="cb-ph-name">Your name</label><input class="inp" id="cb-ph-name" data-field="ph-name" value="${esc(ph.name)}"></div>
        <div><label class="f" for="cb-ph-contact">Email or phone</label><input class="inp" id="cb-ph-contact" data-field="ph-contact" value="${esc(ph.contact)}"></div></div>` : ''}
      ${ph.error ? `<p class="err-t">${esc(ph.error)}</p>` : ''}
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn" data-act="photo-send" ${ph.shots.length && !ph.busy && !ph.reading ? '' : 'disabled'}>${ph.busy ? (office ? 'Sending...' : 'Looking at your photos...') : office ? 'Send photos' : 'Get my estimate'}</button>
      <button class="btn ghost" data-act="photo-close">Cancel</button></div></div>`;
  }

  private async sendPhotos() {
    const s = this.s, ph = s.photo, mode = this.growth.photoQuote;
    if (!this.adapter.photoQuote || !ph.shots.length) return;
    const contact = ph.contact.trim();
    if (mode === 'office' && !EMAIL_RE.test(contact) && contact.replace(/\D/g, '').length < 10) { ph.error = 'Add your email or phone so we can send your quote.'; this.render(); return; }
    ph.busy = true; ph.error = undefined; this.render();
    try {
      const r = await this.adapter.photoQuote({ photos: ph.shots, selection: { ...s.sel, postalCode: s.postal.status === 'ok' ? s.postal.value : '' },
        firstName: ph.name || s.customer.firstName || undefined, email: EMAIL_RE.test(contact) ? contact : s.customer.email || undefined, phone: EMAIL_RE.test(contact) ? s.customer.phone || undefined : contact || undefined });
      ph.result = r; ph.open = false;
      if (r.selection) { const keep = s.sel.postalCode; s.sel = { ...r.selection, postalCode: keep }; }
      this.emit('photo_quote', { mode: r.mode, quoteCents: r.quoteCents });
    } catch (e) { ph.error = (e as Error).message; }
    ph.busy = false; this.saveDraft(); this.render();
  }

  private async readPhotos(files: FileList) {
    const ph = this.s.photo, max = this.growth.photoMax ?? 6;
    const list = Array.from(files).filter((f) => f.type.startsWith('image/')).slice(0, max - ph.shots.length);
    ph.reading = list.length; ph.error = undefined; this.render();
    for (const f of list) {
      try { ph.shots.push(await shrink(f)); } catch { ph.error = 'One photo could not be read. Try a JPG or PNG.'; }
      ph.reading--; this.render();
    }
  }

  private vExtras() {
    const s = this.s, c = this.config;
    const svc = c.services.find((x) => x.id === s.sel.serviceId)!;
    const oneTimeOnly = svc.frequencies.length === 1;
    const freqs = c.frequencies.map((f) => {
      const allowed = svc.frequencies.includes(f.id);
      return `<button class="card" data-act="freq" data-id="${esc(f.id)}" aria-pressed="${s.sel.frequencyId === f.id}" ${allowed ? '' : 'disabled'}>
        ${f.popular && allowed ? '<span class="pop">Most popular</span>' : ''}<b>${esc(f.label)}</b>
        ${f.discountBps ? `<span class="badge">Save ${f.discountBps / 100}%</span>` : '<small>No commitment</small>'}</button>`;
    }).join('');
    const tiles = c.extras.map((x) => {
      const pick = s.sel.extras.find((e) => e.id === x.id);
      const max = x.maxQty ?? 1;
      const qty = pick && max > 1 ? `<span class="qty"><button data-act="xq" data-id="${esc(x.id)}" data-d="-1" aria-label="Fewer">&minus;</button><b>${pick.qty} ${esc(x.unit ?? '')}${pick.qty > 1 && x.unit ? 's' : ''}</b><button data-act="xq" data-id="${esc(x.id)}" data-d="1" aria-label="More" ${pick.qty >= max ? 'disabled' : ''}>+</button></span>` : '';
      return `<div class="tile" aria-pressed="${!!pick}"><button data-act="extra" data-id="${esc(x.id)}" aria-pressed="${!!pick}" style="all:unset;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;width:100%">
        <span class="tick">${icons.check}</span><span class="ic">${icon(x.icon)}</span><span>${esc(x.label)}</span>
        <em>+${this.money(Math.round(x.price * 100), true)}${x.unit ? ` per ${esc(x.unit)}` : ''}</em></button>${qty}</div>`;
    }).join('');
    const mods = c.modifiers.map((m) => `<label class="check"><input type="checkbox" data-field="mod" data-id="${esc(m.id)}" ${s.sel.modifiers.includes(m.id) ? 'checked' : ''}>
      <span><b>${esc(m.label)}</b>${m.hint ? `<small>${esc(m.hint)}</small>` : ''}</span><span class="amt">${m.amount < 0 ? '&minus;' : '+'}${this.money(Math.abs(Math.round(m.amount * 100)), true)}</span></label>`).join('');
    return `<h2>How often, and any extras?</h2><p class="lede">Pick how often you'd like us, then add anything extra.</p>
      <h3 style="margin-top:0">How often</h3>
      ${oneTimeOnly ? `<p class="hint">${esc(svc.name)} is a one-time service. Switch to a standard clean for recurring visits.</p>` : '<p class="hint">Recurring visits get the discount on every clean. Skip or cancel any time.</p>'}
      <div class="cards two" style="padding-top:6px">${freqs}</div>
      <h3>Extras</h3><p class="hint">Extras are added to your first visit. Laundry and dishes repeat on every visit.</p>
      <div class="tiles">${tiles}</div>
      <h3>Anything else we should know?</h3>${mods}`;
  }

  private vWhen() {
    const s = this.s;
    if (!s.avail || s.avail.month !== s.month) {
      if (!s.availLoading) this.loadMonth(s.month);
      return `<h2>Pick a day and arrival time</h2><p class="loading">Loading open times...</p>${s.availError ? `<p class="notice">${esc(s.availError)}</p>` : ''}`;
    }
    const { days, now } = s.avail;
    const [y, m] = s.month.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const nowMonth = now.date.slice(0, 7);
    const monthName = new Intl.DateTimeFormat(this.config.company.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
    const maxMonth = addDays(now.date, this.config.schedule.maxDaysAhead).slice(0, 7);
    const cells = Array.from({ length: first }, () => '<span></span>').join('') + days.map((d) => {
      const n = Number(d.date.slice(8));
      const wl = !d.available && d.reason === 'full' && this.growth.waitlist;
      const off = this.dailyPct(d.date);
      return `<button class="day ${d.available ? 'av' : ''} ${wl ? 'wl' : ''} ${d.date === now.date ? 'today' : ''}" data-act="day" data-id="${d.date}" ${d.available || wl ? '' : 'disabled'} aria-pressed="${s.date === d.date}" aria-label="${esc(fmtDate(d.date))}${d.available ? '' : wl ? ', full, waiting list' : ', unavailable'}${off && d.available ? `, ${off}% off` : ''}">${n}${off && d.available ? `<i class="off">-${off}%</i>` : ''}</button>`;
    }).join('');
    const day = days.find((d) => d.date === s.date);
    const wins = day ? `<h3>Arrival time on ${esc(fmtDate(day.date))}</h3><p class="hint">Your cleaner arrives within this window.</p><div class="wins">${day.windows.map((w) => `
      <button class="card win" data-act="win" data-id="${esc(w.id)}" data-wl="${!w.available && !w.spotsLeft && this.growth.waitlist ? 1 : ''}" aria-pressed="${s.windowId === w.id}" ${w.available || (!w.spotsLeft && this.growth.waitlist) ? '' : 'disabled'}>
      <b>${icons.clock}${esc(fmtRange(w.start, w.end))}</b><small class="${w.available && w.spotsLeft === 1 ? 'last' : ''}">${w.available ? (w.spotsLeft === 1 ? 'Last spot' : 'Available') : w.spotsLeft ? 'Too soon to book' : this.growth.waitlist ? 'Full: join waiting list' : 'Fully booked'}</small></button>`).join('')}</div>
      ${s.waitlist ? '<p class="notice">This time is full. You are joining the waiting list: we confirm as soon as a spot opens, and you are not charged unless we come.</p>' : ''}`
      : '<p class="hint" style="margin-top:14px">Tap a highlighted day to see arrival times.</p>';
    return `<h2>Pick a day and arrival time</h2><p class="lede">Highlighted days have open times. Tap one to see arrival windows.</p>
      <div class="cal"><div class="cal-h"><button data-act="month" data-d="-1" aria-label="Previous month" ${s.month <= nowMonth ? 'disabled' : ''}>${icons.chevL}</button>
      <b>${esc(monthName)}</b><button data-act="month" data-d="1" aria-label="Next month" ${s.month >= maxMonth ? 'disabled' : ''}>${icons.chevR}</button></div>
      <div class="grid7">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<span class="dow">${d}</span>`).join('')}${cells}</div></div>${wins}`;
  }

  private vDetails() {
    const s = this.s, cu = s.customer, e = s.errors;
    const f = (id: keyof State['customer'], label: string, attrs = '', full = false) => `<div ${full ? 'style="grid-column:1/-1"' : ''}>
      <label class="f" for="cb-${id}">${label}</label>
      <input class="inp ${e[id] ? 'err' : ''}" id="cb-${id}" data-field="cu" data-id="${id}" value="${esc(cu[id])}" ${attrs}>
      ${e[id] ? `<p class="err-t">${esc(e[id])}</p>` : ''}</div>`;
    const fm = this.mode, opt = (k: 'lastName' | 'phone' | 'unit', label: string) => fm(k) === 'optional' ? `${label} (optional)` : label;
    return `<h2>Where should we come?</h2><p class="lede">We use these only to confirm and look after your booking.</p>
      <div class="row two">
        ${f('firstName', 'First name', 'autocomplete="given-name"', fm('lastName') === 'hidden')}${fm('lastName') !== 'hidden' ? f('lastName', opt('lastName', 'Last name'), 'autocomplete="family-name"') : ''}
        ${f('email', 'Email', 'type="email" autocomplete="email" inputmode="email"', fm('phone') === 'hidden')}${fm('phone') !== 'hidden' ? f('phone', opt('phone', 'Mobile phone'), 'type="tel" autocomplete="tel" inputmode="tel"') : ''}
        ${f('address', 'Street address', 'autocomplete="address-line1"', true)}
        ${fm('unit') !== 'hidden' ? f('unit', opt('unit', 'Unit or suite'), 'autocomplete="address-line2"') : ''}${f('city', 'City', 'autocomplete="address-level2"', fm('unit') === 'hidden')}
      </div>
      <p class="hint" style="margin-top:10px">Postal code ${esc(normalizePostal(s.postal.value).replace(/^(.{3})(.{3})$/, '$1 $2'))}. <button class="link" data-act="goto" data-id="0">Change</button></p>
      ${fm('access') !== 'hidden' ? `<h3>How do we get in?</h3>
      <select class="inp" id="cb-access" data-field="cu" data-id="access" style="max-width:420px">
        ${[['home', "Someone will be home"], ['key', 'I will leave a key'], ['code', 'Door or lockbox code'], ['concierge', 'Concierge or building manager']].map(([v, l]) => `<option value="${v}" ${cu.access === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select>` : ''}
      ${this.vQuestions()}
      ${fm('notes') !== 'hidden' ? `<div style="margin-top:12px"><label class="f" for="cb-notes">${esc(this.config.form?.notesLabel || 'Notes for your cleaner')}${fm('notes') === 'optional' ? ' (optional)' : ''}</label>
      <textarea class="inp ${e.notes ? 'err' : ''}" id="cb-notes" data-field="cu" data-id="notes" placeholder="Parking, pets, rooms to skip, where the key is">${esc(cu.notes)}</textarea>${e.notes ? `<p class="err-t">${esc(e.notes)}</p>` : ''}</div>` : ''}
      <div class="hp" aria-hidden="true"><label>Website<input tabindex="-1" autocomplete="off" data-field="hp" value="${esc(s.website)}"></label></div>`;
  }

  /** Field visibility from Settings > Form fields. First name, email, address and city are always required. */
  private mode = (k: 'lastName' | 'phone' | 'unit' | 'access' | 'notes'): 'required' | 'optional' | 'hidden' => {
    const def = { lastName: 'required', phone: 'required', unit: 'optional', access: 'optional', notes: 'optional' } as const;
    return this.config.form?.[k] ?? def[k];
  };
  private questions() { return (this.config.form?.questions ?? []).filter((q) => q.label?.trim()); }
  private vQuestions() {
    const qs = this.questions();
    if (!qs.length) return '';
    const s = this.s, e = s.errors;
    return `<h3>A few questions</h3><div class="qs">${qs.map((q) => {
      const id = `cb-q-${q.id}`, v = s.answers[q.id] ?? '', err = e[`q:${q.id}`];
      const label = `<label class="f" for="${id}">${esc(q.label)}${q.required ? '' : ' (optional)'}</label>`;
      const help = q.help ? `<p class="hint" style="margin:4px 0 0">${esc(q.help)}</p>` : '';
      const ctl = q.type === 'textarea' ? `<textarea class="inp ${err ? 'err' : ''}" id="${id}" data-field="ans" data-id="${esc(q.id)}">${esc(v)}</textarea>`
        : q.type === 'select' ? `<select class="inp ${err ? 'err' : ''}" id="${id}" data-field="ans" data-id="${esc(q.id)}"><option value="">Choose one</option>${(q.options ?? []).map((o) => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
        : q.type === 'yesno' ? `<div class="seg yn" role="group" aria-label="${esc(q.label)}">${['Yes', 'No'].map((o) => `<button class="card segb" data-act="ans" data-id="${esc(q.id)}" data-v="${o}" aria-pressed="${v === o}"><b>${o}</b></button>`).join('')}</div>`
        : `<input class="inp ${err ? 'err' : ''}" id="${id}" data-field="ans" data-id="${esc(q.id)}" value="${esc(v)}">`;
      return `<div class="q">${q.type === 'yesno' ? `<span class="f">${esc(q.label)}${q.required ? '' : ' (optional)'}</span>` : label}${ctl}${help}${err ? `<p class="err-t">${esc(err)}</p>` : ''}</div>`;
    }).join('')}</div>`;
  }

  private vReview() {
    const s = this.s, c = this.config, cu = s.customer;
    const svc = c.services.find((x) => x.id === s.sel.serviceId)!;
    const freq = c.frequencies.find((f) => f.id === s.sel.frequencyId)!;
    const band = c.home.sqftBands.find((b) => b.id === s.sel.sqftBandId)!;
    const type = c.home.homeTypes.find((t) => t.id === s.sel.homeTypeId)!;
    const win = c.schedule.windows.find((w) => w.id === s.windowId)!;
    const extras = s.sel.extras.map((e) => { const x = c.extras.find((d) => d.id === e.id)!; return e.qty > 1 ? `${x.label} x ${e.qty}` : x.label; });
    const row = (k: string, v: string, step: number) => `<div><dt>${k}</dt><dd>${v}</dd><button class="link" data-act="goto" data-id="${step}" aria-label="Edit ${k}">Edit</button></div>`;
    const pay = this.adapter.demo ? `${icons.lock}<span><b>Demo mode.</b> The live form shows a secure Stripe card field here. ${esc(c.payment.note ?? '')}</span>`
      : s.payment ? `${icons.lock}<div style="flex:1"><b>Add your card</b><div id="cb-stripe" style="margin-top:10px"></div></div>`
      : `${icons.lock}<span>${esc(c.payment.note ?? 'You can pay after your clean.')}</span>`;
    return `<h2>Check and book</h2><p class="lede">Look everything over. You can edit any part before you book.</p>
      <dl class="rev">
        ${row('Service', `${esc(svc.name)}, ${esc(freq.label.toLowerCase())}`, 1)}
        ${row('Home', `${esc(type.label)}, ${s.sel.bedrooms === 0 ? esc(c.home.bedrooms.zeroLabel ?? '0 bed') : `${s.sel.bedrooms} bed`}, ${s.sel.bathrooms} bath, ${esc(band.label)}`, 0)}
        ${row('Extras', extras.length ? esc(extras.join(', ')) : 'None', 1)}
        ${row('When', `${esc(fmtDate(s.date!))}, arrive ${esc(fmtRange(win.start, win.end))}`, 2)}
        ${row('Where', `${esc(cu.address)}${cu.unit ? `, ${esc(cu.unit)}` : ''}, ${esc(cu.city)}`, 3)}
        ${row('Contact', [`${cu.firstName} ${cu.lastName}`.trim(), cu.email, cu.phone].filter(Boolean).map(esc).join(', '), 3)}
        ${this.questions().filter((q) => s.answers[q.id]).map((q) => row(esc(q.label), esc(s.answers[q.id]), 3)).join('')}
      </dl>
      ${this.adapter.checkCode && this.growth.codes !== false ? `<div class="codebox"><label class="f" for="cb-code">Promo code or gift card</label>
        <div class="postal"><input class="inp ${s.codeError ? 'err' : ''}" id="cb-code" data-field="code" value="${esc(s.code)}" placeholder="CODE" autocomplete="off">
        <button class="btn ghost" data-act="code" ${s.codeBusy ? 'disabled' : ''}>${s.codeResult ? 'Change' : 'Apply'}</button></div>
        ${s.codeError ? `<p class="err-t">${esc(s.codeError)}</p>` : s.codeResult ? `<p class="ok-t">${icons.check} ${esc(s.codeResult.label)}</p>` : ''}</div>` : ''}
      <div class="pay">${pay}</div>
      <label class="check"><input type="checkbox" data-field="terms" ${s.terms ? 'checked' : ''}>
        <span><b>I agree to the booking terms</b><small>${esc(c.policies?.cancellation ?? '')}</small></span></label>
      <label class="check"><input type="checkbox" data-field="marketing" ${s.marketing ? 'checked' : ''}>
        <span><b>Send me offers and cleaning tips</b><small>Optional. Unsubscribe any time.</small></span></label>
      ${c.policies?.notIncluded?.length ? `<p class="hint" style="margin-top:12px">Not included: ${esc(c.policies.notIncluded.join(', ').toLowerCase())}.</p>` : ''}`;
  }

  private vDone() {
    const s = this.s, r = s.result!, q = r.quote, c = this.config;
    const win = c.schedule.windows.find((w) => w.id === s.windowId);
    if (s.waitlist) return `<div class="done">${icons.done}<h2>You're on the waiting list</h2>
      <p>${esc(fmtDate(s.date!))}, ${win ? esc(fmtRange(win.start, win.end)) : ''}. We'll confirm by email to ${esc(s.customer.email)} as soon as a spot opens.</p>
      <div class="refbox">Request ${esc(r.reference)}</div></div>`;
    return `<div class="done">${icons.done}<h2>You're booked</h2>
      <p>${esc(fmtDate(s.date!))}, arriving ${win ? esc(fmtRange(win.start, win.end)) : ''}. We sent the details to ${esc(s.customer.email)}.</p>
      <div class="refbox">Booking ${esc(r.reference)}</div>
      <p>First visit total <b style="color:var(--ink)">${this.money(r.totalCents ?? q.totalCents)}</b>${q.recurring ? `, then ${this.money(q.recurring.totalCents)} per visit` : ''}.</p>
      <ol><li>You'll get a reminder 2 days before your clean.</li><li>Your cleaner arrives within the window and texts when on the way.</li>
      <li>${esc(c.payment.mode === 'after_job' ? 'Your card is charged after the clean.' : 'Your receipt arrives by email.')}</li></ol>
      ${this.growth.portalUrl ? `<p style="margin-top:18px"><a class="btn" href="${esc(this.growth.portalUrl)}" target="_top">Manage my booking</a></p><p class="hint">Check your email for a link to set your password. You can reschedule, skip or rate visits there.</p>` : ''}
      ${this.adapter.demo ? '<p style="margin-top:18px"><button class="btn ghost" data-act="restart">Try another booking</button></p>' : ''}</div>`;
  }

  // ---------- validation ----------
  private canContinue(): boolean {
    const s = this.s;
    switch (s.step) {
      case 0: return s.postal.status === 'ok';
      case 1: return true;
      case 2: return !!(s.date && s.windowId);
      case 3: return Object.keys(this.validateCustomer()).length === 0;
      default: return true;
    }
  }
  private canBook() { return this.canContinue() && this.s.terms && !!this.s.date && !!this.s.windowId; }
  private validateCustomer(): Record<string, string> {
    const c = this.s.customer, e: Record<string, string> = {};
    const m = this.mode;
    if (!c.firstName.trim()) e.firstName = 'Please add your first name.';
    if (m('lastName') === 'required' && !c.lastName.trim()) e.lastName = 'Please add your last name.';
    if (!EMAIL_RE.test(c.email.trim())) e.email = 'Please enter a valid email, like name@example.com.';
    const digits = c.phone.replace(/\D/g, '').length;
    if (m('phone') === 'required' ? digits < 10 : m('phone') === 'optional' && digits > 0 && digits < 10) e.phone = 'Please enter a 10-digit phone number.';
    if (c.address.trim().length < 4) e.address = 'Please add your street address.';
    if (!c.city.trim()) e.city = 'Please add your city.';
    if (m('unit') === 'required' && !c.unit?.trim()) e.unit = 'Please add your unit or suite.';
    if (m('notes') === 'required' && !c.notes?.trim()) e.notes = 'Please add a note for your cleaner.';
    for (const q of this.questions()) if (q.required && !(this.s.answers[q.id] ?? '').trim()) e[`q:${q.id}`] = 'Please answer this question.';
    return e;
  }

  // ---------- events ----------
  private onClick(ev: Event) {
    const t = (ev.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!t || (t as HTMLButtonElement).disabled) return;
    const s = this.s, c = this.config, act = t.dataset.act!, id = t.dataset.id ?? '', d = Number(t.dataset.d ?? 0);
    s.notice = undefined;
    switch (act) {
      case 'postal-check': this.checkPostal(); break;
      case 'svc': {
        s.sel.serviceId = id;
        const svc = c.services.find((x) => x.id === id)!;
        if (!svc.frequencies.includes(s.sel.frequencyId)) {
          if (s.sel.frequencyId !== 'once') s.lastRecurringFreq = s.sel.frequencyId;
          s.sel.frequencyId = svc.frequencies[0];
        } else if (s.sel.frequencyId === 'once' && svc.frequencies.includes(s.lastRecurringFreq)) {
          s.sel.frequencyId = s.lastRecurringFreq;
        }
        break;
      }
      case 'home': s.sel.homeTypeId = id; break;
      case 'bed': s.sel.bedrooms = clamp(s.sel.bedrooms + d, c.home.bedrooms.min, c.home.bedrooms.max); break;
      case 'bath': s.sel.bathrooms = clamp(s.sel.bathrooms + d * c.home.bathrooms.step, c.home.bathrooms.min, c.home.bathrooms.max); break;
      case 'freq': s.sel.frequencyId = id; if (id !== 'once') s.lastRecurringFreq = id; break;
      case 'extra': {
        const i = s.sel.extras.findIndex((e) => e.id === id);
        if (i >= 0) s.sel.extras.splice(i, 1); else s.sel.extras.push({ id, qty: 1 });
        break;
      }
      case 'xq': {
        const e = s.sel.extras.find((x) => x.id === id);
        const max = c.extras.find((x) => x.id === id)?.maxQty ?? 1;
        if (e) { e.qty += d; if (e.qty < 1) s.sel.extras = s.sel.extras.filter((x) => x.id !== id); else e.qty = Math.min(e.qty, max); }
        break;
      }
      case 'month': {
        const [y, m] = s.month.split('-').map(Number);
        const nd = new Date(Date.UTC(y, m - 1 + d, 1));
        s.month = `${nd.getUTCFullYear()}-${pad(nd.getUTCMonth() + 1)}`;
        break;
      }
      case 'day': s.date = id; s.windowId = undefined; s.waitlist = false; break;
      case 'win': s.windowId = id; s.waitlist = t.dataset.wl === '1'; break;
      case 'code': this.applyCode(); return;
      case 'photo-open': s.photo.open = true; break;
      case 'photo-close': s.photo.open = false; s.photo.error = undefined; break;
      case 'photo-del': s.photo.shots.splice(Number(id), 1); break;
      case 'photo-send': this.sendPhotos(); return;
      case 'photo-reset': s.photo = { open: true, shots: [], busy: false, name: s.photo.name, contact: s.photo.contact, reading: 0 }; break;
      case 'next': return this.next();
      case 'back': this.go(s.step - 1); return;
      case 'goto': if (Number(id) < s.step) this.go(Number(id)); return;
      case 'ans': s.answers[id] = t.dataset.v ?? ''; delete s.errors[`q:${id}`]; this.saveDraft(); this.render(); return;
      case 'toggle-sum': s.sumOpen = !s.sumOpen; break;
      case 'book': this.book(); return;
      case 'restart': this.idemKey = (globalThis.crypto?.randomUUID?.() ?? String(Date.now())); s.result = undefined; s.date = s.windowId = undefined; s.terms = false; s.avail = null; this.go(0); return;
    }
    this.saveDraft();
    this.render();
  }

  private onInput(ev: Event) {
    const t = ev.target as HTMLInputElement;
    const s = this.s;
    switch (t.dataset.field) {
      case 'postal': {
        s.postal.value = t.value;
        const n = normalizePostal(t.value);
        if (n.length === 6 || /^\d{5}$/.test(n)) this.checkPostal(true); else if (s.postal.status !== 'idle') { s.postal.status = 'idle'; this.render(); }
        return;
      }
      case 'cu': {
        (s.customer as any)[t.dataset.id!] = t.value;
        if (s.errors[t.dataset.id!] && !this.validateCustomer()[t.dataset.id!]) this.blurValidate(t.dataset.id!, t);
        this.refreshNav();
        this.pingLead();
        return;
      }
      case 'ans': s.answers[t.dataset.id!] = t.value; if (s.errors[`q:${t.dataset.id}`] && t.value.trim()) { delete s.errors[`q:${t.dataset.id}`]; } this.refreshNav(); return;
      case 'hp': s.website = t.value; return;
      case 'ph-name': s.photo.name = t.value; return;
      case 'ph-contact': s.photo.contact = t.value; return;
      case 'code': s.code = t.value.toUpperCase(); if (s.codeResult || s.codeError) { s.codeResult = undefined; s.codeError = undefined; } return;
    }
  }
  private onChange(ev: Event) {
    const t = ev.target as HTMLInputElement;
    const s = this.s;
    switch (t.dataset.field) {
      case 'sqft': s.sel.sqftBandId = t.value; break;
      case 'photos': if (t.files?.length) this.readPhotos(t.files); return;
      case 'mod': s.sel.modifiers = t.checked ? [...new Set([...s.sel.modifiers, t.dataset.id!])] : s.sel.modifiers.filter((m) => m !== t.dataset.id); break;
      case 'ans': s.answers[t.dataset.id!] = t.value; if (t.value.trim()) delete s.errors[`q:${t.dataset.id}`]; this.refreshNav(); if (t.tagName === 'SELECT') break; return;
      case 'terms': s.terms = t.checked; break;
      case 'marketing': s.marketing = t.checked; break;
      case 'cu':
        // Never re-render on a text field's change/blur: the user may be clicking into the next field,
        // and replacing the DOM would swallow that click and the text they type next.
        (s.customer as any)[t.dataset.id!] = t.value;
        if (t.tagName !== 'SELECT') this.blurValidate(t.dataset.id!, t);
        this.refreshNav();
        return;
      default: return;
    }
    this.saveDraft();
    this.render();
  }
  private onKey(ev: KeyboardEvent) {
    const t = ev.target as HTMLElement;
    if (ev.key === 'Enter' && t.dataset.field === 'postal') { ev.preventDefault(); this.checkPostal(); }
    if (ev.key === 'Enter' && t.dataset.field === 'code') { ev.preventDefault(); this.applyCode(); }
  }

  /** Updates only the Continue buttons while typing, so inputs keep focus and the caret never jumps. */
  private refreshNav() {
    const ok = this.canContinue();
    this.root.querySelectorAll<HTMLButtonElement>('[data-act="next"]').forEach((b) => { b.disabled = !ok; });
  }
  /** Shows or clears one field's error in place, without touching the rest of the form. */
  private blurValidate(field: string, input: HTMLInputElement) {
    const msg = (this.s.customer as any)[field] ? this.validateCustomer()[field] : undefined;
    if (msg) this.s.errors[field] = msg; else delete this.s.errors[field];
    input.classList.toggle('err', !!msg);
    let p = input.nextElementSibling as HTMLElement | null;
    if (p && !p.classList.contains('err-t')) p = null;
    if (msg && !p) { p = document.createElement('p'); p.className = 'err-t'; input.after(p); }
    if (p) { if (msg) p.textContent = msg; else p.remove(); }
  }

  private checkPostal(silentInvalid = false) {
    const s = this.s;
    try {
      const area = findArea(this.config, s.postal.value);
      s.postal = { value: normalizePostal(s.postal.value).replace(/^([A-Z]\d[A-Z])(\d[A-Z]\d)$/, '$1 $2'), status: 'ok', area: area.label };
      if (!s.customer.city) s.customer.city = area.label;
      this.emit('area_checked', { served: true });
    } catch (e) {
      const code = e instanceof QuoteError ? e.code : 'invalid_postal';
      if (code === 'invalid_postal' && silentInvalid) return;
      s.postal.status = code === 'area_not_served' ? 'bad' : 'invalid';
      if (code === 'area_not_served') this.emit('area_checked', { served: false });
    }
    this.saveDraft();
    this.render();
  }

  private next() {
    const s = this.s;
    if (s.step === 3) {
      s.errors = this.validateCustomer();
      if (Object.keys(s.errors).length) { this.render(); return; }
    }
    if (!this.canContinue()) return;
    this.go(s.step + 1);
  }
  private go(step: number) {
    this.s.step = clamp(step, 0, STEPS.length - 1);
    this.s.sumOpen = false;
    this.saveDraft();
    this.render();
    this.host.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    this.emit('step', { step: this.s.step + 1, name: STEPS[this.s.step] });
    this.pingLead(0);
  }

  // ---------- growth: leads, codes, discounts ----------
  /** Saves the visitor as a lead once they've typed an email or phone, so the office can follow up if they leave. */
  private pingLead(delay = 1500) {
    const s = this.s, cu = s.customer;
    if (!this.adapter.captureLead || s.result) return;
    if (!EMAIL_RE.test(cu.email.trim()) && cu.phone.replace(/\D/g, '').length < 7) return;
    clearTimeout(this.leadTimer);
    this.leadTimer = setTimeout(() => {
      const { q } = this.currentQuote();
      this.adapter.captureLead!({ sessionKey: this.idemKey, firstName: cu.firstName, lastName: cu.lastName, email: cu.email.trim(), phone: cu.phone, step: STEPS[s.step],
        selection: { ...s.sel, postalCode: s.postal.value }, quoteCents: q?.totalCents, date: s.date, windowId: s.windowId, url: location.href });
    }, delay);
  }
  private dailyPct(date: string) {
    const [y, m, d] = date.split('-').map(Number);
    return this.growth.dailyDiscounts?.[String(new Date(Date.UTC(y, m - 1, d)).getUTCDay())] ?? 0;
  }
  /** Coupon / referral / daily discounts the server will apply, shown so the total the customer sees is the one they pay. */
  /** Price adjustment for the location that covers this postal code (longest prefix wins), in cents. */
  private locationAdjust(total: number) {
    const pc = normalizePostal(this.s.postal.value || '');
    let best: { name: string; adjustBps: number } | null = null, len = -1;
    for (const l of this.growth.locations ?? []) for (const p of l.prefixes) { const n = normalizePostal(p); if (n && pc.startsWith(n) && n.length > len) { best = l; len = n.length; } }
    return best && best.adjustBps ? { label: `${best.name} area pricing`, cents: Math.round(total * best.adjustBps / 10000) } : null;
  }
  private extraDiscounts(total: number) {
    const s = this.s, out: { label: string; cents: number }[] = [];
    const loc = this.locationAdjust(total);
    if (loc) out.push({ label: loc.label, cents: -loc.cents });
    let left = total + (loc?.cents ?? 0);
    const cr = s.codeResult;
    if (cr?.kind === 'coupon' || cr?.kind === 'referral') {
      const off = Math.min(left, cr.type === 'percent' ? Math.round(left * (cr.amount ?? 0) / 10000) : (cr.discountCents ?? cr.amount ?? 0));
      if (off > 0) { out.push({ label: `Code ${cr.code}`, cents: off }); left -= off; }
    } else if (s.referral && this.growth.refereeDiscountCents) {
      const off = Math.min(left, this.growth.refereeDiscountCents);
      out.push({ label: 'Friend referral', cents: off }); left -= off;
    }
    const pct = s.date ? this.dailyPct(s.date) : 0;
    if (pct) out.push({ label: `${pct}% off this day`, cents: Math.round(left * pct / 100) });
    return out;
  }
  private finalTotal(total: number, preview: boolean) { return preview ? total : total - this.extraDiscounts(total).reduce((a, x) => a + x.cents, 0); }
  private async applyCode() {
    const s = this.s;
    if (!this.adapter.checkCode) return;
    if (s.codeResult) { s.codeResult = undefined; s.code = ''; this.render(); return; }
    if (!s.code.trim()) return;
    s.codeBusy = true; s.codeError = undefined; this.render();
    try {
      const { q } = this.currentQuote();
      s.codeResult = await this.adapter.checkCode(s.code.trim(), { email: s.customer.email, date: s.date, totalCents: q?.totalCents });
    } catch (e) { s.codeError = (e as Error).message; }
    s.codeBusy = false; this.render();
  }

  private async loadMonth(month: string) {
    this.s.availLoading = true; this.s.availError = undefined;
    try {
      const r = await this.adapter.availability(month);
      this.s.avail = { month, now: r.now, days: r.days };
      if (this.s.date && !r.days.find((d) => d.date === this.s.date && d.available)) { if (this.s.date.startsWith(month)) { this.s.date = this.s.windowId = undefined; } }
    } catch (e) {
      this.s.availError = (e as Error).message;
    } finally {
      this.s.availLoading = false;
      this.render();
    }
  }

  private async book() {
    const s = this.s;
    if (s.submitting || !this.canBook()) return;
    if (s.result?.payment) return this.confirmStripe();
    s.submitting = true; this.render();
    try {
      const params = new URLSearchParams(location.search);
      const utm = Object.fromEntries([...params].filter(([k]) => k.startsWith('utm_')));
      const res = await this.adapter.createBooking({
        selection: { ...s.sel, postalCode: s.postal.value }, date: s.date!, windowId: s.windowId!,
        customer: { ...s.customer, postalCode: s.postal.value }, consent: { terms: true, marketing: s.marketing },
        answers: this.questions().map((q) => ({ id: q.id, value: (s.answers[q.id] ?? '').trim() })).filter((a) => a.value),
        idempotencyKey: this.idemKey, source: { url: location.href, referrer: document.referrer || undefined, utm }, website: s.website,
        sessionKey: this.idemKey, waitlist: s.waitlist || undefined, referralCode: s.referral,
        couponCode: s.codeResult && s.codeResult.kind !== 'gift' ? s.codeResult.code : undefined, giftCardCode: s.codeResult?.kind === 'gift' ? s.codeResult.code : undefined,
        photoQuoteToken: s.photo.result?.token,
      });
      s.result = res;
      if (res.status === 'pending_payment' && res.payment) { s.payment = res.payment; s.submitting = false; this.render(); return; }
      this.finish();
    } catch (e) {
      s.submitting = false;
      if (e instanceof ApiError && e.code === 'slot_taken') { s.windowId = undefined; s.avail = null; s.notice = e.message; this.go(2); return; }
      s.notice = e instanceof ApiError ? e.message : 'Something went wrong. Please try again.';
      this.render();
    }
  }

  private finish() {
    const r = this.s.result!;
    r.status = 'confirmed';
    this.s.submitting = false;
    this.clearDraft();
    this.render();
    this.host.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    this.emit('booking_completed', { reference: r.reference, value: r.quote.totalCents / 100, currency: r.quote.currency, recurring: !!r.quote.recurring });
  }

  // ---------- Stripe (live mode only) ----------
  private async mountStripe() {
    const p = this.s?.payment;
    const el = this.root.getElementById('cb-stripe');
    if (!p || !el || el.childElementCount) return;
    try {
      const Stripe = await loadStripe();
      this.stripe = Stripe(p.publishableKey, p.stripeAccount ? { stripeAccount: p.stripeAccount } : undefined);
      const elements = this.stripe.elements({ clientSecret: p.clientSecret, appearance: { variables: { colorPrimary: this.config.company.brandColor ?? '#0f766e', borderRadius: '10px' } } });
      this.stripeEl = { elements, payment: elements.create('payment') };
      this.stripeEl.payment.mount(el);
    } catch {
      this.s.notice = 'The secure card form could not load. Please refresh and try again.';
      this.render();
    }
  }
  private async confirmStripe() {
    const s = this.s, p = s.payment!;
    if (!this.stripe || !this.stripeEl) return;
    s.submitting = true; this.refreshNav();
    const fn = p.mode === 'setup' ? 'confirmSetup' : 'confirmPayment';
    const { error, setupIntent, paymentIntent } = await this.stripe[fn]({ elements: this.stripeEl.elements, redirect: 'if_required', confirmParams: { return_url: location.href } });
    if (error) { s.submitting = false; s.notice = error.message; this.render(); return; }
    const intentId = (setupIntent ?? paymentIntent)?.id;
    if (this.adapter.paymentConfirmed && intentId) s.result = await this.adapter.paymentConfirmed(s.result!.reference, intentId);
    this.finish();
  }

  // ---------- analytics + drafts ----------
  private emit(name: string, detail: Record<string, unknown>) {
    this.host.dispatchEvent(new CustomEvent(`cleanbook:${name}`, { detail, bubbles: true, composed: true }));
    const w = window as any;
    w.dataLayer?.push?.({ event: `cleanbook_${name}`, ...detail });
  }
  private draftKey() { return `cleanbook:${this.config.id}`; }
  private saveDraft() {
    const s = this.s;
    try { sessionStorage.setItem(this.draftKey(), JSON.stringify({ sel: s.sel, postal: s.postal, step: Math.min(s.step, 1) })); } catch { /* storage blocked */ }
  }
  private restoreDraft() {
    try {
      const d = JSON.parse(sessionStorage.getItem(this.draftKey()) ?? 'null');
      if (!d) return;
      quote(this.config, { ...d.sel, postalCode: d.postal?.status === 'ok' ? d.postal.value : this.config.serviceAreas[0] ? 'A1A1A1' : '' }); // throws if config changed
      this.s.sel = d.sel; this.s.postal = d.postal; this.s.step = d.postal?.status === 'ok' ? d.step : 0;
    } catch { /* old or invalid draft: start fresh */ }
  }
  private clearDraft() { try { sessionStorage.removeItem(this.draftKey()); } catch { /* ignore */ } }
}

// ---------- helpers ----------
function clamp(n: number, lo: number, hi: number) { return Math.min(hi, Math.max(lo, n)); }
function addDays(d: string, n: number) { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); }
function fmtDate(d: string) {
  const [y, m, dd] = d.split('-').map(Number);
  return new Intl.DateTimeFormat('en-CA', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, dd)));
}
function fmtTime(hhmm: string) { const [h, m] = hhmm.split(':').map(Number); const h12 = h % 12 || 12; return `${h12}${m ? `:${pad(m)}` : ''} ${h < 12 ? 'am' : 'pm'}`; }
function fmtRange(a: string, b: string) { return `${fmtTime(a)} to ${fmtTime(b)}`; }
function inkFor(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return '#fff';
  const n = parseInt(m[1], 16), lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.62 ? '#111' : '#fff';
}
let stripePromise: Promise<any> | null = null;
function loadStripe(): Promise<any> {
  const w = window as any;
  if (w.Stripe) return Promise.resolve(w.Stripe);
  return (stripePromise ??= new Promise((res, rej) => {
    const sc = document.createElement('script');
    sc.src = 'https://js.stripe.com/v3/'; sc.async = true;
    sc.onload = () => res(w.Stripe); sc.onerror = rej;
    document.head.appendChild(sc);
  }));
}

/** Photos go up as JPEGs no wider than 1280px, so a phone picture is ~200 KB instead of 5 MB. */
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
    img.src = url;
  });
}
