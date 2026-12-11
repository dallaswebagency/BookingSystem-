import { QuoteError } from './types.ts';
import type { CompanyConfig, Quote, QuoteLine, Selection, ServiceArea, VisitPrice } from './types.ts';

// All money is handled in integer cents; percentages in basis points (1500 = 15%).
// Rounding is half-up with integer maths so the browser and PHP always agree to the cent.
const cents = (dollars: number) => Math.round(dollars * 100);
const pct = (c: number, bps: number) => (c <= 0 || bps <= 0 ? 0 : Math.floor((c * bps + 5000) / 10000));

export const normalizePostal = (raw: string) => String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const POSTAL_RE = /^([A-Z]\d[A-Z]\d[A-Z]\d|\d{5})$/; // Canadian A1A1A1 or US 12345

export function findArea(config: CompanyConfig, rawPostal: string): ServiceArea {
  const postal = normalizePostal(rawPostal);
  if (!POSTAL_RE.test(postal)) throw new QuoteError('invalid_postal');
  let best: ServiceArea | null = null;
  for (const a of config.serviceAreas) {
    const p = normalizePostal(a.prefix);
    if (postal.startsWith(p) && (!best || p.length > normalizePostal(best.prefix).length)) best = a;
  }
  if (!best) throw new QuoteError('area_not_served');
  return best;
}

function visit(subtotal: number, discountBps: number, minimumCents: number, taxBps: number): VisitPrice {
  const discountCents = pct(subtotal, discountBps);
  const after = subtotal - discountCents;
  const minimumAdjustCents = Math.max(0, minimumCents - after);
  const taxable = after + minimumAdjustCents;
  const taxCents = pct(taxable, taxBps);
  return { subtotalCents: subtotal, discountCents, minimumAdjustCents, taxCents, totalCents: taxable + taxCents };
}

export function quote(config: CompanyConfig, sel: Selection): Quote {
  const area = findArea(config, sel.postalCode);
  const service = config.services.find((s) => s.id === sel.serviceId);
  if (!service) throw new QuoteError('invalid_service');
  const freq = config.frequencies.find((f) => f.id === sel.frequencyId);
  if (!freq || !service.frequencies.includes(freq.id)) throw new QuoteError('invalid_frequency');

  const { bedrooms: br, bathrooms: ba } = config.home;
  if (!Number.isInteger(sel.bedrooms) || sel.bedrooms < br.min || sel.bedrooms > br.max) throw new QuoteError('invalid_bedrooms');
  const steps = (sel.bathrooms - ba.min) / ba.step;
  if (typeof sel.bathrooms !== 'number' || sel.bathrooms < ba.min || sel.bathrooms > ba.max || Math.abs(steps - Math.round(steps)) > 1e-9) throw new QuoteError('invalid_bathrooms');

  const band = config.home.sqftBands.find((b) => b.id === sel.sqftBandId);
  const type = config.home.homeTypes.find((t) => t.id === sel.homeTypeId);
  if (!band || !type) throw new QuoteError('invalid_home');

  const seen = new Set<string>();
  const extras = (sel.extras ?? []).map((e) => {
    const def = config.extras.find((x) => x.id === e.id);
    const max = def?.maxQty ?? 1;
    if (!def || seen.has(e.id) || !Number.isInteger(e.qty) || e.qty < 1 || e.qty > max) throw new QuoteError('invalid_extra');
    seen.add(e.id);
    return { def, qty: e.qty };
  });
  const mods = [...new Set(sel.modifiers ?? [])].map((id) => {
    const def = config.modifiers.find((m) => m.id === id);
    if (!def) throw new QuoteError('invalid_modifier');
    return def;
  });

  const serviceCents = cents(service.base) + sel.bedrooms * cents(service.perBedroom)
    + Math.round(sel.bathrooms * cents(service.perBathroom)) + cents(band.add) + cents(type.add);
  const extrasCents = extras.reduce((t, e) => t + cents(e.def.price) * e.qty, 0);
  const repeatExtrasCents = extras.filter((e) => e.def.repeat).reduce((t, e) => t + cents(e.def.price) * e.qty, 0);
  const modifiersCents = mods.reduce((t, m) => t + cents(m.amount), 0);
  const minimumCents = cents(service.minimum);

  const first = visit(serviceCents + extrasCents + modifiersCents, freq.discountBps, minimumCents, area.taxRateBps);
  const recurring = freq.id === 'once' ? null
    : visit(serviceCents + repeatExtrasCents + modifiersCents, freq.discountBps, minimumCents, area.taxRateBps);

  const minutes = service.minutes.base + sel.bedrooms * service.minutes.perBedroom
    + Math.round(sel.bathrooms * service.minutes.perBathroom)
    + extras.reduce((t, e) => t + (e.def.minutes ?? 0) * e.qty, 0)
    + mods.reduce((t, m) => t + (m.minutes ?? 0), 0);

  const bedLabel = sel.bedrooms === 0 ? (br.zeroLabel ?? '0 bedrooms') : `${sel.bedrooms} bed`;
  const lines: QuoteLine[] = [
    { label: `${service.name}, ${bedLabel}, ${sel.bathrooms} bath`, cents: serviceCents, kind: 'service' },
    ...extras.map((e) => ({ label: e.qty > 1 ? `${e.def.label} x ${e.qty}` : e.def.label, cents: cents(e.def.price) * e.qty, kind: 'extra' as const })),
    ...mods.map((m) => ({ label: m.label, cents: cents(m.amount), kind: 'modifier' as const })),
  ];
  if (first.discountCents) lines.push({ label: `${freq.label} discount (${freq.discountBps / 100}%)`, cents: -first.discountCents, kind: 'discount' });
  if (first.minimumAdjustCents) lines.push({ label: 'Minimum visit charge', cents: first.minimumAdjustCents, kind: 'minimum' });
  if (first.taxCents) lines.push({ label: area.taxLabel ?? 'Tax', cents: first.taxCents, kind: 'tax' });

  return {
    ...first, currency: config.company.currency, areaLabel: area.label,
    serviceCents, extrasCents, modifiersCents, discountBps: freq.discountBps,
    taxBps: area.taxRateBps, taxLabel: area.taxLabel ?? 'Tax', recurring, minutes, lines,
  };
}

export function formatMoney(c: number, config: CompanyConfig): string {
  return new Intl.NumberFormat(config.company.locale, { style: 'currency', currency: config.company.currency }).format(c / 100);
}

export function formatMinutes(m: number): string {
  const h = Math.floor(m / 60), r = m % 60;
  return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${r} min`;
}
