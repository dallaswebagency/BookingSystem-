import type { CompanyConfig, Quote, Selection } from './engine/types.ts';
import type { DaySlots, LocalNow } from './engine/availability.ts';

export interface Customer {
  firstName: string; lastName: string; email: string; phone: string;
  address: string; unit?: string; city: string; postalCode: string;
  access: 'home' | 'key' | 'code' | 'concierge'; notes?: string;
}
export interface BookingAnswer { id: string; value: string }
export interface BookingRequest {
  selection: Selection; date: string; windowId: string; customer: Customer; answers?: BookingAnswer[];
  consent: { terms: true; marketing: boolean }; idempotencyKey: string;
  source: { url: string; referrer?: string; utm?: Record<string, string> };
  website?: string; // honeypot, must stay empty
  couponCode?: string; giftCardCode?: string; referralCode?: string; sessionKey?: string; waitlist?: boolean;
  photoQuoteToken?: string;
}
/** Growth options the server adds to the config (all optional, so older servers still work). */
export interface Growth {
  waitlist?: boolean; dailyDiscounts?: Record<string, number>; referralsEnabled?: boolean; refereeDiscountCents?: number; codes?: boolean; portalUrl?: string;
  locations?: { name: string; prefixes: string[]; adjustBps: number; phone?: string }[];
  photoQuote?: 'ai' | 'office' | 'off'; photoMax?: number;
}
export interface PhotoQuoteRequest { photos: string[]; selection: Partial<Selection>; firstName?: string; email?: string; phone?: string; note?: string }
export interface PhotoQuoteResult { token: string; mode: 'ai' | 'office'; selection: Selection | null; quoteCents: number | null; recurringCents: number | null; notes: string; confidence: string | null; condition: string | null }
export interface LeadPing { sessionKey: string; firstName?: string; lastName?: string; email?: string; phone?: string; step?: string; selection?: unknown; quoteCents?: number; date?: string; windowId?: string; url?: string }
export interface CodeResult { kind: 'coupon' | 'gift' | 'referral'; code: string; label: string; discountCents?: number; type?: 'flat' | 'percent'; amount?: number; balanceCents?: number }
export interface PaymentStep { provider: 'stripe'; publishableKey: string; clientSecret: string; mode: 'setup' | 'payment'; stripeAccount?: string }
export interface BookingResult { reference: string; status: 'pending_payment' | 'confirmed'; quote: Quote; totalCents?: number; payment?: PaymentStep }

export class ApiError extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}

/** Everything the widget needs from a backend. HttpAdapter is the real one; DemoAdapter runs in the browser. */
export interface BookingAdapter {
  getConfig(): Promise<CompanyConfig>;
  quote(sel: Selection): Promise<Quote>;
  availability(month: string): Promise<{ now: LocalNow; days: DaySlots[] }>;
  createBooking(req: BookingRequest): Promise<BookingResult>;
  paymentConfirmed?(reference: string, setupIntentId: string): Promise<BookingResult>;
  captureLead?(ping: LeadPing): Promise<void>;
  checkCode?(code: string, ctx: { email?: string; date?: string; totalCents?: number }): Promise<CodeResult>;
  photoQuote?(req: PhotoQuoteRequest): Promise<PhotoQuoteResult>;
  demo?: boolean;
}

export class HttpAdapter implements BookingAdapter {
  private base: string;
  constructor(apiBase: string, companyKey: string) {
    this.base = `${apiBase.replace(/\/$/, '')}/api/v1/companies/${encodeURIComponent(companyKey)}`;
  }
  private async call<T>(path: string, init?: RequestInit): Promise<T> {
    let res: Response;
    try {
      res = await fetch(this.base + path, { ...init, headers: { Accept: 'application/json', 'Content-Type': 'application/json' } });
    } catch {
      throw new ApiError('network', 'We could not reach the booking server. Check your connection and try again.');
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(body.error ?? `http_${res.status}`, body.message ?? 'Something went wrong. Please try again.');
    return body as T;
  }
  getConfig() { return this.call<CompanyConfig>('/config'); }
  quote(sel: Selection) { return this.call<Quote>('/quote', { method: 'POST', body: JSON.stringify(sel) }); }
  availability(month: string) { return this.call<{ now: LocalNow; days: DaySlots[] }>(`/availability?month=${encodeURIComponent(month)}`); }
  createBooking(req: BookingRequest) { return this.call<BookingResult>('/bookings', { method: 'POST', body: JSON.stringify(req) }); }
  async captureLead(ping: LeadPing) { try { await this.call('/leads', { method: 'POST', body: JSON.stringify(ping), keepalive: true }); } catch { /* best effort */ } }
  checkCode(code: string, ctx: { email?: string; date?: string; totalCents?: number }) { return this.call<CodeResult>('/codes', { method: 'POST', body: JSON.stringify({ code, ...ctx }) }); }
  photoQuote(req: PhotoQuoteRequest) { return this.call<PhotoQuoteResult>('/photo-quote', { method: 'POST', body: JSON.stringify(req) }); }
  paymentConfirmed(reference: string, setupIntentId: string) {
    return this.call<BookingResult>(`/bookings/${encodeURIComponent(reference)}/payment-confirmed`, { method: 'POST', body: JSON.stringify({ setupIntentId }) });
  }
}
