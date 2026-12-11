import { DemoAdapter } from './demo-adapter.ts';
import { BookingWidget } from './widget.ts';
import type { CompanyConfig } from './engine/types.ts';
import sample from '../../fixtures/sample-company.json';

/** Demo build: the full widget running on the sample company with no server. */
declare global { interface Window { CleanBookDemo?: { mount: (el: HTMLElement, cfg?: Partial<CompanyConfig>) => BookingWidget } } }

function mountDemo(el: HTMLElement, overrides: Partial<CompanyConfig> = {}) {
  const config = { ...structuredClone(sample as unknown as CompanyConfig), ...overrides };
  const w = new BookingWidget({ host: el, adapter: new DemoAdapter(config) });
  w.start();
  return w;
}

window.CleanBookDemo = { mount: mountDemo };
const auto = () => document.querySelectorAll<HTMLElement>('[data-cleanbook-demo]').forEach((el) => mountDemo(el));
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
