import type { CompanyConfig } from '@engine/types.ts';
import type { CompanySettings } from './settings';

// Ready-made starting points for new companies: services, prices, extras and checklists for each kind of
// cleaning business. Everything stays editable in Settings. House cleaning is the sample company as it is.

type Svc = CompanyConfig['services'][number];
type Ext = CompanyConfig['extras'][number];
type Checklist = CompanySettings['checklists'][number];
export interface IndustryTemplate { id: string; name: string; blurb: string; services?: Svc[]; extras?: Ext[]; frequencies?: CompanyConfig['frequencies']; checklists?: Checklist[]; modifiers?: CompanyConfig['modifiers'] }

const svc = (id: string, name: string, description: string, base: number, perBedroom: number, perBathroom: number, minimum: number, minutes: [number, number, number], frequencies: string[]): Svc =>
  ({ id, name, description, base, perBedroom, perBathroom, minimum, minutes: { base: minutes[0], perBedroom: minutes[1], perBathroom: minutes[2] }, frequencies } as Svc);
const ext = (id: string, label: string, icon: string, price: number, minutes: number, more: Partial<Ext> = {}): Ext => ({ id, label, icon, price, minutes, ...more } as Ext);
const list = (id: string, name: string, items: string[]): Checklist => ({ id, name, serviceIds: [], items: items.map((label, i) => ({ id: `${id}${i + 1}`, label })) });

