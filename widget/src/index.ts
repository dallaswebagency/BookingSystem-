import { HttpAdapter } from './api.ts';
import type { BookingAdapter } from './api.ts';
import { BookingWidget } from './widget.ts';

/**
 * Embed code (any website):
 *   <div id="cleanbook" data-company="sparkle-calgary"></div>
 *   <script src="https://APP_DOMAIN/widget.js" async></script>
 *
 * Options on the div: data-company (required), data-api (defaults to the script's own origin).
 * JavaScript API: window.CleanBook.mount(element, { company, api })
 */
declare global { interface Window { CleanBook?: { mount: typeof mount; version: string } } }

const scriptOrigin = (() => {
  try { return new URL((document.currentScript as HTMLScriptElement | null)?.src ?? location.href).origin; } catch { return location.origin; }
})();

const mounted = new WeakSet<HTMLElement>();

export function mount(el: HTMLElement, opts: { company?: string; api?: string; adapter?: BookingAdapter } = {}) {
  if (mounted.has(el)) return;
  const company = opts.company ?? el.dataset.company;
  const adapter = opts.adapter ?? (company ? new HttpAdapter(opts.api ?? el.dataset.api ?? scriptOrigin, company) : null);
  if (!adapter) { console.error('[CleanBook] Missing data-company on', el); return; }
  mounted.add(el);
  const w = new BookingWidget({ host: el, adapter });
  w.start();
  return w;
}

function auto() {
  document.querySelectorAll<HTMLElement>('#cleanbook, [data-cleanbook], [data-company].cleanbook').forEach((el) => mount(el));
}

window.CleanBook = { mount, version: '0.1.0' };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
