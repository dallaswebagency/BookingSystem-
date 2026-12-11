import type { BookingAdapter, BookingRequest, BookingResult } from './api.ts';
import { ApiError } from './api.ts';
import type { CompanyConfig, Selection } from './engine/types.ts';
import { QuoteError } from './engine/types.ts';
import { quote } from './engine/pricing.ts';
import { companyNow, isWindowBookable, monthSlots } from './engine/availability.ts';

/** Runs the whole booking flow in the browser with no server: for demos, sales calls and design review. */
export class DemoAdapter implements BookingAdapter {
  demo = true;
  private booked: Record<string, number> = {};
  private config: CompanyConfig;
  constructor(config: CompanyConfig) {
    this.config = config;
    // Make the calendar look lived-in: fill some windows over the next few weeks, the same way every time.
    const now = companyNow(config.company.timezone);
    const [y, m, d] = now.date.split('-').map(Number);
    for (let i = 1; i < 30; i++) {
      const date = new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10);
      config.schedule.windows.forEach((w, j) => {
        const n = (i * 7 + j * 3) % 5;
        if (n) this.booked[`${date}|${w.id}`] = Math.min(config.schedule.crews, n - 1);
      });
    }
  }
  private wait<T>(v: T, ms = 250): Promise<T> { return new Promise((r) => setTimeout(() => r(v), ms)); }
  private q(sel: Selection) {
    try { return quote(this.config, sel); } catch (e) {
      if (e instanceof QuoteError) throw new ApiError(e.code, e.message);
      throw e;
    }
  }
  getConfig() { return this.wait(this.config, 50); }
  quote(sel: Selection) { return this.wait(this.q(sel), 60); }
  availability(month: string) {
    const now = companyNow(this.config.company.timezone);
    return this.wait({ now, days: monthSlots(this.config, month, now, this.booked) }, 150);
  }
  async createBooking(req: BookingRequest): Promise<BookingResult> {
    const q = this.q(req.selection);
    const now = companyNow(this.config.company.timezone);
    if (!isWindowBookable(this.config, req.date, req.windowId, now, this.booked)) throw new ApiError('slot_taken', 'That arrival window was just taken. Please pick another time.');
    const key = `${req.date}|${req.windowId}`;
    this.booked[key] = (this.booked[key] ?? 0) + 1;
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const ref = 'DEMO-' + Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    return this.wait({ reference: ref, status: 'confirmed' as const, quote: q }, 700);
  }
}
