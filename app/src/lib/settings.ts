// Store options. Each company keeps one JSON blob; missing keys fall back to these defaults,
// so adding a setting later never needs a migration.

export interface CompanySettings {
  general: {
    acceptCard: boolean;
    acceptCash: boolean;
    cashLabel: string;
    dateFormat: 'MM/DD/YYYY' | 'DD/MM/YYYY' | 'YYYY-MM-DD';
    timeFormat: '12h' | '24h';
    calendarDefault: 'month' | 'week' | 'day' | 'list';
    googleReviewUrl: string;
    supportUrl: string;
  };
  scheduling: {
    spotsFromProviders: boolean; // only show spots where at least one provider is free
    assign: 'manual' | 'auto'; // manual = every customer booking lands in Unassigned
    providersSeeUnassigned: boolean;
    recurringWeeksAhead: number; // how far ahead recurring visits are created
    waitlist: boolean;
    sameDay: boolean;
  };
  cancellation: {
    customerCanCancel: boolean;
    customerCanReschedule: boolean;
    feeEnabled: boolean;
    feeType: 'flat' | 'percent';
    feeAmount: number; // dollars or percent
    feeHoursBefore: number; // fee applies when cancelled within this many hours of the window start
    reasons: string[];
    providerShareBps: number; // part of the fee paid to the provider
  };
  payment: {
    autoChargeAfterJob: boolean;
    holdHoursBefore: number; // 0 = no card hold
    chargeUnassigned: boolean;
    stripePublishableKey: string;
    stripeSecretKey: string;
  };
  provider: {
    defaultPayType: 'fixed' | 'percent' | 'hourly';
    defaultPayRate: number;
    payOn: 'original' | 'adjusted';
    showPrice: boolean;
    showCustomerPhone: boolean;
    showCustomerEmail: boolean;
    canEditHours: boolean;
    seeRatings: boolean;
  };
  customer: {
    showProviderName: boolean;
    askForRating: boolean;
    reviewCopyMinStars: number; // ratings at or above this get the "copy to Google" prompt
    reviewGate: boolean; // happy customers go to Google, unhappy ones to a private feedback form
    rateReminderHours: number; // ask again if they haven't rated after this many hours (0 = never)
  };
  sms: { twilioSid: string; twilioToken: string; from: string };
  marketing: {
    referralsEnabled: boolean;
    referrerCredit: number; // dollars the existing customer earns when a friend completes a first job
    refereeDiscount: number; // dollars off the friend's first booking
    giftCardsEnabled: boolean;
    giftCardMin: number;
    tipsEnabled: boolean;
    dailyDiscounts: Record<string, number>; // weekday '0'..'6' -> percent off
  };
  leads: {
    captureAbandoned: boolean; // save the booking form as a lead once there's an email or phone
    autoFollowUp: boolean;
    followUp1Minutes: number;
    followUp1: string;
    followUp2Hours: number;
    followUp2: string;
    followUp2Coupon: string;
    steps: Record<string, string[]>; // funnel kind -> step names
  };
  winback: {
    enabled: boolean;
    firstDays: number; firstMessage: string;
    secondDays: number; secondMessage: string; // 0 = no second message
    coupon: string; sms: boolean;
  };
  memberships: {
    enabled: boolean;
    plans: { id: string; name: string; monthly: number; discountPct: number; perks: string }[];
  };
  photoQuotes: { enabled: boolean; useAi: boolean; maxPhotos: number };
  /** Setup checklist on the dashboard: which settings pages the owner has saved, and whether they closed it. */
  onboarding: { dismissed: boolean; done: string[] };
  /** How emails look: designed HTML emails in your own colours, logo and footer. */
  emailBrand: {
    html: boolean; fromName: string; logoUrl: string; logoWidth: number; header: 'logo' | 'band' | 'centered';
    brandColor: string; buttonColor: string; buttonShape: 'rounded' | 'pill' | 'square'; background: string; font: 'system' | 'arial' | 'georgia' | 'verdana' | 'trebuchet';
    signature: string; footerText: string; address: string; website: string; facebook: string; instagram: string; google: string; showPoweredBy: boolean;
  };
  checklists: { id: string; name: string; serviceIds: string[]; items: { id: string; label: string }[] }[];
  notifications: Record<string, { email: boolean; sms: boolean; subject?: string; body?: string }>;
}