export const TEMPLATES: IndustryTemplate[] = [
  { id: 'house', name: 'House cleaning', blurb: 'Standard, deep and move-out cleans with weekly and biweekly plans.' },
  {
    id: 'carpet', name: 'Carpet and upholstery', blurb: 'Priced per room, with stairs, sofas, rugs and stain protection as extras.',
    services: [
      svc('carpet', 'Carpet cleaning', 'Hot water extraction for bedrooms, living areas and hallways. Price counts each room.', 49, 39, 0, 119, [45, 25, 0], ['once', 'every4']),
      svc('carpet-pet', 'Pet stain and odour treatment', 'Deep enzyme treatment for pet accidents, then a full extraction clean.', 79, 49, 0, 149, [60, 35, 0], ['once']),
      svc('upholstery', 'Upholstery only', 'Sofas, sectionals and chairs cleaned in your home.', 99, 0, 0, 99, [60, 0, 0], ['once']),
    ],
    extras: [ext('stairs', 'Stairs (per flight)', 'baseboards', 39, 20, { repeat: true, maxQty: 4, unit: 'flight' } as Partial<Ext>), ext('sofa', 'Sofa or loveseat', 'sparkle', 89, 45, { repeat: true, maxQty: 4, unit: 'piece' } as Partial<Ext>),
      ext('rug', 'Area rug', 'sparkle', 45, 25, { repeat: true, maxQty: 5, unit: 'rug' } as Partial<Ext>), ext('protect', 'Stain protector', 'check', 25, 15), ext('deodorise', 'Deodoriser', 'sparkle', 20, 10)],
    frequencies: [{ id: 'once', label: 'One time', discountBps: 0 }, { id: 'every4', label: 'Every 4 weeks (offices and rentals)', discountBps: 1000 }] as CompanyConfig['frequencies'],
    checklists: [list('cp', 'Carpet visit', ['Walk through and note stains with the customer', 'Move light furniture', 'Pre-treat spots and traffic lanes', 'Hot water extraction', 'Groom carpet and set furniture blocks', 'Final walk-through and drying time explained'])],
  },
  {
    id: 'windows', name: 'Window cleaning', blurb: 'Outside, inside and out, and storefronts, with screens, tracks and gutters.',
    services: [
      svc('exterior', 'Exterior windows', 'All outside glass, frames wiped. Price counts bedrooms and bathrooms as a guide to home size.', 129, 20, 10, 149, [60, 15, 10], ['once', 'every4']),
      svc('inout', 'Inside and outside', 'Every window inside and out, sills and frames wiped.', 199, 30, 15, 229, [120, 25, 15], ['once']),
      svc('storefront', 'Storefront glass', 'Shop windows and doors, inside and out.', 59, 0, 0, 59, [30, 0, 0], ['once', 'weekly', 'biweekly', 'every4']),
    ],
    extras: [ext('screens', 'Screen washing', 'windows', 35, 20), ext('tracks', 'Track and sill detailing', 'baseboards', 45, 30), ext('skylights', 'Skylights', 'windows', 25, 15, { repeat: true, maxQty: 6, unit: 'skylight' } as Partial<Ext>),
      ext('gutters', 'Gutter clean-out', 'sparkle', 149, 90), ext('hardwater', 'Hard water stain removal', 'sparkle', 60, 45)],
    checklists: [list('wn', 'Window visit', ['Lay drop sheets inside', 'Remove and label screens', 'Clean glass and frames', 'Detail sills and tracks', 'Re-install screens', 'Check for streaks in daylight'])],
  },
  {
    id: 'janitorial', name: 'Commercial and janitorial', blurb: 'Office cleaning plans, one-time commercial cleans and post-construction.',
    services: [
      svc('office', 'Office cleaning', 'Desks, kitchens, washrooms, floors and garbage. Price counts offices and washrooms.', 89, 15, 25, 119, [60, 15, 20], ['once', 'weekly', 'biweekly', 'every4']),
      svc('commercial-deep', 'Commercial deep clean', 'Top to bottom detail for offices, clinics and shops.', 199, 25, 35, 249, [180, 25, 30], ['once']),
      svc('construction', 'Post-construction clean', 'Dust, debris and sticker removal after a renovation or build.', 299, 40, 40, 349, [240, 40, 40], ['once']),
    ],
    extras: [ext('restock', 'Restock supplies (paper, soap)', 'check', 15, 10), ext('glass', 'Interior glass and partitions', 'windows', 40, 30), ext('fridge', 'Staff fridge clean-out', 'fridge', 35, 30),
      ext('floor', 'Floor scrub and buff', 'sparkle', 120, 60), ext('afterhours', 'After-hours visit', 'clock', 30, 0)],
    frequencies: [{ id: 'once', label: 'One time', discountBps: 0 }, { id: 'weekly', label: 'Weekly', discountBps: 1500 }, { id: 'biweekly', label: 'Every 2 weeks', discountBps: 1000, popular: true }, { id: 'every4', label: 'Every 4 weeks', discountBps: 500 }] as CompanyConfig['frequencies'],
    checklists: [list('of', 'Office clean', ['Empty all garbage and recycling', 'Wipe desks and shared surfaces', 'Clean and stock washrooms', 'Kitchen counters, sink and microwave', 'Vacuum and mop floors', 'Lock up and set alarm'])],
  },
  {
    id: 'moveout', name: 'Move-out and rental turnover', blurb: 'Move-out, move-in and short-term rental turnovers with laundry.',
    services: [
      svc('move', 'Move-out clean', 'Empty home, inside cupboards and appliances, ready for inspection.', 199, 35, 40, 229, [180, 45, 45], ['once']),
      svc('turnover', 'Rental turnover (Airbnb)', 'Fresh linens, restock, reset and photos for the host.', 79, 20, 20, 99, [60, 20, 20], ['once', 'weekly', 'biweekly']),
      svc('movein', 'Move-in clean', 'A fresh start before the boxes arrive.', 159, 30, 35, 189, [150, 40, 40], ['once']),
    ],
    extras: [ext('linens', 'Change and wash linens', 'laundry', 25, 20, { repeat: true, maxQty: 6, unit: 'bed' } as Partial<Ext>), ext('restock-host', 'Restock host supplies', 'check', 15, 10),
      ext('fridge', 'Inside fridge', 'fridge', 35, 30), ext('oven', 'Inside oven', 'oven', 35, 30), ext('walls', 'Wall washing', 'walls', 60, 60), ext('balcony', 'Balcony or patio', 'sparkle', 30, 20)],
  },
];

export const templateById = (id?: string | null) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];

/** Applies a template on top of the sample company. */
export function applyTemplate(config: CompanyConfig, settings: CompanySettings, id?: string | null) {
  const t = templateById(id);
  if (t.services) config.services = t.services;
  if (t.extras) config.extras = t.extras;
  if (t.frequencies) config.frequencies = t.frequencies;
  if (t.modifiers) config.modifiers = t.modifiers;
  if (t.checklists) settings.checklists = t.checklists;
  // Services can only offer frequencies the company has.
  const freq = new Set(config.frequencies.map((f) => f.id));
  for (const s of config.services) s.frequencies = s.frequencies.filter((f) => freq.has(f)).length ? s.frequencies.filter((f) => freq.has(f)) : [config.frequencies[0].id];
  return t;
}
