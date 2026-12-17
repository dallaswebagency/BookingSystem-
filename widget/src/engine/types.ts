// Shared shapes for a company's booking configuration, a customer's selection and a price quote.
// The PHP engine (engine-php) mirrors these exactly; fixtures/ keeps the two in step.

export interface ServiceArea { prefix: string; label: string; taxRateBps: number; taxLabel?: string }
export interface Option { id: string; label: string; add: number }
export interface Service {
  id: string; name: string; description?: string;
  base: number; perBedroom: number; perBathroom: number; minimum: number;
  minutes: { base: number; perBedroom: number; perBathroom: number };
  frequencies: string[];
}
export interface Frequency { id: string; label: string; discountBps: number; popular?: boolean }
export interface Extra { id: string; label: string; icon?: string; price: number; minutes?: number; repeat?: boolean; maxQty?: number; unit?: string }
export interface Modifier { id: string; label: string; hint?: string; amount: number; minutes?: number }
export interface Window { id: string; start: string; end: string }

export interface CompanyConfig {
  id: string;
  company: { name: string; currency: string; locale: string; timezone: string; brandColor?: string; phone?: string; email?: string; logo?: string };
  serviceAreas: ServiceArea[];
  home: {
    bedrooms: { min: number; max: number; zeroLabel?: string };
    bathrooms: { min: number; max: number; step: number };
    sqftBands: Option[];
    homeTypes: Option[];
  };
  services: Service[];
  frequencies: Frequency[];
  extras: Extra[];
  modifiers: Modifier[];
  schedule: { windows: Window[]; workingDays: number[]; crews: number; leadHours: number; maxDaysAhead: number; blockedDates: string[] };
  payment: { mode: 'after_job' | 'deposit' | 'at_booking' | 'none'; depositBps?: number; note?: string };
  policies?: { included?: string[]; notIncluded?: string[]; cancellation?: string };
  /** Which optional contact fields show on the form, plus the company's own questions. Missing = the old fixed form. */
  form?: FormSettings;
}

export type FieldMode = 'required' | 'optional' | 'hidden';
export interface FormQuestion { id: string; label: string; type: 'text' | 'textarea' | 'select' | 'yesno'; options?: string[]; required?: boolean; help?: string }
export interface FormSettings { lastName?: FieldMode; phone?: FieldMode; unit?: FieldMode; access?: FieldMode; notes?: FieldMode; notesLabel?: string; questions?: FormQuestion[] }

export interface Selection {
  postalCode: string; serviceId: string; bedrooms: number; bathrooms: number;
  sqftBandId: string; homeTypeId: string; frequencyId: string;
  extras: { id: string; qty: number }[]; modifiers: string[];
}

export interface QuoteLine { label: string; cents: number; kind: 'service' | 'extra' | 'modifier' | 'discount' | 'minimum' | 'tax' }
export interface VisitPrice { subtotalCents: number; discountCents: number; minimumAdjustCents: number; taxCents: number; totalCents: number }
export interface Quote extends VisitPrice {
  currency: string; areaLabel: string;
  serviceCents: number; extrasCents: number; modifiersCents: number;
  discountBps: number; taxBps: number; taxLabel: string;
  recurring: VisitPrice | null; minutes: number; lines: QuoteLine[];
}

export type QuoteErrorCode =
  | 'invalid_postal' | 'area_not_served' | 'invalid_service' | 'invalid_frequency'
  | 'invalid_bedrooms' | 'invalid_bathrooms' | 'invalid_home' | 'invalid_extra' | 'invalid_modifier';

export class QuoteError extends Error {
  code: QuoteErrorCode;
  constructor(code: QuoteErrorCode, message?: string) { super(message ?? code); this.code = code; this.name = 'QuoteError'; }
}