export const DEFAULT_SETTINGS: CompanySettings = {
  general: {
    acceptCard: true, acceptCash: true, cashLabel: 'Cash/Check', dateFormat: 'MM/DD/YYYY', timeFormat: '12h',
    calendarDefault: 'month', googleReviewUrl: '', supportUrl: '',
  },
  scheduling: { spotsFromProviders: false, assign: 'manual', providersSeeUnassigned: true, recurringWeeksAhead: 12, waitlist: false, sameDay: false },
  cancellation: {
    customerCanCancel: true, customerCanReschedule: true, feeEnabled: true, feeType: 'flat', feeAmount: 50, feeHoursBefore: 24,
    reasons: ['Schedule changed', 'Found another company', 'Price', 'Moving', 'Other'], providerShareBps: 0,
  },
  payment: { autoChargeAfterJob: false, holdHoursBefore: 0, chargeUnassigned: false, stripePublishableKey: '', stripeSecretKey: '' },
  provider: {
    defaultPayType: 'percent', defaultPayRate: 50, payOn: 'adjusted', showPrice: false,
    showCustomerPhone: true, showCustomerEmail: false, canEditHours: true, seeRatings: true,
  },
  customer: { showProviderName: true, askForRating: true, reviewCopyMinStars: 4, reviewGate: true, rateReminderHours: 48 },
  sms: { twilioSid: '', twilioToken: '', from: '' },
  marketing: {
    referralsEnabled: true, referrerCredit: 25, refereeDiscount: 25, giftCardsEnabled: true, giftCardMin: 50, tipsEnabled: true,
    dailyDiscounts: {},
  },
  leads: {
    captureAbandoned: true, autoFollowUp: true,
    followUp1Minutes: 60, followUp1: 'Hi {{first_name}}, this is {{company_name}}. Looks like you didn\'t finish booking your cleaning. Need a hand? Finish here: {{resume_link}}',
    followUp2Hours: 24, followUp2: 'Hi {{first_name}}, still need a clean? Use code {{coupon}} for a discount on your first visit: {{resume_link}}', followUp2Coupon: '',
    steps: {
      abandoned: ['Call 1', 'Text', 'Call 2', 'Last email'],
      cancelled: ['Call to save', 'Offer reschedule', 'Follow-up'],
      poor_rating: ['Call to apologise', 'Offer re-clean', 'Resolved'],
      one_time: ['Thank-you call', 'Offer recurring discount', 'Follow-up'],
      contact: ['Call', 'Send quote', 'Follow-up'],
      lapsed: ['Call', 'Send offer', 'Last try'],
      photo_quote: ['Check estimate', 'Send quote', 'Follow-up'],
      manual: ['Call', 'Follow-up'],
      applicant: ['Phone screen', 'Interview', 'Background check', 'Trial job', 'Onboarded'],
    },
  },
  winback: {
    enabled: true,
    firstDays: 60, firstMessage: 'Hi {{first_name}}, it has been a while since your last clean with {{company_name}}. Want us back? Book in a minute: {{book_link}}',
    secondDays: 90, secondMessage: 'Hi {{first_name}}, we miss you! Here is {{offer}} your next clean with code {{coupon}}: {{book_link}}',
    coupon: '', sms: true,
  },
  memberships: {
    enabled: false,
    plans: [
      { id: 'essential', name: 'Essential', monthly: 19, discountPct: 10, perks: '10% off every clean\nPriority booking' },
      { id: 'premium', name: 'Premium', monthly: 39, discountPct: 20, perks: '20% off every clean\nPriority booking\nFree fridge clean each quarter' },
    ],
  },
  photoQuotes: { enabled: true, useAi: true, maxPhotos: 6 },
  onboarding: { dismissed: false, done: [] },
  emailBrand: {
    html: true, fromName: '', logoUrl: '', logoWidth: 160, header: 'logo', brandColor: '', buttonColor: '', buttonShape: 'rounded', background: '#f4f7f6', font: 'system',
    signature: 'The {{company_name}} team', footerText: '', address: '', website: '', facebook: '', instagram: '', google: '', showPoweredBy: true,
  },
  checklists: [
    { id: 'standard', name: 'Standard clean', serviceIds: [], items: [
      { id: 'k1', label: 'Kitchen: counters, sink, appliance fronts' }, { id: 'k2', label: 'Kitchen: stovetop and microwave inside' },
      { id: 'b1', label: 'Bathrooms: toilet, tub/shower, sink, mirrors' }, { id: 'r1', label: 'Bedrooms: dust surfaces, make beds' },
      { id: 'f1', label: 'Floors: vacuum and mop all rooms' }, { id: 't1', label: 'Empty trash, final walk-through' },
    ] },
  ],
  notifications: {},
};

export function withDefaults(s: Partial<CompanySettings> | null | undefined): CompanySettings {
  const out = structuredClone(DEFAULT_SETTINGS) as unknown as Record<string, Record<string, unknown>>;
  for (const [k, v] of Object.entries(s ?? {})) {
    if (Array.isArray(v)) out[k] = v as unknown as Record<string, unknown>;
    else if (v && typeof v === 'object' && out[k]) out[k] = { ...out[k], ...(v as Record<string, unknown>) };
  }
  return out as unknown as CompanySettings;
}

/** Weeks between visits for each frequency id. Unknown ids are read from the label ("every 3 weeks"). */
export function intervalWeeks(frequencyId: string, label = ''): number {
  const known: Record<string, number> = { once: 0, onetime: 0, weekly: 1, biweekly: 2, every2: 2, every3: 3, every4: 4, monthly: 4 };
  if (frequencyId in known) return known[frequencyId];
  const l = label.toLowerCase();
  if (/one.?time|once/.test(l)) return 0;
  if (/other week|bi.?weekly|2 weeks/.test(l)) return 2;
  const m = l.match(/(\d+)\s*weeks?/);
  if (m) return Number(m[1]);
  if (/week/.test(l)) return 1;
  if (/month/.test(l)) return 4;
  return 0;
}
