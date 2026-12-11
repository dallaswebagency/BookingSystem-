import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { quote } from '../src/engine/pricing.ts';
import { daySlots, monthSlots, isWindowBookable } from '../src/engine/availability.ts';
import { QuoteError } from '../src/engine/types.ts';

const load = (f: string) => JSON.parse(readFileSync(new URL(`../../fixtures/${f}`, import.meta.url), 'utf8'));
const config = load('sample-company.json');

for (const c of load('pricing-cases.json')) {
  test(`price: ${c.name}`, () => {
    const q = quote(config, c.input);
    const { recurring, minutes, ...money } = c.expect;
    for (const [k, v] of Object.entries(money)) assert.equal((q as any)[k], v, k);
    assert.deepEqual(q.recurring, recurring);
    assert.equal(q.minutes, minutes);
    const lineSum = q.lines.reduce((t, l) => t + l.cents, 0);
    assert.equal(lineSum, q.totalCents, 'quote lines add up to the total');
  });
}

for (const c of load('invalid-cases.json')) {
  test(`reject: ${c.name}`, () => {
    assert.throws(() => quote(config, c.input), (e: unknown) => e instanceof QuoteError && e.code === c.error);
  });
}

const now = { date: '2026-12-11', minutes: 13 * 60 + 20 }; // Fri 11 Dec, 1:20 pm

test('availability: lead time blocks tomorrow morning only', () => {
  const sat = daySlots(config, '2026-12-12', now);
  assert.equal(sat.available, true);
  assert.deepEqual(sat.windows.map((w) => w.available), [false, false, false, true]); // only 2 pm is 24h+ away
});
test('availability: Sunday closed, Christmas blocked, past, too far', () => {
  assert.equal(daySlots(config, '2026-12-13', now).reason, 'closed');
  assert.equal(daySlots(config, '2026-12-25', now).reason, 'blocked');
  assert.equal(daySlots(config, '2026-12-10', now).reason, 'past');
  assert.equal(daySlots(config, '2027-02-15', now).reason, 'too_far');
});
test('availability: crews fill a window, then the day', () => {
  const booked = { '2026-12-14|w08': 3, '2026-12-14|w10': 1 };
  const mon = daySlots(config, '2026-12-14', now, booked);
  assert.equal(mon.windows[0].available, false);
  assert.equal(mon.windows[1].spotsLeft, 2);
  const full = Object.fromEntries(config.schedule.windows.map((w: any) => [`2026-12-15|${w.id}`, 3]));
  assert.equal(daySlots(config, '2026-12-15', now, full).reason, 'full');
  assert.equal(isWindowBookable(config, '2026-12-14', 'w08', now, booked), false);
  assert.equal(isWindowBookable(config, '2026-12-14', 'w10', now, booked), true);
});
test('availability: month has right number of days', () => {
  assert.equal(monthSlots(config, '2027-02', now).length, 28);
  assert.equal(monthSlots(config, '2026-12', now).length, 31);
});
